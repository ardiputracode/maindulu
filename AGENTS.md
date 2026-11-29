# Project Coding Guidelines

Instruksi ini berlaku untuk coding agent yang membuat, mengubah, atau melakukan refactor kode pada project ini, termasuk OpenCode dan Claude Code. Ikuti arsitektur serta konvensi project yang sudah ada. Kode aktual adalah sumber kebenaran utama.

## 1. Language Conventions

1. **Function, variable, class, module, dan parameter names:** Gunakan Bahasa Inggris yang jelas dan deskriptif.
2. **Komentar di dalam source code:** WAJIB menggunakan Bahasa Indonesia yang singkat, jelas, dan natural.
3. **Dokumentasi file, class, dan fungsi di source code:** Gunakan Bahasa Indonesia; pertahankan identifier dan istilah teknis dalam Bahasa Inggris.
4. **Error messages dan logs:** Gunakan Bahasa Inggris secara konsisten.
5. **Semua teks aplikasi yang terlihat pengguna:** WAJIB menggunakan Bahasa Inggris (termasuk buttons, labels, menus, placeholders, tooltips, dialogs, notifications, validation messages, status, onboarding, installer, dan help text).

### User-facing text exceptions

- Jangan menerjemahkan data pengguna, nama produk, nama file, konten eksternal, atau istilah resmi.
- Ikuti aturan lokalisasi project apabila secara eksplisit ditentukan.
- Hindari mengubah UI di luar scope pekerjaan hanya untuk menerjemahkan teks.

## 2. Mandatory File Header Comments (WAJIB)

**Setiap kali membuat file source code baru, agent WAJIB menambahkan komentar penjelasan di bagian atas file tersebut.** Aturan ini juga berlaku untuk file source code milik project yang diedit atau di-refactor: jika belum memiliki header yang memadai, tambahkan; jika sudah ada, tinjau dan perbarui agar akurat.

Header harus menjawab:

- **Tujuan:** File ini dibuat untuk apa?
- **Tanggung jawab:** Fitur, proses, atau komponen apa yang ditangani file ini?
- **Alur / integrasi penting (jika relevan):** Apa dependensi utama, input/output penting, atau efek sampingnya?

Persyaratan:

- Tulis **dalam Bahasa Indonesia**, menggunakan format komentar yang valid untuk bahasa pemrograman file terkait.
- Usahakan ringkas (umumnya **2–6 baris penjelasan**); tambah detail hanya jika diperlukan.
- Tempatkan sedekat mungkin dengan awal file, **setelah** shebang, encoding declaration, copyright/license header, atau directive khusus yang wajib berada di awal (misalnya `#Requires`). Jangan merusak sintaks atau urutan wajib bahasa tersebut.
- Jelaskan **perilaku aktual kode**, bukan rencana atau klaim yang belum diimplementasikan.
- Jangan membuat header generik seperti "File utilitas" tanpa menjelaskan tanggung jawab konkretnya.
- Jangan menduplikasi header. Perbarui header lama jika fungsinya berubah.
- **Pengecualian:** Jangan menyisipkan komentar pada format yang tidak mendukung komentar (contohnya JSON standar), generated/minified code, file vendor, atau file pihak ketiga. Jika diperlukan, tempatkan penjelasan pada dokumentasi terpisah yang sesuai.

### Contoh wajib: JavaScript / TypeScript

```javascript
/**
 * Tujuan: Mengelola sinkronisasi file dari direktori sumber ke tujuan.
 * Tanggung jawab: Memvalidasi path, menentukan perubahan, dan memverifikasi hasil salin.
 * Efek samping: Membuat atau memperbarui file di direktori tujuan.
 */
```

### Contoh wajib: PowerShell

```powershell
<#
Tujuan: Menjalankan proses sinkronisasi direktori berdasarkan konfigurasi pengguna.
Tanggung jawab: Memvalidasi path, memulai penyalinan, dan mencatat hasil verifikasi.
Efek samping: Mengubah konten direktori tujuan dan menghasilkan file log.
#>
```

## 3. Function, Method, and Logic Comments

### Dokumentasi fungsi

- WAJIB dokumentasikan fungsi/method yang **baru atau diubah** jika memiliki logika nontrivial, menerima parameter penting, dipakai oleh module lain, atau memiliki efek samping.
- Jelaskan **fungsi/kegunaan**, parameter penting, return value (jika ada), serta side effect atau error behavior yang relevan.
- Gunakan format dokumentasi idiomatis pada bahasa terkait, misalnya JSDoc, Python docstring, PowerShell comment-based help, atau XML documentation.
- Bahasa penjelasan: **Indonesia**. Identifier (`sourcePath`, `destinationPath`, `Promise`, `SHA-256`, dan sebagainya) tetap **English**.
- Fungsi yang sangat sederhana (misalnya getter satu baris) tidak perlu komentar panjang bila maksudnya sudah jelas dari nama.

### Komentar di tengah kode

- Tambahkan komentar sebelum **blok logika penting atau tidak langsung jelas**: validasi keamanan, proses bertahap, pemrosesan data, keputusan algoritma, fallback, error handling, cleanup, atau integrasi eksternal.
- Utamakan menjelaskan **alasan dan konteks (why)**, bukan mengulang sintaks (what) yang sudah jelas.
- Jangan mengomentari setiap baris atau membuat komentar repetitif.
- Saat mengubah logika, **perbarui atau hapus** komentar yang sudah tidak sesuai.

### Contoh fungsi dan komentar inline (JavaScript)

```javascript
/**
 * Menyalin file yang berubah dan memverifikasi integritas hasilnya.
 * @param {string} sourcePath - Path direktori sumber.
 * @param {string} destinationPath - Path direktori tujuan.
 * @returns {Promise<void>} Selesai setelah verifikasi berhasil.
 * @throws {Error} Jika penyalinan atau verifikasi gagal.
 */
async function syncChangedFiles(sourcePath, destinationPath) {
  // Validasi path sebelum operasi tulis untuk mencegah tujuan yang tidak aman.
  validatePaths(sourcePath, destinationPath);

  // Hindari penyalinan ulang jika konten file sudah identik.
  const changes = await findChangedFiles(sourcePath, destinationPath);
  await copyFiles(changes);

  // Pastikan file di tujuan cocok dengan sumber setelah proses salin.
  await verifyHashes(changes);
}
```

## 4. Modularity and Maintainability

1. **Single Responsibility:** Usahakan satu fungsi/class/module memiliki satu tanggung jawab utama; pecah jika benar-benar meningkatkan kejelasan.
2. **Separation of Concerns:** Pisahkan UI, business logic, data access, konfigurasi, dan integrasi eksternal saat relevan.
3. **Low Coupling, High Cohesion:** Minimalkan dependency tersembunyi dan global state; tempatkan kode terkait pada module yang sesuai.
4. **DRY dengan pertimbangan:** Gunakan ulang fungsi/helper yang ada; ekstrak duplikasi nyata, jangan membuat abstraksi yang tidak perlu.
5. **Readability:** Utamakan nama deskriptif, alur sederhana, dan struktur yang dapat dipahami developer lain.
6. **Clear Contracts:** Pastikan input, output, side effect, dan kegagalan fungsi mudah dipahami; pertahankan API yang sudah dipakai.
7. **Testability:** Pisahkan logika inti dari operasi I/O bila membantu testing; tambahkan/ubah test ketika behavior berubah.
8. **Safe Refactoring:** Hindari perubahan yang tidak terkait dengan permintaan dan jangan merusak behavior yang sudah berjalan.
9. **Accurate Documentation:** Sinkronkan komentar/header dengan implementasi sesungguhnya, bukan hanya dengan dokumentasi lama.
10. **Avoid Overengineering:** Jangan memecah setiap fungsi menjadi file terpisah tanpa alasan; pilih solusi tersederhana yang tetap mudah dirawat.

## 5. Mandatory Review Before Finishing

Sebelum melaporkan pekerjaan selesai, periksa file source code yang **dibuat atau diubah**:

- [ ] Ada **header penjelasan di bagian atas** setiap file yang dapat menerima komentar; header menjelaskan tujuan dan tanggung jawab aktual.
- [ ] Fungsi/method yang relevan memiliki dokumentasi **Bahasa Indonesia** dengan parameter, output, dan efek samping sesuai kebutuhan.
- [ ] Blok logika nontrivial memiliki komentar penjelas **Bahasa Indonesia**, tanpa komentar berlebihan.
- [ ] Nama identifier, error messages, logs, dan teks aplikasi untuk pengguna menggunakan **Bahasa Inggris** sesuai aturan.
- [ ] Struktur modular dan mudah dirawat tanpa overengineering.
- [ ] Komentar lama yang salah atau usang sudah diperbaiki/dihapus.
- [ ] Testing/checks yang relevan telah dijalankan jika tersedia; laporkan keterbatasan verifikasi secara jujur.

**Jangan menganggap tugas selesai hanya karena kode berjalan: dokumentasi header file dan komentar yang diwajibkan merupakan bagian dari deliverable.**

## 6. Workflow Skills dan Prioritas Aturan

Project ini memakai tujuh skill workflow: `token-discipline`, `project-qa`, `feature-planning`, `feature-workflow`, `bugfix-workflow`, `handoff`, dan `git-commit-push`. Bagian 6–9 mengatur cara memakainya.

- **Bagian 1–5 tetap berlaku di semua workflow** dan menang jika bertentangan dengan skill atau aturan di bagian 6–9, kecuali user menyatakan lain secara eksplisit.
- Header file, dokumentasi fungsi, dan komentar (bagian 2–3) pada file yang memang dibuat atau diubah adalah bagian dari deliverable, bukan scope creep. Jangan menyentuh file lain hanya untuk menambah header atau komentar. Saat mengedit file source, baca bagian atas file agar header bisa diperiksa.
- Review bagian 5 wajib dijalankan oleh `feature-workflow` dan `bugfix-workflow` sebelum melaporkan selesai, dan hasilnya masuk ke laporan akhir. `project-qa` read-only dan tidak mengubah file. `git-commit-push` tidak mengedit source code: jika file yang akan di-commit melanggar bagian 2–3, laporkan dan tanyakan dulu, jangan edit atau commit diam-diam.
- Prinsip modularitas (bagian 4) berlaku untuk kode yang dibuat atau diubah; jangan me-refactor kode yang tidak terkait.
- Jika sebuah skill tidak tersedia di sesi ini, tetap ikuti bagian 7–9.

### Memilih skill

| Tugas | Skill |
|---|---|
| Pertanyaan tentang cara kerja project (tanpa edit) | `project-qa` |
| Fitur besar, lintas-modul, berisiko, atau belum jelas (ambang batas ada di skill) | `feature-planning`, lalu tunggu persetujuan |
| Fitur kecil berisiko rendah, atau mengimplementasikan plan yang sudah disetujui | `feature-workflow` |
| Bug, error, crash, test gagal | `bugfix-workflow` |
| Pindah model/sesi atau melanjutkan pekerjaan | `handoff` (WRITE / READ) |
| Changelog, commit, push, hanya jika diminta eksplisit | `git-commit-push` (tidak muncul di daftar skill; muat lewat ID) |

## 7. Efisiensi Eksplorasi dan Eksekusi

Versi lengkapnya ada di skill `token-discipline`.

- Cari dulu (`rg`/grep) sebelum membuka file. Baca rentang kecil. Jangan membaca ulang file yang tidak berubah atau mengulang pencarian tanpa bukti baru.
- Jangan pernah membaca atau mencetak `.env`, credentials, key, atau token.
- Jika project memiliki skill `codebase-guide`, muat sekali sebelum mengeksplorasi kode untuk tugas yang butuh pengetahuan project, lalu ikuti petunjuknya soal skill atau reference khusus. Jangan memuatnya untuk commit, handoff, atau edit sepele. Jika isinya bertentangan dengan kode yang kamu baca, kode yang benar: laporkan drift-nya dan sarankan menjalankan workflow update skill.
- Buat perubahan terkecil yang menyelesaikan masalah. Tanpa refactor sampingan, tanpa dependency baru tanpa persetujuan, tanpa perluasan scope tanpa bertanya.
- Di Windows/PowerShell, tulis atau ubah file teks multi-baris dengan tool edit/write, bukan heredoc, redirect, atau `-replace` lewat shell. Jangan mengubah encoding atau akhir baris file yang sudah ada; periksa dengan `git diff` setelahnya.
- Di PowerShell 5.1 jangan memakai `&&` atau `||`, dan jangan menyambung langkah yang bergantung pada keberhasilan sebelumnya dengan `;`. Jalankan perintah satu per satu dan periksa hasilnya (`$LASTEXITCODE`) sebelum lanjut, terutama commit sebelum push.
- Cari command test/build/lint di repo (manifest, scripts, Makefile, CI); jangan mengarang command. Jalankan check tersempit dulu dan batasi output.
- Tanpa server long-running atau watch mode kecuali diminta. Tanpa command destruktif, deploy, atau perubahan data produksi tanpa persetujuan eksplisit.
- Jangan klaim sebuah check lulus jika tidak dijalankan.

## 8. Loop Guard

- Maksimal 3 fix attempt yang berbeda secara substansial per masalah. Menjalankan ulang check setelah perubahan nyata itu wajar; mengulang tanpa perubahan tidak. Memperbaiki header atau komentar bukan fix attempt.
- Berhenti jika: 3 attempt gagal, mengulang-balik edit yang sama (A → B → A), diff membesar tanpa kemajuan, atau keputusan/izin yang diperlukan belum ada.
- Saat berhenti: jangan ubah kode lagi, jangan menghapus atau melemahkan test agar lulus, lalu gunakan skill `handoff` (WRITE) atau laporkan tujuan, attempt, hipotesis, dan hal yang dibutuhkan.

## 9. Git

- Lakukan hanya aksi Git yang diminta user: "commit" bukan izin untuk push, dan "update changelog" bukan izin untuk commit. Ubah changelog hanya jika diminta atau diwajibkan kebijakan project.
- Jangan `git add .` atau `git add -A`. Jangan force-push, amend, rebase, atau reset kecuali diminta eksplisit.
- Jangan stage `.opencode/handoff.md`.
- Commit message ditulis dalam Bahasa Inggris, terdiri dari subject dan body (ringkasan perubahan plus bullet `Added:`, `Fixed:`, `Improved:` yang diambil dari staged diff), kecuali perubahannya sepele.
