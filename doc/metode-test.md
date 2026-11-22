# Metode Test Maindulu

Dokumen ini merangkum metode test yang terdefinisi di repository saat ini. Fokusnya pada skrip test, runner, konfigurasi, dan cakupan yang terlihat dari kode/config; dokumen ini tidak menjalankan test.

## Ringkasan

| Metode | Perintah | Runner / Framework | Lokasi / Target | Bukti |
| --- | --- | --- | --- | --- |
| Unit/integration Node | `npm test` | Node.js built-in test runner (`node --test`) | `tests/*.test.mjs` | `package.json:24`, `tests/*.test.mjs` (`import test from 'node:test'`) |
| E2E browser default | `npm run test:e2e` | Playwright (`@playwright/test`) | `tests/browser`, kecuali `asset-cache-spike.spec.ts` dan `catalog-indexeddb-large.spec.ts` | `package.json:25`, `playwright.config.ts:1-20` |
| E2E production build | `npm run test:e2e:production` | Playwright, mewarisi config default | `tests/browser` dengan base URL preview | `package.json:26`, `playwright.production.config.ts:1-8` |
| E2E backend Node | `npm run test:e2e:backend` | Playwright, server Node backend nyata | Subset spec backend/gate/account/catalog/save/asset-cache/admin/library/metadata | `package.json:27`, `playwright.backend.config.ts:1-17` |
| E2E gate | `npm run test:e2e:gate` | Playwright, tanpa webServer bersama | `tests/browser/gate.spec.ts` | `package.json:28`, `playwright.gate.config.ts:1-12` |
| E2E asset-cache spike (opt-in) | `npm run test:e2e:asset-cache:spike` | Playwright, tanpa webServer bersama | `tests/browser/asset-cache-spike.spec.ts` | `package.json:29`, `playwright.asset-cache-spike.config.ts:1-17` |
| E2E asset-cache large (opt-in) | `npm run test:e2e:asset-cache:large` | Playwright, tanpa webServer bersama | `tests/browser/catalog-indexeddb-large.spec.ts` | `package.json:30`, `playwright.asset-cache-large.config.ts:1-17` |

## 1. Test Node.js (`node --test`)

- **Perintah:** `npm test` menjalankan `node --test tests/*.test.mjs` (`package.json:24`).
- **Runner:** Node.js built-in test runner; file test menggunakan `import test from 'node:test'` (`tests/domain.test.mjs:1`, pola sama di `tests/*.test.mjs`).
- **Cakupan:** file `tests/*.test.mjs` untuk domain/helper/backend/integrasi level Node, misalnya `tests/domain.test.mjs`, `tests/identity.test.mjs`, `tests/catalog.test.mjs`, `tests/server.test.mjs`, `tests/gate.test.mjs`, `tests/saves.test.mjs`, `tests/screenscraper-*.test.mjs`.
- **Prasyarat lingkungan:** `package.json` mensyaratkan Node `>=24.0.0` (`package.json:6-8`).
- **Karakter:** `codebase-guide` menjelaskan pola test Node memakai `node:test`, assertion ketat, import sumber langsung, dan fixture nyata; beberapa test mengimpor TypeScript langsung (`.opencode/skills/codebase-guide/SKILL.md`, bagian Technology Stack/Testing Strategy).

## 2. Test Browser/E2E Playwright

### 2.1. Konfigurasi dasar

Konfigurasi dasar Playwright ada di `playwright.config.ts` (`playwright.config.ts:1-20`):

- `testDir`: `./tests/browser`.
- `testIgnore` default: `**/asset-cache-spike.spec.ts`, `**/catalog-indexeddb-large.spec.ts`.
- `timeout`: 90 detik; `expect.timeout`: 15 detik.
- Eksekusi: `fullyParallel: false`, `workers: 1`.
- Browser: Microsoft Edge channel (`channel: 'msedge'`), headless, viewport 1440x1000.
- Trace: `retain-on-failure`.
- `webServer` default: `npm run dev` di `http://localhost:5173`, `reuseExistingServer: !process.env.CI`.

### 2.2. Varian konfigurasi Playwright

| Skrip | Config | Base URL / Server | Cakupan khusus | Catatan |
| --- | --- | --- | --- | --- |
| `npm run test:e2e` | `playwright.config.ts` | `http://localhost:5173`, `npm run dev` | Semua spec browser kecuali spike/large yang di-ignore | Dipakai untuk skenario browser umum/dev. |
| `npm run test:e2e:production` | `playwright.production.config.ts` | `http://localhost:4173`, `npm run preview` | Sama dengan default config, berbeda server target | Mewarisi config dasar; perlu build sebelum verifikasi produksi. |
| `npm run test:e2e:backend` | `playwright.backend.config.ts` | `http://localhost:4174`, `node server/index.mjs` | `testMatch` daftar spec backend/gate/account/save/catalog/asset-cache/admin/library/metadata | Tidak memuat `.env` operator; men-set env test (`MAIN_DULU_GATE_*`, `MAIN_DULU_PORT`, `MAIN_DULU_HOST`, `MAIN_DULU_DATA_DIR`, `MAIN_DULU_SCREENSCRAPER_ENABLED=false`); `reuseExistingServer: false`. |
| `npm run test:e2e:gate` | `playwright.gate.config.ts` | `webServer: undefined` | Hanya `gate.spec.ts` | Setiap skenario gate memulai backend/data dir sendiri; output ke `test-results/gate`. |
| `npm run test:e2e:asset-cache:spike` | `playwright.asset-cache-spike.config.ts` | `webServer: undefined` | Hanya `asset-cache-spike.spec.ts` | Opt-in eksplisit; mencakup spike IndexedDB/restart 500 MiB; timeout 300000 ms, `retries: 0`. |
| `npm run test:e2e:asset-cache:large` | `playwright.asset-cache-large.config.ts` | `webServer: undefined` | Hanya `catalog-indexeddb-large.spec.ts` | Opt-in eksplisit; resolver produksi + backend Node/IDB nyata; timeout 600000 ms, `retries: 0`, `trace: off`. |

## 3. Cakupan Test Browser yang Terlihat

Berdasarkan file di `tests/browser/`, repository memiliki skenario browser untuk:

- Aplikasi/player umum: `app.spec.ts`, `http-lan.spec.ts`.
- Akun/gate/backend: `account.spec.ts`, `gate.spec.ts`, `backend.spec.ts`.
- Save server/game save: `server-saves.spec.ts`, `server-game-saves.spec.ts`, `save-proof.spec.ts`.
- Katalog/library/admin/metadata: `catalog-api.spec.ts`, `catalog-cache.spec.ts`, `catalog-scans.spec.ts`, `library.spec.ts`, `admin-catalog.spec.ts`, `metadata.spec.ts`.
- Asset cache/IndexedDB: `asset-cache-storage.spec.ts`, `asset-cache-settings.spec.ts`, `asset-cache-spike.spec.ts`, `server-assets.spec.ts`, `catalog-indexeddb-cache.spec.ts`, `catalog-indexeddb-restart.spec.ts`, `catalog-indexeddb-deployment.spec.ts`, `catalog-indexeddb-large.spec.ts`.

Helper browser ada di `tests/browser/helpers/`.

## 4. Pemeriksaan Terkait (Bukan Skrip `test:*`)

- **Build TypeScript + Vite:** `npm run build` menjalankan `npm run build:player && tsc -b && vite build` (`package.json:21-22`). Ini pemeriksaan tipe/build, bukan skrip test khusus, tetapi relevan sebagai quality gate sebelum rilis/verifikasi produksi.
- **Artefak test browser:** Playwright dapat menulis screenshot/trace/output test; `playwright.*.config.ts` mengatur `trace`/`outputDir` tertentu untuk skenario khusus.

## Catatan Batasan

- Daftar ini berasal dari inspeksi `package.json`, konfigurasi Playwright, dan struktur `tests/`; tidak ada klaim bahwa semua test dijalankan/lulus dalam sesi ini.
- Beberapa skenario E2E bersifat opt-in/berat (spike 500 MiB, large download ratusan MiB) dan sengaja dipisah dari config default.
- `playwright.backend.config.ts` dan `playwright.production.config.ts` tidak menjalankan build otomatis; `codebase-guide` menyarankan build sebelum verifikasi produksi/backend browser.
