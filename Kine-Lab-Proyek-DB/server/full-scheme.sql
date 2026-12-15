USE kinelab_app;

ALTER TABLE materi
  ADD COLUMN lampiran_nama VARCHAR(255) NULL,
  ADD COLUMN lampiran_kunci VARCHAR(64) NULL,
  ADD COLUMN lampiran_tipe VARCHAR(127) NULL,
  ADD COLUMN lampiran_ukuran INT UNSIGNED NULL;
SHOW COLUMNS FROM materi LIKE 'lampiran_%';