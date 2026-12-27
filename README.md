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
| jszip.min.js | Pustaka JSZip 3.10.1 untuk "download all" |

## Menambah ikon tanpa CMS

Taruh PNG di img/, lalu tambahkan satu entri di `things` pada content.json dengan meniru yang sudah ada. Nama file hanya boleh memakai huruf, angka, tanda hubung, dan garis bawah. Isi `source` dengan link asalnya kalau ikon itu buatan orang lain: kredit muncul dan tombol unduhnya hilang.

## Yang hanya jalan di claude.ai

CMS, form Request, laporan gambar, dan tombol unduh memakai layanan bawaan claude.ai (`window.claude`). Di hosting lain situs tetap tampil dari content.json, tetapi bagian itu tidak aktif. Untuk mengaktifkannya, ganti pemanggilan `use('db')`, `use('assets')`, `use('user')`, dan `use('downloads')` di fungsi `start()` pada app.js dengan backend sendiri, misalnya Supabase atau Firebase.

## Pengaturan zoom

Fungsi `limits()` di app.js. Angka 3 pada `innerWidth/3/C` adalah jumlah ikon per baris saat zoom paling dekat.

## Lisensi gambar

Ikon di img/ berasal dari https://www.thiings.co dengan lisensi gratis: hanya untuk pemakaian pribadi non-komersial, kredit harus terlihat, dan file ikonnya tidak boleh dibagikan ulang. Kalau kode ini ditaruh di repo publik, keluarkan dulu folder img/.
