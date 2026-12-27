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

## Akses Admin & Authentication (Firebase)

Halaman login admin tersedia di **`#admin`** (atau **`#cms`**) dan disembunyikan dari pengunjung umum. Tidak ada password yang disimpan di kode frontend—autentikasi dan keamanan data ditegakkan di server melalui **Firebase Auth**, **Firestore Security Rules**, dan **Storage Security Rules**.

### Langkah Setup
1. Buat project gratis (Spark) di [Firebase Console](https://console.firebase.google.com/).
2. Aktifkan **Authentication → Sign-in method → Email/Password**.  
   Buat akun admin Anda secara manual di tab **Users → Add user** (tidak ada form registrasi publik).
3. Aktifkan **Firestore Database**, lalu buka tab **Rules** dan tempel isi file `firestore.rules`. Publish.
4. Di Firestore, buat koleksi `admins` dengan Document ID = **UID user admin Anda** (dari tab Authentication → Users), lalu tambahkan field `role` (string) = `admin`.
5. Aktifkan **Storage**, lalu buka tab **Rules** dan tempel isi file `storage.rules`. Publish.  
   *(Catatan: Storage membatasi upload hanya untuk admin, tipe PNG/JPG/WebP/GIF, maksimal 5 MB.)*
6. Buka **Project Settings → General → Your apps → Web app**, salin objek `firebaseConfig` ke file `firebase-config.js`, lalu commit & push ke GitHub.
7. Buka `https://iqbalfatria.github.io/iconcontainer/#admin`, login dengan email & password admin, lalu kelola ikon, kategori, dan permintaan langsung di CMS.

> **Catatan keamanan:** Nilai di `firebase-config.js` memang bersifat publik (penanda project Firebase), bukan secret. Keamanan data berasal dari `firestore.rules` dan `storage.rules` yang memeriksa keberadaan dokumen `admins/{uid}`.

## Pengaturan zoom

Fungsi `limits()` di app.js. Angka 3 pada `innerWidth/3/C` adalah jumlah ikon per baris saat zoom paling dekat.

## Lisensi gambar

Ikon di img/ berasal dari https://www.thiings.co dengan lisensi gratis: hanya untuk pemakaian pribadi non-komersial, kredit harus terlihat, dan file ikonnya tidak boleh dibagikan ulang. Kalau kode ini ditaruh di repo publik, keluarkan dulu folder img/.
