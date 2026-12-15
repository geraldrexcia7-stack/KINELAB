# KineLab — Pembelajaran Interaktif Fisika

KineLab adalah aplikasi pembelajaran berbasis web untuk membantu siswa memahami konsep kinematika, terutama Gerak Lurus Beraturan (GLB) dan Gerak Lurus Berubah Beraturan (GLBB), melalui materi, simulasi, kelas, dan kuis.

Dokumen kebutuhan proyek: [SRS Pembelajaran Interaktif Fisika GLB dan GLBB.pdf](./SRS%20Pembelajaran%20Interaktif%20Fisika%20GLB%20dan%20GLBB.pdf).

## Isi proyek

- `index.html` — halaman utama, materi/simulasi, serta login dan registrasi.
- `dashboard.html` — dasbor siswa, guru, dan admin.
- `bantuan.html` — panduan penggunaan KineLab untuk tamu, siswa, dan guru.
- `CSS/` dan `JS/` — tampilan dan interaksi aplikasi.
- `Kine-Lab-Proyek-DB/server/` — server API Node.js dan skema database MySQL.
- `Kine-Lab-Proyek-DB/server/schema.sql` — skema untuk instalasi database baru.
- `Kine-Lab-Proyek-DB/server/migrasi-permintaan-kelas.sql` — migrasi untuk database lama yang belum memiliki fitur permintaan bergabung kelas.
- `Kine-Lab-Proyek-DB/server/migrasi-profil-pengguna.sql` — migrasi satu kali untuk menambahkan foto profil ke database yang sudah ada.
- `Kine-Lab-Proyek-DB/server/migrasi-lampiran-materi.sql` — migrasi satu kali untuk menambahkan metadata lampiran materi.
- `Kine-Lab-Proyek-DB/server/migrasi-isian-singkat.sql` — migrasi satu kali untuk menambahkan jenis soal isian singkat.

## Teknologi

- HTML, CSS, JavaScript
- Node.js dan Express
- Multer untuk menerima unggahan lampiran
- MySQL
- JWT untuk sesi login dan bcrypt untuk penyimpanan kata sandi

## Persiapan menjalankan aplikasi

### 1. Pasang kebutuhan

Pastikan komputer memiliki:

- Node.js **20.6 atau lebih baru**
- MySQL Server yang sedang berjalan
- MySQL Workbench (opsional, untuk mengimpor dan memeriksa database)

### 2. Buat database

Untuk instalasi baru:

1. Buka MySQL Workbench dan sambungkan ke server MySQL.
2. Buka dan jalankan `Kine-Lab-Proyek-DB/server/schema.sql`.
3. Secara default, skrip membuat dan memilih database bernama `kinelab`.

Nama database di konfigurasi aplikasi (`DB_NAME`) harus sama dengan database tempat tabel dibuat. Jika memakai nama database lain, sesuaikan perintah `CREATE DATABASE`/`USE` di bagian awal `schema.sql` sebelum menjalankannya.

Untuk database proyek yang sudah berisi tabel, **jangan jalankan ulang `schema.sql`**. Pilih database proyek yang benar di Workbench, lalu jalankan migrasi yang belum diterapkan:

- `migrasi-permintaan-kelas.sql` untuk fitur permintaan bergabung kelas.
- `migrasi-profil-pengguna.sql` untuk fitur foto profil. Jalankan file ini satu kali saja.
- `migrasi-lampiran-materi.sql` untuk fitur unggah file pada materi. Jalankan file ini satu kali saja.
- `migrasi-isian-singkat.sql` untuk jenis soal isian singkat. Soal isian angka yang sudah ada tetap didukung sebagai soal lama.

Server aplikasi menggunakan akun database yang dikonfigurasi di `.env`. Akun tersebut perlu memiliki izin `SELECT`, `INSERT`, `UPDATE`, dan `DELETE` pada database proyek. Gunakan akun dengan izin pengelolaan skema (misalnya `root`) hanya untuk menyiapkan atau memigrasikan database.

### 3. Konfigurasikan server

Buat file `.env` di folder `Kine-Lab-Proyek-DB/server/` dengan format berikut. Ganti semua nilai contoh; **jangan unggah atau bagikan file `.env` karena berisi rahasia**.

```env
DB_HOST=localhost
DB_USER=nama_user_database
DB_PASSWORD="password_database"
DB_NAME=kinelab
JWT_SECRET=ganti_dengan_secret_random_yang_panjang
ADMIN_EMAIL=admin@contoh.test
ADMIN_PASSWORD=ganti_dengan_password_admin_yang_kuat
```

`ADMIN_EMAIL` dan `ADMIN_PASSWORD` digunakan untuk menyiapkan satu akun Admin demo pertama. Jika password database mengandung karakter `#`, tetap letakkan nilainya di dalam tanda kutip.

### 4. Instal dependensi dan jalankan

Buka terminal VS Code di folder proyek, lalu jalankan:

```powershell
cd .\Kine-Lab-Proyek-DB\server
npm install
npm run dev
```
BUKA INI DI BROWSER GOOGLE CHROME/Edge : http://localhost:3000
Jika berhasil, terminal menampilkan alamat server. Buka **http://localhost:3000** di browser. Jangan membuka `index.html` langsung menggunakan alamat `file://`, karena aplikasi memerlukan server API.

### Menjalankan pada layanan hosting

Untuk layanan hosting Node.js, gunakan folder `Kine-Lab-Proyek-DB/server/` sebagai root aplikasi, `npm install` sebagai perintah instalasi, dan `npm start` sebagai perintah start. Server menggunakan port yang diberikan melalui `PORT`, atau port 3000 saat dijalankan lokal.

Atur `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, `ADMIN_EMAIL`, dan `ADMIN_PASSWORD` melalui pengaturan Environment Variables pada layanan hosting. Gunakan database MySQL yang dapat diakses dari layanan tersebut; jangan mengunggah `.env`. Jika layanan hosting menghapus file lokal saat deploy atau restart, siapkan penyimpanan persisten/eksternal untuk lampiran materi.

## Membuat dan menguji akun

### Akun Admin

Pilih salah satu cara berikut, hanya jika belum ada akun Admin:

1. **Melalui halaman registrasi:** pilih peran Admin dan gunakan email serta password yang sama dengan `ADMIN_EMAIL` dan `ADMIN_PASSWORD` di `.env`.
2. **Melalui terminal:** dari folder `Kine-Lab-Proyek-DB/server/`, jalankan `npm run admin`. Perintah ini membuat akun Admin berdasarkan konfigurasi `.env`.

Jangan jalankan cara kedua jika akun Admin sudah ada. Setelah masuk, Admin dapat mengelola akun, status, peran, mengatur ulang password pengguna, dan melihat aktivitas terbaru.

### Alur demo yang disarankan

1. Buka halaman utama sebagai tamu untuk melihat materi dasar dan simulasi. Materi dari guru hanya ditampilkan setelah masuk dengan akun.
2. Daftar sebagai **Guru**. Akun Guru langsung aktif dan masuk otomatis; buka tautan **Dasbor** untuk mengelola kelas.
3. Buat kelas, lalu catat kode kelas yang ditampilkan.
4. Daftar sebagai **Siswa**. Akun Siswa langsung aktif dan masuk otomatis.
5. Buka tautan **Dasbor** sebagai Siswa, lalu ajukan permintaan bergabung menggunakan kode kelas.
6. Kembali ke akun Guru dan setujui permintaan siswa tersebut.
7. Sebagai Guru, siapkan materi/soal/kuis untuk kelas. Sebagai Siswa, buka materi atau ikuti kuis kelas dan lihat progres/nilai.
8. Masuk sebagai Admin untuk mencoba pengelolaan pengguna dan log aktivitas.

Permintaan bergabung kelas siswa menunggu persetujuan Guru pemilik kelas. Pendaftaran Guru dan Siswa tidak menunggu persetujuan Admin. Siswa dapat melihat kelas yang telah disetujui di Ringkasan dan tab Kelas; foto serta nama akun Siswa/Guru dapat diubah lewat menu profil bundar di kanan atas dasbor dengan memilih **Pengaturan**. Menu tersebut juga menyediakan pilihan **Keluar**.

Pendaftaran yang berhasil akan langsung membuat pengguna masuk. Sesi disimpan di browser agar tetap aktif saat berpindah halaman atau membuka ulang situs; token login tetap memiliki masa berlaku dan situs akan meminta pengguna masuk kembali jika token sudah kedaluwarsa. Dropdown profil pada navbar halaman utama menyediakan **Dasbor** sesuai peran, **Pengaturan**, dan **Keluar**.

Guru dapat menulis isi materi, mengunggah lampiran, atau menggabungkan keduanya. Materi yang diterbitkan hanya dapat dilihat oleh siswa yang sudah masuk ke akun; tamu tidak dapat mengakses daftar materi maupun lampirannya. Tautan video YouTube di isi materi otomatis ditampilkan sebagai thumbnail yang dapat diklik. Jenis lampiran yang didukung: JPG/JPEG, PNG, MP3, MP4, PDF, Word (`.doc`/`.docx`), dan PowerPoint (`.ppt`/`.pptx`), maksimal 50 MB per file. Audio dan video dapat dibuka langsung di browser. File disimpan di `Kine-Lab-Proyek-DB/server/uploads/materi/`; sertakan folder ini saat mencadangkan materi yang telah diunggah.

## Alur utama per peran

| Peran | Fitur utama |
| --- | --- |
| Tamu | Melihat halaman utama, materi, dan simulasi yang tersedia. |
| Siswa | Mengajukan permintaan bergabung kelas, belajar dari materi kelas, mengikuti kuis, serta melihat nilai dan progres. |
| Guru | Membuat kelas, menyetujui/menolak permintaan siswa, mengelola materi dan bank soal, membuat kuis, serta memantau hasil belajar. |
| Admin | Mengelola akun dan status pengguna, mengatur ulang password, serta melihat log aktivitas. |

Password tidak dapat ditampilkan kembali. Admin dapat menetapkan password baru melalui tombol **Atur password** pada daftar pengguna.

## Jika aplikasi tidak dapat dijalankan

- Pastikan MySQL Server aktif dan nama database pada `DB_NAME` sama dengan schema yang digunakan.
- Pastikan `DB_HOST`, `DB_USER`, dan `DB_PASSWORD` di `.env` benar serta akun MySQL memiliki izin yang dibutuhkan.
- Pastikan `JWT_SECRET`, `ADMIN_EMAIL`, dan `ADMIN_PASSWORD` sudah diisi.
- Pastikan server dijalankan dari folder `Kine-Lab-Proyek-DB/server/`, sehingga Node.js membaca `.env` yang benar.
- Jika baru mengubah file `.env`, hentikan lalu jalankan ulang server.
- Jangan mengirim isi `.env` atau password ke orang lain saat meminta bantuan.
