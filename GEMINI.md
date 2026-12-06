---
description: Otomatis buat git commit dengan pesan yang relevan setiap selesai mengeksekusi perubahan kode, tanpa melakukan git push.
---

# Workspace Rule: Auto Git Commit (Tanpa Push)

Setiap kali selesai mengeksekusi perubahan kode atau file untuk permintaan pengguna:

1. Periksa `git status` terlebih dahulu dan pastikan file sensitif (seperti `.env`) tidak ikut ter-stage.
2. Jalankan verifikasi yang relevan (misalnya `npm run lint` / `npm run build`) sebelum commit jika ada perubahan kode.
3. Stage perubahan yang relevan dan buat `git commit` dengan commit message yang jelas, deskriptif, dan mengikuti gaya Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, dll.).
4. **DILARANG** menjalankan `git push` kecuali pengguna secara eksplisit memintanya.
