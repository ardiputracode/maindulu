# Hasil Test Metode Maindulu

Tanggal eksekusi: 2026-11-22 (lokal, Windows).  
Sumber daftar test: `doc/metode-test.md`.  
Catatan: hasil ini adalah catatan eksekusi; E2E selain yang disebut diperbarui tetap dari eksekusi sebelumnya di dokumen ini.

## Persiapan

| Langkah | Perintah | Hasil | Catatan |
| --- | --- | --- | --- |
| Build | `npm run build` | **LULUS** (exit 0) | `build:player` + `tsc -b` + `vite build` selesai. Peringatan Vite: chunk JS > 500 kB setelah minifikasi. |

## Hasil Eksekusi

| Metode | Perintah | Status | Exit code | Ringkasan | Log |
| --- | --- | --- | --- | --- | --- |
| Unit/integration Node | `npm test` | **LULUS** | 0 | 660 passed, 0 failed, 0 cancelled, 0 skipped, 660 total (~22.6s). | `%TEMP%\opencode\maindulu-npm-test-utf8.log` |
| E2E browser default | `npm run test:e2e` | **GAGAL** | 1 | 32 failed, 138 skipped, 37 passed (2.1m). Tidak dijalankan ulang pada pembaruan ini. | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e.log` |
| E2E production build | `npm run test:e2e:production` | **GAGAL** | 1 | 32 failed, 138 skipped, 37 passed (1.8m). Tidak dijalankan ulang pada pembaruan ini. | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-production.log` |
| E2E backend Node | `npm run test:e2e:backend` | **GAGAL** | 1 | 110 failed, 22 did not run, 70 passed (19.1m). Tidak dijalankan ulang pada pembaruan ini. | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-backend.log` |
| E2E gate | `npm run test:e2e:gate` | **LULUS** | 0 | 8 passed (11.7s). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-gate.log` |
| E2E asset-cache spike (opt-in) | `npm run test:e2e:asset-cache:spike` | **LULUS** | 0 | 3 passed (39.1s). | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-spike.log` |
| E2E asset-cache large (opt-in) | `npm run test:e2e:asset-cache:large` | **GAGAL** | 1 | 3 failed. Tidak dijalankan ulang pada pembaruan ini. | `C:\Users\Ardi Putra\AppData\Local\Temp\opencode\maindulu-test-e2e-large.log` |

## Detail Ringkas

### `npm test`

- **Perintah:** `npm test` (`node --test tests/*.test.mjs`)
- **Status:** lulus; exit code 0.
- **Ringkasan:** 660 tests, 660 passed, 0 failed, 0 cancelled, 0 skipped, 0 todo (~22.6s).
- **Log lengkap:** `%TEMP%\opencode\maindulu-npm-test-utf8.log`

### Perbaikan yang membuat `npm test` lulus

- **Migrasi v23 katalog SHA-256:** perbaikan bug kehilangan data metadata saat rebuild FK. `PRAGMA foreign_keys = OFF` adalah no-op di dalam transaksi migrasi, sehingga `DROP TABLE games` dapat meng-cascade hapus baris `game_metadata`/field_sources/jobs. v23 sekarang mem-backup metadata ke tabel sementara tanpa FK sebelum drop/recreate, lalu restore dengan filter `game_id IN (SELECT id FROM games)`.
- **Penyelarasan test dengan kontrak SHA-256:** `id = sha256` (64-hex) sebagai PK global game/BIOS, tanpa kolom `sha256`; DTO katalog tidak memuat `sha256`; `catalogAssetDescriptor.sha256` memakai `entry.id`; `saveIdentity` memakai `core-game.id`. Test yang masih memakai UUID/kolom `sha256`/asumsi lama diperbarui.
- **Admin catalog client:** parser/validasi `existingId` menerima 64-hex catalog ID.

### E2E (tidak dijalankan ulang)

- `npm run test:e2e`: 32 failed, 138 skipped, 37 passed (2.1m).
- `npm run test:e2e:production`: 32 failed, 138 skipped, 37 passed (1.8m).
- `npm run test:e2e:backend`: 110 failed, 22 did not run, 70 passed (19.1m).
- `npm run test:e2e:gate`: 8 passed (11.7s).
- `npm run test:e2e:asset-cache:spike`: 3 passed (39.1s).
- `npm run test:e2e:asset-cache:large`: 3 failed.
