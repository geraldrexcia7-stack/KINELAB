CREATE DATABASE IF NOT EXISTS kinelab CHARACTER SET utf8mb4;
USE kinelab;

CREATE TABLE pengguna (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  foto_profil MEDIUMTEXT NULL,
  hash_sandi VARCHAR(100) NOT NULL,
  peran ENUM('siswa','guru','admin') NOT NULL DEFAULT 'siswa',
  status ENUM('belum_verifikasi','aktif','nonaktif') NOT NULL DEFAULT 'belum_verifikasi',
  nama_kelas VARCHAR(30),
  persetujuan_wali BOOLEAN NOT NULL DEFAULT FALSE,
  gagal_login TINYINT NOT NULL DEFAULT 0,
  terkunci_sampai DATETIME,
  dibuat TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE token_email (
  token CHAR(64) PRIMARY KEY,
  id_pengguna INT NOT NULL,
  jenis ENUM('verifikasi','reset') NOT NULL,
  kedaluwarsa DATETIME NOT NULL,
  FOREIGN KEY (id_pengguna) REFERENCES pengguna(id) ON DELETE CASCADE
);
CREATE TABLE kelas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(60) NOT NULL,
  kode VARCHAR(10) NOT NULL UNIQUE,
  id_guru INT NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (id_guru) REFERENCES pengguna(id)
);
CREATE TABLE anggota_kelas (
  id_kelas INT, id_siswa INT,
  tanggal_gabung TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_kelas, id_siswa),
  FOREIGN KEY (id_kelas) REFERENCES kelas(id) ON DELETE CASCADE,
  FOREIGN KEY (id_siswa) REFERENCES pengguna(id) ON DELETE CASCADE
);
CREATE TABLE permintaan_anggota_kelas (
  id_kelas INT NOT NULL,
  id_siswa INT NOT NULL,
  status ENUM('menunggu','diterima','ditolak') NOT NULL DEFAULT 'menunggu',
  tanggal_pengajuan TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tanggal_keputusan TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id_kelas, id_siswa),
  KEY idx_permintaan_siswa_status (id_siswa, status),
  FOREIGN KEY (id_kelas) REFERENCES kelas(id) ON DELETE CASCADE,
  FOREIGN KEY (id_siswa) REFERENCES pengguna(id) ON DELETE CASCADE
);
CREATE TABLE materi (
  id INT AUTO_INCREMENT PRIMARY KEY,
  id_guru INT NOT NULL,
  judul VARCHAR(150) NOT NULL,
  topik ENUM('glb','glbb','parabola') NOT NULL,
  isi MEDIUMTEXT NOT NULL,
  terbit BOOLEAN NOT NULL DEFAULT FALSE,
  lampiran_nama VARCHAR(255) NULL,
  lampiran_kunci VARCHAR(64) NULL,
  lampiran_tipe VARCHAR(127) NULL,
  lampiran_ukuran INT UNSIGNED NULL,
  FOREIGN KEY (id_guru) REFERENCES pengguna(id)
);
CREATE TABLE progres_materi (
  id_siswa INT, id_materi INT,
  bagian_terakhir INT NOT NULL DEFAULT 0,
  selesai BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id_siswa, id_materi),
  FOREIGN KEY (id_siswa) REFERENCES pengguna(id) ON DELETE CASCADE,
  FOREIGN KEY (id_materi) REFERENCES materi(id) ON DELETE CASCADE
);
CREATE TABLE soal (
  id INT AUTO_INCREMENT PRIMARY KEY,
  id_guru INT NOT NULL,
  topik ENUM('glb','glbb','parabola') NOT NULL,
  jenis ENUM('pilihan_ganda','isian_angka','isian_singkat') NOT NULL,
  pertanyaan TEXT NOT NULL,
  pilihan JSON,
  kunci VARCHAR(255) NOT NULL,
  toleransi_persen DECIMAL(5,2) NOT NULL DEFAULT 1.00,
  pembahasan TEXT NOT NULL,
  dihapus BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (id_guru) REFERENCES pengguna(id)
);
CREATE TABLE kuis (
  id INT AUTO_INCREMENT PRIMARY KEY,
  id_kelas INT NOT NULL,
  judul VARCHAR(150) NOT NULL,
  batas_menit INT NOT NULL,
  kesempatan TINYINT NOT NULL DEFAULT 3,
  nilai_tuntas TINYINT NOT NULL DEFAULT 75,
  acak BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (id_kelas) REFERENCES kelas(id)
);
CREATE TABLE soal_kuis (
  id_kuis INT, id_soal INT, urutan INT NOT NULL,
  PRIMARY KEY (id_kuis, id_soal),
  FOREIGN KEY (id_kuis) REFERENCES kuis(id) ON DELETE CASCADE,
  FOREIGN KEY (id_soal) REFERENCES soal(id)
);
CREATE TABLE percobaan_kuis (
  id INT AUTO_INCREMENT PRIMARY KEY,
  id_siswa INT NOT NULL, id_kuis INT NOT NULL,
  mulai DATETIME NOT NULL, selesai DATETIME,
  nilai DECIMAL(5,2),
  FOREIGN KEY (id_siswa) REFERENCES pengguna(id) ON DELETE CASCADE,
  FOREIGN KEY (id_kuis) REFERENCES kuis(id)
);
CREATE TABLE jawaban (
  id_percobaan INT, id_soal INT,
  salinan_soal JSON NOT NULL,
  isi VARCHAR(255),
  benar BOOLEAN,
  PRIMARY KEY (id_percobaan, id_soal),
  FOREIGN KEY (id_percobaan) REFERENCES percobaan_kuis(id) ON DELETE CASCADE,
  FOREIGN KEY (id_soal) REFERENCES soal(id)
);
CREATE TABLE log_aktivitas (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  id_pengguna INT,
  aktivitas VARCHAR(255) NOT NULL,
  waktu TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_pengguna) REFERENCES pengguna(id) ON DELETE SET NULL
);
