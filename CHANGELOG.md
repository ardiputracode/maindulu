# Riwayat perubahan maindulu

Perubahan penting per rilis didokumentasikan di sini. Format mengikuti
[Keep a Changelog](https://keepachangelog.com/) dengan kategori
**Ditambahkan / Diubah / Diperbaiki**; versi memakai SemVer.

Selama pengembangan, tulis eksil baru di bagian **[Belum dirilis]**;
saat rilis, promosikan isinya menjadi nomor versi dengan tanggal.

## [Belum dirilis]

### Ditingkatkan

- `opencode/skills/codebase-guide/SKILL.md` diperbarui: menambahkan dokumentasi pintu masuk (gate), autentikasi akun, manajemen save-state server, skrip npm baru (`account:list`, `gate:hash`, `data:*`, `test:e2e:gate`), dependensi `sharp`/`yauzl`, dan alur data lengkap; stamp diverifikasi terhadap `bde3d2c`.
- Skill set `.opencode/` diperbarui ke v3.4: `git-commit-push` kini mewajibkan body commit (ringkasan + bullet `Added:`/`Fixed:`/`Improved:` dari staged diff) kecuali perubahan trivial, commit multi-baris melalui file sementara (`git commit -F`), dan laporan menampilkan pesan commit penuh; aturan `codebase-guide` disatukan di skill workflow; `AGENTS.md` menambah aturan codebase-guide dan format pesan commit.

### Ditambahkan

- CLI manajemen akun: `npm run account:list` untuk melihat akun di database SQLite (`username`, `role`, `created_at`, `id`) dengan filter opsional `--role` dan `--username`. Koneksi dibuka read-only sehingga aman dijalankan saat server aktif; hash password/kode pemulihan tidak ditampilkan.
- Dokumentasi `doc/manajemen-akun-cli.md` berisi daftar perintah akun (lihat user, jadikan admin/user, reset password), varian Docker/Portainer, dan catatan keamanan.
- `deploy/Dockerfile.backend` kini menyalin `scripts/list-accounts.mjs` sehingga perintah `account:list` tersedia di image backend.
- Cover storage menggunakan ekstensi gambar asli (`.png`, `.jpeg`, `.webp`) sesuai MIME type, bukan hardcoded `.bin`. ROM dan BIOS tetap memakai `.bin`.
- Direktori cover eksternal melalui env var `MAIN_DULU_EXTERNAL_COVERS_DIR`. Cover baru diupload atau auto-download dari ScreenScraper langsung tersimpan ke path eksternal yang dikonfigurasi.
- Logging detail pada metadata worker untuk alur download cover: attempt, reserve quota, download, staging, validasi, promote sukses/gagal, dan skip (cover sudah locked). Log muncul di stdout Docker/Portainer terlepas dari konfigurasi Fastify logger.
- Logging JSON satu baris ke stdout untuk operasi scan koleksi (`scan: started/disk-check/enumerating/enumerated/file/progress/completed/failed`) dan upload/patch game, BIOS, serta cover (`upload: start/staged/copy-start/copied/published/failed`) agar progres dan kegagalan terlihat di log Portainer/Docker.
- Dokumen rencana `doc/rencana-id-hash-game-bios.md` untuk migrasi ID katalog game/BIOS dari UUID v4 acak ke SHA-256 konten global, dengan keputusan desain terkunci (storage managed deterministik `<sha256>.bin`, `original_name` untuk tampilan/download, external/shared tidak rename, backup lama ditolak, cleanup orphan save/history/favorites, kolom `sha256` dihapus total).
- `doc/migrasi-path-romm-maindulu.md`: dokumentasi migrasi rename target mount container dari `/mnt/romm/*` ke `/mnt/maindulu/*`.
- `.opencode/AGENTS.md`: salinan aturan agen di direktori `.opencode/` agar konsisten dengan `AGENTS.md` root.
- Aplikasi Android maindulu (WebView): aplikasi native Kotlin tipis, package `io.github.ardiputracode.maindulu`, minSdk 29/targetSdk 35, yang membuka instance maindulu di Docker lewat WebView. Alur utama input alamat server → validasi → muat → alamat diingat. Save state tamu tersimpan di IndexedDB WebView; save akun tersimpan di server lewat cookie sesi. Dilengkapi layar setup, file chooser SAF, fullscreen immersive, tautan eksternal, tombol back dengan konfirmasi, dan menu ganti server/hapus data situs.

### Diubah

- Target mount container koleksi eksternal diganti dari `/mnt/romm/{roms,bios,covers}` ke `/mnt/maindulu/{roms,bios,covers}` di overlay Compose (`external`, `shared`, `portainer.example`), dokumentasi deployment, dan assertion `tests/deploy.test.mjs`; variabel env dan perilaku backend tidak berubah.
- `storage.mjs`: `pathFor()` sekarang menerima kedua pattern untuk covers (new image extension + legacy `.bin`), dan routing ke external directory jika `config.externalCoversDir` dikonfigurasi. `promote()` menerima opsi `{ coverExtension }` untuk menentukan ekstensi file di disk.
- `repository.mjs`: publish dan update paths meneruskan `{ coverExtension: cover.type.split('/').pop() }` saat promote covers.
- `maintenance.mjs`: `enqueueCleanup()` menerima kedua pattern untuk covers (new + legacy `.bin`).
- `data-backup.mjs`: validasi backup menerima kedua pattern untuk cover references dan cleanup entries.
- `storage.mjs`: fallback copy+delete saat `rename()` gagal dengan `EXDEV` (cross-device mounts).

### Diperbaiki

- Cache aset perangkat (IndexedDB `maindulu-asset-cache`): validasi manifest/staging yang korup kini di-auto-heal dengan membuang entri/record tidak valid (bukan lagi menimbulkan error/warning "Manifest cache rusak." / "Reservation cache rusak." yang membuat sesi tampil "Dimainkan tanpa disimpan"), sehingga fallback ke unduhan jaringan lebih mulus.
- E2E backend Node kini lulus penuh 202/202: validasi descriptor player memakai catalog id saat `game.sha256`/`firmware.sha256` tidak tersedia (mencegah error "Descriptor aset player berbeda dari sumber sesi" dan tombol **Mulai bermain** tidak muncul), fixture cache memakai digest SHA-256 unik (tidak lagi `hash was destroyed` atau descriptor duplikat), dan assertion test usang (UUID/`sha256`) diselaraskan ke identitas katalog 64-hex.
- Test E2E browser dan backend diselaraskan dengan kontrak identitas katalog SHA-256 (`id = sha256`, 64-hex, tanpa kolom `sha256` pada game/BIOS/DTO): fixture `asset-cache-settings.ts` dan `asset-cache-storage.ts` memakai hash hex alih-alih UUID; semua assertion `.sha256` pada entri katalog/API diubah ke `.id`; etag conditional request (`if-none-match`) memakai `game.id`; asset fingerprint metadata jobs memakai `${game.id}:${game.size}`. `npm test` lulus 660/660, E2E backend upload/copy/publish berjalan normal tanpa error SQL "10 values for 11 columns".
- Tooltip tombol **Muat simpanan terakhir**, **Keluar game**, dan **Simpan & keluar** tidak lagi terpotong di tepi kanan player: label kini rata kanan seperti kontrol bawaan EmulatorJS di sisi yang sama.
- Cover download/promote gagal dengan `EXDEV: cross-device link not permitted` ketika external covers dir berada di mount point berbeda dari Docker volume. Sekarang menggunakan copy+delete sebagai fallback setelah rename gagal.
- Favorit/riwayat server tidak lagi menampilkan judul/cover lama setelah metadata auto-apply: live catalog merge diterapkan ke semua entri (termasuk local-only server-sourced), refresh live catalog tidak lagi digate `isAccountReady`, dan refetch saat navigasi `/favorit`/`/riwayat` digabung dengan data live catalog.
- Test deploy diperbarui agar sesuai format compose saat ini (tag image backend dan jumlah mount `read_only`/`create_host_path` untuk covers).
- Test `catalog-indexeddb-cache.spec.ts` memakai selector `getByRole('status', { name: 'Status cache ROM/BIOS' })` agar tidak bentrok dengan elemen `.player-asset-notice` lain.
- Test B4 (`library.spec.ts`) menunggu tombol favorit berubah menjadi "Hapus ... dari favorit" sebelum navigasi, sehingga `POST /api/me/favorites` selesai dan tidak ter-abort oleh `page.goto`.
- StrictMode player test (B3): fixture `player-strict.tsx` menambahkan prop wajib `registerBusyGuard` dan `onSavedExit`; host/bridge player menambah handshake `ping`/`ready` agar remount StrictMode tetap bisa melanjutkan saat pesan `ready` sudah terlewat.
- Migrasi v23 (`hash-based-catalog-identity`) tidak lagi kehilangan baris `game_metadata`, `game_metadata_field_sources`, dan `metadata_jobs` saat rebuild FK katalog. Backup/restore metadata dilakukan lewat tabel sementara tanpa FK karena `PRAGMA foreign_keys` tidak bisa diubah di dalam transaksi migrasi.
- Test unit/integration diselaraskan dengan kontrak identitas katalog SHA-256 (`id = sha256`, tanpa kolom `sha256` pada game/BIOS/DTO); parser admin catalog client menerima `existingId` 64-hex. `npm test` kembali lulus 660/660.

### Ditambahkan

- Cover tersimpan dalam subfolder platform (`data/covers/<platform>/`) seperti BIOS dan ROM: file cover baru dari upload manual atau auto-download ScreenScraper disimpan di `nes/`, `snes/`, `gb/`, `gba/`, `genesis/`, atau `psx/` sesuai console game. Path lama (flat) tetap didukung untuk backward compatibility.
- Cover menggunakan nama deterministik `<game_id>.<ext>` berdasarkan SHA-256 ROM (`games.id`) sebagai kunci penyimpanan, menggantikan UUID acak. Manual upload mempertahankan ekstensi asli dari filename jika valid PNG/JPEG/WebP dan sesuai MIME; ScreenScraper auto-download memakai ekstensi turunan MIME. File lama bernama UUID tetap dapat dibaca untuk kompatibilitas backward tanpa migrasi paksa.

### Diubah

- `storage.mjs`: `pathFor()` dan `open()` menerima parameter opsional `platform`; cover dipromote ke `{covers}/{platform}/{uuid}.{ext}` dan direktori platform dibuat otomatis. `promote()` membuat folder platform sebelum memindahkan file.
- `repository.mjs`: publish dan update cover meneruskan `consoleId` ke storage untuk penentuan subfolder platform.
- `worker.mjs`: auto-download cover dari ScreenScraper meneruskan `game.console_id` ke storage.
- `assets.mjs` dan `queries.mjs`: serve cover dan cek status meneruskan `console_id` sebagai platform ke `storage.open()`.
- `storage.mjs`: kunci deterministik `<game_id>.<ext>` untuk cover berdasarkan SHA-256 ROM (`games.id`) menggantikan UUID acak; `promote()` branch deterministic menangani rename/copy, fallback EXDEV, dan pembuatan subfolder platform. `coverKeyPattern` diperluas menerima `.jpg`. `entries('covers')` kini membaca file dari subfolder platform eksternal/internal.
- `repository.mjs`: publish dan update cover meneruskan `{ coverGameId: id }` ke storage untuk penamaan deterministik; publish menggunakan `file.sha256` sebagai game ID sebelum transaksi.
- `routes.mjs`: endpoint scan metadata menggunakan `?? true` pada `replaceLocked` agar default tidak ter-override oleh `undefined` saat body kosong.
- `worker.mjs`: auto-download cover dari ScreenScraper meneruskan `{ coverGameId: game.id }` ke storage untuk penamaan deterministik.
- `recovery.mjs`: validasi kunci cover menggunakan `coverKeyPattern`; recovery menerima entri folder platform dan file hash-named.

### Diperbaiki

- Cover deterministic naming (`<game_id>.png`) tidak lagi menolak replacement saat rescan: branch `promote()` deterministic kini menghapus file lama di path target sebelum rename, menggantikan pengecekan `lstat` yang melempar error "Storage katalog tidak aman".
- Endpoint scan metadata (`POST /api/admin/games/:id/metadata/scan`) tidak lagi meng-override default `replaceLocked = true` menjadi `undefined` saat body kosong; menggunakan nullish coalescing `?? true`.
- Test E2E `screenscraper-m5-backend.test.mjs`: assertion cover rescan diselaraskan dengan penamaan deterministik (key lama dan baru sama karena keduanya berbasis SHA-256 ROM).

### Ditingkatkan

- Struktur penyimpanan cover kini konsisten dengan BIOS (`data/bios/<platform>/`) dan ROM (`data/roms/<platform>/`), memudahkan manajemen, backup per-platform, dan integrasi dengan tool eksternal seperti RomM.
- `deploy/docker-compose.portainer.example.yml`: env var external dirs (`ROM_DIR`, `BIOS_DIR`, `COVERS_DIR`) dan bind mount untuk covers `/mnt/maindulu/covers` ditambahkan; header comment diperbarui dengan `MAIN_DULU_COVERS_PATH`.
- `deploy/docker-compose.external.yml` dan `docker-compose.shared.yml`: env var `MAIN_DULU_EXTERNAL_COVERS_DIR` serta volume bind mount `/mnt/maindulu/covers` ditambahkan agar cover dapat disimpan di direktori eksternal yang sama seperti ROM/BIOS.
- `deploy/portainer.env.example` dan `backend.env.example`: contoh path `MAIN_DULU_COVERS_PATH` dan komentar `MAIN_DULU_EXTERNAL_COVERS_DIR` ditambahkan untuk memudahkan konfigurasi.

### Verifikasi

## 0.7.1 — 2026-11-14

### Ditambahkan

- ScreenScraper kini mendukung hash ROM SNES **`.smc`**, baik upload langsung maupun satu anggota ZIP: header copier 512 byte dideteksi dari ukuran (`% 1024 === 512`) lalu dilewati untuk MD5/SHA-1 dan ukuran lookup, sementara SHA-256 aset tetap dihitung atas byte utuh sehingga identitas ROM/save/storage tidak berubah. CRC32, ukuran, dan validasi header/directory ZIP tetap mencakup seluruh anggota termasuk header. `.sfc` tetap raw; `.smc` pada console lain, `.fig`/`.swc`, 7z/RAR, dan ZIP multi-berkas tetap review.
- Antrean Metadata: kelompok **Format belum didukung** (`unsupported`, default mati) ditambahkan di dialog **Scan game tanpa metadata**, sehingga game yang sebelumnya ditolak karena format dapat dipindai ulang massal setelah dukungan format baru tersedia.
- **Favorit dan riwayat tersimpan di akun** (skema database 22): tabel `user_favorites` dan `user_history` menyimpan favorit/riwayat game server per akun. Endpoint baru `GET/POST/DELETE /api/me/favorites` dan `GET/POST/DELETE /api/me/history` (termasuk `DELETE /api/me/history` untuk hapus semua). Hanya game server (`source: 'server'`) yang disinkronkan; game lokal tetap memakai localStorage. Saat login, daftar dimuat dari server dan perubahan (toggle favorit, catat riwayat, hapus riwayat) disinkronkan via CSRF-protected API. Tamu dan mode statis tidak terpengaruh.

### Diubah

- Teks bantuan review metadata, README, dan dokumen milestone 0/6/7 diperbarui untuk mencerminkan dukungan `.smc` langsung/ZIP dan kelompok backfill baru.

### Diperbaiki

- iOS PS1 save-state freeze: mendeteksi WebGL context loss, resume AudioContext setelah load state, dan deteksi/main loop stall. Sekarang mengimplementasikan `resumeAudio()`, `watchGraphicsContext()`, `ensureRunningAfterLoad()`, listener resume per sentuh, dan resume overlay terkuat untuk memuat ulang di iOS (public/player/player.js). Memotong satu byte verifikasi checksum state (src/components/ServerStates.tsx) untuk mengurangi memori puncak di iOS.

### Verifikasi

- **660 tes unit/integrasi lulus**, build lulus. Perbaikan lama yang tertunda juga diselesaikan: versi `package-lock.json` diselaraskan ke 0.7.1, line ending `public/robots.txt` dikembalikan ke LF, dan tag image Docker Compose diperbarui ke 0.7.1.

## 0.7.0 — 2026-11-11

### Ditambahkan

- Tombol **Keluar game** dan **Simpan & keluar** di toolbar emulator, bersebelahan dengan fullscreen, untuk sesi akun maupun tamu. Simpan & keluar menjeda game, mengambil state sekali, menunggu commit terkonfirmasi, menjalankan final sync progres akun bila didukung, lalu kembali ke beranda sekali tanpa konfirmasi ganda. Akun memakai slot server khusus **100** (skema database **21**); tamu memakai key browser khusus `getBaseFileName() + '.maindulu-exit.v1.state'`. Slot manual 1-3, Autosave 99, dan state native tamu tidak berubah. Pemulihan eksplisit melalui kartu **Simpan & keluar** di Save state server atau tombol **Muat simpanan terakhir** untuk tamu; impor manual ke slot 99/100 ditolak. Kegagalan tidak menutup player dan menyediakan retry, unduh cadangan, kembali ke game, serta keluar darurat berkonfirmasi. Navigasi memakai izin sekali pakai terikat sesi; fullscreen tamu memakai `.player-shell` host agar dialog React tetap terlihat. Migrasi v21 mempertahankan baris, revisi, tombstone, dan index; backup format 2 skema 20 tetap dapat diverifikasi/dipulihkan. Verifikasi: **647 tes unit/integrasi**, build, 2 tes browser tamu, dan 1 tes browser akun lulus untuk NES/fceumm legacy; PS1/core lain belum diklaim untuk alur ini. [Rencana dan hasil](doc/rencana-simpan-dan-keluar-game.md#hasil-implementasi).
- Antrean Metadata: dialog **Scan game tanpa metadata** kini menyertakan kelompok **Dibatalkan** (opsional, default mati), sehingga scan yang dihentikan admin atau dibatalkan karena game/aset berubah dapat diantrekan ulang secara massal. API backfill menerima `cancelled` tanpa menyentuh hasil terminal lain. Verifikasi: 14 tes `tests/metadata-controls.test.mjs`, build, dan 28 skenario browser metadata lulus.
- Akun multi-origin pada satu backend melalui `MAIN_DULU_PUBLIC_ORIGINS` (daftar dipisah koma), misalnya HTTPS Cloudflare Tunnel + HTTP localhost. Konfigurasi singular tetap didukung dan digabung/dedup; Host/Origin dan CSRF tetap divalidasi, cookie `Secure` mengikuti origin setiap request, dan HTTP jaringan tetap memerlukan opt-in LAN tepercaya. Compose/Portainer, informasi backup dan [panduan HTTPS + lokal](doc/https-cloudflare-tunnel.md) diperbarui tanpa perubahan frontend/skema database. Verifikasi: **603 tes unit/integrasi**, build, dan **183 tes browser backend** lulus, termasuk proxy TLS lokal nyata; tunnel/domain produksi tidak diklaim telah diuji.
- Mode folder bersama RomM/maindulu (skema 18, opt-in `MAIN_DULU_EXTERNAL_WRITABLE=true`): upload admin dan scan memakai root ROM/BIOS yang sama; Hapus admin juga menjadwalkan penghapusan file fisik sumber. Save/akun tetap terpisah. Reservasi/exclusive-create mencegah overwrite, token retired dan verifikasi snapshot melindungi pengganti dari cleanup basi, serta adopsi gagal tidak menghapus file sumber. Kuota/free-space mencakup storage bersama dan staging. Overlay `deploy/docker-compose.shared.yml`, warning UI, migrasi dari read-only, dan [panduan Portainer](doc/koleksi-folder-bersama.md) ditambahkan. Default sumber eksternal tetap read-only tanpa opt-in; bukan sinkronisasi database RomM.
- Koleksi ROM/BIOS eksternal read-only (skema 17): env runtime `MAIN_DULU_EXTERNAL_ROM_DIR` / `MAIN_DULU_EXTERNAL_BIOS_DIR`, scan manual admin tanpa salin/upload ulang, pemetaan terpisah dari storage internal, proteksi DELETE/cleanup/recovery, serta validasi perubahan sumber sebelum ETag/download. Scan ulang byte identik menyambungkan file aktif yang hilang/dipindah ke ID lama tanpa mengganti metadata/save. Overlay Compose dan panduan migrasi Portainer tersedia; metadata/cover RomM tidak diimpor. [Panduan dan batas verifikasi](doc/koleksi-eksternal-read-only.md).
- ScreenScraper CHD PS1 serial auto-apply (Opsi A): metadata CHD `.chd` polos pada console `psx` dapat diterapkan otomatis bila serial disc dibaca via `rom-converto v0.24.0` dan provider mengembalikan **tepat satu kandidat** yang terkonfirmasi game PS1. Serial dikirim ke ScreenScraper sebagai `serialnum` tanpa hash/ukuran ROM; kandidat tunggal lolos gerbang `assessChdSerialEvidence` → `match_method = 'serial'`. Jika bukti tidak cukup (0/>1 kandidat, system mismatch, notGame, multi-support ROM, tool missing/invalid serial), hasil tetap `needs_review`. Kill switch `MAIN_DULU_CHD_SERIAL_AUTOAPPLY` (default `true`) mematikan auto-apply tanpa menonaktifkan lookup. Atribusi MIT `rom-converto`; dokumentasi privasi diperbarui: serial disc dikirim, bukan byte ROM. Verifikasi: **559 tes unit/integrasi** (termasuk 9 baru `rom-converto`, 8 `CHD policy`, 14 `CHD worker`, 2 `backup schema 14→15`), build, **browser E2E CHD serial** lulus. [Rancangan lengkap](doc/rencana-chd-serial-screenscraper.md).
- Storage ROM/BIOS mempertahankan nama dan ekstensi asli pada folder platform RomM: `roms/<platform>/<nama-asli>` dan `bios/<platform>/<nama-asli>` (skema 14, tabel pemetaan `catalog_asset_files`). Benturan nama pada platform yang sama ditolak dengan `CATALOG_FILENAME_CONFLICT` dan tidak pernah menimpa berkas; identitas NFC + case-fold mencegah benturan lintas Windows/Linux. Nama tidak aman (path separator, karakter terlarang, nama perangkat Windows, >240 karakter/255 byte UTF-8) ditolak. Edit metadata tidak mengganti nama fisik; aset UUID lama tetap dapat dibaca. Recovery, quota, cleanup, backup metadata, dan tes browser/unit diperbarui. Verifikasi: **518 tes unit/integrasi**, build, dan **169 tes browser backend** lulus. [Rancangan dan batas](doc/storage-nama-berkas-platform.md).
- ScreenScraper M7 ditutup pada cakupan ZIP32 satu ROM raw stored/deflate: GB/GBC dari anggota, hash pencarian terpisah dari SHA-256 aset, CRC/header/central-directory checks, streaming worker dengan batas byte/rasio/waktu/heap tanpa ekstraksi disk; dependensi MIT `yauzl` terpin 3.4.0. Review/apply ZIP GBC mempertahankan binding sistem/generation; nama fallback tetap manual. 7z/RAR, disc PS1, ZIP multi-berkas dan transformasi dump tetap unsupported untuk hash. Hasil akhir: **507 unit/integrasi**, build, **168 browser backend**, **66 statis dev + 66 produksi** lulus (107 skip khusus backend per mode statis). Default off, skema 13, byte/ID/save/cache tetap; smoke ZIP live dan Linux/Docker/HTTPS nyata tidak diklaim. [Bukti, percobaan gagal/ulang, privasi dan batas M7](doc/milestone-7-screenscraper-identifikasi.md).
- ScreenScraper M6 ditutup untuk pribadi/nonkomersial LAN: audit kuota/lease/redaksi/disable, fence setelah reservasi cover, kompatibilitas backup format 2 skema 9–12, provenance konservatif katalog lama, tes restart/delete/XSS/cache hit, dan runbook deployment/retry/restore/rollback. Tetap skema 13, default off, tanpa perubahan identitas ROM/save. Hasil akhir: **445 unit/integrasi**, build, **167 browser backend**, serta **66 statis dev + 66 produksi** lulus (106 skip khusus backend per mode statis). Smoke asli dan save/cache/backup diterima dari laporan manual operator; Docker/HTTPS nyata tidak diklaim. Kegagalan awal, jeda trace, dan pengulangan dicatat pada [laporan M6](doc/milestone-6-screenscraper-operasi.md).
- ScreenScraper M5: judul upload opsional, review kandidat/preview/apply/unlock per field, search/apply melalui antrean bersama, cooldown, dan polling Library/favorit/riwayat berbasis revision tanpa mengganggu sesi aktif. Skema 13 serta backup/restore diperbarui bersama. Verifikasi: 406 tes unit/integrasi, build, 31 tes browser backend dan 3 statis dev + 3 produksi lulus. Default tetap off; aktivasi nyata menunggu M6. [Audit, bukti dan batas](doc/milestone-5-screenscraper-ui.md).
- Cache IndexedDB ROM/BIOS upload backend, storage chunk atomik, fresh validation/hash, resolver/adapter Player tanpa perubahan engine, pengelola cache dan UX kegagalan. Default aktif hanya untuk database/profil baru; preferensi lama tidak dimigrasikan paksa. Bukti M0–M5 mencakup Edge/Windows/NES, restart browser dan transport sintetis sampai 500 MiB dengan HTTP cache nonaktif; bukan bukti gameplay CHD atau semua perangkat. [Rencana dan laporan](doc/rencana-cache-indexeddb-rom-bios.md).
- M6 selesai untuk penggunaan lokal/HTTP LAN: panduan pengguna/deployment, inspeksi IndexedDB dan rollback tanpa menghapus save; kill switch frontend build-time `VITE_ASSET_CACHE_DISABLED=true`, termasuk build arg kedua image/Compose. Pilihan pengguna dan pengelola hapus tetap dipertahankan. Verifikasi otomatis mencakup proses backend baru, origin terpisah, serta build darurat. Pengguna mengonfirmasi Docker backend diuji di mesin lain dan skenario manual CHD besar legal (cold/warm/restart browser, gameplay, progres lama) lulus; rincian konfigurasi/log belum dilampirkan. HTTPS reverse proxy dilewati/ditunda atas keputusan pengguna, bukan dinyatakan lulus atau klaim kesiapan publik; [hasil aktual/batas M6](doc/milestone-6-cache-indexeddb-rollout.md).

## 0.5.0 — 2026-11-04

### Ditambahkan

- HTTP cache ROM/BIOS upload backend dengan `Cache-Control: private, no-cache`, ETag SHA-256 tersimpan, serta conditional GET/HEAD 304 setelah validasi entri/file/storage. Weak tag, daftar validator, wildcard, dan input malformed diuji; Range/HEAD dan fallback penuh `If-Range` dipertahankan. Cover, redirect, API akun/save/metadata, dan error tetap `no-store`. Tes engine nyata memakai profil persisten/origin sama membuktikan transfer awal penuh lalu 0 byte body pada sesi kedua dan setelah restart browser, serta penolakan aset terhapus. Verifikasi 2026-11-04: **234 tes unit/integrasi**, build, dan **75 tes browser backend** lulus tanpa gagal/skip/retry browser. Tanpa migrasi database, perubahan identitas save, bundle engine, atau mode offline. Desain, bukti dan batas: [cache ROM/BIOS](doc/rencana-cache-rom-bios.md).
- Milestone 6 Admin/Library/BIOS ditutup pada 2026-11-04 dalam cakupan keamanan/regresi: matriks penolakan seluruh mutasi sebelum staging/reservasi, streaming ROM/BIOS/cover, junction aset, disk penuh parsial terkontrol, delete saat open, BIOS tepat 32 MiB dan duplikat konkuren. Browser membuktikan login/upload UI → tamu main → akun biasa menyimpan progres/state → edit → pulih → delete tanpa kehilangan save, serta alur BIOS ROM lokal/server/delete dan restore tombstone. Hasil akhir: **210 tes unit/integrasi**, build, **74 tes browser backend tanpa retry/skip**, dan **27 tes statis dev + 27 produksi** lulus (masing-masing 52 skenario backend dilewati). Matriks bukti, percobaan gagal dan batas: `doc/milestone-6-keamanan-regresi-katalog.md`. Verifikasi deploy Milestone 7 tetap terbuka.
- Backup **format 2** akun/save/progres dan metadata katalog aktif/tombstone pada skema 9, dengan deklarasi eksplisit `catalogAssets: "excluded"`. Berkas ROM/BIOS/cover tidak disalin; snapshot tidak membawa reservasi/cleanup dan tidak mengubah sumber. Verify tetap memeriksa blob save, integritas/count/path metadata, serta kompatibilitas format 1 skema 7/8/9 kosong. CLI dan UI admin menjelaskan cakupan ini. Panduan: `doc/backup-metadata-katalog.md`.
- Pemulihan eksplisit entri aktif yang berkasnya hilang melalui upload identik: console/SHA-256/ukuran harus cocok, ID/metadata/nama firmware lama tetap, storage key baru, dan metadata cover aktif tetap jika tidak diganti. Berkas sehat/rusak/unsafe tidak bisa ditimpa; pemulihan konkuren diperiksa ulang berdasarkan key lama dalam transaksi. Tes restore bersih → upload ulang UI → muat state/progres NES ditambahkan.
- Verifikasi revisi backup metadata: **198 tes unit/integrasi**, build, **72 tes browser backend lengkap** tanpa retry/skip, serta delapan pengulangan tes backup/save M8 lulus. Smoke statis dev/produksi masing-masing **8 lulus** dengan 7 skenario khusus backend dilewati. Percobaan timeout awal dan penyempurnaan koneksi SQLite dicatat pada panduan; tidak menutup seluruh Milestone 7/deploy atau mengklaim boot BIOS/core di luar fixture NES yang diuji.
- Milestone 7: konfigurasi volume Docker backend (`storage` pada `/var/lib/maindulu`, data di `/var/lib/maindulu/data`, root read-only + tmpfs), batas multipart/timeout/storage/izin tulis, dan dokumentasi reverse proxy sudah selaras pada `deploy/docker-compose.backend.yml` dan `deploy/README.backend.md` (tes unit konfigurasi lulus). Verifikasi restart/rebuild/recreate container nyata belum dijalankan karena Docker CLI tidak tersedia pada mesin verifikasi ini; persistensi data lintas restart proses Node diverifikasi oleh 210 tes unit/integrasi dan build lulus. Tidak mengklaim kesiapan deploy produksi.
- Milestone 5: `/library` beserta deep link backend, grid/pencarian/filter/urutan/pagination ber-URL, katalog API digabung demo bawaan tanpa perubahan ID, dan Jelajahi console berfokus pada platform. BIOS API dipaginasi lengkap per console untuk ROM lokal/server, dipilih eksplisit, menampilkan checksum server tanpa hashing ulang, dan diperiksa lagi sebelum launch. Favorit/riwayat upload memeriksa metadata terbaru; error/retry tidak menyamarkan backend gagal sebagai mode statis. Parser katalog tidak memakai batas favorit/riwayat. Tes membuktikan alur UI admin–Library–engine serta state/progres NES sesudah edit metadata/restart. Panduan dan batas: `doc/milestone-5-library-player.md`. Saat M5 ditutup backup katalog masih ditunda; kebijakan berikutnya direvisi menjadi backup metadata/save tanpa byte aset.
- Penutupan Milestone 5 pada 2026-11-03 dalam cakupan integrasi: **194 tes unit/integrasi**, build, **70 tes regresi browser backend** tanpa retry/skip, dan smoke katalog/Library akhir **11 lulus** setelah penambahan tes race BIOS. Mode statis dev/produksi masing-masing **24 lulus** dengan 6 skenario khusus backend dilewati. Tidak ada perubahan skema/engine/format save/ID lama; belum menjadi klaim backup koleksi, Docker/HTTPS, firmware proprietary, semua core, atau performa koleksi sangat besar.
- Fondasi Milestone 1 Admin/Library/BIOS: migrasi SQLite 7 untuk role `user`/`admin` (semua akun lama/baru default `user`), role publik pada respons akun dan parser frontend, guard admin berbasis role database terkini, serta `GET /api/admin/status` (401 tamu, 403 akun biasa).
- CLI terminal `npm run account:role -- username admin|user` untuk akun yang sudah ada, memakai data lock bersama server dan menolak maintenance eksklusif. Perubahan langsung berlaku pada sesi aktif tanpa mengubah identitas, kredensial, atau progres. Script ikut allowlist dan image backend; tidak tersedia pengelolaan role lewat frontend/API.
- Guard multipart opt-in per route dengan origin/cookie/CSRF tetap wajib sebelum parsing, tanpa mengubah tipe/batas API akun/save. Health capability `admin: true`, `gameCatalog: false`, `biosCatalog: false`; halaman admin, upload, dan katalog dinamis belum diimplementasikan.
- Tes role, bypass payload, pencabutan akses, migrasi akun/save/sesi lama, CLI/data lock, serta pelestarian role pada backup/restore. Panduan operasional: `doc/admin-role-akun.md`.
- Penutupan Milestone 1 dalam cakupan terverifikasi: **125 tes unit/integrasi**, **30 tes browser akun/state/progres NES** tanpa retry/skip, dan build lulus; discovery/tamu statis dev/produksi masing-masing 5 tes lulus. Bukan bukti Docker/HTTPS nyata atau gameplay semua core.
- Fondasi Milestone 2 Admin/Library/BIOS: migrasi SQLite 8 dengan tabel game/BIOS, UUID stabil, metadata cover, tombstone, dan duplikat unik per console + SHA-256 byte upload termasuk arsip. Storage privat ber-key acak dan staging streaming mengikuti `MAIN_DULU_DATA_DIR`, tanpa API upload/UI atau perubahan identitas save.
- `npm run storage:recover` untuk inspeksi offline; `npm run storage:recover -- --apply` membersihkan staging/orphan yang dikenali dengan exclusive data lock, tanpa menghapus aset aktif/save. Modul katalog dan CLI masuk allowlist image backend. Panduan: `doc/milestone-2-katalog-storage.md`.
- Penutupan Milestone 2 dalam cakupan persistence: **153 tes unit/integrasi**, build, dan **35 tes browser backend akun/discovery/state/progres NES** lulus tanpa retry/skip. Tes katalog mencakup konkurensi lintas proses, crash terkontrol, migrasi/rollback, proteksi storage, dan pengaman backup; belum membuktikan upload HTTP, gameplay katalog dinamis, Docker/HTTPS, atau disk penuh nyata.
- Milestone 3 Admin/Library/BIOS: API katalog publik/admin dengan pencarian/filter/pagination SQL; multipart streaming ROM/BIOS/cover sesudah guard admin/origin/CSRF; pemeriksaan ulang sesi/role saat commit; validasi raster PNG/JPEG/WebP lengkap, dimensi dan animasi; GET/HEAD/single range tanpa cache. URL ROM dan BIOS mempertahankan nama yang dibutuhkan engine, tanpa mount static direktori data atau perubahan player/engine/frontend.
- Skema SQLite 9 untuk reservasi upload bersama lintas proses dan antrean cleanup persisten: quota katalog terpisah, reserve disk, deadline upload, kompensasi gagal publikasi, delete tombstone + retry, restore ID lama dengan key baru, dan shutdown yang menunggu pekerjaan async. Konfigurasi diteruskan Compose; contoh reverse proxy dan kontrak HTTP ada di `doc/milestone-3-api-katalog.md`. Dependensi produksi baru: `@fastify/multipart` dan `sharp`.
- Penutupan Milestone 3 dalam cakupan backend: **183 tes unit/integrasi**, build, **37 tes browser backend** akun/save + smoke ROM upload/nama BIOS sintetis, serta **5 dev + 5 produksi** discovery/tamu statis lulus. Pengulangan smoke akhir 7/7; satu percobaan paralel dengan build gagal 404 saat `dist/` diganti, lalu pengulangan berurutan lulus. UI admin/Library, boot firmware nyata/semua core, Docker/Alpine/HTTPS, disk penuh fisik, dan backup koleksi belum diklaim.
- Milestone 4: halaman `/admin`, `/admin/games`, `/admin/bios` beserta HTML deep link backend dan menu khusus admin terkonfirmasi; daftar/pencarian/filter/pagination, upload streaming melalui XHR dengan progress pengiriman terpisah dari pemrosesan server, edit metadata/cover, delete berkonfirmasi, serta pemulihan ID lama melalui upload ulang eksplisit. Sesi/role/CSRF diperiksa sebelum upload; akses hilang menyembunyikan pengelolaan. Dialog responsif memakai fokus/Escape bersama, error storage/duplikat/sesi dan pembatalan ditampilkan jelas. Panduan: `doc/milestone-4-ui-admin.md`. Tanpa perubahan skema/player/engine/save, UI role, Library, atau backup koleksi.
- Penutupan Milestone 4 pada 2026-11-03 dalam cakupan UI: **189 tes unit/integrasi**, build, dan **62 tes browser backend** tanpa retry/skip lulus. Smoke akhir setelah penyempurnaan UI/client **18 lulus**; discovery/tamu statis dev/produksi masing-masing **6 lulus**. Sepuluh skenario admin mencakup CRUD/cover/restore ID, mobile/keyboard, sesi/role sebelum upload dan saat finalisasi, validasi/storage error, fase server nyata, dan pembatalan. Library, backup koleksi, Docker/HTTPS, boot BIOS nyata/semua core belum diklaim.

### Diubah

- Sesuai keputusan pengguna 2026-11-03, backup byte ROM/BIOS/cover dikeluarkan dari MVP; Milestone 7 menjadi backup metadata/save, deploy, dan dokumentasi. Katalog berisi data tidak lagi memblokir backup akun/save; restore bersih memerlukan upload ulang aset bila ingin bermain. Ini bukan klaim kesiapan produksi/container/HTTPS atau pemulihan koleksi lengkap.
- Pengaman historis Milestone 2: format 1 skema 8 mensyaratkan tabel/aset katalog kosong. Pada Milestone 3 syarat itu berlaku pada skema 9 beserta koordinasi upload/cleanup. Pengaman tersebut tetap berlaku untuk **verify/restore format 1 lama**, tetapi backup baru memakai format 2 metadata saja. Untuk skema 6 gunakan aplikasi lama terlebih dahulu; sumber backup tidak dimigrasikan otomatis.
- Setelah Milestone 3, capability `gameCatalog`/`biosCatalog` menjadi `true` untuk API, lalu dipakai UI pada Milestone 4–5. Recovery apply offline membersihkan koordinasi upload/cleanup mati; backup format 2 hanya membersihkan koordinasi pada snapshot, tidak pada sumber.

### Diperbaiki

- ROM/BIOS dari sumber eksternal tidak lagi ditolak (503) setelah host reboot hanya karena `ctime` berubah saat remount. Validasi aset eksternal kini memakai ukuran + `mtime`; `ctime` disimpan sebagai diagnostik tanpa mempengaruhi ketersediaan. Integritas byte tetap diverifikasi SHA-256 saat scan dan oleh player saat unduh. Tanpa migrasi skema; scan ulang tidak lagi diperlukan setelah reboot.
- Assertion regresi Library/progres/autosave memakai kontrak `saveIdentity` (`core-SHA256`) yang sudah ada, bukan ID katalog; runtime identitas save tidak diubah. Pencatat tes cache membaca header akhir `writeHead` agar metadata HEAD/304 yang dikirim langsung oleh Fastify tercatat bersama byte body server.
- Race gate data lock Windows saat penghapusan file masih pending mengembalikan `EPERM`, bukan `EEXIST`. Retry khusus Windows tetap terbatas pada jendela lama dan hanya masuk setelah exclusive create berhasil; permission failure permanen, namespace asing, lease aktif dan maintenance tetap fail-closed. Tes injeksi dan 20 pengulangan publikasi katalog lintas proses lulus. Tidak mengubah skema, engine, format save, atau identitas game.
- Regresi browser save: aktifkan tab yang sedang diuji, kurangi input CPU redundan dengan snapshot konflik tetap berbeda, tutup engine tab yang tidak diperlukan, dan gunakan handler DOM nyata pada toolbar native yang auto-hide sambil tetap menunggu persistence IndexedDB. Tidak menaikkan timeout/menambah retry atau mengubah runtime player/save untuk meluluskan tes.
- Koneksi pemeriksaan metadata backup ditutup sebelum koneksi snapshot SQLite asinkron dibuat, agar lifecycle statement/iterator/GC tidak memakai koneksi worker backup. Tes snapshot multi-halaman dengan GC paksa dan pengulangan browser backup/save ditambahkan/dijalankan, tanpa menaikkan timeout atau melonggarkan data lock. Hasil dan percobaan timeout awal dicatat di `doc/backup-metadata-katalog.md`.
- Sinkronisasi tes regresi browser save: verifikasi checksum tersimpan menggantikan teks status sementara, snapshot konflik dua tab dibuat benar-benar berbeda tanpa bergantung revisi awal tetap, konflik otomatis tidak menunggu klik tombol yang sudah dinonaktifkan, event toolbar menghindari race auto-hide/canvas, dan pembacaan state tamu menunggu write IndexedDB. Tidak mengubah runtime player/save atau batas keamanan untuk membuat tes lulus.

## 0.3.1 — 2026-10-25

### Ditambahkan

- Mode akun HTTP jaringan yang harus diaktifkan dengan `MAIN_DULU_ALLOW_INSECURE_HTTP=true` dan `MAIN_DULU_PUBLIC_ORIGIN` eksplisit. Hanya untuk LAN tepercaya: password, cookie sesi, kode pemulihan, dan save tidak terenkripsi. Default tetap localhost/HTTPS; Host/origin, CSRF, HttpOnly/SameSite, pembatasan akun dan kuota tidak dilemahkan. Startup menampilkan peringatan untuk mode HTTP ini; backup mencatat opsi tersebut sebagai informasi, bukan menerapkannya otomatis saat restore.
- Panduan Docker backend lengkap di `deploy/README.backend.md` dan contoh `deploy/backend.env.example`: deploy LAN tanpa domain/sertifikat, localhost, perpindahan ke HTTPS, env-file, build/recreate, firewall, volume, backup/restore offline, reset admin, update, dan troubleshooting. `deploy/README.md` kini membedakan backend dari Nginx statis.
- Panduan pemeriksaan dan karantina lock namespace container lama setelah semua pemilik berhenti, tanpa menghapus database/save/volume; penjelasan database lokal tidak otomatis diimpor ke image Docker dan perlunya backup/restore seluruh instalasi untuk migrasi.
- Tes regresi opt-in HTTP, konfigurasi fail-closed, cookie HTTPS/HTTP, origin/CSRF/sesi, serta penyalinan modul format save ke image runtime.

### Diubah

- Versi aplikasi, lockfile, dan tag image backend menjadi **0.3.1**, tanpa perubahan versi dependensi, skema SQLite **6**, engine **4.2.3**, atau format save.
- Dokumentasi akun/operasi menjelaskan pengecualian HTTP LAN eksplisit dan risikonya; file `.env`/`.env.*` lokal diabaikan Git.

### Diperbaiki

- Backend Docker gagal start dengan `Cannot find module '/app/src/lib/game-save-format.ts'`: modul bersama kini disalin secara eksplisit ke stage runtime, tidak hanya stage build.

## 0.3.0 — 2026-10-25

### Ditambahkan

- Opsi Docker backend Node.js 24 terpisah dari container Nginx statis: akun/save server, CLI admin/backup, volume privat untuk data dan lock, runtime non-root/read-only, healthcheck API, serta publish port localhost secara default. Konfigurasi/panduan tersedia di `deploy/Dockerfile.backend`, `deploy/docker-compose.backend.yml`, dan `deploy/README.backend.md`. Docker CLI belum tersedia pada lingkungan verifikasi ini; build/runtime container belum diklaim lulus.
- M8 selesai untuk penggunaan lokal: CLI `data:backup`, `data:verify`, dan `data:restore` untuk backup instalasi offline berformat folder + manifest SHA-256. Snapshot SQLite resmi dan blob aktif/cadangan M7 diverifikasi sebagai satu kumpulan; restore hanya ke folder baru, mempertahankan ID/revisi/receipt dan mencabut seluruh sesi. Lease antarproses mengecualikan maintenance dari server/reset admin tanpa menghapus dukungan koneksi bersama. Restore NES dibuktikan otomatis; pengguna mengonfirmasi progres PS1 terbaca setelah restore instalasi secara manual, bukan klaim seluruh game/card/varian. HTTPS belum diimplementasikan/diuji pengguna dan ditunda; akun jaringan belum dinyatakan siap. Panduan operasi/HTTPS/pembaruan dan matriks bukti: `doc/milestone-8-backup-operasi.md`. Tanpa enkripsi, scheduler, pruning, atau backup ROM/BIOS/aplikasi bawaan.
- M7: UI penyelesaian konflik state/progres dengan pilihan eksplisit dan cadangan versi tersisih; impor read-only save browser serta file native `.srm`/`.state`; restart player sebelum boot untuk progres server/impor. Pengelola cadangan lintas game menyediakan unduh/pulihkan/hapus, tanpa penghapusan otomatis. Metadata impor membedakan build tujuan yang dikonfirmasi dari build sumber yang tidak diketahui. NES legacy diverifikasi otomatis; pengguna mengonfirmasi tes PS1 M7 berhasil manual, dengan rincian cakupan/konfigurasi belum dicatat. Panduan dan keputusan persiapan: `doc/milestone-7-konflik-impor-save.md`.
- Migrasi SQLite versi 6: `save_backups` dan receipt `save_decisions` untuk keputusan idempoten, pemeriksaan revisi, kuota aktif+cadangan, serta pembersihan blob yang menghitung semua referensi. Bundle/fingerprint engine M6 tidak diubah.
- M6 selesai dalam cakupan terverifikasi: pemulihan progres asli game sebelum boot, pemeriksaan SRAM NES otomatis setiap 10 detik saat aktif, memcard aktif PS1, checksum/revisi, retry terbatas/idempoten, flush saat navigasi, status dan ekspor `.srm`, serta **Akun → Kelola progres game**. NES lulus otomatis; pengguna mengonfirmasi ekspor dan pemulihan PS1 dari server pada sesi/browser baru melalui Continue/Load dalam game, tanpa impor manual atau muat state M5. Seluruh game/card/varian PS1 belum diklaim. Gagal pengambilan awal menahan boot; konflik tidak ditimpa otomatis. Panduan dan hasil manual: `doc/milestone-6-progres-game.md`.
- Migrasi SQLite versi 5 untuk `game_saves` dan blob privat terpisah; paket M6 maksimal 8 MiB, kuota akun gabungan dengan state M5. Hook vendoring sinkron `EJS_mainduluBeforeBoot` memasang save setelah ekstraksi ROM tetapi sebelum `callMain`, tanpa mengubah persistence tamu.
- Save state server manual M5: tombol **Save state server** di toolbar emulator (di sebelah Import Save File) membuka overlay yang mem-pause permainan saat terbuka dan melanjutkan hanya permainan yang berjalan saat ditutup; tiga slot manual plus slot **Autosave** khusus (slot 99) dengan toggle dan interval (Nonaktif default, 30 detik, 1–15 menit) yang ditimpa otomatis saat aktif. Checksum/revisi, penyimpanan privat atomik, kuota terkonfigurasi dengan peringatan 80%, pengelola lintas game, serta unduhan cadangan dan retry eksplisit. Player akun terisolasi dari storage tamu; sinkronisasi save game/memcard tetap M6. Dukungan server dibuktikan otomatis pada NES.
- Migrasi SQLite versi 4: tabel `saves` dibangun ulang agar slot 99 (Autosave) diizinkan di CHECK constraint; data lama dipindahkan apa adanya.
- Dua patch vendoring engine baru: `togglePlaying` melaporkan transisi play/pause ke bridge (`EJS_onPlayPause` untuk jeda overlay dan gating autosave), dan `buildButtonOptions` menerima tombol bar kustom lengkap (displayName + icon + callback) yang upstream 4.2.3 menolak.
- Notifikasi autosave sederhana di pojok kanan atas player: proses simpan, konfirmasi tersimpan dari server, atau kegagalan. Notifikasi hasil hilang otomatis dan tetap tersedia saat fullscreen sesi akun.
- Pemulihan akun M4 tanpa email: reset dengan kode sekali pakai, penerbitan ulang setelah verifikasi password, dan `npm run account:reset -- <username>` untuk admin lokal dengan password tersembunyi. Reset merotasi kode dan mencabut seluruh sesi secara transaksional tanpa mengubah ID akun; cloud save belum termasuk.
- Kredit/attribution di footer aplikasi dan README: maindulu dirakit oleh
  [ArdiputraCode](https://github.com/ardiputracode/maindulu), kode full assisted
  by AI; engine emulator (EmulatorJS) dan core-nya milik pembuat aslinya.

### Diubah

- Versi aplikasi menjadi **0.3.0**, konsisten dengan lockfile, UI, dan tag image backend. Skema SQLite tetap **6**, engine tetap **4.2.3**.
- Build context Docker menggunakan allowlist sumber agar folder data/backup custom, environment privat, dan artefak host tidak ikut dikirim. Dua CLI administrasi disertakan secara eksplisit untuk image backend; image statis tetap seperti sebelumnya.
- Tombol native **Import Save File** sesi akun tetap disembunyikan; gunakan wizard impor eksplisit M7 agar tidak melewati cadangan/revisi server. Ekspor native dan impor tamu tetap tersedia. Muat state server memperingatkan kemungkinan SRAM/memcard lama ikut dipulihkan dan tersinkron ulang. Dukungan PS1 di luar skenario manual yang dikonfirmasi tetap percobaan, bukan klaim seluruh card/slot/multi-disk atau tes otomatis PS1 M7.
- Menu **Save States** di dalam gerigi emulator disembunyikan untuk akun maupun tamu. Tombol native Save State/Load State untuk tamu serta nilai dan mekanisme internal **System Save interval** tidak diubah.

### Diperbaiki

- Lease data mencatat identitas host/namespace PID. Proses tidak boleh membersihkan lease container/host lain berdasarkan PID lokal; namespace berbeda/tidak diketahui pada Linux ditahan untuk pemeriksaan operator. Ini tidak menggantikan kewajiban menghentikan server saat backup/restore offline.
- Pesan startup backend kini menyatakan kemampuan save server yang tersedia, bukan keterangan fondasi M2 yang sudah usang.
- Overlay **Save state server** tidak lagi menyusun seluruh bagian secara horizontal: satu dialog vertikal responsif, kartu slot manual/Autosave terpisah, status yang lebih jelas, serta navigasi Tab/Escape dan pemulihan fokus.
- Overlay save dan pengelola simpanan sesi akun kini tetap muncul saat fullscreen. Fullscreen mencakup pembungkus player bersama iframe, overlay, dan notifikasi; status tombol fullscreen engine mengikuti keadaan browser.

## 0.2.0 — 2026-10-23

### Ditambahkan

- Toggle **Layar lebar** di menu engine (Settings → Graphics Settings, pilihan
  Nyala/Mati dalam bahasa aplikasi): gambar 4:3 di-stretch mengisi kotak player
  16:9 tanpa menyentuh file ROM, input, atau save. Tidak berpengaruh saat kotak
  sempit (misalnya ponsel potret). Preferensi tersimpan di pengaturan maindulu
  dan diterapkan otomatis pada sesi berikutnya; kotak player ikut menjadi 16:9.
- Nomor versi tampil di halaman Pengaturan (`maindulu v…`), dibaca otomatis
  dari `package.json` saat build.

### Diubah

- Engine EmulatorJS 4.2.3 di-vendor ulang dari arsip asli terpinji SHA-256
  untuk memasang dua patch menu/hook Layar lebar. Daftar patch pada
  `third_party/emulatorjs/4.2.3/provenance.json` diperbarui; bundle dan sumber
  readable terekonstitusi secara identik dari `scripts/vendor-engine.mjs`.

### Diperbaiki

- Game gagal mulai dengan pesan "Failed to start game" ketika preferensi Layar
  lebar masih menyala dari sesi sebelumnya: pengamat ukuran kanvas lari saat
  kanvas belum tersangkut ke DOM pada urutan start engine. Regresinya tercakup
  di `tests/browser/app.spec.ts` (preferensi tersimpan + game tetap mulai).
