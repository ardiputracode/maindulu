import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { acquireDataLock } from '../data-lock.mjs'
import { schemaVersion } from '../database.mjs'
import { catalogFolders, createCatalogStorage, openRegular, stagingKeyPattern, storageKeyPattern, coverKeyPattern } from './storage.mjs'

// Never called as a startup sweep: shared server leases also permit other
// processes whose in-flight uploads have no database reference yet.
export async function recoverCatalogStorage(config, { remove = false } = {}) {
  const release = await acquireDataLock(config.dataDir, true)
  let db
  try {
    const database = await openRegular(join(config.dataDir, 'maindulu.sqlite'))
    await database.close()
    db = new DatabaseSync(join(config.dataDir, 'maindulu.sqlite'), { readOnly: !remove })
    db.exec(`PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON; ${remove ? '' : 'PRAGMA query_only = ON;'}`)
    if (db.prepare('PRAGMA user_version').get().user_version !== schemaVersion) throw new Error('Versi skema recovery tidak cocok; buka dengan aplikasi yang sesuai terlebih dahulu.')
    if (db.prepare('PRAGMA integrity_check').all().some(row => row.integrity_check !== 'ok') || db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Integritas SQLite recovery gagal; jangan hapus berkas.')
    const storage = await createCatalogStorage(config, db)
    const references = new Map()
    const rows = db.prepare(`SELECT 'games' AS folder, storage_key AS key, size, id AS sha256 FROM games WHERE deleted_at IS NULL
      UNION ALL SELECT 'bios', storage_key, size, id AS sha256 FROM bios WHERE deleted_at IS NULL
      UNION ALL SELECT 'covers', cover_storage_key, cover_size, cover_sha256 FROM games WHERE deleted_at IS NULL AND cover_storage_key IS NOT NULL`).all()
    for (const row of rows) {
      const keyValid = row.folder === 'covers' ? coverKeyPattern.test(row.key) || storageKeyPattern.test(row.key) : storageKeyPattern.test(row.key)
      if (!keyValid || !Number.isSafeInteger(row.size) || row.size < 1 || !/^[a-f0-9]{64}$/.test(row.sha256)) throw new Error('Referensi katalog recovery tidak valid; jangan hapus berkas.')
      const path = row.folder + '/' + row.key
      const previous = references.get(path)
      if (previous && (previous.size !== row.size || previous.sha256 !== row.sha256)) throw new Error('Referensi katalog recovery tidak konsisten; jangan hapus berkas.')
      references.set(path, row)
    }
    if (remove) db.exec("UPDATE catalog_asset_files SET state = 'ready' WHERE state = 'deleting'") // Exclusive data lock proves no live unlink owns the claim.
    if (remove) db.exec("UPDATE catalog_external_files SET state = CASE delete_intent WHEN 'upload' THEN 'reserved' ELSE 'ready' END WHERE state = 'deleting'")
    const result = { active: references.size, damaged: [], unknown: [], unsafe: [], candidates: [], removed: [], failed: [] }
    for (const row of references.values()) {
      try { await storage.verify(row.folder, row) }
      catch (error) { result.damaged.push({ folder: row.folder, key: row.key, message: error.message }) }
    }
    // Inspect all managed folders before removing anything. Unknown and unsafe
    // entries are never followed, recursively traversed, or unlinked.
    for (const folder of catalogFolders) {
      for (const key of await storage.entries(folder)) {
        const matches = folder === 'uploads' ? stagingKeyPattern.test(key) : folder === 'covers' ? coverKeyPattern.test(key) || storageKeyPattern.test(key) : storageKeyPattern.test(key)
        if (!matches) { result.unknown.push({ folder, key }); continue }
        if (references.has(folder + '/' + key)) continue
        try {
          let file
          try { file = await openRegular(await storage.pathFor(folder, key)) }
          catch (error) { if (error.code !== 'ENOENT' || (!db.prepare('SELECT 1 FROM catalog_asset_files WHERE folder = ? AND storage_key = ?').get(folder, key) && !storage.isExternal(folder, key))) throw error }
          finally { await file?.close() }
          result.candidates.push({ folder, key })
        } catch (error) { result.unsafe.push({ folder, key, message: error.message }) }
      }
    }
    if (remove) for (const entry of result.candidates) {
      try { await storage.remove(entry.folder, entry.key); result.removed.push(entry) }
      catch (error) { result.failed.push({ ...entry, message: error.message }) }
    }
    if (remove) {
      // Exclusive maintenance proves no live uploads exist. Reservations may be
      // discarded; keep cleanup jobs for files whose removal still failed.
      const remaining = new Map()
      for (const folder of ['games', 'bios', 'covers']) remaining.set(folder, new Set(await storage.entries(folder)))
      db.exec('BEGIN IMMEDIATE')
      try {
        db.exec('DELETE FROM catalog_uploads; UPDATE catalog_capacity SET generation = generation + 1 WHERE id = 1;')
        for (const folder of ['games', 'bios', 'covers']) {
          for (const job of db.prepare('SELECT storage_key FROM catalog_cleanup WHERE folder = ?').all(folder)) {
            const external = db.prepare('SELECT state, delete_intent FROM catalog_external_files WHERE folder = ? AND storage_key = ?').get(folder, job.storage_key)
            if (external && external.state !== 'retired' && external.delete_intent !== 'none' && !references.has(folder + '/' + job.storage_key)) continue
            if (!remaining.get(folder).has(job.storage_key) || references.has(folder + '/' + job.storage_key)) db.prepare('DELETE FROM catalog_cleanup WHERE folder = ? AND storage_key = ?').run(folder, job.storage_key)
          }
        }
        db.exec('COMMIT')
      } catch (error) { db.exec('ROLLBACK'); throw error }
    }
    return result
  } finally {
    try { db?.close() } finally { release() }
  }
}
