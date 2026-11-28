# Aplikasi Android maindulu

Shell Android tipis (Kotlin + WebView) untuk membuka instance maindulu yang
berjalan di Docker. Aplikasi tidak menggandakan kode web; seluruh katalog,
pintu masuk, player, dan save state tetap dilayani server.

## Prasyarat

- Android Studio dengan Android SDK 35 (compileSdk/targetSdk 35, minSdk 29).
- JDK 17.
- Instance maindulu yang bisa diakses perangkat, misalnya
  `http://192.168.1.10:7777` dari `deploy/docker-compose.yml` atau
  `deploy/docker-compose.backend.yml`.

## Build dan pasang

```powershell
cd android
.\gradlew.bat :app:assembleDebug
adb install -r app\build\outputs\apk\debug\app-debug.apk
```

Atau buka folder `android/` di Android Studio lalu jalankan konfigurasi `app`.
Unit test alamat server:

```powershell
cd android
.\gradlew.bat :app:testDebugUnitTest
```

## Konfigurasi server yang wajib cocok

Alamat yang dimasukkan di aplikasi harus berupa origin tanpa path, dan harus
diizinkan backend:

- Tambahkan origin tersebut ke `MAIN_DULU_PUBLIC_ORIGINS` (contoh
  `http://192.168.1.10:7777`). Backend menolak login/akun dengan HTTP 403 bila
  `Origin` permintaan tidak cocok.
- HTTP non-localhost memerlukan `MAIN_DULU_ALLOW_INSECURE_HTTP=true`; untuk
  akses di luar LAN gunakan HTTPS (misalnya Cloudflare Tunnel, lihat
  `doc/https-cloudflare-tunnel.md`).
- Hosting subpath tidak didukung karena runtime maindulu memakai URL
  root-absolute.

Aplikasi mengizinkan cleartext HTTP (`usesCleartextTraffic`) agar instance LAN
bisa dibuka, dan menampilkan peringatan bahwa koneksi `http://` tidak
terenkripsi.

## Perilaku save state

- Tamu: save state dan progres EmulatorJS tersimpan di IndexedDB/WebView
  perangkat. Data bertahan selama aplikasi tidak dibersihkan dan terikat pada
  origin server.
- Akun: save state manual/Autosave dan progres disimpan di server; sesi
  memakai cookie WebView yang di-flush saat aplikasi dijeda.
- Aplikasi mengingat alamat server terakhir dan selalu membuka beranda, bukan
  `/main` (halaman itu memang kosong setelah refresh). Save state dimuat lagi
  dari slot setelah game dijalankan.
- Ganti server berarti origin baru; save tamu pada origin lama tidak terlihat
  sampai alamat lama dipakai lagi.

## Batasan yang diketahui

- EmulatorJS berjalan di WebView perangkat, bukan di Chrome. Jika WebGL/WASM
  bermasalah, periksa lewat `chrome://inspect` (debug build mengaktifkan
  WebView debugging).
- Unduhan `blob:` (misalnya tombol unduh kode pemulihan) tidak didukung
  WebView; teks kode tetap bisa disalin dari textarea.
- Ekspor/impor berkas `.state`/`.srm` lewat dialog unduhan native belum
  tersedia. Impor lewat pemilih berkas pada halaman web tetap berfungsi.
- Tidak ada tanda tangan rilis atau konfigurasi Play Store; build rilis
  memerlukan keystore pribadi.
