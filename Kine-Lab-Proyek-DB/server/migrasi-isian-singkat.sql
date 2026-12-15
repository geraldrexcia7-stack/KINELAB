-- Jalankan satu kali pada schema KineLab yang sudah digunakan aplikasi.
ALTER TABLE soal
  MODIFY COLUMN jenis ENUM('pilihan_ganda','isian_angka','isian_singkat') NOT NULL,
  MODIFY COLUMN kunci VARCHAR(255) NOT NULL;
