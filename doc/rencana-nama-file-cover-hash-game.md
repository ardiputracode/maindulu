# Rencana: Nama File Cover Berbasis Hash Game

Status: approved
Tanggal: 2026-11-22
Area: `server/catalog/*`, `server/metadata/worker.mjs`, `tests/*.test.mjs`, `tests/browser/*.spec.ts`

## Goal and done-criteria

- Cover baru, baik upload manual maupun hasil download ScreenScraper, tersimpan sebagai `<games.id>.<ext>`. `games.id` adalah SHA-256 byte ROM yang sudah dipakai sebagai ID game.
- Ekstensi cover manual mengikuti ekstensi nama berkas asli selama aman dan cocok dengan MIME hasil validasi (`png|jpg|jpeg|webp`); ScreenScraper memakai ekstensi kanonik dari MIME tervalidasi karena API tidak memberikan nama berkas tepercaya.
- Cover lama dengan nama UUID/legacy tetap bisa disajikan, dihapus, dan dipulihkan; tidak ada migrasi paksa atau perubahan skema.
- Tes otomatis baru menvalidasi nama file, penggantian cover, cleanup, serve, dan recovery; bisa dijalankan dengan `npm test`, `npm run build`, serta `npm run test:e2e:backend -- tests/browser/admin-catalog.spec.ts tests/browser/metadata.spec.ts`.

## Out of scope

- Rename/migrasi massal cover yang sudah tersimpan dengan nama UUID.
- Mengubah `games.id`, `cover_sha256`, format backup, atau kontrak API publik `/games/:id/cover`.
- Menyimpan URL provider, `jeuid`, atau nama media ScreenScraper sebagai nama file.
- Cover statis di `public/covers/` dan aset ROM/BIOS.

## Keadaan saat ini

`storage.promote` membuat `randomUUID() + '.' + ext` untuk semua cover (`server/catalog/storage.mjs:433-435`). Jalur manual memanggilnya dari `server/catalog/repository.mjs:113,183`; jalur ScreenScraper dari `server/metadata/worker.mjs:332`. `cover_sha256` saat ini adalah hash byte cover, bukan nama file (`server/metadata/apply.mjs:65-66`).

## Chosen design

- Turunkan kunci cover di `storage.promote` dari opsi `coverGameId` yang tervalidasi 64-hex SHA-256, bukan dari nilai bebas: `key = coverGameId + '.' + ext`.
- Helper ekstensi baru: manual memakai ekstensi `part.filename` jika `png|jpg|jpeg|webp` dan cocok dengan MIME hasil `validateCover`; jika tidak cocok, tolak dengan pesan Indonesia. ScreenScraper memakai `type.split('/').pop()` seperti sekarang.
- Perluas `coverKeyPattern` menjadi `png|jpe?g|webp` agar `.jpg` didukung; UUID/64-hex dan legacy `.bin` tetap diterima untuk kompatibilitas.
- Penimpaan hanya diizinkan bila `cover_storage_key` lama persis sama dengan kunci baru. Storage tetap memeriksa target adalah regular file, bukan symlink/junction/hard link/special file, dan menimpa lewat rename atomik.
- `catalog_cleanup` + `activeReference` sudah mencegah penghapusan kunci yang masih dipakai; pertahankan, lalu uji kasus ganti cover dengan ekstensi sama maupun berbeda.
- `cover_sha256` tetap hash byte cover. Tidak ada perubahan `schemaVersion`; backup metadata tidak menyimpan byte cover.

## Alternatives considered

- Nama UUID + hardlink/alias `<hash>.ext`: ditolak karena menyimpan dua entri fisik dan memperumit cleanup/checksum.
- Migrasi semua cover lama ke nama hash: ditunda; campuran nama lama/baru lebih aman untuk backup dan restore.

## Interfaces and data changes

- Internal: `storage.promote('covers', stage, { coverExtension, coverGameId, coverOriginalName?, replaceCover? })`.
- `server/catalog/routes.mjs` meneruskan `part.filename` sebagai `coverOriginalName`.
- `server/catalog/repository.mjs` memakai `file.sha256` saat publish dan `id` saat update; `server/metadata/worker.mjs` memakai `game.id`.
- Perbaikan pendukung: `recovery.mjs` harus memvalidasi baris cover dengan `coverKeyPattern` dan meneruskan `console_id` sebagai platform ke `storage.verify`; `storage.entries('covers')` perlu melihat subfolder platform dan `externalCoversDir`.

## Tasks

- [ ] 1. Kontrak ekstensi & kunci — files: `server/catalog/storage.mjs`, `server/catalog/validation.mjs`, `server/catalog/maintenance.mjs` — verify: `node --test tests/catalog.test.mjs`.
- [ ] 2. Promote cover deterministik + replace aman — files: `server/catalog/storage.mjs` — verify: tes baru `game hash + original extension`, `same-key replacement keeps live file`, `symlink target rejected` via `node --test tests/catalog.test.mjs`.
- [ ] 3. Sambung upload manual — files: `server/catalog/routes.mjs`, `server/catalog/repository.mjs`, `tests/catalog-api.test.mjs` — verify: `node --test tests/catalog-api.test.mjs` dan `npm run test:e2e:backend -- tests/browser/admin-catalog.spec.ts`.
- [ ] 4. Sambung ScreenScraper — files: `server/metadata/worker.mjs`, `tests/screenscraper-m5-backend.test.mjs`, `tests/screenscraper-m4.test.mjs` — verify: `node --test tests/screenscraper-m5-backend.test.mjs tests/screenscraper-m4.test.mjs` dan `npm run test:e2e:backend -- tests/browser/metadata.spec.ts`.
- [ ] 5. Recovery & cleanup kompatibel — files: `server/catalog/recovery.mjs`, `server/catalog/storage.mjs`, `tests/catalog-backup.test.mjs` — verify: tes `recovery accepts hash-named covers in console subfolder` via `node --test tests/catalog.test.mjs tests/catalog-backup.test.mjs`.
- [ ] 6. Regresi akhir — files: seluruh `tests/` — verify: `npm test`, `npm run build`, lalu `npm run test:e2e:backend -- tests/browser/admin-catalog.spec.ts tests/browser/metadata.spec.ts`.

## Risks and open questions

- Asumsi “hash game” = `games.id` (SHA-256 ROM). Jika yang dimaksud hash byte cover, desain dan tes harus diubah.
- Ekstensi `.jpg` dipertahankan apa adanya; konfirmasi jika ingin dinormalisasi ke `.jpeg` untuk semua JPEG.
- File operator di `externalCoversDir` yang kebetulan bernama `<hash>.<ext>` berisiko tertimpa; mitigasinya pengecekan `replaceCover` terhadap DB dan validasi regular file.
- Dua penulisan cover untuk game yang sama secara bersamaan perlu dipastikan tidak saling menimpa; uji konkurensi ditambahkan jika backend dijalankan multi-proses.
