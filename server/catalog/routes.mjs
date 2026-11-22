import multipart from '@fastify/multipart'
import { createCatalogRepository, CatalogError } from './repository.mjs'
import { catalogLimits } from './storage.mjs'
import { createCatalogMaintenance, enqueueCleanup, activeReference } from './maintenance.mjs'
import { metadataFields, fileName, validateCover, listQuery, validId, consoleExtensions } from './validation.mjs'
import { catalogDto, adminDto, queryCatalog, fileStatus } from './queries.mjs'
import { registerCatalogAssets } from './assets.mjs'
import { createMetadataWorker } from '../metadata/worker.mjs'
import { CatalogHttpError, invalidCatalog } from './errors.mjs'
import { transaction } from '../auth/mutations.mjs'
import { enqueueMetadata, metadataDetail, resumeMetadataService, cancelMetadataJobs, backfillMetadata, backfillStatuses, cancellableStatuses } from '../metadata/queue.mjs'
import { createLimiter } from '../auth/limits.mjs'
import { screenScraperLimits } from '../metadata/screenscraper-policy.mjs'
import { getScreenScraperConfigStatus } from '../metadata/screenscraper.mjs'
import { registerCatalogScans } from './scans.mjs'
import { listMetadataJobs } from '../metadata/list.mjs'

const overhead = 128 * 1024
const oversized = () => new CatalogHttpError(413, 'UPLOAD_TOO_LARGE', 'Upload melebihi batas ukuran atau jumlah bagian yang diizinkan.')
const notFound = () => new CatalogHttpError(404, 'CATALOG_NOT_FOUND', 'Entri katalog tidak ditemukan.')
function logUpload(obj) { console.log(JSON.stringify({ ts: Date.now(), ...obj })) }

export function registerCatalog(app, config, security, storage, metadataDependencies = {}) {
  const db = app.database
  const repository = createCatalogRepository(db, storage)
  const maintenance = createCatalogMaintenance(db, storage, config, app.log)
  const operations = new Set()
  const metadataLimit = createLimiter()
  const worker = createMetadataWorker({ db, config, storage, maintenance, logger: app.log, ...metadataDependencies })
  const dto = (kind, row) => catalogDto(kind, kind === 'games' ? {
    ...row, ...db.prepare('SELECT * FROM game_metadata WHERE game_id = ?').get(row.id),
    scan_status: db.prepare('SELECT status FROM metadata_jobs WHERE game_id = ? ORDER BY generation DESC LIMIT 1').get(row.id)?.status,
  } : row)
  app.decorate('catalog', { storage, repository, maintenance, worker })
  worker.start()
  app.addHook('onClose', async () => {
    await worker.stop()
    for (const operation of operations) operation.cancel()
    await Promise.allSettled([...operations].map(operation => operation.promise))
    await maintenance.close()
  })

  function errorHandler(error, request, reply) {
    if (error.code === 'FST_ERR_HANDLER_TIMEOUT') return reply.code(503).send({ error: 'Waktu pemrosesan upload berakhir. Ulangi upload.', code: 'UPLOAD_TIMEOUT' })
    if (error instanceof CatalogError) {
      const status = ({ INVALID_CATALOG: 400, ADMIN_REQUIRED: 403, CATALOG_NOT_FOUND: 404, CATALOG_DUPLICATE: 409, CATALOG_RESTORE_REQUIRED: 409 })[error.code] ?? 500
      return reply.code(status).send({ error: error.message, code: error.code, ...(error.id ? { existingId: error.id } : {}), ...(typeof error.fileMissing === 'boolean' ? { fileMissing: error.fileMissing } : {}) })
    }
    if (error.code === 'ENOSPC' || error.code === 'EDQUOT' || error.code?.startsWith('SQLITE_FULL') || error.errcode === 13) {
      return reply.code(507).send({ error: 'Storage penuh. Upload tidak diterbitkan.', code: 'STORAGE_FULL' })
    }
    if (error.code?.startsWith('FST_') && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: 'Format atau ukuran permintaan upload tidak valid.', code: 'INVALID_UPLOAD' })
    }
    if (error.code === 'CATALOG_EMPTY') error = invalidCatalog('Berkas katalog kosong.')
    if (error.code === 'ERR_STREAM_PREMATURE_CLOSE' || /Unexpected end of (?:multipart|form|file)/i.test(error.message)) error = invalidCatalog('Upload terputus atau multipart tidak lengkap.')
    if (error instanceof CatalogHttpError) {
      if (error.statusCode === 429) reply.header('Retry-After', '1')
      return reply.code(error.statusCode).send({ error: error.message, code: error.code })
    }
    throw error // Parent handles AuthError and redacts unexpected failures.
  }

  async function mutate(request, reply, kind, patch) {
    let actor
    const stages = [], promoted = []
    let failed = false, activeFile, failure, received = 0
    function check() {
      if (failure) throw failure
      if (request.catalogExpired) throw new CatalogHttpError(408, 'UPLOAD_EXPIRED', 'Waktu upload berakhir. Ulangi upload.')
      if (request.raw.aborted || reply.sent) throw invalidCatalog('Upload dibatalkan atau waktu pemrosesan berakhir.')
      request.catalogLease?.check()
      if (security.requireAdmin(request).user_id !== actor) throw new CatalogHttpError(401, 'SESSION_CHANGED', 'Sesi berubah. Ulangi upload.')
    }
    const repo = createCatalogRepository(db, storage, { check, onPromoted: file => promoted.push(file) })
    const onAbort = () => { failure = invalidCatalog('Upload dibatalkan.'); activeFile?.destroy(failure) }
    request.catalogCancel = () => {
      onAbort()
      if (!request.raw.complete) request.raw.destroy(failure)
    }
    const count = chunk => {
      received += chunk.length
      if (received > request.catalogMaxBody) {
        failure = oversized()
        activeFile?.destroy(failure)
        // Stop an unbounded preamble too, not just file/field content. Closing
        // after the response prevents draining an attacker-controlled stream.
        reply.header('Connection', 'close').code(413).send({ error: failure.message, code: failure.code })
        request.raw.unpipe()
        request.raw.destroy(failure)
      }
    }
    let fields, rom, firmware, cover, primaryFile = null
    request.raw.once('aborted', onAbort)
    try {
      actor = security.requireAdmin(request).user_id
      if (patch && (!validId(request.params.id) || !repository.get(kind, request.params.id))) throw notFound()
      if (request.isMultipart()) {
        fields = Object.create(null)
        const files = new Set()
        request.raw.on('data', count)
        for await (const part of request.parts({ preservePath: true, limits: { files: kind === 'games' && !patch ? 2 : 1, fields: 7, parts: 9, fieldNameSize: 60, fieldSize: 40000, headerPairs: 100, fileSize: patch ? catalogLimits.covers : catalogLimits[kind] } })) {
          check()
          if (part.type === 'field') {
            if (part.fieldnameTruncated || part.valueTruncated || typeof part.value !== 'string' || Object.hasOwn(fields, part.fieldname)) throw invalidCatalog('Field multipart berulang, terpotong, atau tidak valid.')
            fields[part.fieldname] = part.value
          } else {
            const allowed = kind === 'games' ? (patch ? ['cover'] : ['rom', 'cover']) : ['bios']
            if (!allowed.includes(part.fieldname) || files.has(part.fieldname)) { part.file.resume(); throw invalidCatalog('Bagian berkas tidak dikenal atau berulang.') }
            files.add(part.fieldname)
            const folder = part.fieldname === 'cover' ? 'covers' : kind
            activeFile = part.file
            const stage = await storage.stage(folder, (async function* () {
              let size = 0
              for await (const chunk of part.file) {
                check(); size += chunk.length
                if (size > catalogLimits[folder]) throw oversized()
                yield chunk
              }
            })(), { fileName: part.filename })
            activeFile = null; stages.push(stage)
            if (part.file.truncated) throw oversized()
            const descriptor = { stage, name: part.filename, originalName: part.fieldname === 'cover' ? part.filename : undefined }
            if (part.fieldname === 'rom') rom = descriptor
            else if (part.fieldname === 'bios') firmware = descriptor
            else cover = descriptor
          }
        }
      } else {
        if (!patch) throw new CatalogHttpError(415, 'MULTIPART_REQUIRED', 'Upload baru harus menggunakan multipart/form-data.')
        fields = request.body
      }
      check()
      primaryFile = kind === 'games' ? rom : (patch ? null : firmware)
      if (!patch && primaryFile) logUpload({ upload: "start", kind, fileName: primaryFile.name, fileSize: primaryFile.stage.size })
      const v = metadataFields(kind, fields, patch)
      if (cover && v.removeCover) throw invalidCatalog('Pilih ganti atau hapus cover, bukan keduanya.')
      const coverValue = cover ? { stage: cover.stage, type: await validateCover(storage, cover.stage), originalName: cover.originalName } : v.removeCover ? null : undefined
      check()
      let row
      if (patch) row = await repo.update(kind, actor, request.params.id, v.metadata, { cover: coverValue, expectedRevision: v.expectedRevision })
      else {
        const primary = kind === 'games' ? rom : firmware
        if (!primary) throw invalidCatalog('Berkas ROM/BIOS wajib dipilih.')
        v.metadata.fileName = fileName(kind, primary.name, v.metadata.consoleId)
        row = await repo.publish(kind, actor, v.metadata, primary.stage, { cover: coverValue ?? null, restoreId: v.restoreId,
          scanMetadata: v.scanMetadata && getScreenScraperConfigStatus(config.screenscraper).ready })
      }
      return reply.code(patch || v.restoreId ? 200 : 201).send({ item: dto(kind, row) })
    } catch (error) {
      let fileName = primaryFile?.name ?? fields?.fileName
      if (!fileName && patch) {
        try {
          if (validId(request.params.id)) {
            const existing = repository.get(kind, request.params.id)
            if (existing) fileName = existing.original_name
          }
        } catch { /* ignore lookup failure during error handling */ }
      }
      logUpload({ upload: "failed", kind, fileName, reason: error.code ?? 'unknown', message: error.message })
      failed = true; reply.header('Connection', 'close'); throw error }
    finally {
      request.raw.removeListener('data', count)
      request.raw.removeListener('aborted', onAbort)
      for (const stage of stages) if (storage.ownsStage(stage, stage.kind)) {
        try { await storage.discard(stage) } catch { app.log.warn('Staging upload tertinggal; gunakan recovery offline.') }
      }
      if (failed && promoted.length) {
        // Never compensate without a successful fresh database reference check.
        try {
          transaction(db, () => {
            for (const file of promoted) if (!activeReference(db, file.kind, file.key)) enqueueCleanup(db, file.kind, file.key)
          })
        } catch { app.log.warn('Kompensasi upload ditunda; periksa recovery offline.') }
      }
      request.catalogWorkDone = true
      request.catalogCancel = null
      clearTimeout(request.catalogTimer)
      release(request)
    }
  }

  function release(request) {
    if (request.catalogLease) {
      request.catalogLease.release()
      request.catalogLease = null
    }
  }
  app.register(async api => {
    api.setErrorHandler(errorHandler)
    registerCatalogScans(api, config, security, storage)
    await api.register(multipart, { attachFieldsToBody: false, preservePath: true })
    api.addHook('onRequest', async (request, reply) => {
      if (!request.routeOptions.config.catalogUpload) return
      // Guard runs BEFORE parser/admission/disk access, including bad boundaries.
      const { kind, patch } = request.routeOptions.config.catalogUpload
      security.protectAdmin(request, { multipart: !patch || kind === 'games' })
      // Keep an independent wall deadline through hashing/fsync/publication.
      // IncomingMessage's normal close after the body may clear a framework's
      // lifecycle timeout even though asynchronous finalization is still busy.
      request.catalogTimer = setTimeout(() => {
        request.catalogExpired = true
        if (!reply.sent) reply.header('Connection', 'close').code(503).send({ error: 'Waktu pemrosesan upload berakhir. Ulangi upload.', code: 'UPLOAD_TIMEOUT' })
      }, config.catalogUploadTimeoutMs)
      request.catalogTimer.unref()
      if (!request.headers['content-type']?.toLowerCase().startsWith('multipart/form-data')) return
      if (!/;\s*boundary=(?:"[^"\r\n]{1,70}"|[^;\s]{1,70})(?:\s*;|\s*$)/i.test(request.headers['content-type'])) throw invalidCatalog('Boundary multipart tidak valid atau tidak tersedia.')
      const max = (patch ? catalogLimits.covers : catalogLimits[kind] + (kind === 'games' ? catalogLimits.covers : 0)) + overhead
      const length = request.headers['content-length']
      if (length !== undefined && (!/^\d+$/.test(length) || !Number.isSafeInteger(Number(length)) || Number(length) < 1 || Number(length) > max)) throw oversized()
      request.catalogMaxBody = length === undefined ? max : Number(length)
      const operation = { promise: maintenance.reserve(request.catalogMaxBody, patch ? 'covers' : kind), cancel: () => request.raw.destroy() }
      operations.add(operation)
      try { request.catalogLease = await operation.promise } finally { operations.delete(operation) }
      if (reply.sent || request.raw.aborted) { release(request); return }
    })
    // A timeout/abort may send the response before async staging has stopped.
    // Keep its reservation until mutate's finally, not merely until onResponse.
    api.addHook('onResponse', async request => {
      clearTimeout(request.catalogTimer)
      if (request.catalogMutating && !request.catalogWorkDone) request.catalogCancel?.()
      if (!request.catalogMutating || request.catalogWorkDone) release(request)
    })
    api.addHook('onRequestAbort', async request => {
      clearTimeout(request.catalogTimer)
      if (!request.catalogMutating) release(request)
    })
    for (const kind of ['games', 'bios']) {
      api.get(`/api/${kind}`, async request => {
        return transaction(db, () => {
          const { rows, ...page } = queryCatalog(db, kind, listQuery(request.query), { availableOnly: true })
          return { items: rows.map(row => catalogDto(kind, row)), ...page, revision: db.prepare('SELECT revision FROM catalog_revision WHERE id = 1').get().revision }
        })
      })
      api.get(`/api/${kind}/:id`, async request => {
        if (!validId(request.params.id)) throw notFound()
        const row = repository.get(kind, request.params.id)
        if (!row || fileStatus(db, kind, row) !== 'available') throw notFound()
        return { item: dto(kind, row) }
      })
      api.get(`/api/admin/${kind}`, { onRequest: async request => { security.protectAdmin(request) } }, async request => {
        const { rows, ...page } = queryCatalog(db, kind, listQuery(request.query, true))
        return { items: await Promise.all(rows.map(row => adminDto(db, storage, kind, row))), ...page }
      })
      for (const patch of [false, true]) api.route({
        method: patch ? 'PATCH' : 'POST', url: `/api/admin/${kind}${patch ? '/:id' : ''}`,
        config: { catalogUpload: { kind, patch } },
        handlerTimeout: config.catalogUploadTimeoutMs,
        handler: async (request, reply) => {
          request.catalogMutating = true
          const operation = { promise: mutate(request, reply, kind, patch), cancel: () => request.catalogCancel?.() }
          operations.add(operation)
          try { return await operation.promise } finally { operations.delete(operation) }
        },
      })
      api.delete(`/api/admin/${kind}/:id`, { onRequest: async request => { security.protectAdmin(request) } }, async request => {
        const actor = security.requireAdmin(request).user_id
        if (!validId(request.params.id)) throw notFound()
        const row = repository.delete(kind, actor, request.params.id)
        return { ok: true, id: row.id, deletedAt: row.deleted_at, cleanupPending: true }
      })
    }
    // Backend-only M4 review controls. M5 supplies the admin UI and polling.
    api.get('/api/admin/games/:id/metadata', { onRequest: async request => { security.protectAdmin(request) } }, async request => {
      if (!validId(request.params.id)) throw notFound()
      const game = repository.get('games', request.params.id)
      if (!game) throw notFound()
      return metadataDetail(db, game)
    })
    api.post('/api/admin/games/:id/metadata/unlock', { onRequest: async request => { security.protectAdmin(request) } }, async request => {
      if (!validId(request.params.id)) throw notFound()
      const { field, expectedRevision } = request.body ?? {}
      if (!['title', 'description', 'release_date', 'genre', 'developer', 'publisher', 'players', 'region_language', 'cover'].includes(field)
        || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw invalidCatalog('Field atau revisi metadata tidak valid.')
      return transaction(db, () => {
        security.requireAdmin(request)
        const game = repository.get('games', request.params.id)
        const meta = db.prepare('SELECT metadata_revision FROM game_metadata WHERE game_id = ?').get(request.params.id)
        if (!game || !meta) throw notFound()
        if (meta.metadata_revision !== expectedRevision) throw new CatalogHttpError(409, 'METADATA_CONFLICT', 'Metadata berubah. Tinjau ulang sebelum membuka kunci.')
        const source = db.prepare('SELECT * FROM game_metadata_field_sources WHERE game_id = ? AND field = ?').get(game.id, field)
        if (source) db.prepare('UPDATE game_metadata_field_sources SET locked = 0, updated_at = ? WHERE game_id = ? AND field = ?').run(Date.now(), game.id, field)
        else db.prepare(`INSERT INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, ?, 'manual', 0, ?)`).run(game.id, field, Date.now())
        db.prepare('UPDATE game_metadata SET metadata_revision = metadata_revision + 1, updated_at = ? WHERE game_id = ?').run(Date.now(), game.id)
        return { revision: expectedRevision + 1 }
      })
    })
    api.post('/api/admin/games/:id/metadata/apply', { onRequest: async request => { security.protectAdmin(request) } }, async request => {
      if (!validId(request.params.id)) throw notFound()
      const game = repository.get('games', request.params.id)
      if (!game) throw notFound()
      const { generation, expectedRevision, fields, candidateId } = request.body ?? {}
      return enqueueMetadata(db, config, game, { method: 'apply', generation, expectedRevision, fields, candidateId }, () => security.requireAdmin(request))
    })
    const metadataGuard = { onRequest: async request => {
      const session = security.protectAdmin(request)
      metadataLimit(`metadata:${session.user_id}`, 240, 60000)
    } }
    function controlBody(request, action) {
      const body = request.body === undefined ? {} : request.body, allowed = action === 'resume' ? [] : action === 'cancel' ? ['statuses', 'consoleId'] : ['statuses', 'consoleId', 'replaceLocked']
      if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) throw invalidCatalog('Pilihan kontrol metadata tidak valid.')
      if (body.consoleId !== undefined && (typeof body.consoleId !== 'string' || body.consoleId.length > 80 || !Object.hasOwn(consoleExtensions, body.consoleId))) throw invalidCatalog('Console tidak dikenal.')
      const statuses = action === 'cancel' ? cancellableStatuses : backfillStatuses
      if (body.statuses !== undefined && (!Array.isArray(body.statuses) || !body.statuses.length || body.statuses.length > statuses.length || new Set(body.statuses).size !== body.statuses.length || body.statuses.some(s => !statuses.includes(s)))) throw invalidCatalog('Kelompok status metadata tidak valid.')
      if (body.replaceLocked !== undefined && typeof body.replaceLocked !== 'boolean') throw invalidCatalog('Pilihan metadata terkunci tidak valid.')
      return body
    }
    api.post('/api/admin/metadata/service/resume', metadataGuard, async request => {
      controlBody(request, 'resume')
      return resumeMetadataService(db, config, () => security.requireAdmin(request))
    })
    api.post('/api/admin/metadata/jobs/cancel', metadataGuard, async request => cancelMetadataJobs(db, controlBody(request, 'cancel'), () => security.requireAdmin(request)))
    api.post('/api/admin/metadata/backfill', metadataGuard, async request => backfillMetadata(db, config, controlBody(request, 'backfill'), () => security.requireAdmin(request)))
    api.get('/api/admin/metadata/jobs', { onRequest: async request => { security.protectAdmin(request) } }, async request => listMetadataJobs(db, request.query))
    api.get('/api/admin/metadata/status', { onRequest: async request => { security.protectAdmin(request) } }, async () => {
      const screenScraper = getScreenScraperConfigStatus(config.screenscraper)
      const queue = db.prepare(`SELECT
        SUM(CASE WHEN status IN ('queued', 'retry_wait') THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END) AS running,
        SUM(CASE WHEN status = 'needs_review' THEN 1 ELSE 0 END) AS needsReview,
        SUM(CASE WHEN status IN ('failed', 'paused') THEN 1 ELSE 0 END) AS problem,
        MIN(CASE WHEN status IN ('queued', 'retry_wait') THEN j.created_at END) AS oldestCreatedAt
        FROM metadata_jobs j JOIN games g ON g.id = j.game_id
        WHERE g.deleted_at IS NULL AND j.generation = (SELECT MAX(generation) FROM metadata_jobs WHERE game_id = g.id)`).get()
      return {
        ready: screenScraper.ready,
        screenscraper: screenScraper,
        worker: worker.status(),
        pausedReason: db.prepare('SELECT paused_reason FROM metadata_provider_state WHERE id = 1').get().paused_reason,
        cooldownUntil: db.prepare('SELECT next_at FROM metadata_provider_state WHERE id = 1').get().next_at,
        queue: {
          notScanned: listMetadataJobs(db, { status: 'disabled', pageSize: 1 }).total,
          cancelling: db.prepare("SELECT COUNT(*) AS n FROM metadata_jobs WHERE status = 'running' AND cancel_requested = 1").get().n,
          capacity: Math.max(0, screenScraperLimits.maxQueuedJobs - db.prepare("SELECT COUNT(*) AS n FROM metadata_jobs WHERE status IN ('queued', 'running', 'retry_wait')").get().n),
          pending: Number(queue?.pending || 0),
          running: Number(queue?.running || 0),
          needsReview: Number(queue?.needsReview || 0),
          problem: Number(queue?.problem || 0),
          oldestPendingMs: queue?.oldestCreatedAt ? Math.max(0, Date.now() - queue.oldestCreatedAt) : null,
        },
      }
    })
    api.post('/api/admin/games/:id/metadata/scan', { onRequest: async request => { security.protectAdmin(request) } }, async request => {
      if (!validId(request.params.id)) throw notFound()
      const game = repository.get('games', request.params.id)
      if (!game) throw notFound()
      return enqueueMetadata(db, config, game, { replaceLocked: request.body?.replaceLocked ?? true }, () => security.requireAdmin(request))
    })
    api.post('/api/admin/games/:id/metadata/search', { onRequest: async request => { security.protectAdmin(request) } }, async request => {
      if (!validId(request.params.id)) throw notFound()
      const game = repository.get('games', request.params.id)
      if (!game) throw notFound()
      return enqueueMetadata(db, config, game, { method: 'name', query: request.body?.query }, () => security.requireAdmin(request))
    })
    api.get('/api/catalog/revision', async () => {
      const row = db.prepare('SELECT revision FROM catalog_revision WHERE id = 1').get()
      return { revision: Number(row?.revision || 1) }
    })
  })
  registerCatalogAssets(app, repository, storage)
}
