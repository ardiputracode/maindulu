# Hasil Test Metode Maindulu

Tanggal eksekusi: 2026-11-22 (lokal, Windows).  
Sumber daftar test: `doc/metode-test.md`.  
Catatan: sesuai permintaan, tidak dilakukan investigasi kegagalan. Hasil ini adalah catatan eksekusi, bukan analisis akar masalah.

## Persiapan

| Langkah | Perintah | Hasil | Catatan |
| --- | --- | --- | --- |
| Build | `npm run build` | **LULUS** (exit 0) | `build:player` + `tsc -b` + `vite build` selesai. Peringatan Vite: chunk JS > 500 kB setelah minifikasi. |

## Hasil Eksekusi

| Metode | Perintah | Status | Exit code | Ringkasan | Log |
| --- | --- | --- | --- | --- | --- |
| Unit/integration Node | `npm test` | **GAGAL** | 1 | 167 failed, 493 passed, 0 cancelled, 0 skipped, 660 total (~23.0s). Selesai tanpa hang setelah perbaikan SQL INSERT di `server/catalog/repository.mjs`. | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-node-rerun.log` |
| E2E browser default | `npm run test:e2e` | **GAGAL** | 1 | 32 failed, 138 skipped, 37 passed (2.1m). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e.log` |
| E2E production build | `npm run test:e2e:production` | **GAGAL** | 1 | 32 failed, 138 skipped, 37 passed (1.8m). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-production.log` |
| E2E backend Node | `npm run test:e2e:backend` | **GAGAL** | 1 | 110 failed, 22 did not run, 70 passed (19.1m). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-backend.log` |
| E2E gate | `npm run test:e2e:gate` | **LULUS** | 0 | 8 passed (11.7s). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-gate.log` |
| E2E asset-cache spike (opt-in) | `npm run test:e2e:asset-cache:spike` | **LULUS** | 0 | 3 passed (39.1s). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-spike.log` |
| E2E asset-cache large (opt-in) | `npm run test:e2e:asset-cache:large` | **GAGAL** | 1 | 3 failed (3 test gagal total). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-large.log` |

## Detail Ringkas

### `npm test` (rerun, selesai)

- **Perintah:** `npm test` (`node --test tests/*.test.mjs`)
- **Status:** selesai, tidak hang; exit code 1.
- **Ringkasan:** 660 tests, 493 passed, 167 failed, 0 cancelled, 0 skipped, 0 todo (~23.0s).
- **Log lengkap:** `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-node-rerun.log`
- **Catatan perbaikan hang:** penyebab hang adalah `server/catalog/repository.mjs` INSERT `games`/`bios` memiliki 11 kolom tetapi hanya 10 placeholder `VALUES`, memicu `ERR_SQLITE_ERROR: 10 values for 11 columns` saat scan/adopt. Test `catalog-scans` menunggu sinyal adopsi ke-2 yang tidak pernah datang karena scan gagal lebih awal. Perbaikan: menambah 1 placeholder.

#### Kegagalan `npm test` (167)

### tests\server-assets.test.mjs (51 gagal)
- M5 fragmented network packets produce one independent Blob per bounded storage chunk
- M5 rom maximum 805306368 bytes accepts exact HEAD; rejects mismatched GET without allocating full file
- M5 bios maximum 33554432 bytes accepts exact HEAD; rejects mismatched GET without allocating full file
- miss verifies one GET and reports stored only after commit settles; next launch is fresh
- M5 stored downloads hand off the verified committed snapshot, not old network Blob handles
- M5 committed snapshot deleted before handoff warns without a second download
- M5 committed snapshot aborted before handoff warns without a second download
- BIOS descriptor retains size, raw filename and independent namespace
- descriptor rejects static/local/external inputs before metadata or network
- latest metadata changes require reopening; label-only edits preserve descriptor identity
- HEAD 404 never bypasses origin via a cache hit
- HEAD 410 never bypasses origin via a cache hit
- HEAD 503 never bypasses origin via a cache hit
- HEAD 206 never bypasses origin via a cache hit
- HEAD 304 never bypasses origin via a cache hit
- latest catalog HTTP 404 preserves source failure and invalidates only deletion
- latest catalog HTTP 410 preserves source failure and invalidates only deletion
- latest catalog HTTP 503 preserves source failure and invalidates only deletion
- HEAD rejects HTML, missing/weak/wrong validators and malformed lengths
- GET rejects HTML, missing/weak/wrong validators and malformed lengths
- GET 206 is not a full verified file
- GET 304 is not a full verified file
- GET 302 is not a full verified file
- GET 404 is not a full verified file
- GET 410 is not a full verified file
- GET 503 is not a full verified file
- HEAD rejects followed redirects and response URL changes
- GET rejects followed redirects and response URL changes
- truncated, oversized, empty, same-size changed and interrupted bodies never commit
- no stream API is an explicit failure, not an unbounded whole-body fallback
- network chunks reassemble into bounded 4 MiB storage chunks with matching incremental digest
- corrupt cache recovers once; a subsequent server failure never loops
- quota during stream stops further writes but finishes the same download
- commit failure is not reported stored; cache abort without caller cancellation is nonfatal
- storage unavailable falls back, never bypassing HEAD
- storage blocked falls back, never bypassing HEAD
- storage incompatible-version falls back, never bypassing HEAD
- storage budget falls back, never bypassing HEAD
- storage disabled falls back, never bypassing HEAD
- storage busy falls back, never bypassing HEAD
- storage fenced falls back, never bypassing HEAD
- open failure and cache toggle off still require origin and verify the full download
- connection and stream idle timeouts abort requests without a total file-duration timer
- one subscriber cancellation does not abort another; last cancellation permits a fresh flight
- last subscriber abort and immediate retry do not inherit a dead owner signal
- abort during append fences late completion and cleans the writer; observer errors are isolated
- close aborts active transfer, pre-aborted subscribers never start metadata
- metadata that ignores AbortSignal cannot keep a closed resolver alive
- cancellation fences a delayed database open and closes the late connection
- source deletion remains fatal if cache invalidation fails, including disabled cache
- missing or unsafe origin and invalid timer values fail explicitly

### tests\screenscraper-m6.test.mjs (23 gagal)
- M6 cache keys isolate systems, filenames, queries; TTL, invalid JSON, entry cap and pruning are bounded
- M6 worker consumes positive/negative cache without provider calls and records safe metrics
- M6 disable fences a held lookup even when transport ignores abort
- M6 stop fences a held lookup even when transport ignores abort
- M6 delete fences a held lookup even when transport ignores abort
- M6 restore fences a held lookup even when transport ignores abort
- M6 lease fences a held lookup even when transport ignores abort
- M6 SQLite shared lease excludes a separate process then crash-expired lease recovers idempotently
- M6 auth/config/quota isolation pauses shared queue; health, ROM and uploads remain available
- M6 auth_rejected respects shared pause/cooldown and keeps logs secret-free
- M6 forbidden respects shared pause/cooldown and keeps logs secret-free
- M6 client_rejected respects shared pause/cooldown and keeps logs secret-free
- M6 provider_closed respects shared pause/cooldown and keeps logs secret-free
- M6 rate_limited respects shared pause/cooldown and keeps logs secret-free
- M6 quota_exhausted respects shared pause/cooldown and keeps logs secret-free
- M6 search_quota_exhausted respects shared pause/cooldown and keeps logs secret-free
- M6 timeout respects shared pause/cooldown and keeps logs secret-free
- M6 invalid_json respects shared pause/cooldown and keeps logs secret-free
- M6 retries stop at the attempt cap and arbitrary transport exceptions never enter logs or job details
- M6 legacy catalog scan initializes conservative provenance without losing historical values
- M6 disable during cover reservation prevents quota/media requests and releases capacity
- M6 delete during cover reservation prevents quota/media requests and releases capacity
- M6 all metadata routes reject guest, wrong CSRF, revoked role; forged candidates/generations/fields and replay conflict

### tests\catalog-backup.test.mjs (15 gagal)
- schema-19 catalog backup verifies before migration and adds availability without changing publications or accounts
- M5 backup normalizes provider gate only in snapshot and still accepts schema-12 backups before migration
- schema-14 backups verify before migration, then migrate and accept serial provenance
- M6 format-2 schema-9 catalog backup verifies before migration and restores stable IDs without scan
- M6 format-2 schema-10 catalog backup verifies before migration and restores stable IDs without scan
- M6 format-2 schema-11 catalog backup verifies before migration and restores stable IDs without scan
- M6 format-2 schema-12 catalog backup verifies before migration and restores stable IDs without scan
- M6 schema-9 verification rejects hidden newer metadata tables before restore
- M6 schema-12 verification rejects hidden newer metadata tables before restore
- M6 schema-10 verification rejects hidden newer job request columns
- M6 schema-12 verification rejects hidden newer job request columns
- M6 format-1 schema-9 backup cannot hide pending catalog cleanup
- legacy format 1 cannot disguise populated catalog metadata; schema and excluded-assets declarations are verified
- schema-8 empty backups verify/restore without migration or ignoring new coordination tables
- metadata inspection is finalized before a multi-page native SQLite backup under forced garbage collection

### tests\metadata-controls.test.mjs (13 gagal)
- cancel mixed states is scoped/idempotent, preserves provider gate and leaves completed metadata alone
- control rate limit is shared across mutations and backfill accepts all six groups
- backfill cancelled group requeues admin-cancelled scans and leaves other terminal results alone
- backfill unsupported group requeues only format-unsupported scans
- backfill includes legacy rows and selected groups, excludes deleted/active, preserves locks and increments revision once
- backfill capacity 1000, deterministic oldest-first selection, honest skipped count and active-job exclusion
- held provider stop does not pause provider gate or accept late results
- held provider cancel does not pause provider gate or accept late results
- held provider config does not pause provider gate or accept late results
- held provider delete does not pause provider gate or accept late results
- held provider generation does not pause provider gate or accept late results
- held provider lease does not pause provider gate or accept late results
- schema 18 migrates once, clears only disabled pause; schema-18 backup verifies and restores without operational jobs

### tests\screenscraper-chd.test.mjs (11 gagal)
- worker applies one serial candidate, records serial provenance and never rewrites asset identity
- worker sends two candidates to review without changing metadata
- worker sends a non-game candidate to review without changing metadata
- worker sends a candidate on another system to review without changing metadata
- worker reports a missing CHD tool as unsupported while leaving the game playable
- CHD kill switch still looks up the serial but always stops at review without a cover download
- locked fields survive serial auto-apply while provenance still records serial
- a second scan with the same serial uses the cache and never repeats the provider request
- an admin edit made while the serial probe is held wins over a late auto-apply
- a changed asset fingerprint fences the job after the serial probe
- stopping the worker aborts a held serial probe and releases the shared lease

### tests\screenscraper-m7.test.mjs (10 gagal)
- M7 worker identifies GBC ZIP, applies exact evidence and keeps asset identity/bytes/provenance boundaries
- M7 worker auto-applies plain SMC after normalizing its copier header
- M7 worker auto-applies a ZIP SMC after normalizing its copier header
- M7 rejected multi-game ZIP never contacts provider and leaves game playable
- M7 GBC ZIP name fallback stays manual; review survives explicit apply and retains member/system binding
- M7 rejected NES ZIP still permits name-only review on the known platform, never automatic apply
- M7 ZIP edit during held provider lookup fences late results
- M7 ZIP delete during held provider lookup fences late results
- M7 ZIP disable during held provider lookup fences late results
- M7 ZIP stop during held provider lookup fences late results

### tests\screenscraper-m5-backend.test.mjs (9 gagal)
- metadata queue is admin-only, paginated, filtered, sanitized and uses latest live game generations
- M5 backend exposes sanitized metadata status and catalog revision
- verified upload scan replaces provisional title and fills metadata/cover without manual apply
- M5 name search is queued, idempotent, shared across workers; manual candidate fields including cover apply with CAS
- explicit rescan replaces locked metadata and cover by default without manual apply; empty suggestions retain data
- preserve
- queued
- running
- M5 global quota cooldown cannot be bypassed by search, retries or a second worker

### tests\catalog-external.test.mjs (6 gagal)
- external ROM/BIOS scan serves exact bytes without copying, preserves IDs on repeat/restart and exposes no absolute paths
- schema-16 catalogs migrate without changing existing games or account/session identity
- schema-16 metadata backups still verify and restore before migration
- schema-17 readonly mappings migrate without touching sources and writable mode explicitly enables deletion
- schema-17 backups verify/restore before migration and shared opt-in validation is strict
- shared uploads reserve a path across connections and offline recovery preserves unrelated sources

### tests\catalog.test.mjs (5 gagal)
- catalog migration from schema 7 preserves accounts, roles, sessions and every save table
- game IDs and immutable bytes survive metadata/cover edits, deletion, restart and build removal
- duplicates are separate by console and kind; tombstones require explicit same-ID restoration
- catalog mutations validate metadata, immutable fields, SQL constraints and latest admin role
- changed or missing staging and failed database commits never publish partial entries

### tests\catalog-client.test.mjs (4 gagal)
- public catalog parsing is distinct from saved metadata and preserves 200-character titles without raising saved-list limits
- public catalog consumes every metadata page, keeps hashes/names and never reads asset bytes
- incomplete, duplicate or changing pagination fails visibly rather than silently hiding catalog entries
- metadata refresh rejects deleted entries, HTML fallbacks and mismatched identities; request cancellation is retained

### tests\catalog-platform-storage.test.mjs (3 gagal)
- platform folders match RomM Folder Name slugs, preserving filenames, extensions and bytes
- same-name simultaneous uploads on two SQLite connections have exactly one owner and no clobber
- legacy UUID assets remain readable on schema upgrade without renaming or resetting user data

### tests\catalog-api.test.mjs (3 gagal)
- catalog HTTP uploads exact hashes, private DTOs and usable ROM/BIOS filenames
- BIOS accepts exactly 32 MiB with an independent checksum and concurrent duplicates publish only once
- schema-9 migration preserves a populated schema-8 catalog, firmware names, sessions and assets

### tests\screenscraper-m4.test.mjs (3 gagal)
- M4 worker applies verified metadata, persists same-origin cover, keeps text on failed cover
- M4 quota/cover failure leaves text successful without retrying lookup or publishing a cover
- M4 manual cover removal during download wins; late promoted cover is queued for cleanup

### tests\asset-cache-policy.test.mjs (2 gagal)
- descriptor accepts only canonical upload endpoints including BIOS and encoded names
- descriptor rejects invalid sizes, identity, labels, filenames and SHA

### tests\admin-catalog-client.test.mjs (1 gagal)
- admin page parser validates pagination, asset URLs and file statuses without the saved-history cap

### tests\saves.test.mjs (1 gagal)
- v20 to v21 rebuild preserves revisions and tombstones, then enables the dedicated Save & exit slot

### tests\domain.test.mjs (1 gagal)
- saveIdentity uses sha256 when available and falls back to game id

### tests\catalog-scans.test.mjs (1 gagal)
- adopted game uses real metadata worker with fixture provider/cover while preserving file and save identity

### tests\admin-roles.test.mjs (1 gagal)
- version-6 migration preserves credentials, active sessions and both save types

### tests\player-assets.test.mjs (1 gagal)
- prepared message contract accepts only exact session descriptors, including structured clone

### tests\metadata-client.test.mjs (1 gagal)
- M5 pagination detects same-total revision changes and retries a bounded complete snapshot

### tests\game-saves.test.mjs (1 gagal)
- migration from an M5 version-4 database preserves existing state ownership and bytes

### `npm run test:e2e` (default)
- 32 failed, 138 skipped, 37 passed (2.1m).
- Kegagalan yang terlihat di tail: `tests/browser/asset-cache-settings.spec.ts` dan `tests/browser/asset-cache-storage.spec.ts`.

### `npm run test:e2e:production`
- 32 failed, 138 skipped, 37 passed (1.8m).
- Pola kegagalan tail serupa dengan default: `asset-cache-settings.spec.ts` dan `asset-cache-storage.spec.ts`.

### `npm run test:e2e:backend`
- 110 failed, 22 did not run, 70 passed (19.1m).
- Tail log menunjukkan kegagalan pada spec backend/library/metadata/server-assets dan lainnya; ringkasan akhir mencatat 110 failed / 22 did not run / 70 passed.

### `npm run test:e2e:gate`
- 8 passed (11.7s).

### `npm run test:e2e:asset-cache:spike`
- 3 passed (39.1s).

### `npm run test:e2e:asset-cache:large`
- 3 failed.
- Test gagal: `M5 production resolver 329641708 bytes persists on HTTP LAN after browser process restart`, `M5 production resolver 524288000 bytes persists on HTTP LAN after browser process restart`, `M5 500 MiB mid-stream quota fallback remains readable with one origin download and no false entry`.

## Batasan Pencatatan

- Kegagalan `npm test` dicatat sebagai hasil eksekusi; tidak dilakukan investigasi akar masalah kegagalan tersebut.
- Hasil E2E selain `npm test` tetap dari eksekusi sebelumnya pada dokumen ini (tidak dijalankan ulang dalam pembaruan ini).
- Log lengkap disimpan di path temp yang tercantum di tabel/detail; artefak Playwright tambahan juga ada di `test-results/` sesuai konfigurasi proyek.