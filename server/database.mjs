import { mkdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { acquireDataLock } from './data-lock.mjs'
import { canonicalPath } from './config.mjs'

const migrations = [
  {
    version: 1,
    name: 'application-metadata',
    sql: `CREATE TABLE app_metadata (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    ) STRICT;`,
  },
  {
    version: 2,
    name: 'local-accounts-and-sessions',
    sql: `CREATE TABLE users (
      id TEXT PRIMARY KEY NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      recovery_code_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX sessions_user ON sessions(user_id);
    CREATE INDEX sessions_expiry ON sessions(expires_at);`,
  },
  {
    version: 3,
    name: 'manual-server-states',
    sql: `CREATE TABLE saves (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL, console_id TEXT NOT NULL, core TEXT NOT NULL,
      slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 3),
      title TEXT NOT NULL, metadata TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK(revision > 0),
      size INTEGER NOT NULL CHECK(size >= 0), checksum TEXT NOT NULL,
      blob_key TEXT, updated_at INTEGER NOT NULL,
      UNIQUE(user_id, game_id, console_id, core, slot)
    ) STRICT;
    CREATE INDEX saves_owner ON saves(user_id);`,
  },
  {
    version: 4,
    name: 'autosave-slot',
    // The dedicated Autosave state shares the saves table under slot 99.
    // SQLite cannot alter a CHECK constraint, so the table is rebuilt.
    sql: `CREATE TABLE saves_v4 (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL, console_id TEXT NOT NULL, core TEXT NOT NULL,
      slot INTEGER NOT NULL CHECK(slot = 99 OR slot BETWEEN 1 AND 3),
      title TEXT NOT NULL, metadata TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK(revision > 0),
      size INTEGER NOT NULL CHECK(size >= 0), checksum TEXT NOT NULL,
      blob_key TEXT, updated_at INTEGER NOT NULL,
      UNIQUE(user_id, game_id, console_id, core, slot)
    ) STRICT;
    INSERT INTO saves_v4 (id, user_id, game_id, console_id, core, slot, title, metadata, revision, size, checksum, blob_key, updated_at)
      SELECT id, user_id, game_id, console_id, core, slot, title, metadata, revision, size, checksum, blob_key, updated_at FROM saves;
    DROP TABLE saves;
    ALTER TABLE saves_v4 RENAME TO saves;
    CREATE INDEX saves_owner ON saves(user_id);`,
  },
  {
    version: 5,
    name: 'automatic-game-saves',
    sql: `CREATE TABLE game_saves (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL, console_id TEXT NOT NULL, core TEXT NOT NULL,
      title TEXT NOT NULL, metadata TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK(revision > 0),
      size INTEGER NOT NULL CHECK(size >= 0), checksum TEXT NOT NULL,
      blob_key TEXT, updated_at INTEGER NOT NULL,
      UNIQUE(user_id, game_id, console_id, core)
    ) STRICT;
    CREATE INDEX game_saves_owner ON game_saves(user_id);`,
  },
  {
    version: 6,
    name: 'explicit-save-decisions-and-backups',
    sql: `CREATE TABLE save_backups (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('state', 'progress')),
      game_id TEXT NOT NULL, console_id TEXT NOT NULL, core TEXT NOT NULL,
      slot INTEGER NOT NULL, title TEXT NOT NULL, metadata TEXT NOT NULL,
      source_revision INTEGER, size INTEGER NOT NULL CHECK(size > 0),
      checksum TEXT NOT NULL, blob_key TEXT NOT NULL,
      reason TEXT NOT NULL, created_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX save_backups_owner ON save_backups(user_id);
    CREATE INDEX save_backups_blob ON save_backups(kind, blob_key);
    CREATE TABLE save_decisions (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      operation_id TEXT NOT NULL, fingerprint TEXT NOT NULL, result TEXT NOT NULL,
      PRIMARY KEY(user_id, operation_id)
    ) STRICT;`,
  },
  {
    version: 7,
    name: 'account-roles',
    sql: `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin'));`,
  },
  {
    version: 8,
    name: 'persistent-game-and-bios-catalogs',
    sql: `CREATE TABLE games (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
      console_id TEXT NOT NULL CHECK(console_id IN ('nes', 'snes', 'gb', 'gba', 'megadrive', 'psx')),
      description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 10000),
      license TEXT NOT NULL DEFAULT '' CHECK(length(license) <= 2000),
      original_name TEXT NOT NULL CHECK(length(original_name) BETWEEN 1 AND 240),
      storage_key TEXT NOT NULL UNIQUE,
      size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 805306368),
      sha256 TEXT NOT NULL CHECK(length(sha256) = 64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
      cover_storage_key TEXT UNIQUE,
      cover_type TEXT,
      cover_size INTEGER,
      cover_sha256 TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER,
      UNIQUE(console_id, sha256),
      CHECK((cover_storage_key IS NULL AND cover_type IS NULL AND cover_size IS NULL AND cover_sha256 IS NULL)
        OR (cover_storage_key IS NOT NULL AND cover_type IS NOT NULL AND cover_size IS NOT NULL AND cover_sha256 IS NOT NULL
          AND cover_type IN ('image/png', 'image/jpeg', 'image/webp') AND cover_size BETWEEN 1 AND 8388608
          AND length(cover_sha256) = 64 AND cover_sha256 NOT GLOB '*[^a-f0-9]*'))
    ) STRICT;
    CREATE INDEX games_active_console ON games(console_id, created_at DESC, id) WHERE deleted_at IS NULL;
    CREATE TABLE bios (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 200),
      console_id TEXT NOT NULL CHECK(console_id IN ('nes', 'snes', 'gb', 'gba', 'megadrive', 'psx')),
      description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 10000),
      distribution_rights TEXT NOT NULL DEFAULT '' CHECK(length(distribution_rights) <= 2000),
      original_name TEXT NOT NULL CHECK(length(original_name) BETWEEN 1 AND 240),
      storage_key TEXT NOT NULL UNIQUE,
      size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 33554432),
      sha256 TEXT NOT NULL CHECK(length(sha256) = 64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER,
      UNIQUE(console_id, sha256)
    ) STRICT;
    CREATE INDEX bios_active_console ON bios(console_id, created_at DESC, id) WHERE deleted_at IS NULL;`,
  },
  {
    version: 9,
    name: 'catalog-upload-reservations-and-cleanup',
    sql: `CREATE TABLE catalog_cleanup (
      folder TEXT NOT NULL CHECK(folder IN ('games', 'bios', 'covers')),
      storage_key TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(folder, storage_key)
    ) STRICT;
    CREATE TABLE catalog_uploads (
      id TEXT PRIMARY KEY NOT NULL,
      reserved_bytes INTEGER NOT NULL CHECK(reserved_bytes > 0),
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE catalog_capacity (
      id INTEGER PRIMARY KEY CHECK(id = 1), generation INTEGER NOT NULL
    ) STRICT;
    INSERT INTO catalog_capacity VALUES (1, 0);`,
  },
  {
    version: 10,
    name: 'screenscraper-metadata-provenance-jobs-cache-revision',
    sql: `CREATE TABLE game_metadata (
      game_id TEXT PRIMARY KEY NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      release_date TEXT CHECK(release_date IS NULL OR length(release_date) BETWEEN 1 AND 32),
      release_precision TEXT CHECK(release_precision IS NULL OR release_precision IN ('year', 'month', 'day')),
      genre TEXT NOT NULL DEFAULT '' CHECK(length(genre) <= 200),
      developer TEXT NOT NULL DEFAULT '' CHECK(length(developer) <= 200),
      publisher TEXT NOT NULL DEFAULT '' CHECK(length(publisher) <= 200),
      players TEXT NOT NULL DEFAULT '' CHECK(length(players) <= 32),
      region_language TEXT NOT NULL DEFAULT '' CHECK(length(region_language) <= 64),
      provider_game_id TEXT CHECK(provider_game_id IS NULL OR length(provider_game_id) BETWEEN 1 AND 64),
      match_method TEXT CHECK(match_method IS NULL OR match_method IN ('hash', 'name', 'game_id', 'manual')),
      fetched_at INTEGER,
      applied_at INTEGER,
      metadata_revision INTEGER NOT NULL DEFAULT 1 CHECK(metadata_revision > 0),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE game_metadata_field_sources (
      game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      field TEXT NOT NULL CHECK(field IN ('title', 'description', 'release_date', 'genre', 'developer', 'publisher', 'players', 'region_language', 'cover')),
      source TEXT NOT NULL CHECK(source IN ('filename', 'manual', 'screenscraper')),
      locked INTEGER NOT NULL CHECK(locked IN (0, 1)),
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(game_id, field)
    ) STRICT;
    CREATE INDEX game_metadata_field_sources_game ON game_metadata_field_sources(game_id);
    CREATE TABLE metadata_jobs (
      id TEXT PRIMARY KEY NOT NULL,
      game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      asset_fingerprint TEXT NOT NULL CHECK(length(asset_fingerprint) BETWEEN 1 AND 256),
      generation INTEGER NOT NULL CHECK(generation > 0),
      phase TEXT NOT NULL CHECK(phase IN ('identifying', 'lookup', 'cover', 'apply')),
      status TEXT NOT NULL CHECK(status IN ('disabled', 'queued', 'running', 'retry_wait', 'paused', 'needs_review', 'succeeded', 'not_found', 'unsupported', 'failed', 'cancelled')),
      attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
      next_at INTEGER NOT NULL,
      lease_token TEXT,
      lease_expires_at INTEGER,
      error_code TEXT CHECK(error_code IS NULL OR length(error_code) BETWEEN 1 AND 64),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(game_id, generation)
    ) STRICT;
    CREATE INDEX metadata_jobs_status_next ON metadata_jobs(status, next_at);
    CREATE INDEX metadata_jobs_game ON metadata_jobs(game_id, generation);
    CREATE TABLE provider_cache (
      cache_key TEXT PRIMARY KEY NOT NULL,
      system_id TEXT NOT NULL CHECK(length(system_id) BETWEEN 1 AND 32),
      fingerprint TEXT NOT NULL CHECK(length(fingerprint) BETWEEN 1 AND 256),
      preference_key TEXT NOT NULL CHECK(length(preference_key) BETWEEN 1 AND 128),
      normalization_version INTEGER NOT NULL CHECK(normalization_version > 0),
      payload TEXT NOT NULL CHECK(length(payload) BETWEEN 1 AND 2097152),
      expires_at INTEGER NOT NULL,
      negative INTEGER NOT NULL CHECK(negative IN (0, 1)),
      size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 2097152),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX provider_cache_expires ON provider_cache(expires_at);
    CREATE TABLE catalog_revision (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      revision INTEGER NOT NULL CHECK(revision > 0)
    ) STRICT;
    INSERT INTO catalog_revision VALUES (1, 1);`,
  },
  {
    version: 11,
    name: 'metadata-job-candidates',
    sql: `ALTER TABLE metadata_jobs ADD COLUMN candidate_json TEXT CHECK(candidate_json IS NULL OR length(candidate_json) BETWEEN 1 AND 2097152);
    ALTER TABLE metadata_jobs ADD COLUMN candidate_at INTEGER;`,
  },
  {
    version: 12,
    name: 'conservative-upload-title-provenance',
    // M3 labelled explicit admin-upload titles as filename. No UI/server
    // filename fallback existed before M5: lock these historical titles.
    sql: `UPDATE game_metadata_field_sources SET source = 'manual', locked = 1 WHERE field = 'title' AND source = 'filename';`,
  },
  {
    version: 13,
    name: 'metadata-review-requests-and-shared-provider-gate',
    sql: `ALTER TABLE metadata_jobs ADD COLUMN request_method TEXT NOT NULL DEFAULT 'hash' CHECK(request_method IN ('hash', 'name', 'apply'));
    ALTER TABLE metadata_jobs ADD COLUMN request_json TEXT CHECK(request_json IS NULL OR length(request_json) <= 4096);
    CREATE TABLE metadata_provider_state (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      lease_token TEXT,
      lease_expires_at INTEGER,
      next_at INTEGER NOT NULL DEFAULT 0,
      paused_reason TEXT
    ) STRICT;
    INSERT INTO metadata_provider_state(id) VALUES (1);`,
  },
  {
    version: 14,
    name: 'platform-original-filename-storage',
    // Ownership tokens remain immutable even when a physical filename is reused.
    // Operational mapping is normalized away in metadata-only backup snapshots.
    sql: `CREATE TABLE catalog_asset_files (
      storage_key TEXT PRIMARY KEY,
      folder TEXT NOT NULL CHECK(folder IN ('games', 'bios')),
      platform TEXT NOT NULL CHECK(platform IN ('nes', 'snes', 'gb', 'gbc', 'gba', 'genesis', 'psx')),
      file_name TEXT NOT NULL,
      name_identity TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('reserved', 'ready', 'deleting')),
      UNIQUE(folder, platform, name_identity)
    ) STRICT;`,
  },
  {
    version: 15,
    name: 'chd-serial-match-provenance',
    // SQLite cannot alter a CHECK constraint; rebuild the small metadata table.
    // No indexes reference game_metadata, so only columns and rows are copied.
    sql: `CREATE TABLE game_metadata_v15 (
      game_id TEXT PRIMARY KEY NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      release_date TEXT CHECK(release_date IS NULL OR length(release_date) BETWEEN 1 AND 32),
      release_precision TEXT CHECK(release_precision IS NULL OR release_precision IN ('year', 'month', 'day')),
      genre TEXT NOT NULL DEFAULT '' CHECK(length(genre) <= 200),
      developer TEXT NOT NULL DEFAULT '' CHECK(length(developer) <= 200),
      publisher TEXT NOT NULL DEFAULT '' CHECK(length(publisher) <= 200),
      players TEXT NOT NULL DEFAULT '' CHECK(length(players) <= 32),
      region_language TEXT NOT NULL DEFAULT '' CHECK(length(region_language) <= 64),
      provider_game_id TEXT CHECK(provider_game_id IS NULL OR length(provider_game_id) BETWEEN 1 AND 64),
      match_method TEXT CHECK(match_method IS NULL OR match_method IN ('hash', 'name', 'game_id', 'manual', 'serial')),
      fetched_at INTEGER,
      applied_at INTEGER,
      metadata_revision INTEGER NOT NULL DEFAULT 1 CHECK(metadata_revision > 0),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    ) STRICT;
    INSERT INTO game_metadata_v15 (game_id, release_date, release_precision, genre, developer, publisher, players,
      region_language, provider_game_id, match_method, fetched_at, applied_at, metadata_revision, created_at, updated_at)
      SELECT game_id, release_date, release_precision, genre, developer, publisher, players,
        region_language, provider_game_id, match_method, fetched_at, applied_at, metadata_revision, created_at, updated_at
      FROM game_metadata;
    DROP TABLE game_metadata;
    ALTER TABLE game_metadata_v15 RENAME TO game_metadata;`,
  },
  {
    version: 16,
    name: 'catalog-folder-scans',
    sql: `CREATE TABLE catalog_scans (
      id TEXT PRIMARY KEY, actor TEXT NOT NULL, scope TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('queued','running','completed','cancelled','failed','interrupted')),
      token TEXT NOT NULL, lease_until INTEGER NOT NULL, cancel INTEGER NOT NULL DEFAULT 0,
      discovered INTEGER NOT NULL DEFAULT 0, processed INTEGER NOT NULL DEFAULT 0,
      added INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0, problems INTEGER NOT NULL DEFAULT 0,
      metadata_queued INTEGER NOT NULL DEFAULT 0, truncated INTEGER NOT NULL DEFAULT 0,
      physical_bytes INTEGER, usage_warning TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL, finished_at INTEGER, message TEXT NOT NULL DEFAULT ''
    ) STRICT;
    CREATE UNIQUE INDEX catalog_scan_active ON catalog_scans((1)) WHERE status IN ('queued','running');
    CREATE INDEX catalog_scan_created ON catalog_scans(created_at DESC);
    CREATE TABLE catalog_scan_results (
      job_id TEXT NOT NULL REFERENCES catalog_scans(id) ON DELETE CASCADE,
      ordinal INTEGER NOT NULL, path TEXT NOT NULL, status TEXT NOT NULL, message TEXT NOT NULL, existing_id TEXT,
      PRIMARY KEY(job_id, ordinal)
    ) STRICT;`,
  },
  {
    version: 17,
    name: 'read-only-external-catalog',
    // Separate ownership domain: external files are never cleanup candidates.
    sql: `CREATE TABLE catalog_external_files (
      storage_key TEXT PRIMARY KEY,
      folder TEXT NOT NULL CHECK(folder IN ('games', 'bios')),
      source_root TEXT NOT NULL,
      platform TEXT NOT NULL CHECK(platform IN ('nes', 'snes', 'gb', 'gbc', 'gba', 'genesis', 'psx')),
      file_name TEXT NOT NULL, name_identity TEXT NOT NULL,
      size INTEGER NOT NULL CHECK(size > 0), sha256 TEXT NOT NULL,
      mtime_ms REAL NOT NULL, ctime_ms REAL NOT NULL,
      UNIQUE(folder, source_root, platform, name_identity)
    ) STRICT;`,
  },
  {
    version: 18,
    name: 'shared-writable-catalog',
    // Retired tokens cannot resolve to a newer file at a reused shared path.
    // Only explicit user deletion or owned upload compensation permits unlink.
    sql: `CREATE TABLE catalog_external_files_v18 (
      storage_key TEXT PRIMARY KEY,
      folder TEXT NOT NULL CHECK(folder IN ('games', 'bios')),
      source_root TEXT NOT NULL,
      platform TEXT NOT NULL CHECK(platform IN ('nes', 'snes', 'gb', 'gbc', 'gba', 'genesis', 'psx')),
      file_name TEXT NOT NULL, name_identity TEXT NOT NULL,
      size INTEGER NOT NULL CHECK(size >= 0), sha256 TEXT NOT NULL,
      mtime_ms REAL NOT NULL, ctime_ms REAL NOT NULL,
      state TEXT NOT NULL DEFAULT 'ready' CHECK(state IN ('reserved', 'ready', 'deleting', 'retired')),
      delete_intent TEXT NOT NULL DEFAULT 'none' CHECK(delete_intent IN ('none', 'user', 'upload'))
    ) STRICT;
    INSERT INTO catalog_external_files_v18 (storage_key, folder, source_root, platform, file_name, name_identity, size, sha256, mtime_ms, ctime_ms)
      SELECT storage_key, folder, source_root, platform, file_name, name_identity, size, sha256, mtime_ms, ctime_ms FROM catalog_external_files;
    DROP TABLE catalog_external_files;
    ALTER TABLE catalog_external_files_v18 RENAME TO catalog_external_files;
    CREATE UNIQUE INDEX catalog_external_path ON catalog_external_files(folder, source_root, platform, name_identity) WHERE state != 'retired';`,
  },
  {
    version: 19,
    name: 'metadata-service-controls',
    sql: `ALTER TABLE metadata_jobs ADD COLUMN cancel_requested INTEGER NOT NULL DEFAULT 0;
      UPDATE metadata_provider_state SET paused_reason = NULL WHERE paused_reason = 'disabled';`,
  },
  {
    version: 20,
    name: 'catalog-file-availability',
    // Absence means available. Keep availability separate from admin tombstones
    // and bind every observation to the immutable publication key.
    sql: `CREATE TABLE catalog_file_status (
      folder TEXT NOT NULL CHECK(folder IN ('games', 'bios')),
      entry_id TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('missing', 'damaged', 'unsafe')),
      PRIMARY KEY(folder, entry_id)
    ) STRICT;`,
  },
  {
    version: 21,
    name: 'save-and-exit-state-slot',
    // Slot 100 is written only by the Save & exit flow. SQLite cannot alter a
    // CHECK constraint, so rebuild the table and keep rows, revisions, indexes
    // and tombstones exactly as they were.
    sql: `CREATE TABLE saves_v21 (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL, console_id TEXT NOT NULL, core TEXT NOT NULL,
      slot INTEGER NOT NULL CHECK(slot = 99 OR slot = 100 OR slot BETWEEN 1 AND 3),
      title TEXT NOT NULL, metadata TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK(revision > 0),
      size INTEGER NOT NULL CHECK(size >= 0), checksum TEXT NOT NULL,
      blob_key TEXT, updated_at INTEGER NOT NULL,
      UNIQUE(user_id, game_id, console_id, core, slot)
    ) STRICT;
    INSERT INTO saves_v21 (id, user_id, game_id, console_id, core, slot, title, metadata, revision, size, checksum, blob_key, updated_at)
      SELECT id, user_id, game_id, console_id, core, slot, title, metadata, revision, size, checksum, blob_key, updated_at FROM saves;
    DROP TABLE saves;
    ALTER TABLE saves_v21 RENAME TO saves;
    CREATE INDEX saves_owner ON saves(user_id);`,
  },
  {
    version: 22,
    name: 'account-favorites-and-history',
    sql: `CREATE TABLE IF NOT EXISTS user_favorites (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL CHECK(length(game_id) BETWEEN 1 AND 160),
      title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
      console_id TEXT NOT NULL CHECK(length(console_id) BETWEEN 1 AND 40),
      source TEXT NOT NULL CHECK(source = 'server'),
      data TEXT NOT NULL CHECK(length(data) BETWEEN 1 AND 65536),
      created_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, game_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS user_favorites_owner ON user_favorites(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS user_history (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL CHECK(length(game_id) BETWEEN 1 AND 160),
      title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
      console_id TEXT NOT NULL CHECK(length(console_id) BETWEEN 1 AND 40),
      source TEXT NOT NULL CHECK(source = 'server'),
      data TEXT NOT NULL CHECK(length(data) BETWEEN 1 AND 65536),
      last_played INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, game_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS user_history_owner ON user_history(user_id, last_played DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS user_history_game ON user_history(user_id, game_id);`,
  },
  {
    version: 23,
    name: 'hash-based-catalog-identity',
    // D1-D6: id = sha256 (global PK), drop sha256 column, rebuild metadata FKs, clean orphans.
    // NOTE: PRAGMA foreign_keys cannot change inside a transaction; migrations run in a transaction.
    run(db) {
      db.exec(`CREATE TABLE games_v23 (
        id TEXT PRIMARY KEY NOT NULL CHECK(length(id) = 64 AND id NOT GLOB '*[^a-f0-9]*'),
        title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
        console_id TEXT NOT NULL CHECK(console_id IN ('nes', 'snes', 'gb', 'gba', 'megadrive', 'psx')),
        description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 10000),
        license TEXT NOT NULL DEFAULT '' CHECK(length(license) <= 2000),
        original_name TEXT NOT NULL CHECK(length(original_name) BETWEEN 1 AND 240),
        storage_key TEXT NOT NULL UNIQUE,
        size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 805306368),
        cover_storage_key TEXT UNIQUE,
        cover_type TEXT,
        cover_size INTEGER,
        cover_sha256 TEXT,
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        CHECK((cover_storage_key IS NULL AND cover_type IS NULL AND cover_size IS NULL AND cover_sha256 IS NULL)
          OR (cover_storage_key IS NOT NULL AND cover_type IS NOT NULL AND cover_size IS NOT NULL AND cover_sha256 IS NOT NULL
            AND cover_type IN ('image/png', 'image/jpeg', 'image/webp') AND cover_size BETWEEN 1 AND 8388608
            AND length(cover_sha256) = 64 AND cover_sha256 NOT GLOB '*[^a-f0-9]*'))
      ) STRICT;`);
      db.exec(`CREATE TABLE bios_v23 (
        id TEXT PRIMARY KEY NOT NULL CHECK(length(id) = 64 AND id NOT GLOB '*[^a-f0-9]*'),
        name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 200),
        console_id TEXT NOT NULL CHECK(console_id IN ('nes', 'snes', 'gb', 'gba', 'megadrive', 'psx')),
        description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 10000),
        distribution_rights TEXT NOT NULL DEFAULT '' CHECK(length(distribution_rights) <= 2000),
        original_name TEXT NOT NULL CHECK(length(original_name) BETWEEN 1 AND 240),
        storage_key TEXT NOT NULL UNIQUE,
        size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 33554432),
        created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      ) STRICT;`);
      db.exec(`INSERT INTO games_v23 (id, title, console_id, description, license, original_name, storage_key, size, cover_storage_key, cover_type, cover_size, cover_sha256, created_by, created_at, updated_at, deleted_at)
        SELECT lower(sha256), title, console_id, description, license, original_name, storage_key, size, cover_storage_key, cover_type, cover_size, cover_sha256, created_by, created_at, updated_at, deleted_at FROM games;`);
      db.exec(`INSERT INTO bios_v23 (id, name, console_id, description, distribution_rights, original_name, storage_key, size, created_by, created_at, updated_at, deleted_at)
        SELECT lower(sha256), name, console_id, description, distribution_rights, original_name, storage_key, size, created_by, created_at, updated_at, deleted_at FROM bios;`);
      db.exec(`UPDATE saves SET game_id = COALESCE((SELECT lower(sha256) FROM games WHERE games.id = saves.game_id), (SELECT lower(sha256) FROM bios WHERE bios.id = saves.game_id), game_id);`);
      db.exec(`UPDATE game_metadata SET game_id = (SELECT lower(sha256) FROM games WHERE games.id = game_metadata.game_id) WHERE game_id IN (SELECT id FROM games);`);
      db.exec(`UPDATE game_metadata_field_sources SET game_id = (SELECT lower(sha256) FROM games WHERE games.id = game_metadata_field_sources.game_id) WHERE game_id IN (SELECT id FROM games);`);
      db.exec(`UPDATE metadata_jobs SET game_id = (SELECT lower(sha256) FROM games WHERE games.id = metadata_jobs.game_id) WHERE game_id IN (SELECT id FROM games);`);
      db.exec(`UPDATE user_history SET game_id = (SELECT lower(sha256) FROM games WHERE games.id = user_history.game_id) WHERE game_id IN (SELECT id FROM games);`);
      db.exec(`UPDATE user_favorites SET game_id = (SELECT lower(sha256) FROM games WHERE games.id = user_favorites.game_id) WHERE game_id IN (SELECT id FROM games);`);
      // Backup metadata rows into no-FK tables before dropping games (CASCADE would wipe them; PRAGMA FK is no-op in tx).
      db.exec(`CREATE TABLE _v23_gm AS SELECT * FROM game_metadata;`);
      db.exec(`CREATE TABLE _v23_gmfs AS SELECT * FROM game_metadata_field_sources;`);
      db.exec(`CREATE TABLE _v23_mj AS SELECT * FROM metadata_jobs;`);
      db.exec(`DROP TABLE game_metadata_field_sources;`);
      db.exec(`DROP TABLE metadata_jobs;`);
      db.exec(`DROP TABLE game_metadata;`);
      db.exec(`DROP TABLE games;`);
      db.exec(`DROP TABLE bios;`);
      db.exec(`ALTER TABLE games_v23 RENAME TO games;`);
      db.exec(`ALTER TABLE bios_v23 RENAME TO bios;`);
      db.exec(`CREATE INDEX games_active_console ON games(console_id, created_at DESC, id) WHERE deleted_at IS NULL;`);
      db.exec(`CREATE INDEX bios_active_console ON bios(console_id, created_at DESC, id) WHERE deleted_at IS NULL;`);
      db.exec(`CREATE TABLE game_metadata (
        game_id TEXT PRIMARY KEY NOT NULL REFERENCES games(id) ON DELETE CASCADE,
        release_date TEXT CHECK(release_date IS NULL OR length(release_date) BETWEEN 1 AND 32),
        release_precision TEXT CHECK(release_precision IS NULL OR release_precision IN ('year', 'month', 'day')),
        genre TEXT NOT NULL DEFAULT '' CHECK(length(genre) <= 200),
        developer TEXT NOT NULL DEFAULT '' CHECK(length(developer) <= 200),
        publisher TEXT NOT NULL DEFAULT '' CHECK(length(publisher) <= 200),
        players TEXT NOT NULL DEFAULT '' CHECK(length(players) <= 32),
        region_language TEXT NOT NULL DEFAULT '' CHECK(length(region_language) <= 64),
        provider_game_id TEXT CHECK(provider_game_id IS NULL OR length(provider_game_id) BETWEEN 1 AND 64),
        match_method TEXT CHECK(match_method IS NULL OR match_method IN ('hash', 'name', 'game_id', 'manual', 'serial')),
        fetched_at INTEGER,
        applied_at INTEGER,
        metadata_revision INTEGER NOT NULL DEFAULT 1 CHECK(metadata_revision > 0),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      ) STRICT;`);
      db.exec(`INSERT INTO game_metadata SELECT game_id, release_date, release_precision, genre, developer, publisher, players, region_language, provider_game_id, match_method, fetched_at, applied_at, metadata_revision, created_at, updated_at FROM _v23_gm WHERE game_id IN (SELECT id FROM games);`);
      db.exec(`DROP TABLE _v23_gm;`);
      db.exec(`CREATE TABLE game_metadata_field_sources (
        game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
        field TEXT NOT NULL CHECK(field IN ('title', 'description', 'release_date', 'genre', 'developer', 'publisher', 'players', 'region_language', 'cover')),
        source TEXT NOT NULL CHECK(source IN ('filename', 'manual', 'screenscraper')),
        locked INTEGER NOT NULL CHECK(locked IN (0, 1)),
        updated_at INTEGER NOT NULL,
        PRIMARY KEY(game_id, field)
      ) STRICT;`);
      db.exec(`INSERT INTO game_metadata_field_sources SELECT game_id, field, source, locked, updated_at FROM _v23_gmfs WHERE game_id IN (SELECT id FROM games);`);
      db.exec(`DROP TABLE _v23_gmfs;`);
      db.exec(`CREATE INDEX game_metadata_field_sources_game ON game_metadata_field_sources(game_id);`);
      db.exec(`CREATE TABLE metadata_jobs (
        id TEXT PRIMARY KEY NOT NULL,
        game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
        asset_fingerprint TEXT NOT NULL CHECK(length(asset_fingerprint) BETWEEN 1 AND 256),
        generation INTEGER NOT NULL CHECK(generation > 0),
        phase TEXT NOT NULL CHECK(phase IN ('identifying', 'lookup', 'cover', 'apply')),
        status TEXT NOT NULL CHECK(status IN ('disabled', 'queued', 'running', 'retry_wait', 'paused', 'needs_review', 'succeeded', 'not_found', 'unsupported', 'failed', 'cancelled')),
        attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
        next_at INTEGER NOT NULL,
        lease_token TEXT,
        lease_expires_at INTEGER,
        error_code TEXT CHECK(error_code IS NULL OR length(error_code) BETWEEN 1 AND 64),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        candidate_json TEXT CHECK(candidate_json IS NULL OR length(candidate_json) BETWEEN 1 AND 2097152),
        candidate_at INTEGER,
        request_method TEXT NOT NULL DEFAULT 'hash' CHECK(request_method IN ('hash', 'name', 'apply')),
        request_json TEXT CHECK(request_json IS NULL OR length(request_json) <= 4096),
        cancel_requested INTEGER NOT NULL DEFAULT 0,
        UNIQUE(game_id, generation)
      ) STRICT;`);
      db.exec(`INSERT INTO metadata_jobs SELECT id, game_id, asset_fingerprint, generation, phase, status, attempts, next_at, lease_token, lease_expires_at, error_code, created_at, updated_at, candidate_json, candidate_at, request_method, request_json, cancel_requested FROM _v23_mj WHERE game_id IN (SELECT id FROM games);`);
      db.exec(`DROP TABLE _v23_mj;`);
      db.exec(`CREATE INDEX metadata_jobs_status_next ON metadata_jobs(status, next_at);`);
      db.exec(`CREATE INDEX metadata_jobs_game ON metadata_jobs(game_id, generation);`);
      db.exec(`DELETE FROM saves WHERE game_id NOT IN (SELECT id FROM games UNION SELECT id FROM bios) AND (length(game_id) = 64 OR length(game_id) = 36);`);
      db.exec(`DELETE FROM user_history WHERE game_id NOT IN (SELECT id FROM games) AND (length(game_id) = 64 OR length(game_id) = 36);`);
      db.exec(`DELETE FROM user_favorites WHERE game_id NOT IN (SELECT id FROM games) AND (length(game_id) = 64 OR length(game_id) = 36);`);
    },
  },
  {
    version: 24,
    name: 'repair-metadata-jobs-columns-after-v23',
    run(db) {
      const columns = new Set(db.prepare("SELECT name FROM pragma_table_info('metadata_jobs')").all().map(r => r.name))
      const add = (name, sql) => { if (!columns.has(name)) db.exec(`ALTER TABLE metadata_jobs ADD COLUMN ${sql}`) }
      add('candidate_json', 'candidate_json TEXT CHECK(candidate_json IS NULL OR length(candidate_json) BETWEEN 1 AND 2097152)')
      add('candidate_at', 'candidate_at INTEGER')
      add('request_method', "request_method TEXT NOT NULL DEFAULT 'hash' CHECK(request_method IN ('hash', 'name', 'apply'))")
      add('request_json', 'request_json TEXT CHECK(request_json IS NULL OR length(request_json) <= 4096)')
      add('cancel_requested', 'cancel_requested INTEGER NOT NULL DEFAULT 0')
    },
  },
]

export const schemaVersion = migrations.at(-1).version

export async function openDatabase(dataDir) {
  dataDir = await canonicalPath(resolve(dataDir))
  await mkdir(dirname(dataDir), { recursive: true, mode: 0o700 })
  const release = await acquireDataLock(dataDir)
  let db
  try {
    await mkdir(dataDir, { recursive: true, mode: 0o700 })
    db = new DatabaseSync(join(dataDir, 'maindulu.sqlite'))
  } catch (error) { release(); throw error }
  const close = db.close.bind(db)
  db.close = () => { close(); release() }
  db[Symbol.dispose] = () => { if (db.isOpen) db.close() }
  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;')
    db.exec('BEGIN IMMEDIATE')
    try {
      const version = db.prepare('PRAGMA user_version').get().user_version
      if (version > migrations.at(-1).version) throw new Error('Versi database lebih baru daripada aplikasi. Gunakan versi aplikasi yang sesuai; jangan hapus database.')
      db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      ) STRICT;`)
      for (const migration of migrations.filter(m => m.version > version)) {
        try {
          if (migration.run) migration.run(db)
          else db.exec(migration.sql)

        } catch (e) { e.message = `migration ${migration.version} ${migration.name}: ${e.message}`; throw e }
        db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(migration.version, migration.name, new Date().toISOString())
        db.exec(`PRAGMA user_version = ${migration.version}`)
      }
      const put = db.prepare('INSERT OR IGNORE INTO app_metadata (key, value) VALUES (?, ?)')
      put.run('installation_id', randomUUID())
      put.run('created_at', new Date().toISOString())
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
