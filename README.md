# IconContainer

HTML, CSS, dan JavaScript biasa. Tidak perlu build atau npm install.

## Menjalankan di komputer

    python3 -m http.server 8000

Lalu buka http://localhost:8000. Jangan buka index.html dengan klik dua kali, karena browser memblokir pembacaan content.json dari file lokal.

## Isi folder

| File | Isi |
| --- | --- |
| index.html | Kerangka halaman |
| style.css | Semua gaya, termasuk CMS |
| app.js | Kanvas, zoom, pencarian, kategori, halaman ikon, unduhan |
| cms.js | CMS untuk ikon, kategori, dan permintaan |
| content.json | Data ikon dan kategori |
| img/ | Gambar ikon |
| img/s/ | Salinan kecil (384 px) untuk kanvas, dibuat otomatis saat publish dari CMS |
| jszip.min.js | Pustaka JSZip 3.10.1 untuk "download all" |

## Menambah ikon tanpa CMS

Taruh PNG di img/, lalu tambahkan satu entri di `things` pada content.json dengan meniru yang sudah ada. Nama file hanya boleh memakai huruf, angka, tanda hubung, dan garis bawah. Isi `source` dengan link asalnya kalau ikon itu buatan orang lain: kredit muncul dan tombol unduhnya hilang.

## Tombol unduh

Tombol **Download Image** di halaman detail dan **download all** di kanvas muncul untuk ikon tanpa `source`. Ikon dengan `source` adalah karya orang lain: kreditnya tampil dan tombol unduhnya tidak ada. Di claude.ai unduhan memakai layanan `window.claude`, di hosting lain memakai unduhan browser biasa.

## Akses Admin & Authentication (Lokal, tanpa Firebase)

Halaman admin tersedia di **`#admin`** (atau **`#cms`**) dan disembunyikan dari pengunjung umum.

- **Pertama kali dibuka** di sebuah browser: Anda akan diminta membuat **username** dan **password** admin (password disimpan dalam bentuk hash **PBKDF2-SHA256** dengan salt di `localStorage`, tidak ada password hardcoded di kode situs).
- **Kunjungan berikutnya**: Login memakai username & password tersebut (sesi otomatis berakhir saat tab ditutup atau klik **Keluar**).
- **Ganti username / password**: klik tombol **Akun** di header CMS.
- **Penyimpanan & Export**: ikon, gambar (PNG/JPG/WebP/GIF maks 20 MB), kategori, dan request disimpan di **IndexedDB** browser. Klik **Export ZIP** untuk mengunduh `content.json` beserta folder `img/` agar bisa di-push ke GitHub dan tampil untuk semua pengunjung. Ikon berstatus Draft tidak ikut di-export dan hanya tersimpan di browser tersebut.

> **Catatan keamanan & keterbatasan situs statis:** Karena GitHub Pages tidak memiliki server backend, autentikasi lokal hanya mengunci tampilan UI di browser tersebut (bukan keamanan server-side) dan data baru tersimpan secara lokal sampai di-export & di-push ke GitHub. Jika nantinya membutuhkan keamanan server penuh dan sinkronisasi multi-pengguna otomatis, gunakan backend dengan autentikasi server.

## Publikasi dan pembaruan otomatis

- **Admin:** klik **Hubungkan GitHub** di CMS dan masukkan fine-grained token yang hanya punya akses ke repo ini dengan izin **Contents: Read and write**. Setelah itu setiap perubahan ikon Live dan kategori otomatis menjadi commit di `main`, lalu GitHub Pages men-deploy-nya. Token disimpan terenkripsi (AES-GCM) dengan password admin dan hanya dibuka selama login. Jangan pernah menaruh token di kode.
- **Pengunjung:** halaman mengecek `content.json` setiap 60 detik dan saat tab dibuka kembali, lalu menampilkan ikon baru tanpa muat ulang.
- Gambar dengan Source link thiings.co tidak ikut dikirim, karena lisensinya melarang pembagian ulang.
- GitHub Pages membatasi sekitar 10 build per jam, jadi upload banyak ikon sekaligus lewat **Import images**.

Repo dan branch tujuan diatur di `GH_API` dan `GH_BRANCH` pada local-backend.js.

## Statistik dan form Request (Supabase)

Kunjungan, ikon yang dilihat, unduhan, dan pesan dari form Request disimpan di Supabase tanpa cookie, lalu tampil di tab **Analytics** dan **Requests** pada CMS. Pengunjung hanya bisa menambah catatan, hanya akun admin yang bisa membacanya. Alamat IP tidak disimpan. Browser yang punya akun admin CMS tidak ikut dihitung.

1. Buat proyek di https://supabase.com, lalu buat user admin di **Authentication > Users**.
2. Jalankan isi supabase/setup.sql di **SQL Editor**. Kalau ada lebih dari satu user, isi dulu `admin_email` di skrip itu.
3. Isi `CLOUD_URL` dan `CLOUD_KEY` (publishable key) di app.js, lalu tambahkan alamat proyek ke `connect-src` di index.html. Jangan pernah memakai secret atau service_role key.

## Paste gambar

Di CMS, gambar yang di-copy bisa langsung di-paste (Ctrl+V atau Cmd+V). Di formulir ikon, gambarnya masuk ke ikon itu. Di daftar ikon, formulir ikon baru terbuka dengan gambarnya. Beberapa file sekaligus diproses seperti **Import images**.

## Kompresi gambar otomatis

Gambar yang di-upload lewat CMS diperkecil sampai sisi terpanjangnya 1024 piksel dan disimpan sebagai WebP kualitas 85%, langsung di browser. Transparansi tetap ada. File asli dipakai kalau hasilnya tidak lebih kecil, dan GIF atau gambar bergerak tidak diubah. Browser tanpa encoder WebP (misalnya Safari) tetap memakai PNG atau JPG. Pengaturannya `MAX_SIDE` dan `QUALITY` di local-backend.js.

## Content Security Policy

`index.html` membatasi asal skrip, gaya, gambar, dan koneksi lewat tag `<meta http-equiv="Content-Security-Policy">`. Kalau menambah layanan luar (misalnya Supabase atau analytics), tambahkan alamatnya di sana. Hapus tag itu kalau halaman ini dipublikasikan di claude.ai, karena skrip bawaannya bisa ikut terblokir.

## Pengaturan zoom

Fungsi `limits()` di app.js. Angka 3 pada `innerWidth/3/C` adalah jumlah ikon per baris saat zoom paling dekat.

## Lisensi gambar

Ikon di img/ berasal dari https://www.thiings.co dengan lisensi gratis: hanya untuk pemakaian pribadi non-komersial, kredit harus terlihat, dan file ikonnya tidak boleh dibagikan ulang. Kalau kode ini ditaruh di repo publik, keluarkan dulu folder img/.
