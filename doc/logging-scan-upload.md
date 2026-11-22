# Logging Scan Koleksi dan Upload Game untuk Portainer (stdout/stderr)

Tanggal: **2026-11-21**. Status: **Rencana**. Menambahkan logging terstruktur ke operasi scan koleksi folder dan upload game/BIOS agar muncul di stdout/stderr container, sehingga operator dapat memantau progres langsung dari log Portainer tanpa perlu membuka UI admin.

## 1. Latar Belakang

Saat ini hanya metadata worker yang menulis log ke `console.log` / `console.error`, dengan komentar eksplisit: *"Always use console for worker logs so they appear in Docker/Portainer regardless of Fastify logger config."* Scan koleksi dan upload game tidak menghasilkan output stdout/stderr sama sekali. Fastify logger sendiri dinonaktifkan (`logger = false` di `app.mjs`).

Operator hanya dapat melihat progres scan melalui UI admin (`/admin/scan`) yang mengandalkan polling API, bukan log container. Untuk upload, tidak ada jejak sama sekali selain respons HTTP akhir.

## 2. Prinsip Desain

- **Gunakan `console.log()` / `console.error()` langsung**, bukan Fastify logger atau library logging eksternal.
- **Format JSON per baris** agar mudah diparse oleh log aggregator Portainer.
- **Prefix konteks** pada setiap objek: `{ scan: "..." }` untuk operasi scan, `{ upload: "..." }` untuk operasi upload/patch.
- **Timestamp** ditambahkan sebagai field `ts` (Unix ms).
- **Tidak ada library baru**, tidak mengubah API response, tidak mengubah skema database, tidak mengubah UI frontend.

## 3. Logging Scan Koleksi

Modul: `server/catalog/scans.mjs`. Fungsi utama: `registerCatalogScans()`, fungsi penolong `run()`.

### 3.1 Titik Log Scan

| ID | Kapan | Konten Log | Level |
|----|-------|-----------|-------|
| S1 | Job dibuat, status berubah dari `queued` ke `running` (sekitar baris 117) | `{ scan: "started", jobId, actorId, scope: { kind, platforms, scanMetadata } }` | info |
| S2 | Setelah pengecekan kuota fisik disk (baris ~119–126) | `{ scan: "disk-check", physicalBytes, usageWarning }` | info |
| S3 | Mulai enumerate folder platform (masuk loop `for await (const entry of directory)` di baris 134) | `{ scan: "enumerating", kind, platform }` | info |
| S4 | Selesai enumerate satu folder platform (setelah selesai iterasi `for await`) | `{ scan: "enumerated", kind, platform, discovered }` | info |
| S5 | Setiap file diproses dan menghasilkan hasil bukan `already_registered` (baris 147–153) | `{ scan: "file", path, status, message, existingId? }` | info |
| S6 | Progress interval setiap 100 file yang diproses (dalam loop per-file) | `{ scan: "progress", discovered, processed, added, skipped, problems }` | info |
| S7 | Scan selesai berhasil (setelah baris 177, status `completed`) | `{ scan: "completed", totalDiscovered, added, skipped, problems, metadataQueued, durationMs }` | info |
| S8 | Scan gagal atau dibatalkan (blok catch baris 179–183) | `{ scan: "failed", reason: "cancelled" \| "interrupted" \| "error", message }` | error |

### 3.2 Contoh Output Portainer

```json
{"scan":"started","jobId":"a1b2c3d4-e5f6-7890-abcd-ef1234567890","actorId":"user-id","scope":{"kind":"both","platforms":["nes","snes"],"scanMetadata":true}}
{"scan":"disk-check","physicalBytes":5368709120,"usageWarning":""}
{"scan":"enumerating","kind":"games","platform":"nes"}
{"scan":"enumerated","kind":"games","platform":"nes","discovered":45}
{"scan":"progress","discovered":45,"processed":20,"added":15,"skipped":5,"problems":0}
{"scan":"file","path":"roms/nes/Zelda.nes","status":"added","message":"Terdaftar otomatis; berkas tetap di tempatnya."}
{"scan":"file","path":"roms/nes/Metroid.nes","status":"already_registered","existingId":"def45678-1234-5678-abcd-ef1234567890"}
{"scan":"enumerating","kind":"games","platform":"snes"}
{"scan":"completed","totalDiscovered":120,"added":85,"skipped":30,"problems":5,"metadataQueued":12,"durationMs":4520}
```

### 3.3 Contoh Output Gagal

```json
{"scan":"started","jobId":"a1b2c3d4-e5f6-7890-abcd-ef1234567890","actorId":"user-id","scope":{"kind":"games","platforms":["psx"],"scanMetadata":false}}
{"scan":"failed","reason":"interrupted","message":"Lease worker berakhir; jalankan scan baru."}
```

## 4. Logging Upload Game/BIOS

Upload melewati tiga lapisan kode: `server/catalog/routes.mjs` (fungsi `mutate()`), `server/catalog/repository.mjs` (fungsi `publish()`), dan `server/catalog/storage.mjs` (fungsi `stage()`, `promote()`, `promoteShared()`).

### 4.1 Alur Upload

```
Client → Multipart Stream → [Tahap 1] Staging
                             uploads/{uuid}.tmp ditulis chunk per chunk
                                      ↓
                         [Tahap 2] Fingerprint/Hash verifikasi
                                      ↓
                   ┌───────────────┴───────────────┐
                   ↓                               ↓
         [Tahap 3a] Managed Storage        [Tahap 3b] Shared Storage
   Copy uploads/{uuid}.tmp              Copy uploads/{uuid}.tmp
        → roms/{platform}/                    → external/roms/{platform}/
             atau bios/                              atau bios/
                   ↓                               ↓
         [Tahap 4] Database insert           Database insert + catalog_external_files
```

### 4.2 Titik Log Upload

| ID | Kapan | Operasi File | Konten Log | Level | Modul |
|----|-------|-------------|-----------|-------|-------|
| U1 | Awal fungsi `mutate()` (routes.mjs, baris ~63) | — | `{ upload: "start", kind, fileName, fileSize }` | info | routes.mjs |
| U2 | Selesai staging di `storage.stage()` (storage.mjs, baris ~408–411) | File ditulis ke `uploads/{uuid}.tmp` | `{ upload: "staged", kind, fileName, size, sha256, path }` | info | storage.mjs |
| U3a | Promote managed — sebelum copy (storage.mjs, baris ~456) | Membaca staging file | `{ upload: "copy-start", kind, fileName, sourcePath }` | info | storage.mjs |
| U3b | Promote managed — setelah copy selesai (storage.mjs, baris ~470–476) | Ditulis ke `roms/{platform}/` atau `bios/{platform}/` | `{ upload: "copied", kind, fileName, size, sha256, targetPath }` | info | storage.mjs |
| U3c | Promote shared — sebelum copy (storage.mjs, baris ~230) | Membaca staging file | `{ upload: "copy-start", kind, fileName, sourcePath }` | info | storage.mjs |
| U3d | Promote shared — setelah copy selesai (storage.mjs, baris ~244–248) | Ditulis ke external dir | `{ upload: "copied", kind, fileName, size, sha256, targetPath }` | info | storage.mjs |
| U4 | Publikasi DB berhasil di `repository.publish()` (repository.mjs, baris ~160) | — | `{ upload: "published", id, kind, fileName, sha256 }` | info | repository.mjs |
| U5 | Upload gagal/rollback di `mutate()` catch block (routes.mjs, baris ~147) | — | `{ upload: "failed", kind, fileName, reason, message }` | error | routes.mjs |

### 4.3 Contoh Output Portainer — Sukses Managed

```json
{"upload":"start","kind":"games","fileName":"Sonic.nes","fileSize":131072}
{"upload":"staged","kind":"games","fileName":"Sonic.nes","size":131072,"sha256":"abc123def456...","path":"/var/lib/maindulu/data/uploads/xyz.tmp"}
{"upload":"copy-start","kind":"games","fileName":"Sonic.nes","sourcePath":"/var/lib/maindulu/data/uploads/xyz.tmp"}
{"upload":"copied","kind":"games","fileName":"Sonic.nes","size":131072,"sha256":"abc123def456...","targetPath":"/var/lib/maindulu/data/roms/nes/Sonic.nes"}
{"upload":"published","id":"def45678-1234-5678-abcd-ef1234567890","kind":"games","fileName":"Sonic.nes","sha256":"abc123def456..."}
```

### 4.4 Contoh Output Portainer — Sukses Shared

```json
{"upload":"start","kind":"games","fileName":"StreetFighter2.sfc","fileSize":524288}
{"upload":"staged","kind":"games","fileName":"StreetFighter2.sfc","size":524288,"sha256":"fed789abc123...","path":"/var/lib/maindulu/data/uploads/xyz.tmp"}
{"upload":"copy-start","kind":"games","fileName":"StreetFighter2.sfc","sourcePath":"/var/lib/maindulu/data/uploads/xyz.tmp"}
{"upload":"copied","kind":"games","fileName":"StreetFighter2.sfc","size":524288,"sha256":"fed789abc123...","targetPath":"/srv/shared/roms/snes/StreetFighter2.sfc"}
{"upload":"published","id":"def45678-1234-5678-abcd-ef1234567890","kind":"games","fileName":"StreetFighter2.sfc","sha256":"fed789abc123..."}
```

### 4.5 Contoh Output Portainer — Gagal

```json
{"upload":"start","kind":"games","fileName":"Broken.nes","fileSize":0}
{"upload":"failed","kind":"games","fileName":"Broken.nes","reason":"empty-file","message":"Berkas katalog kosong."}
```

### 4.6 Upload Cover

Cover mengikuti pola yang sama dengan game/BIOS:

| ID | Kapan | Konten Log | Level |
|----|-------|-----------|-------|
| C1 | Cover staging selesai | `{ upload: "staged", kind: "cover", fileName, size, sha256 }` | info |
| C2 | Cover copy selesai | `{ upload: "copied", kind: "cover", fileName, targetPath }` | info |

## 5. Logging Patch Metadata (Opsional)

Edit metadata game/BIOS melalui endpoint PATCH tidak melibatkan operasi file, hanya database. Logging opsional untuk jejak admin:

| ID | Kapan | Konten Log | Level |
|----|-------|-----------|-------|
| P1 | Awal fungsi patch di `mutate()` (routes.mjs) | `{ patch: "start", id, kind, fields: ["title","description"] }` | info |
| P2 | Patch berhasil di `repository.update()` | `{ patch: "done", id, kind }` | info |

## 6. Ringkasan Perubahan per File

| File | Estimasi Baris Baru | Deskripsi |
|------|---------------------|-----------|
| `server/catalog/scans.mjs` | ~40 baris | Log S1–S8 di fungsi `run()` dan callback |
| `server/catalog/storage.mjs` | ~25 baris | Log U2, U3a–U3d di fungsi `stage()`, `promote()`, `promoteShared()` |
| `server/catalog/routes.mjs` | ~10 baris | Log U1, U5 di fungsi `mutate()` |
| `server/catalog/repository.mjs` | ~5 baris | Log U4 di fungsi `publish()` |

**Total: ~80 baris log baru.** Tidak ada file baru yang diperlukan.

## 7. Format Log JSON

Setiap entri log adalah objek JSON tunggal per baris dengan struktur minimal:

```json
{
  "ts": 1732000000000,
  "<context>": "...",
  ...field spesifik...
}
```

Implementasi langsung `console.log(JSON.stringify(obj))` atau `console.error(JSON.stringify(obj))`, tanpa helper tambahan. Konsisten dengan pola metadata worker yang sudah ada di `server/metadata/worker.mjs`.

## 8. Yang Tidak Diubah

- Fastify logger tetap `false` (tidak diaktifkan).
- Tidak ada library logging baru (pino, winston, dll).
- Tidak mengubah format respons API.
- Tidak mengubah skema database atau tabel eksisting.
- Tidak mengubah UI frontend atau komponen React.
- Tidak mengubah perilaku operasi scan/upload — hanya menambahkan output log sampingan.

## 9. Contoh Integrasi dengan Metadata Worker

Metadata worker sudah menggunakan pola yang sama:

```javascript
// server/metadata/worker.mjs, baris 51-52
const logInfo = (...args) => console.log(...args)
const logError = (...args) => console.error(...args)
```

Logging scan dan upload akan mengikuti pola ini tanpa memperkenalkan abstraksi baru. Operator yang sudah terbiasa dengan log metadata worker akan menemukan format yang konsisten.
