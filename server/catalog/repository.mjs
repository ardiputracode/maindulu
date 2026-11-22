import { randomUUID } from 'node:crypto'
import { transaction } from '../auth/mutations.mjs'
import { enqueueCleanup } from './maintenance.mjs'
import { CatalogHttpError } from './errors.mjs'
import { safeStorageName } from './paths.mjs'

const consoles = new Set(['nes', 'snes', 'gb', 'gba', 'megadrive', 'psx'])
const types = new Set(['image/png', 'image/jpeg', 'image/webp'])
const sha256Id = /^[a-f0-9]{64}$/

export class CatalogError extends Error {
  constructor(code, message, id) { super(message); this.code = code; this.id = id }
}
const invalid = () => new CatalogError('INVALID_CATALOG', 'Metadata atau berkas katalog tidak valid.')
function table(kind) {
  if (!['games', 'bios'].includes(kind)) throw invalid()
  return kind
}
function text(value, max, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) throw invalid()
  if (required && /[\r\n\t]/.test(value)) throw invalid()
  return value.trim()
}
export function safeOriginalName(value) {
  text(value, 240, true)
  if (!safeStorageName(value)) throw invalid()
  return value
}
function metadata(kind, value, patch = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid()
  const title = kind === 'games' ? 'title' : 'name'
  const rights = kind === 'games' ? 'license' : 'distributionRights'
  const allowed = patch ? [title, 'description', rights] : [title, 'consoleId', 'fileName', 'description', rights]
  if (Object.keys(value).some(key => !allowed.includes(key))) throw invalid()
  const result = {}
  if (!patch || Object.hasOwn(value, title)) {
    if (typeof value[title] === 'string' && /[\r\n\t]/.test(value[title])) throw invalid()
    result[title] = text(value[title] ?? (kind === 'games' && !patch ? '' : undefined), 200, kind !== 'games' || patch)
  }
  for (const [key, max] of [['description', 10000], [rights, 2000]]) {
    if (!patch || Object.hasOwn(value, key)) result[key] = text(value[key] ?? '', max)
  }
  if (!patch) {
    if (!consoles.has(value.consoleId)) throw invalid()
    result.consoleId = value.consoleId
    result.fileName = safeOriginalName(value.fileName)
  }
  return result
}

export function createCatalogRepository(db, storage, { check = () => {}, onPromoted = () => {}, onPublished = () => {} } = {}) {
  function authorize(actor) {
    check(actor)
    if (typeof actor !== 'string' || db.prepare('SELECT role FROM users WHERE id = ?').get(actor)?.role !== 'admin') throw new CatalogError('ADMIN_REQUIRED', 'Hanya admin aktif yang dapat mengelola katalog.')
  }
  function get(kind, id, { includeDeleted = false } = {}) {
    table(kind)
    if (typeof id !== 'string' || !sha256Id.test(id)) throw invalid()
    return db.prepare(`SELECT * FROM ${kind} WHERE id = ? ${includeDeleted ? '' : 'AND deleted_at IS NULL'}`).get(id) ?? null
  }
  function duplicate(row, missing = false) {
    const error = new CatalogError(row.deleted_at === null && !missing ? 'CATALOG_DUPLICATE' : 'CATALOG_RESTORE_REQUIRED',
      missing ? 'Metadata sudah ada, tetapi berkas hilang. Konfirmasi pemulihan ID lama dengan berkas yang sama.' : row.deleted_at === null ? 'Berkas sudah ada pada console ini.' : 'Berkas pernah dihapus; pemulihan ID lama harus dipilih secara eksplisit.', row.id)
    if (error.code === 'CATALOG_RESTORE_REQUIRED') error.fileMissing = missing
    return error
  }
  async function promote(kind, stage, options) {
    if (!storage.ownsStage(stage, kind)) throw invalid()
    const file = await storage.promote(stage, options)
    onPromoted(file)
    return file
  }
  function coverFields(cover) {
    if (cover === null) return [null, null, null, null]
    if (!cover || !types.has(cover.type) || !storage.ownsFile(cover.file, 'covers')) throw invalid()
    return [cover.file.key, cover.type, cover.file.size, cover.file.sha256]
  }
  async function publish(kind, actor, value, stage, { cover = null, restoreId, scanMetadata = true } = {}, adoption = false) {
    table(kind); authorize(actor)
    const v = metadata(kind, value)
    if (!(adoption ? storage.ownsAdoption(stage, kind, v.consoleId, v.fileName) : storage.ownsStage(stage, kind)) || (restoreId !== undefined && (typeof restoreId !== 'string' || !sha256Id.test(restoreId)))) throw invalid()
    if (cover !== null && (!cover || kind !== 'games' || !types.has(cover.type) || !storage.ownsStage(cover.stage, 'covers'))) throw invalid()
    // Files are durable before publication. Errors leave at most unreferenced
    // server-generated files, reclaimed offline, never an active partial row.
    // A metadata-only restore retains active rows but deliberately has no asset
    // files. Only an absent immutable key permits reattachment, never a valid,
    // damaged or unsafe existing file. Recheck the key under the transaction so
    // two concurrent restorations cannot both replace the same publication.
    // Global uniqueness: id = sha256. One content hash = one entry total.
    const observed = db.prepare(`SELECT * FROM ${kind} WHERE id = ?`).get(stage.sha256)
    let missingKey
    if (observed?.deleted_at === null) {
      let previousFile
      try { previousFile = await storage.open(kind, observed.storage_key) }
      catch (error) { if (error.code === 'ENOENT') missingKey = observed.storage_key; else throw error }
      finally { await previousFile?.close() }
    }
    // An external/shared rescan may reattach identical bytes to an ACTIVE missing
    // publication (rename, remount, metadata-only restore). Never resurrect a
    // tombstone or replace an existing/changed/unsafe file implicitly.
    const externalReattach = adoption && storage.externalAdoption(stage) && !!missingKey && observed.size === stage.size
    if (externalReattach) restoreId = observed.id
    if (observed && (observed.size !== stage.size || ((!missingKey && observed.deleted_at === null) || restoreId !== observed.id))) {
      if (observed.size !== stage.size) throw invalid()
      throw duplicate(observed, !!missingKey)
    }
    if (restoreId !== undefined && (!observed || observed.id !== restoreId)) throw invalid()
    // Explicit tombstone restoration may retire the old physical filename;
    // its ownership token fences delayed cleanup from the replacement.
    if (observed && restoreId === observed.id) await storage.removeUnreferenced(kind, observed.storage_key)
    const file = adoption ? stage : await promote(kind, stage, { consoleId: v.consoleId, fileName: missingKey ? observed.original_name : v.fileName,
      replaceMissingKey: missingKey, check: () => authorize(actor) })
    const coverFile = cover ? { file: await promote('covers', cover.stage, { coverExtension: cover.type.split('/').pop(), consoleId: v.consoleId, coverGameId: file.sha256, coverOriginalName: cover?.originalName }), type: cover.type } : null
    const fields = coverFields(coverFile)
    return transaction(db, () => {
      authorize(actor) // Role may have been revoked during asynchronous I/O.
      const previous = db.prepare(`SELECT * FROM ${kind} WHERE id = ?`).get(file.sha256)
      if (previous && previous.size !== file.size) throw invalid()
      const missing = previous && previous.id === observed?.id && previous.deleted_at === null && previous.storage_key === missingKey
      if (previous && ((!missing && previous.deleted_at === null) || restoreId !== previous.id)) throw duplicate(previous, missing)
      if (restoreId !== undefined && (!previous || previous.id !== restoreId)) throw invalid()
      if (adoption) storage.claimAdoption(file)
      const id = previous?.id ?? file.sha256
      const now = Date.now()
      const titleWasProvided = kind !== 'games' || !!v.title.trim()
      if (kind === 'games' && !v.title.trim()) v.title = v.fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim().slice(0, 200) || 'Game'
      if (previous) {
        enqueueCleanup(db, kind, previous.storage_key)
        if (kind === 'games' && previous.cover_storage_key && (!missing || cover !== null)) enqueueCleanup(db, 'covers', previous.cover_storage_key)
        db.prepare(`UPDATE ${kind} SET storage_key = ?, original_name = ?, updated_at = ?, deleted_at = NULL WHERE id = ?`).run(file.key, missing && !externalReattach ? previous.original_name : v.fileName, now, id)
      } else {
        const title = kind === 'games' ? 'title' : 'name'
        const rights = kind === 'games' ? 'license' : 'distribution_rights'
        db.prepare(`INSERT INTO ${kind} (id, ${title}, console_id, description, ${rights}, original_name, storage_key, size, created_by, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, v[title], v.consoleId, v.description, kind === 'games' ? v.license : v.distributionRights, v.fileName, file.key, file.size, actor, now, now)
      }
      if (kind === 'games' && (!missing || cover !== null)) db.prepare('UPDATE games SET cover_storage_key = ?, cover_type = ?, cover_size = ?, cover_sha256 = ? WHERE id = ?').run(...fields, id)
      if (kind === 'games') {
        const nowMeta = Date.now()
        db.prepare(`INSERT OR IGNORE INTO game_metadata (game_id, metadata_revision, created_at, updated_at) VALUES (?, 1, ?, ?)`).run(id, nowMeta, nowMeta)
        if (!previous) {
          // An upload title is provisional when automatic metadata is enabled.
          // Later explicit edits still lock the field against provider changes.
          if (titleWasProvided) db.prepare(`INSERT INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, 'title', 'manual', ?, ?)`).run(id, scanMetadata ? 0 : 1, nowMeta)
          else db.prepare(`INSERT INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, 'title', 'filename', 0, ?)`).run(id, nowMeta)
          if (v.description) db.prepare(`INSERT INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, 'description', 'manual', 1, ?)`).run(id, nowMeta)
          else db.prepare(`INSERT INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, 'description', 'filename', 0, ?)`).run(id, nowMeta)
          if (coverFile) db.prepare(`INSERT INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, 'cover', 'manual', 1, ?)`).run(id, nowMeta)
        }
        if (previous && coverFile) db.prepare(`INSERT OR REPLACE INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, 'cover', 'manual', 1, ?)`).run(id, nowMeta)
        if (!externalReattach) {
          db.prepare(`UPDATE metadata_jobs SET status = 'cancelled', updated_at = ? WHERE game_id = ? AND status IN ('queued', 'running', 'retry_wait', 'paused')`).run(nowMeta, id)
          const generation = (db.prepare('SELECT COALESCE(MAX(generation), 0) + 1 AS g FROM metadata_jobs WHERE game_id = ?').get(id)?.g) || 1
          db.prepare(`INSERT INTO metadata_jobs (id, game_id, asset_fingerprint, generation, phase, status, attempts, next_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'identifying', ?, 0, ?, ?, ?)`)
            .run(randomUUID(), id, `${file.sha256}:${file.size}`, generation, scanMetadata && !previous ? 'queued' : 'disabled', nowMeta, nowMeta, nowMeta)
        }
      }
      db.prepare('UPDATE catalog_revision SET revision = revision + 1 WHERE id = 1').run()
      onPublished(kind, get(kind, id), { reattached: externalReattach })
      console.log(JSON.stringify({ ts: Date.now(), upload: "published", id, kind, fileName: v.fileName, sha256: file.sha256 }))
      return get(kind, id)
    })
  }
  return {
    get,
    list(kind) { return db.prepare(`SELECT * FROM ${table(kind)} WHERE deleted_at IS NULL ORDER BY created_at DESC, id`).all() },
    publish,
    adopt(kind, actor, value, candidate, options = {}) {
      // Adoption is new-only: never inherit upload restoration or rollback paths.
      if (!options || typeof options !== 'object' || Object.keys(options).some(key => key !== 'scanMetadata') || (options.scanMetadata !== undefined && typeof options.scanMetadata !== 'boolean')) throw invalid()
      return publish(kind, actor, value, candidate, { scanMetadata: options.scanMetadata ?? false }, true)
    },
    async update(kind, actor, id, value, { cover, expectedRevision } = {}) {
      table(kind); authorize(actor)
      const v = metadata(kind, value, true)
      if (cover !== undefined && kind !== 'games') throw invalid()
      let fields
      if (cover !== undefined) {
        if (cover !== null && (!types.has(cover.type) || !storage.ownsStage(cover.stage, 'covers'))) throw invalid()
        // Fetch existing row to get consoleId for cover platform subfolder.
        const existingRow = kind === 'games' ? db.prepare('SELECT console_id FROM games WHERE id = ? AND deleted_at IS NULL').get(id) : null
        fields = coverFields(cover === null ? null : { file: await promote('covers', cover.stage, { coverExtension: cover.type.split('/').pop(), consoleId: existingRow?.console_id, coverGameId: id }), type: cover.type })
      }
      return transaction(db, () => {
        authorize(actor)
        const row = get(kind, id)
        if (!row) throw new CatalogError('CATALOG_NOT_FOUND', 'Entri katalog tidak ditemukan.')
        if (kind === 'games' && expectedRevision !== undefined && db.prepare('SELECT metadata_revision FROM game_metadata WHERE game_id = ?').get(id)?.metadata_revision !== expectedRevision) throw new CatalogHttpError(409, 'METADATA_CONFLICT', 'Metadata berubah. Tutup dan buka ulang form sebelum menyimpan.')
        if (fields && row.cover_storage_key) enqueueCleanup(db, 'covers', row.cover_storage_key)
        const title = kind === 'games' ? 'title' : 'name'
        const rights = kind === 'games' ? 'license' : 'distribution_rights'
        const changedFields = [title, 'description'].filter(field => Object.hasOwn(v, field))
        db.prepare(`UPDATE ${kind} SET ${title} = ?, description = ?, ${rights} = ?, updated_at = ? WHERE id = ?`)
          .run(v[title] ?? row[title], v.description ?? row.description, v[kind === 'games' ? 'license' : 'distributionRights'] ?? row[rights], Date.now(), id)
        if (fields) db.prepare('UPDATE games SET cover_storage_key = ?, cover_type = ?, cover_size = ?, cover_sha256 = ? WHERE id = ?').run(...fields, id)
        if (kind === 'games') {
          const nowMeta = Date.now()
          db.prepare(`INSERT OR IGNORE INTO game_metadata (game_id, metadata_revision, created_at, updated_at) VALUES (?, 1, ?, ?)`).run(id, nowMeta, nowMeta)
          if (changedFields.length || fields) db.prepare(`UPDATE game_metadata SET updated_at = ?, metadata_revision = metadata_revision + 1 WHERE game_id = ?`).run(nowMeta, id)
          for (const field of changedFields) db.prepare(`INSERT OR REPLACE INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, ?, 'manual', 1, ?)`).run(id, field, nowMeta)
          if (fields) db.prepare(`INSERT OR REPLACE INTO game_metadata_field_sources (game_id, field, source, locked, updated_at) VALUES (?, 'cover', 'manual', 1, ?)`).run(id, nowMeta)
        }
        db.prepare('UPDATE catalog_revision SET revision = revision + 1 WHERE id = 1').run()
        return get(kind, id)
      })
    },
    delete(kind, actor, id) {
      return transaction(db, () => {
        table(kind); authorize(actor)
        const row = get(kind, id, { includeDeleted: true })
        if (!row) throw new CatalogError('CATALOG_NOT_FOUND', 'Entri katalog tidak ditemukan.')
        storage.requestDelete(kind, row.storage_key)
        if (row.deleted_at === null) db.prepare(`UPDATE ${kind} SET deleted_at = ?, updated_at = ? WHERE id = ?`).run(Date.now(), Date.now(), id)
        enqueueCleanup(db, kind, row.storage_key)
        if (kind === 'games' && row.cover_storage_key) enqueueCleanup(db, 'covers', row.cover_storage_key)
        if (kind === 'games') db.prepare(`UPDATE metadata_jobs SET status = 'cancelled', updated_at = ? WHERE game_id = ? AND status IN ('queued', 'running', 'retry_wait', 'paused')`).run(Date.now(), id)
        db.prepare('UPDATE catalog_revision SET revision = revision + 1 WHERE id = 1').run()
        return get(kind, id, { includeDeleted: true })
      })
    },
  }
}
