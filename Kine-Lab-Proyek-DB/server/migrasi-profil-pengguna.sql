-- Jalankan satu kali pada schema KineLab yang sudah digunakan aplikasi.
ALTER TABLE pengguna
  ADD COLUMN foto_profil MEDIUMTEXT NULL AFTER email;
