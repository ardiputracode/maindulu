# Aplikasi Android maindulu (WebView)
Status: approved

## Tujuan dan kriteria selesai
- Aplikasi Android native tipis yang membuka instance maindulu (Docker) di WebView.
- Alur utama: layar alamat server → validasi → muat maindulu → ingat alamat untuk peluncuran berikutnya.
- Save/load state emulator tetap berfungsi: tamu memakai IndexedDB WebView yang persisten, akun memakai save server lewat cookie sesi.
- Kriteria selesai: APK debug terpasang, login pintu masuk berhasil, game demo bisa dimainkan, save state tersimpan lalu termuat lagi setelah aplikasi ditutup total.
- Ukuran: satu modul `android/`, tanpa perubahan kontrak web/server.

## Di luar cakupan
- iOS, PWA/offline penuh, auto-discovery server (mDNS/QR), hosting subpath.
- Gamepad native / overlay kontrol buatan sendiri (memakai virtual gamepad EmulatorJS).
- Ekspor/impor berkas `.state`/`.srm` lewat unduhan native; impor lewat `<input type=file>` tetap didukung.
- Tanda tangan rilis, Play Store, CI.

## Desain terpilih
- Kotlin, satu `MainActivity`, XML view + Material, `minSdk 29`, `targetSdk 35`, package `io.github.ardiputracode.maindulu`; tanpa Compose dan tanpa dependency baru di sisi web.
- Layar setup: input alamat, tombol Hubungkan, daftar alamat terakhir, pesan galat. Normalisasi: tambah `http://` bila tanpa skema, wajib http/https, tolak kredensial/query/fragment, tolak path selain `/` (maindulu memakai URL root-absolute). Simpan ke `SharedPreferences` (`server_url`, `recent_urls`).
- WebView: JavaScript + DOM storage + database aktif, cookie diterima dan `flush()` saat pause, UA diberi sufiks ` MainduluAndroid/<versi>`, `setSupportMultipleWindows(false)`, mixed content ditolak, `usesCleartextTraffic=true` agar instance LAN `http://host:7777` bisa dibuka (ditandai sebagai koneksi tidak terenkripsi di layar setup).
- Navigasi: tautan beda host dibuka di browser eksternal (host sama tetap di WebView agar redirect http→https tidak keluar aplikasi); tautan same-host tetap di WebView. Tombol back: keluar fullscreen → `canGoBack()` → konfirmasi keluar. Blocker React Router tetap menangani konfirmasi saat di `/main`.
- Berkas: `WebChromeClient.onShowFileChooser` memakai SAF `ACTION_GET_CONTENT` (tipe dari `acceptTypes`, dukung multiple) untuk ROM/BIOS/save impor.
- Fullscreen: `onShowCustomView`/`onHideCustomView` + immersive mode; orientasi mengikuti sensor (kunci landscape dari web dibiarkan gagal dengan aman).
- Persistensi: profil WebView default tidak pernah dibersihkan otomatis; `allowBackup=false` agar data WebView besar tidak ikut cloud backup. Saat aplikasi dibuka lagi, muat `server_url` dan mulai dari beranda (bukan `/main`, yang memang kosong setelah refresh).
- Reset: menu "Ganti server" (hanya ganti origin) dan "Hapus data situs" (cookie, WebStorage, cache; IndexedDB dijelaskan tetap per-origin dan bisa dibersihkan lewat Setelan Android).

## Alternatif yang dipertimbangkan
- Capacitor/Cordova: menambah toolchain npm dan plugin, manfaat kecil untuk shell satu halaman. Ditolak.
- PWA/Add to Home Screen: tanpa input URL dan kontrol back/fullscreen/file-picker yang konsisten. Ditolak.

## Antarmuka dan perubahan data
- Tidak ada perubahan API web/server.
- Berkas baru: proyek Gradle `android/` (`app/src/main/java/.../MainActivity.kt`, `ServerUrl.kt`, `ServerPrefs.kt`, `WebAppHost.kt`), resource layout/theme, unit test JVM.
- Prefs: `server_url` (string origin), `recent_urls` (maks. 5, JSON).
- Konstrain server yang didokumentasikan: origin yang dipakai harus ada di `MAIN_DULU_PUBLIC_ORIGINS`; HTTP LAN memerlukan `MAIN_DULU_ALLOW_INSECURE_HTTP=true`, jika tidak login/akun akan ditolak 403.

## Tugas
- [x] 1. Scaffold proyek Gradle + manifest + tema — files: `android/settings.gradle.kts`, `android/build.gradle.kts`, `android/app/build.gradle.kts`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/res/**` — verify: `.\gradlew.bat :app:assembleDebug` menghasilkan `app-debug.apk` (12,8 MB).
- [x] 2. Model alamat server + preferensi + unit test — files: `ServerUrl.kt`, `ServerPrefs.kt`, `app/src/test/**` — verify: `.\gradlew.bat :app:testDebugUnitTest` lulus (12 kasus).
- [ ] 3. Layar setup dan state machine (setup/loading/web/error) — files: `MainActivity.kt`, `activity_main.xml`, `SetupController.kt` — verify: manual, alamat invalid ditolak dan alamat valid tersimpan. (kode selesai; menunggu perangkat)
- [ ] 4. Shell WebView: settings, cookie, progres, galat HTTP/SSL, tautan eksternal — files: `WebAppHost.kt`, `MainActivity.kt`, `AndroidManifest.xml` — verify: muat instance Docker, login pintu masuk, buka tautan lisensi. (kode selesai; menunggu perangkat)
- [ ] 5. File chooser SAF, fullscreen immersive, tombol back — files: `WebAppHost.kt`, `MainActivity.kt`, `res/layout/activity_main.xml` — verify: pilih ROM lokal, masuk fullscreen, back tidak menutup game tanpa konfirmasi. (kode selesai; menunggu perangkat)
- [ ] 6. Persistensi dan siklus hidup: flush cookie, restore alamat, ganti server, hapus data situs — files: `MainActivity.kt`, `ServerPrefs.kt`, `res/menu/main.xml` — verify: tutup paksa aplikasi lalu buka lagi, alamat kembali dan save state tamu masih ada. (kode selesai; menunggu perangkat)
- [x] 7. Dokumentasi build/pemakaian + gitignore — files: `doc/aplikasi-android.md`, `.gitignore` — verify: `git status` hanya memuat berkas yang direncanakan (plus perubahan `.opencode/` di luar pekerjaan ini).
- [ ] 8. Smoke test end-to-end di perangkat — verify: main game, simpan slot, keluar, buka lagi, muat slot; ulangi untuk akun (save server). (belum ada perangkat/emulator terhubung)

## Risiko dan pertanyaan terbuka
- EmulatorJS (WASM/WebGL/audio) belum diuji di WebView perangkat ini; jika gagal, diagnosis lewat `chrome://inspect` dan rencana cadangan membuka instance di Chrome.
- Konfigurasi origin backend bisa menolak alamat LAN yang dimasukkan pengguna; pesan galat aplikasi harus menunjuk ke `MAIN_DULU_PUBLIC_ORIGINS`/`MAIN_DULU_ALLOW_INSECURE_HTTP`.
- Kuota/eviction IndexedDB WebView untuk save PS1 besar tidak dijamin; save akun/server adalah jalur durabel.
- Interaksi tombol back dengan blocker React Router bisa menyisakan riwayat tidak konsisten; bila terjadi, back di `/main` ditangani dialog native.
- Unduhan `blob:` (kode pemulihan) tidak berfungsi di WebView; teks tetap bisa disalin dari textarea.
