-- Jalankan dengan schema KineLab yang digunakan aplikasi sebagai schema aktif.
CREATE TABLE IF NOT EXISTS permintaan_anggota_kelas (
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

UPDATE pengguna
SET status = 'aktif'
WHERE peran IN ('siswa', 'guru') AND status = 'belum_verifikasi';
