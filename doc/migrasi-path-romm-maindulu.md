# Migrasi Path RomM → maindulu (`/mnt/romm/*` → `/mnt/maindulu/*`)

Status: approved

## Goal and done-criteria

Ganti semua referensi path container internal `/mnt/romm/roms`, `/mnt/romm/bios`, dan `/mnt/romm/covers` menjadi `/mnt/maindulu/roms`, `/mnt/maindulu/bios`, dan `/mnt/maindulu/covers`. Tidak ada perubahan logika backend, skema database, atau kontrak API.

**Done-criteria:**
- Semua file YAML Compose, dokumentasi, dan tes assertion diperbarui ke path baru.
- `npm test` (Node unit) lulus tanpa modifikasi logic.
- `npm run build` (TypeScript + Vite) lulus.
- Tes deploy (`tests/deploy.test.mjs`) assertion path baru lulus.

## Out of scope
- Perubahan path host default di `.env` (operator mengisi manual).
- Migrasi instalasi existing; ini rename path container saja.
- Perubahan skema database atau logika backend.

## Chosen design

**Penggantian 1:1 pada string literal:**
| Lama | Baru |
|---|---|
| `/mnt/romm/roms` | `/mnt/maindulu/roms` |
| `/mnt/romm/bios` | `/mnt/maindulu/bios` |
| `/mnt/romm/covers` | `/mnt/maindulu/covers` |

Path ini adalah **target mount container** (bukan path host). Backend membaca `MAIN_DULU_EXTERNAL_ROM_DIR` dll. dari env runtime — nilai default di Compose diubah, tapi variabel env tetap sama. Tidak ada perubahan pada `server/config.mjs`.

## Alternatives considered
- `/var/lib/maindulu/*`: ditolak karena validasi `isWithin()` menolak path yang beririsan dengan `MAIN_DULU_DATA_DIR=/var/lib/maindulu/data`.
- `/srv/maindulu/*`: pola server-grade tapi tidak konsisten dengan konvensi existing project (`/mnt/`).

## Interfaces and data changes
Tidak ada perubahan interface atau data. Hanya string literal path di 5 file:
1. `deploy/docker-compose.external.yml` — env default + bind mount target (3 baris env, 3 baris target)
2. `deploy/docker-compose.shared.yml` — env default + bind mount target (3 baris env, 3 baris target)
3. `deploy/docker-compose.portainer.example.yml` — env default + bind mount target (2 baris env, 3 baris target)
4. `tests/deploy.test.mjs` — assertion string literal path (5 baris assertion)
5. Dokumentasi (`doc/*.md`, `CHANGELOG.md`) — referensi path di contoh YAML

## Tasks

- [x] **1. Ganti path di 3 file Compose** — files: `deploy/docker-compose.external.yml`, `docker-compose.shared.yml`, `docker-compose.portainer.example.yml` — verify: `grep '/mnt/maindulu/' deploy/*.yml` menghasilkan semua target/env; tidak ada `/mnt/romm/` tersisa.
- [x] **2. Ganti path di tes deploy** — files: `tests/deploy.test.mjs` — verify: `node --test tests/deploy.test.mjs` lulus (tes 5 dan 6 assertion path).
- [x] **3. Update dokumentasi** — files: `doc/koleksi-eksternal-read-only.md`, `doc/koleksi-folder-bersama.md`, `CHANGELOG.md`, `doc/rencana-aset-eksternal-tahan-remount.md` — verify: grep `/mnt/romm/` tidak menghasilkan hasil di doc/.
- [x] **4. Jalankan seluruh suite tes** — verify: `npm test` (660/660 lulus) + `npm run build` (lulus).

## Risks and open questions

1. **Instalasi existing**: Container yang sudah berjalan akan gagal mount bila path host tidak tersedia di `/mnt/maindulu/*`. Operator perlu update env-file dan redeploy.
2. **Dokumen pihak ketiga**: Panduan deployment eksternal (blog, tutorial) yang merujuk path lama tidak otomatis terupdate; tambahkan catatan migrasi di CHANGELOG.
3. **Portainer users**: Stack Portainer yang sudah ada perlu edit manual environment variables dan volume targets melalui Web UI.
