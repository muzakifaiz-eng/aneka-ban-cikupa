# Pesan, Notifikasi, dan Promosi

## Kondisi saat ini
- Database berisi tabel toko, pembayaran, profil, dan peran; belum ada tabel atau halaman pesan, notifikasi, maupun promosi.
- Autentikasi, `profiles`, `user_roles`, guard admin, menu akun, dan sidebar admin yang sudah ada akan dipakai kembali.

## Tahap 1 — Pesan / Tanya Admin
- Tambahkan penyimpanan pesan pelanggan dan balasan admin dengan satu percakapan per pelanggan.
- Buat halaman pesan pelanggan dan kotak masuk/balasan di admin, lalu tambahkan tautannya pada menu yang sudah ada.
- RLS membatasi pelanggan ke percakapannya sendiri dan hanya admin yang dapat membaca serta membalas semua percakapan.

## Tahap 2 — Notifikasi
- Tambahkan notifikasi per penerima, halaman notifikasi, lonceng dengan jumlah belum dibaca, dan menu akun.
- Catat otomatis balasan admin serta perubahan status pesanan, pembayaran, dan refund; notifikasi layanan tidak bergantung pada preferensi promosi.
- Simpan pilihan promosi pada kolom tambahan profil yang sudah ada; penerima hanya dapat membaca notifikasi sendiri dan mengubah penanda baca.

## Tahap 3 — Promosi
- Buat halaman admin untuk membuat promosi, memilih semua pelanggan yang memilih ikut atau pelanggan tertentu, mengunggah banner, dan mengirim sekarang.
- Buat notifikasi penerima secara aman dan atomik, serta tampilkan jumlah terkirim dan dibaca.
- Pengiriman terjadwal tidak disertakan karena proyek belum memiliki penjadwal.

## Batasan dan pemeriksaan
- Tidak mengubah autentikasi, peran, produk, checkout, pembayaran, pesanan, atau fitur admin yang sudah ada di luar tautan/halaman baru.
- Tiap tahap akan lolos TypeScript dan build otomatis sebelum tahap berikutnya; verifikasi alur UI dan hak akses setelah migrasi masing-masing.
