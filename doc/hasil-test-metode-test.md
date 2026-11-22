# Hasil Test Metode Maindulu

Tanggal eksekusi: 2026-11-22 (lokal, Windows).  
Sumber daftar test: `doc/metode-test.md`.  
Catatan: hasil ini adalah catatan eksekusi; `npm test`, E2E browser default, E2E production build, E2E backend Node, asset-cache spike, dan asset-cache large sudah dijalankan ulang pada pembaruan ini. E2E gate belum dijalankan ulang.

## Persiapan

| Langkah | Perintah | Hasil | Catatan |
| --- | --- | --- | --- |
| Build | `npm run build` | **LULUS** (exit 0) | `build:player` + `tsc -b` + `vite build` selesai. Peringatan Vite: chunk JS > 500 kB setelah minifikasi. |

## Hasil Eksekusi

| Metode | Perintah | Status | Exit code | Ringkasan | Log |
| --- | --- | --- | --- | --- | --- |
| Unit/integration Node | `npm test` | **LULUS** | 0 | 660 passed, 0 failed, 0 cancelled, 0 skipped, 660 total (~23.7s). | Output langsung |
| E2E backend (sample) | `npx playwright test --config=playwright.backend.config.ts --grep="real backend miss"` | **LULUS** | 0 | 1 passed (~5s). Upload/copy/publish ROM dan BIOS berjalan normal. | Output langsung |
| E2E backend (sample) | `npx playwright test --config=playwright.backend.config.ts --grep="scan displays not-ready|admin.*list supports pagination"` | **LULUS** | 0 | 2 passed (~10.6s). Scan dan admin catalog list berjalan normal. | Output langsung |
| E2E backend (sample) | `npx playwright test --config=playwright.backend.config.ts tests/browser/catalog-api.spec.ts` | **LULUS** | 0 | 3 passed (~8.1s) setelah perbaikan validasi descriptor. | Output langsung |
| E2E browser default | `npm run test:e2e` | **LULUS** | 0 | 69 passed, 138 skipped, 0 failed (1.4m). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-e2e-default.log` |
| E2E production build | `npm run test:e2e:production` | **LULUS** | 0 | 69 passed, 138 skipped, 0 failed (1.3m). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-e2e-production-rerun.log` |
| E2E backend Node | `npm run test:e2e:backend` | **LULUS** | 0 | 202 passed, 0 failed (12.5m). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\backend-full-verify.log` |
| E2E gate | `npm run test:e2e:gate` | **LULUS** | 0 | 8 passed (11.7s). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-gate.log` |
| E2E asset-cache spike (opt-in) | `npm run test:e2e:asset-cache:spike` | **LULUS** | 0 | 3 passed (39.0s). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-e2e-spike-rerun.log` |
| E2E asset-cache large (opt-in) | `npm run test:e2e:asset-cache:large` | **LULUS** | 0 | 3 passed (2.7m). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-e2e-large-rerun.log` |

## Detail Ringkas

### `npm test`

- **Perintah:** `npm test` (`node --test tests/*.test.mjs`)
- **Status:** lulus; exit code 0.
- **Ringkasan:** 660 tests, 660 passed, 0 failed, 0 cancelled, 0 skipped, 0 todo (~22.5s).
- **Log lengkap:** `%TEMP%\opencode\maindulu-npm-test-utf8.log`

### Perbaikan yang membuat `npm test` lulus

- **Migrasi v23 katalog SHA-256:** perbaikan bug kehilangan data metadata saat rebuild FK. `PRAGMA foreign_keys = OFF` adalah no-op di dalam transaksi migrasi, sehingga `DROP TABLE games` dapat meng-cascade hapus baris `game_metadata`/field_sources/jobs. v23 sekarang mem-backup metadata ke tabel sementara tanpa FK sebelum drop/recreate, lalu restore dengan filter `game_id IN (SELECT id FROM games)`.
- **Penyelarasan test dengan kontrak SHA-256:** `id = sha256` (64-hex) sebagai PK global game/BIOS, tanpa kolom `sha256`; DTO katalog tidak memuat `sha256`; `catalogAssetDescriptor.sha256` memakai `entry.id`; `saveIdentity` memakai `core-game.id`. Test yang masih memakai UUID/kolom `sha256`/asumsi lama diperbarui.
- **Admin catalog client:** parser/validasi `existingId` menerima 64-hex catalog ID.

### Perbaikan yang membuat E2E backend lulus

- **Validasi descriptor player** (`src/lib/player-bridge-assets.ts`, `src/components/SetupDialog.tsx`): descriptor aset selalu dibangun dengan `sha256 = entry.id`, tetapi validasi membandingkannya dengan `game.sha256`/`firmware.sha256` yang bisa `undefined`. Fallback ke catalog id (`sha256 ?? id`) menghilangkan error "Descriptor aset player berbeda dari sumber sesi." dan tombol **Mulai bermain** kembali muncul. `public/player/asset-helpers.js` diregenerasi lewat `npm run build`.
- **Fixture cache** (`tests/fixtures/asset-cache-settings.ts`): `hash.digest()` tidak lagi dipanggil dua kali (menghilangkan `Error: hash was destroyed`), dan tiap seed memakai byte acak 3-byte sehingga `catalogId`/`sha256` unik dan entri cache tidak saling menimpa.
- **Assertion test usang**: `library.spec.ts` memakai regex ID riwayat 64-hex (katalog SHA-256), dan `metadata.spec.ts` memeriksa `item.id` yang dipertahankan alih-alih field `sha256` yang tidak ada di DTO.

### E2E

- `npm run test:e2e`: 69 passed, 138 skipped, 0 failed (1.4m). Dijalankan ulang dan lulus.
- `npm run test:e2e:production`: 69 passed, 138 skipped, 0 failed (1.3m). Dijalankan ulang dan lulus.
- `npm run test:e2e:backend`: 202 passed, 0 failed, 0 skipped (12.5m). Dijalankan ulang dan lulus.
- `npm run test:e2e:gate`: 8 passed (11.7s). Tidak dijalankan ulang pada pembaruan ini.
- `npm run test:e2e:asset-cache:spike`: 3 passed (39.0s). Dijalankan ulang dan lulus.
- `npm run test:e2e:asset-cache:large`: 3 passed, 0 failed (2.7m). Dijalankan ulang dan lulus.

### E2E backend — eksekusi penuh terkini

- **Baseline sebelum perbaikan:** 172 passed, 30 failed (45.9m). Kegagalan didominasi timeout 90 detik pada tombol **Mulai bermain**/canvas dan error "Descriptor aset player berbeda dari sumber sesi.".
- **Setelah perbaikan:** 202 passed, 0 failed (12.5m), exit code 0.
- **Cakupan yang pulih:** `catalog-api`, `catalog-indexeddb-cache` (17 test), `catalog-indexeddb-deployment`, `catalog-indexeddb-restart`, `catalog-scans`, `library`, dan `metadata`.
- **Node.js unit tests yang terpengaruh perbaikan:** `catalog-backup.test.mjs` (30 passed), `catalog-external.test.mjs`, `catalog-scans.test.mjs`, `metadata-controls.test.mjs`, `screenscraper-chd.test.mjs`, `screenscraper-m5-backend.test.mjs`, `screenscraper-m7.test.mjs` (98 passed).
