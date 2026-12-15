const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const multer = require("multer");

const JENIS_SOAL = ["pilihan_ganda", "isian_angka", "isian_singkat"];
const TOPIK = ["glb", "glbb", "parabola"];
function validMp3Frame(file, offset) {
  if (file.length < offset + 4) return false;
  const header = file.readUInt32BE(offset);
  const version = (header >>> 19) & 0x3;
  const layer = (header >>> 17) & 0x3;
  const bitrate = (header >>> 12) & 0xf;
  const sampleRate = (header >>> 10) & 0x3;
  return ((header >>> 21) & 0x7ff) === 0x7ff
    && version !== 1 && layer !== 0
    && bitrate !== 0 && bitrate !== 15
    && sampleRate !== 3;
}

function validMp3(file) {
  let offset = 0;
  if (file.subarray(0, 3).toString() === "ID3") {
    if (file.length < 10 || file[3] < 2 || file[3] > 4) return false;
    const size = file.subarray(6, 10);
    if ([...size].some((byte) => (byte & 0x80) !== 0)) return false;
    const ukuranTag = (size[0] << 21) | (size[1] << 14) | (size[2] << 7) | size[3];
    offset = 10 + ukuranTag + ((file[5] & 0x10) ? 10 : 0);
  }
  return validMp3Frame(file, offset);
}

const JENIS_LAMPIRAN = {
  ".pdf": { mime: "application/pdf", valid: (file) => file.subarray(0, 5).toString() === "%PDF-" },
  ".doc": { mime: "application/msword", valid: (file) => file.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) },
  ".docx": { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", valid: (file) => file.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) },
  ".ppt": { mime: "application/vnd.ms-powerpoint", valid: (file) => file.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) },
  ".pptx": { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", valid: (file) => file.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) },
  ".png": { mime: "image/png", valid: (file) => file.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  ".jpg": { mime: "image/jpeg", valid: (file) => file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff },
  ".jpeg": { mime: "image/jpeg", valid: (file) => file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff },
  ".mp3": { mime: "audio/mpeg", valid: validMp3 },
  ".mp4": { mime: "video/mp4", valid: (file) => file.length >= 12 && file.subarray(4, 8).toString() === "ftyp" }
};

function idPositif(value, nama = "ID") {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw Object.assign(new Error(`${nama} tidak valid.`), { kode: 400 });
  return id;
}

function teks(value, nama, maks, wajib = true) {
  if (typeof value !== "string" || (wajib && !value.trim()) || value.length > maks) {
    throw Object.assign(new Error(`${nama} wajib diisi dan maksimal ${maks} karakter.`), { kode: 400 });
  }
  return value.trim();
}

function nomor(value, nama, min, max) {
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max) {
    throw Object.assign(new Error(`${nama} harus bernilai ${min} sampai ${max}.`), { kode: 400 });
  }
  return result;
}

function bilanganBulat(value, nama, min, max) {
  const result = nomor(value, nama, min, max);
  if (!Number.isInteger(result)) throw Object.assign(new Error(`${nama} harus berupa bilangan bulat.`), { kode: 400 });
  return result;
}

function validasiMateri(body, adaLampiran = false) {
  const judul = teks(body.judul, "Judul materi", 150);
  const isi = teks(body.isi === undefined || body.isi === null ? "" : body.isi, "Isi materi", 200000, false);
  if (!TOPIK.includes(body.topik)) throw Object.assign(new Error("Topik materi tidak dikenal."), { kode: 400 });
  if (!isi && !adaLampiran) throw Object.assign(new Error("Isi materi atau file lampiran wajib disertakan."), { kode: 400 });
  if (typeof body.terbit !== "undefined" && typeof body.terbit !== "boolean") {
    throw Object.assign(new Error("Status terbit harus berupa pilihan ya atau tidak."), { kode: 400 });
  }
  return { judul, isi, topik: body.topik, terbit: body.terbit === true };
}

function validasiSoal(body) {
  const pertanyaan = teks(body.pertanyaan, "Pertanyaan", 2000);
  const pembahasan = teks(body.pembahasan, "Pembahasan", 5000);
  if (!TOPIK.includes(body.topik)) throw Object.assign(new Error("Topik soal tidak dikenal."), { kode: 400 });
  if (!JENIS_SOAL.includes(body.jenis)) throw Object.assign(new Error("Jenis soal tidak dikenal."), { kode: 400 });

  let pilihan = null;
  const kunci = teks(String(body.kunci ?? ""), "Kunci jawaban", 255);
  let toleransi = 0;
  if (body.jenis === "pilihan_ganda") {
    if (!Array.isArray(body.pilihan) || body.pilihan.length < 2 || body.pilihan.length > 6) {
      throw Object.assign(new Error("Pilihan ganda harus memiliki 2 sampai 6 pilihan."), { kode: 400 });
    }
    pilihan = body.pilihan.map((item, index) => teks(item, `Pilihan ${index + 1}`, 255));
    if (new Set(pilihan).size !== pilihan.length || !pilihan.includes(kunci)) {
      throw Object.assign(new Error("Pilihan harus unik dan kunci jawaban harus cocok dengan salah satunya."), { kode: 400 });
    }
  } else if (body.jenis === "isian_angka") {
    if (!Number.isFinite(Number(kunci))) throw Object.assign(new Error("Kunci soal isian harus berupa angka."), { kode: 400 });
    toleransi = nomor(body.toleransi_persen ?? 1, "Toleransi jawaban", 0, 100);
  }

  return { pertanyaan, pembahasan, topik: body.topik, jenis: body.jenis, pilihan, kunci, toleransi };
}

function hitungJawaban(soal, jawaban) {
  if (jawaban === "") return false;
  if (soal.jenis === "pilihan_ganda") return jawaban.trim() === soal.kunci;
  if (soal.jenis === "isian_singkat") {
    const normalisasi = (nilai) => nilai.trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
    return normalisasi(jawaban) === normalisasi(soal.kunci);
  }
  const angkaJawaban = Number(jawaban.trim().replace(",", "."));
  const angkaKunci = Number(soal.kunci);
  if (!Number.isFinite(angkaJawaban)) return false;
  return Math.abs(angkaJawaban - angkaKunci) <= Math.abs(angkaKunci) * soal.toleransi_persen / 100;
}

module.exports = function learningRoutes({ express, db, gagal, rute, catat, butuhPengguna }) {
  const routes = express.Router();
  const siswa = express.Router();
  const guru = express.Router();
  const direktoriLampiran = path.join(__dirname, "uploads", "materi");
  const aksesGuru = (req, res, next) => req.user.peran === "guru"
    ? next()
    : res.status(403).json({ pesan: "Fitur ini khusus guru." });
  const aksesSiswa = (req, res, next) => req.user.peran === "siswa"
    ? next()
    : res.status(403).json({ pesan: "Fitur ini khusus siswa." });
  const terimaLampiran = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024, files: 1, fields: 5, fieldSize: 800000, parts: 6 },
    fileFilter(req, file, selesai) {
      const tipe = JENIS_LAMPIRAN[path.extname(file.originalname).toLowerCase()];
      const tipeZipOffice = [".docx", ".pptx"].includes(path.extname(file.originalname).toLowerCase());
      const tipeTidakCocok = file.mimetype && file.mimetype !== tipe?.mime
        && file.mimetype !== "application/octet-stream" && !(tipeZipOffice && file.mimetype === "application/zip");
      if (!tipe || tipeTidakCocok) {
        return selesai(gagal(400, "Jenis file tidak didukung. Gunakan JPG, PNG, MP3, MP4, PDF, Word, atau PowerPoint."));
      }
      selesai(null, true);
    }
  }).single("lampiran");
  function parseLampiran(req, res, next) {
    terimaLampiran(req, res, (error) => {
      if (!error) return next();
      if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ pesan: "Ukuran lampiran maksimal 50 MB." });
      if (error instanceof multer.MulterError) return res.status(400).json({ pesan: "Lampiran tidak dapat diproses." });
      next(error);
    });
  }
  function nilaiFormBoolean(value, nama) {
    if (value === true || value === "true") return true;
    if (value === false || value === "false" || typeof value === "undefined") return false;
    throw gagal(400, `${nama} tidak valid.`);
  }
  async function simpanLampiran(file) {
    if (!file) return null;
    const ekstensi = path.extname(file.originalname).toLowerCase();
    const tipe = JENIS_LAMPIRAN[ekstensi];
    if (!tipe || !tipe.valid(file.buffer)) throw gagal(400, "Isi file tidak cocok dengan jenis file yang dipilih.");
    const namaAsli = file.originalname.replace(/\\/g, "/").split("/").pop().slice(0, 255);
    if (!namaAsli) throw gagal(400, "Nama file lampiran tidak valid.");
    const kunci = `${crypto.randomUUID()}${ekstensi}`;
    await fs.mkdir(direktoriLampiran, { recursive: true });
    await fs.writeFile(path.join(direktoriLampiran, kunci), file.buffer, { flag: "wx" });
    return { nama: namaAsli, kunci, tipe: tipe.mime, ukuran: file.size };
  }
  async function hapusFileLampiran(kunci) {
    if (!kunci) return;
    if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.(pdf|doc|docx|ppt|pptx|png|jpe?g|mp3|mp4)$/i.test(kunci)) {
      throw new Error("Kunci file lampiran di database tidak valid.");
    }
    try {
      await fs.unlink(path.join(direktoriLampiran, kunci));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  async function kirimLampiran(res, materi) {
    if (!materi.lampiran_kunci) throw gagal(404, "Lampiran tidak tersedia.");
    if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.(pdf|doc|docx|ppt|pptx|png|jpe?g|mp3|mp4)$/i.test(materi.lampiran_kunci)
        || !materi.lampiran_nama || !Object.values(JENIS_LAMPIRAN).some((tipe) => tipe.mime === materi.lampiran_tipe)) {
      throw gagal(404, "Lampiran tidak tersedia.");
    }
    const filePath = path.join(direktoriLampiran, materi.lampiran_kunci);
    try {
      await fs.access(filePath);
    } catch (error) {
      if (error.code === "ENOENT") throw gagal(404, "File lampiran tidak ditemukan di server.");
      throw error;
    }
    const inline = materi.lampiran_tipe === "application/pdf"
      || materi.lampiran_tipe.startsWith("image/")
      || materi.lampiran_tipe.startsWith("audio/")
      || materi.lampiran_tipe.startsWith("video/");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(materi.lampiran_nama)}`);
    res.type(materi.lampiran_tipe);
    res.sendFile(filePath);
  }

  routes.get("/api/materi", butuhPengguna, aksesSiswa, rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT m.id, m.judul, m.topik, m.isi, m.lampiran_nama, m.lampiran_tipe, m.lampiran_ukuran
       FROM materi m
       WHERE m.terbit = TRUE
         AND EXISTS (
           SELECT 1
           FROM anggota_kelas a
           JOIN kelas k ON k.id = a.id_kelas AND k.aktif = TRUE
           WHERE a.id_siswa = ? AND k.id_guru = m.id_guru
         )
       ORDER BY m.id DESC`, [req.user.id]);
    res.json(baris);
  }));
  routes.get("/api/materi/:id/lampiran", butuhPengguna, aksesSiswa, rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID materi");
    const [[materi]] = await db.execute(
      `SELECT m.lampiran_nama, m.lampiran_kunci, m.lampiran_tipe
       FROM materi m
       WHERE m.id = ? AND m.terbit = TRUE
         AND EXISTS (
           SELECT 1
           FROM anggota_kelas a
           JOIN kelas k ON k.id = a.id_kelas AND k.aktif = TRUE
           WHERE a.id_siswa = ? AND k.id_guru = m.id_guru
         )`, [id, req.user.id]);
    if (!materi) throw gagal(404, "Lampiran tidak tersedia.");
    await kirimLampiran(res, materi);
  }));

  siswa.use(butuhPengguna, aksesSiswa);

  siswa.get("/kelas", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT k.id, k.nama, k.kode, k.id_guru, u.nama AS nama_guru
       FROM anggota_kelas a
       JOIN kelas k ON k.id = a.id_kelas
       JOIN pengguna u ON u.id = k.id_guru
       WHERE a.id_siswa = ? AND k.aktif = TRUE
       ORDER BY k.nama`, [req.user.id]);
    res.json(baris);
  }));

  siswa.get("/permintaan-kelas", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT r.id_kelas, k.nama AS nama_kelas, k.kode, r.status, r.tanggal_pengajuan
       FROM permintaan_anggota_kelas r
       JOIN kelas k ON k.id = r.id_kelas
       WHERE r.id_siswa = ? AND r.status IN ('menunggu', 'ditolak')
       ORDER BY r.tanggal_pengajuan DESC`, [req.user.id]);
    res.json(baris);
  }));

  siswa.post("/kelas", rute(async (req, res) => {
    const kode = teks(String((req.body || {}).kode || "").toUpperCase(), "Kode kelas", 10);
    const [[kelas]] = await db.execute("SELECT id, aktif FROM kelas WHERE kode = ?", [kode]);
    if (!kelas || !kelas.aktif) throw gagal(404, "Kelas tidak ditemukan atau sudah tidak aktif.");
    const [[anggota]] = await db.execute(
      "SELECT 1 AS ada FROM anggota_kelas WHERE id_kelas = ? AND id_siswa = ?", [kelas.id, req.user.id]);
    if (anggota) throw gagal(409, "Anda sudah bergabung ke kelas ini.");
    const [[permintaan]] = await db.execute(
      "SELECT status FROM permintaan_anggota_kelas WHERE id_kelas = ? AND id_siswa = ?", [kelas.id, req.user.id]);
    if (permintaan && permintaan.status !== "ditolak") {
      throw gagal(409, permintaan.status === "menunggu"
        ? "Permintaan Anda masih menunggu persetujuan guru."
        : "Permintaan sudah disetujui. Muat ulang daftar kelas Anda.");
    }
    await db.execute(
      `INSERT INTO permintaan_anggota_kelas
         (id_kelas, id_siswa, status, tanggal_pengajuan, tanggal_keputusan)
       VALUES (?, ?, 'menunggu', CURRENT_TIMESTAMP, NULL)
       ON DUPLICATE KEY UPDATE
         tanggal_pengajuan = IF(status = 'ditolak', CURRENT_TIMESTAMP, tanggal_pengajuan),
         tanggal_keputusan = IF(status = 'ditolak', NULL, tanggal_keputusan),
         status = IF(status = 'ditolak', 'menunggu', status)`,
      [kelas.id, req.user.id]);
    await catat(req.user.id, `Meminta bergabung ke kelas #${kelas.id}`);
    res.status(202).json({ pesan: "Permintaan bergabung dikirim. Anda dapat masuk setelah disetujui guru." });
  }));

  siswa.get("/kuis", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT k.id, k.id_kelas, k.judul, k.batas_menit, k.kesempatan, k.nilai_tuntas,
         c.nama AS nama_kelas, COUNT(DISTINCT sq.id_soal) AS jumlah_soal,
         COUNT(DISTINCT p.id) AS jumlah_percobaan, MAX(p.nilai) AS nilai_terbaik
       FROM anggota_kelas a
       JOIN kelas c ON c.id = a.id_kelas AND c.aktif = TRUE
       JOIN kuis k ON k.id_kelas = c.id
       LEFT JOIN soal_kuis sq ON sq.id_kuis = k.id
       LEFT JOIN percobaan_kuis p ON p.id_kuis = k.id AND p.id_siswa = a.id_siswa AND p.selesai IS NOT NULL
       WHERE a.id_siswa = ?
       GROUP BY k.id, k.id_kelas, k.judul, k.batas_menit, k.kesempatan, k.nilai_tuntas, c.nama
       ORDER BY k.id DESC`, [req.user.id]);
    res.json(baris);
  }));

  siswa.get("/nilai", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT p.id, p.mulai, p.selesai, p.nilai, k.judul, k.nilai_tuntas, c.nama AS nama_kelas
       FROM percobaan_kuis p
       JOIN kuis k ON k.id = p.id_kuis
       JOIN kelas c ON c.id = k.id_kelas
       WHERE p.id_siswa = ? AND p.selesai IS NOT NULL
       ORDER BY p.selesai DESC`, [req.user.id]);
    res.json(baris);
  }));

  siswa.get("/progres", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT m.id, m.judul, m.topik, p.bagian_terakhir, p.selesai
       FROM progres_materi p JOIN materi m ON m.id = p.id_materi
       WHERE p.id_siswa = ?
         AND EXISTS (
           SELECT 1
           FROM anggota_kelas a
           JOIN kelas k ON k.id = a.id_kelas AND k.aktif = TRUE
           WHERE a.id_siswa = p.id_siswa AND k.id_guru = m.id_guru
         )
       ORDER BY m.judul`, [req.user.id]);
    res.json(baris);
  }));

  siswa.post("/progres/:materiId", rute(async (req, res) => {
    const materiId = idPositif(req.params.materiId, "ID materi");
    const selesai = (req.body || {}).selesai;
    if (typeof selesai !== "boolean") throw gagal(400, "Status penyelesaian materi tidak valid.");
    const [[materi]] = await db.execute(
      `SELECT m.id FROM materi m
       WHERE m.id = ? AND m.terbit = TRUE
         AND EXISTS (
           SELECT 1
           FROM anggota_kelas a
           JOIN kelas k ON k.id = a.id_kelas AND k.aktif = TRUE
           WHERE a.id_siswa = ? AND k.id_guru = m.id_guru
         )`, [materiId, req.user.id]);
    if (!materi) throw gagal(404, "Materi tidak tersedia untuk kelas yang Anda ikuti.");
    await db.execute(
      `INSERT INTO progres_materi (id_siswa, id_materi, bagian_terakhir, selesai)
       VALUES (?, ?, 1, ?)
       ON DUPLICATE KEY UPDATE bagian_terakhir = GREATEST(bagian_terakhir, 1), selesai = VALUES(selesai)`,
      [req.user.id, materiId, selesai]);
    res.json({ pesan: selesai ? "Materi ditandai selesai." : "Progres materi diperbarui." });
  }));

  siswa.post("/kuis/:kuisId/mulai", rute(async (req, res) => {
    const kuisId = idPositif(req.params.kuisId, "ID kuis");
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [[kuis]] = await connection.execute(
        "SELECT id, id_kelas, judul, batas_menit, kesempatan, acak FROM kuis WHERE id = ? FOR UPDATE", [kuisId]);
      if (!kuis) throw gagal(404, "Kuis tidak ditemukan.");
      const [[anggota]] = await connection.execute(
        "SELECT 1 AS ada FROM anggota_kelas a JOIN kelas k ON k.id = a.id_kelas WHERE a.id_kelas = ? AND a.id_siswa = ? AND k.aktif = TRUE",
        [kuis.id_kelas, req.user.id]);
      if (!anggota) throw gagal(403, "Bergabunglah ke kelas kuis terlebih dahulu.");

      let [[terbuka]] = await connection.execute(
        `SELECT p.id, p.mulai,
           GREATEST(0, k.batas_menit * 60 - TIMESTAMPDIFF(SECOND, p.mulai, NOW())) AS sisa_detik
         FROM percobaan_kuis p JOIN kuis k ON k.id = p.id_kuis
         WHERE p.id_kuis = ? AND p.id_siswa = ? AND p.selesai IS NULL ORDER BY p.id DESC LIMIT 1`,
        [kuisId, req.user.id]);
      const [[jumlah]] = await connection.execute(
        "SELECT COUNT(*) AS total FROM percobaan_kuis WHERE id_kuis = ? AND id_siswa = ? AND selesai IS NOT NULL",
        [kuisId, req.user.id]);
      if (!terbuka && jumlah.total >= kuis.kesempatan) throw gagal(409, "Kesempatan mengerjakan kuis sudah habis.");

      if (!terbuka) {
        const [[jumlahSoal]] = await connection.execute(
          "SELECT COUNT(*) AS total FROM soal_kuis WHERE id_kuis = ?", [kuisId]);
        if (!jumlahSoal.total) throw gagal(409, "Kuis belum memiliki soal.");
        const [hasil] = await connection.execute(
          "INSERT INTO percobaan_kuis (id_siswa, id_kuis, mulai) VALUES (?,?,NOW())",
          [req.user.id, kuisId]);
        terbuka = { id: hasil.insertId, mulai: new Date(), sisa_detik: kuis.batas_menit * 60 };
        await connection.execute(
          "INSERT INTO log_aktivitas (id_pengguna, aktivitas) VALUES (?,?)",
          [req.user.id, `Memulai kuis #${kuisId}`]);
      }
      const urutan = kuis.acak
        ? "ORDER BY CRC32(CONCAT(?, ':', sq.id_soal)), sq.id_soal"
        : "ORDER BY sq.urutan";
      const parameterSoal = kuis.acak ? [kuisId, terbuka.id] : [kuisId];
      const [soal] = await connection.execute(
        `SELECT s.id, s.jenis, s.pertanyaan, s.pilihan
         FROM soal_kuis sq JOIN soal s ON s.id = sq.id_soal
         WHERE sq.id_kuis = ? ${urutan}`, parameterSoal);
      if (!soal.length) throw gagal(409, "Kuis belum memiliki soal.");

      await connection.commit();
      res.json({
        attemptId: terbuka.id,
        mulai: terbuka.mulai,
        batasMenit: kuis.batas_menit,
        sisaDetik: Number(terbuka.sisa_detik),
        judul: kuis.judul,
        questions: soal
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  siswa.post("/kuis/attempts/:attemptId/submit", rute(async (req, res) => {
    const attemptId = idPositif(req.params.attemptId, "ID percobaan");
    const masukan = (req.body || {}).jawaban;
    if (!Array.isArray(masukan) || masukan.length > 100) throw gagal(400, "Jawaban kuis tidak valid.");
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [[percobaan]] = await connection.execute(
        `SELECT p.id, p.id_kuis, p.mulai, p.selesai, k.batas_menit,
           TIMESTAMPDIFF(SECOND, p.mulai, NOW()) AS detik_berjalan
         FROM percobaan_kuis p JOIN kuis k ON k.id = p.id_kuis
         WHERE p.id = ? AND p.id_siswa = ? FOR UPDATE`, [attemptId, req.user.id]);
      if (!percobaan) throw gagal(404, "Percobaan kuis tidak ditemukan.");
      if (percobaan.selesai) throw gagal(409, "Jawaban kuis ini sudah dikirim.");

      const [soal] = await connection.execute(
        `SELECT s.id, s.jenis, s.pertanyaan, s.pilihan, s.kunci, s.toleransi_persen, s.pembahasan
         FROM soal_kuis sq JOIN soal s ON s.id = sq.id_soal
         WHERE sq.id_kuis = ? ORDER BY sq.urutan`, [percobaan.id_kuis]);
      if (!soal.length) throw gagal(409, "Kuis tidak memiliki soal.");

      const lewatWaktu = percobaan.detik_berjalan > percobaan.batas_menit * 60;
      const jawabanById = new Map();
      if (!lewatWaktu) {
        for (const item of masukan) {
          if (!item || typeof item !== "object") throw gagal(400, "Format jawaban tidak valid.");
          const idSoal = idPositif(item.id_soal, "ID soal");
          if (jawabanById.has(idSoal)) throw gagal(400, "Jawaban ganda untuk satu soal.");
          jawabanById.set(idSoal, teks(String(item.jawaban ?? ""), "Jawaban", 255, false));
        }
      }
      const idsSoal = new Set(soal.map((item) => item.id));
      if ([...jawabanById.keys()].some((id) => !idsSoal.has(id))) throw gagal(400, "Ada soal yang bukan bagian dari kuis ini.");

      let benar = 0;
      for (const item of soal) {
        const jawaban = jawabanById.get(item.id) || "";
        const tepat = hitungJawaban(item, jawaban);
        if (tepat) benar += 1;
        const salinan = JSON.stringify({
          pertanyaan: item.pertanyaan,
          jenis: item.jenis,
          pilihan: item.pilihan
        });
        await connection.execute(
          "INSERT INTO jawaban (id_percobaan, id_soal, salinan_soal, isi, benar) VALUES (?,?,?,?,?)",
          [attemptId, item.id, salinan, jawaban, tepat]);
      }
      const nilai = Math.round(benar / soal.length * 10000) / 100;
      await connection.execute(
        "UPDATE percobaan_kuis SET selesai = NOW(), nilai = ? WHERE id = ?", [nilai, attemptId]);
      await connection.execute(
        "INSERT INTO log_aktivitas (id_pengguna, aktivitas) VALUES (?,?)",
        [req.user.id, `Menyelesaikan kuis #${percobaan.id_kuis} dengan nilai ${nilai}`]);
      await connection.commit();
      res.json({
        nilai,
        jumlahBenar: benar,
        jumlahSoal: soal.length,
        lewatWaktu,
        pesan: lewatWaktu ? "Waktu habis. Jawaban dinilai salah." : "Jawaban berhasil dikirim."
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  guru.use(butuhPengguna, aksesGuru);

  guru.get("/materi/:id/lampiran", rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID materi");
    const [[materi]] = await db.execute(
      `SELECT lampiran_nama, lampiran_kunci, lampiran_tipe
       FROM materi WHERE id = ? AND id_guru = ?`, [id, req.user.id]);
    if (!materi) throw gagal(404, "Materi tidak ditemukan.");
    await kirimLampiran(res, materi);
  }));

  guru.get("/permintaan-kelas", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT r.id_kelas, r.id_siswa, k.nama AS nama_kelas, k.kode,
         u.nama AS nama_siswa, u.email AS email_siswa, r.tanggal_pengajuan
       FROM permintaan_anggota_kelas r
       JOIN kelas k ON k.id = r.id_kelas
       JOIN pengguna u ON u.id = r.id_siswa
       WHERE k.id_guru = ? AND k.aktif = TRUE AND r.status = 'menunggu'
       ORDER BY r.tanggal_pengajuan, k.nama, u.nama`, [req.user.id]);
    res.json(baris);
  }));

  guru.post("/permintaan-kelas/semua", rute(async (req, res) => {
    const keputusan = (req.body || {}).keputusan;
    if (!["terima", "tolak"].includes(keputusan)) throw gagal(400, "Keputusan permintaan tidak valid.");

    const connection = await db.getConnection();
    let transaksi = false;
    try {
      await connection.beginTransaction();
      transaksi = true;
      const [permintaan] = await connection.execute(
        `SELECT r.id_kelas, r.id_siswa, k.nama AS nama_kelas
         FROM permintaan_anggota_kelas r
         JOIN kelas k ON k.id = r.id_kelas
         WHERE k.id_guru = ? AND k.aktif = TRUE AND r.status = 'menunggu'
         ORDER BY r.tanggal_pengajuan, k.nama, r.id_siswa
         FOR UPDATE`, [req.user.id]);
      if (!permintaan.length) {
        await connection.commit();
        transaksi = false;
        return res.json({ jumlah: 0, pesan: "Tidak ada permintaan bergabung yang menunggu." });
      }

      const status = keputusan === "terima" ? "diterima" : "ditolak";
      for (const item of permintaan) {
        if (keputusan === "terima") {
          await connection.execute(
            "INSERT INTO anggota_kelas (id_kelas, id_siswa) VALUES (?, ?)",
            [item.id_kelas, item.id_siswa]);
        }
        const [hasil] = await connection.execute(
          `UPDATE permintaan_anggota_kelas
           SET status = ?, tanggal_keputusan = CURRENT_TIMESTAMP
           WHERE id_kelas = ? AND id_siswa = ? AND status = 'menunggu'`,
          [status, item.id_kelas, item.id_siswa]);
        if (hasil.affectedRows !== 1) throw gagal(409, "Sebagian permintaan sudah diproses. Muat ulang daftar.");
      }

      await connection.execute(
        "INSERT INTO log_aktivitas (id_pengguna, aktivitas) VALUES (?, ?)",
        [req.user.id, `${keputusan === "terima" ? "Menyetujui" : "Menolak"} ${permintaan.length} permintaan bergabung`]);
      await connection.commit();
      transaksi = false;
      res.json({
        jumlah: permintaan.length,
        pesan: keputusan === "terima"
          ? `${permintaan.length} permintaan disetujui.`
          : `${permintaan.length} permintaan ditolak.`
      });
    } catch (error) {
      if (transaksi) await connection.rollback();
      if (error.code === "ER_DUP_ENTRY") throw gagal(409, "Sebagian siswa sudah menjadi anggota kelas. Muat ulang daftar.");
      throw error;
    } finally {
      connection.release();
    }
  }));

  guru.post("/kelas/:id/permintaan/:siswaId", rute(async (req, res) => {
    const kelasId = idPositif(req.params.id, "ID kelas");
    const siswaId = idPositif(req.params.siswaId, "ID siswa");
    const keputusan = (req.body || {}).keputusan;
    if (!["terima", "tolak"].includes(keputusan)) throw gagal(400, "Keputusan permintaan tidak valid.");

    const connection = await db.getConnection();
    let transaksi = false;
    try {
      await connection.beginTransaction();
      transaksi = true;
      const [[permintaan]] = await connection.execute(
        `SELECT r.status, k.nama
         FROM permintaan_anggota_kelas r
         JOIN kelas k ON k.id = r.id_kelas
         WHERE r.id_kelas = ? AND r.id_siswa = ? AND k.id_guru = ? AND k.aktif = TRUE
         FOR UPDATE`, [kelasId, siswaId, req.user.id]);
      if (!permintaan) throw gagal(404, "Permintaan kelas tidak ditemukan.");
      if (permintaan.status !== "menunggu") throw gagal(409, "Permintaan ini sudah diproses.");

      if (keputusan === "terima") {
        await connection.execute(
          "INSERT INTO anggota_kelas (id_kelas, id_siswa) VALUES (?, ?)", [kelasId, siswaId]);
      }
      const status = keputusan === "terima" ? "diterima" : "ditolak";
      await connection.execute(
        `UPDATE permintaan_anggota_kelas SET status = ?, tanggal_keputusan = CURRENT_TIMESTAMP
         WHERE id_kelas = ? AND id_siswa = ?`, [status, kelasId, siswaId]);
      await connection.execute(
        "INSERT INTO log_aktivitas (id_pengguna, aktivitas) VALUES (?, ?)",
        [req.user.id, `${keputusan === "terima" ? "Menyetujui" : "Menolak"} permintaan siswa #${siswaId} ke kelas ${permintaan.nama}`]);
      await connection.commit();
      transaksi = false;
      res.json({
        pesan: keputusan === "terima"
          ? "Siswa disetujui dan sudah menjadi anggota kelas."
          : "Permintaan bergabung ditolak."
      });
    } catch (error) {
      if (transaksi) await connection.rollback();
      if (error.code === "ER_DUP_ENTRY") throw gagal(409, "Siswa sudah menjadi anggota kelas.");
      throw error;
    } finally {
      connection.release();
    }
  }));

  guru.get("/kelas", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT k.id, k.nama, k.kode, k.aktif, COUNT(a.id_siswa) AS jumlah_siswa
       FROM kelas k LEFT JOIN anggota_kelas a ON a.id_kelas = k.id
       WHERE k.id_guru = ? GROUP BY k.id, k.nama, k.kode, k.aktif ORDER BY k.id DESC`,
      [req.user.id]);
    res.json(baris);
  }));

  guru.post("/kelas", rute(async (req, res) => {
    const nama = teks((req.body || {}).nama, "Nama kelas", 60);
    let kode, hasil;
    for (let percobaan = 0; percobaan < 4; percobaan += 1) {
      kode = crypto.randomBytes(4).toString("hex").toUpperCase();
      try {
        [hasil] = await db.execute(
          "INSERT INTO kelas (nama, kode, id_guru) VALUES (?,?,?)", [nama, kode, req.user.id]);
        break;
      } catch (error) {
        if (error.code !== "ER_DUP_ENTRY" || percobaan === 3) throw error;
      }
    }
    await catat(req.user.id, `Membuat kelas ${nama}`);
    res.status(201).json({ id: hasil.insertId, nama, kode, aktif: true, jumlah_siswa: 0 });
  }));

  guru.put("/kelas/:id", rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID kelas");
    const nama = teks((req.body || {}).nama, "Nama kelas", 60);
    const aktif = (req.body || {}).aktif;
    if (typeof aktif !== "boolean") throw gagal(400, "Status kelas tidak valid.");
    const [[kelas]] = await db.execute("SELECT id FROM kelas WHERE id = ? AND id_guru = ?", [id, req.user.id]);
    if (!kelas) throw gagal(404, "Kelas tidak ditemukan.");
    await db.execute(
      "UPDATE kelas SET nama = ?, aktif = ? WHERE id = ? AND id_guru = ?",
      [nama, aktif, id, req.user.id]);
    await catat(req.user.id, `Mengubah kelas #${id}`);
    res.json({ pesan: "Perubahan kelas disimpan." });
  }));

  guru.delete("/kelas/:id", rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID kelas");
    const connection = await db.getConnection();
    let transaksi = false;
    try {
      await connection.beginTransaction();
      transaksi = true;
      const [[kelas]] = await connection.execute(
        "SELECT id, nama FROM kelas WHERE id = ? AND id_guru = ? FOR UPDATE", [id, req.user.id]);
      if (!kelas) throw gagal(404, "Kelas tidak ditemukan.");
      const [[kuis]] = await connection.execute(
        "SELECT COUNT(*) AS jumlah FROM kuis WHERE id_kelas = ?", [id]);
      if (Number(kuis.jumlah) > 0) {
        throw gagal(409, "Kelas tidak dapat dihapus karena memiliki kuis. Nonaktifkan kelas agar riwayat kuis dan nilai siswa tetap tersimpan.");
      }

      const [hasil] = await connection.execute(
        "DELETE FROM kelas WHERE id = ? AND id_guru = ?", [id, req.user.id]);
      if (hasil.affectedRows !== 1) throw gagal(409, "Kelas sudah berubah. Muat ulang daftar kelas.");
      await connection.execute(
        "INSERT INTO log_aktivitas (id_pengguna, aktivitas) VALUES (?, ?)",
        [req.user.id, `Menghapus kelas ${kelas.nama}`]);
      await connection.commit();
      transaksi = false;
      res.json({ pesan: `Kelas "${kelas.nama}" dihapus beserta keanggotaan siswa dan permintaan bergabungnya.` });
    } catch (error) {
      if (transaksi) await connection.rollback();
      if (error.code === "ER_ROW_IS_REFERENCED_2") {
        throw gagal(409, "Kelas memiliki data terkait dan tidak dapat dihapus. Nonaktifkan kelas agar riwayat tetap tersimpan.");
      }
      throw error;
    } finally {
      connection.release();
    }
  }));

  guru.get("/kelas/:id/ringkasan", rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID kelas");
    const [[kelas]] = await db.execute(
      "SELECT id, nama, kode, aktif FROM kelas WHERE id = ? AND id_guru = ?", [id, req.user.id]);
    if (!kelas) throw gagal(404, "Kelas tidak ditemukan.");
    const [siswaKelas] = await db.execute(
      `SELECT u.id, u.nama, u.email,
         (SELECT COUNT(*) FROM percobaan_kuis p JOIN kuis q ON q.id = p.id_kuis
          WHERE p.id_siswa = u.id AND q.id_kelas = ?) AS jumlah_percobaan,
         (SELECT ROUND(AVG(p.nilai), 1) FROM percobaan_kuis p JOIN kuis q ON q.id = p.id_kuis
          WHERE p.id_siswa = u.id AND q.id_kelas = ? AND p.selesai IS NOT NULL) AS rata_nilai,
         (SELECT COUNT(*) FROM progres_materi pm JOIN materi m ON m.id = pm.id_materi
          WHERE pm.id_siswa = u.id AND m.id_guru = ? AND pm.selesai = TRUE) AS materi_selesai
       FROM anggota_kelas a JOIN pengguna u ON u.id = a.id_siswa
       WHERE a.id_kelas = ? ORDER BY u.nama`,
      [id, id, req.user.id, id]);
    const [nilai] = await db.execute(
      `SELECT p.id, u.nama AS nama_siswa, q.judul AS judul_kuis, p.selesai, p.nilai
       FROM percobaan_kuis p JOIN pengguna u ON u.id = p.id_siswa
       JOIN kuis q ON q.id = p.id_kuis
       JOIN kelas k ON k.id = q.id_kelas
       WHERE q.id_kelas = ? AND k.id_guru = ? ORDER BY p.selesai DESC`,
      [id, req.user.id]);
    res.json({ kelas, siswa: siswaKelas, nilai });
  }));

  guru.get("/materi", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT id, judul, topik, isi, terbit, lampiran_nama, lampiran_tipe, lampiran_ukuran
       FROM materi WHERE id_guru = ? ORDER BY id DESC`,
      [req.user.id]);
    res.json(baris);
  }));

  guru.post("/materi", parseLampiran, rute(async (req, res) => {
    const body = req.body || {};
    const d = validasiMateri({ ...body, terbit: nilaiFormBoolean(body.terbit, "Status terbit") }, Boolean(req.file));
    const lampiran = await simpanLampiran(req.file);
    let hasil;
    try {
      [hasil] = await db.execute(
        `INSERT INTO materi
         (id_guru, judul, topik, isi, terbit, lampiran_nama, lampiran_kunci, lampiran_tipe, lampiran_ukuran)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [req.user.id, d.judul, d.topik, d.isi, d.terbit,
          lampiran?.nama || null, lampiran?.kunci || null, lampiran?.tipe || null, lampiran?.ukuran || null]);
    } catch (error) {
      if (lampiran) await hapusFileLampiran(lampiran.kunci);
      throw error;
    }
    await catat(req.user.id, `Membuat materi ${d.judul}`);
    res.status(201).json({ id: hasil.insertId, ...d, lampiran_nama: lampiran?.nama || null });
  }));

  guru.put("/materi/:id", parseLampiran, rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID materi");
    const body = req.body || {};
    const hapusLampiran = nilaiFormBoolean(body.hapus_lampiran, "Penghapusan lampiran");
    if (req.file && hapusLampiran) throw gagal(400, "Pilih file baru atau hapus lampiran lama, bukan keduanya.");
    const [[materi]] = await db.execute(
      `SELECT id, lampiran_nama, lampiran_kunci, lampiran_tipe, lampiran_ukuran
       FROM materi WHERE id = ? AND id_guru = ?`, [id, req.user.id]);
    if (!materi) throw gagal(404, "Materi tidak ditemukan.");
    const lampiranTersedia = Boolean(req.file || (!hapusLampiran && materi.lampiran_kunci));
    const d = validasiMateri({ ...body, terbit: nilaiFormBoolean(body.terbit, "Status terbit") }, lampiranTersedia);
    const lampiranBaru = await simpanLampiran(req.file);
    const lampiran = lampiranBaru || (hapusLampiran ? null : {
      nama: materi.lampiran_nama,
      kunci: materi.lampiran_kunci,
      tipe: materi.lampiran_tipe,
      ukuran: materi.lampiran_ukuran
    });
    try {
      await db.execute(
        `UPDATE materi
         SET judul = ?, topik = ?, isi = ?, terbit = ?, lampiran_nama = ?,
             lampiran_kunci = ?, lampiran_tipe = ?, lampiran_ukuran = ?
         WHERE id = ? AND id_guru = ?`,
        [d.judul, d.topik, d.isi, d.terbit, lampiran?.nama || null, lampiran?.kunci || null,
          lampiran?.tipe || null, lampiran?.ukuran || null, id, req.user.id]);
    } catch (error) {
      if (lampiranBaru) await hapusFileLampiran(lampiranBaru.kunci);
      throw error;
    }
    if ((lampiranBaru || hapusLampiran) && materi.lampiran_kunci) {
      await hapusFileLampiran(materi.lampiran_kunci);
    }
    await catat(req.user.id, `Mengubah materi #${id}`);
    res.json({ pesan: "Materi diperbarui." });
  }));

  guru.delete("/materi/:id", rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID materi");
    const [[materi]] = await db.execute(
      "SELECT lampiran_kunci FROM materi WHERE id = ? AND id_guru = ?", [id, req.user.id]);
    if (!materi) throw gagal(404, "Materi tidak ditemukan.");
    let hasil;
    try {
      [hasil] = await db.execute("DELETE FROM materi WHERE id = ? AND id_guru = ?", [id, req.user.id]);
    } catch (error) {
      if (error.code === "ER_ROW_IS_REFERENCED_2") {
        throw gagal(409, "Materi sudah memiliki catatan progres siswa dan tidak dapat dihapus.");
      }
      throw error;
    }
    if (!hasil.affectedRows) throw gagal(404, "Materi tidak ditemukan.");
    await hapusFileLampiran(materi.lampiran_kunci);
    await catat(req.user.id, `Menghapus materi #${id}`);
    res.json({ pesan: "Materi dihapus." });
  }));

  guru.get("/soal", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT id, topik, jenis, pertanyaan, pilihan, kunci, toleransi_persen, pembahasan
       FROM soal WHERE id_guru = ? AND dihapus = FALSE ORDER BY id DESC`,
      [req.user.id]);
    res.json(baris);
  }));

  guru.post("/soal", rute(async (req, res) => {
    const d = validasiSoal(req.body || {});
    const [hasil] = await db.execute(
      `INSERT INTO soal (id_guru, topik, jenis, pertanyaan, pilihan, kunci, toleransi_persen, pembahasan)
       VALUES (?,?,?,?,?,?,?,?)`,
      [req.user.id, d.topik, d.jenis, d.pertanyaan, d.pilihan ? JSON.stringify(d.pilihan) : null,
        d.kunci, d.toleransi, d.pembahasan]);
    await catat(req.user.id, `Membuat soal #${hasil.insertId}`);
    res.status(201).json({ id: hasil.insertId, ...d });
  }));

  guru.put("/soal/:id", rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID soal");
    const d = validasiSoal(req.body || {});
    const [[soal]] = await db.execute(
      "SELECT id, EXISTS(SELECT 1 FROM soal_kuis WHERE id_soal = ?) AS dipakai FROM soal WHERE id = ? AND id_guru = ? AND dihapus = FALSE",
      [id, id, req.user.id]);
    if (!soal) throw gagal(404, "Soal tidak ditemukan.");
    if (soal.dipakai) throw gagal(409, "Soal yang sudah digunakan dalam kuis tidak dapat diubah.");
    await db.execute(
      `UPDATE soal SET topik = ?, jenis = ?, pertanyaan = ?, pilihan = ?, kunci = ?,
       toleransi_persen = ?, pembahasan = ? WHERE id = ? AND id_guru = ? AND dihapus = FALSE`,
      [d.topik, d.jenis, d.pertanyaan, d.pilihan ? JSON.stringify(d.pilihan) : null,
        d.kunci, d.toleransi, d.pembahasan, id, req.user.id]);
    await catat(req.user.id, `Mengubah soal #${id}`);
    res.json({ pesan: "Soal diperbarui." });
  }));

  guru.delete("/soal/:id", rute(async (req, res) => {
    const id = idPositif(req.params.id, "ID soal");
    const [hasil] = await db.execute(
      "UPDATE soal SET dihapus = TRUE WHERE id = ? AND id_guru = ? AND dihapus = FALSE",
      [id, req.user.id]);
    if (!hasil.affectedRows) throw gagal(404, "Soal tidak ditemukan.");
    await catat(req.user.id, `Mengarsipkan soal #${id}`);
    res.json({ pesan: "Soal diarsipkan dari bank soal." });
  }));

  guru.get("/kuis", rute(async (req, res) => {
    const [baris] = await db.execute(
      `SELECT q.id, q.id_kelas, q.judul, q.batas_menit, q.kesempatan, q.nilai_tuntas, q.acak,
         k.nama AS nama_kelas, COUNT(sq.id_soal) AS jumlah_soal
       FROM kuis q JOIN kelas k ON k.id = q.id_kelas
       LEFT JOIN soal_kuis sq ON sq.id_kuis = q.id
       WHERE k.id_guru = ?
       GROUP BY q.id, q.id_kelas, q.judul, q.batas_menit, q.kesempatan, q.nilai_tuntas, q.acak, k.nama
       ORDER BY q.id DESC`, [req.user.id]);
    res.json(baris);
  }));

  guru.post("/kuis", rute(async (req, res) => {
    const body = req.body || {};
    const kelasId = idPositif(body.id_kelas, "ID kelas");
    const judul = teks(body.judul, "Judul kuis", 150);
    const batasMenit = bilanganBulat(body.batas_menit, "Durasi", 1, 180);
    const kesempatan = bilanganBulat(body.kesempatan, "Kesempatan", 1, 10);
    const nilaiTuntas = bilanganBulat(body.nilai_tuntas, "Nilai tuntas", 0, 100);
    if (typeof body.acak !== "boolean") throw gagal(400, "Pengaturan urutan soal tidak valid.");
    if (!Array.isArray(body.id_soal) || body.id_soal.length < 1 || body.id_soal.length > 100) {
      throw gagal(400, "Pilih 1 sampai 100 soal untuk kuis.");
    }
    const idSoal = [...new Set(body.id_soal.map((value) => idPositif(value, "ID soal")))];
    if (idSoal.length !== body.id_soal.length) throw gagal(400, "Soal yang sama tidak boleh dipilih lebih dari sekali.");

    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [[kelas]] = await connection.execute(
        "SELECT id FROM kelas WHERE id = ? AND id_guru = ? AND aktif = TRUE FOR UPDATE",
        [kelasId, req.user.id]);
      if (!kelas) throw gagal(404, "Kelas aktif tidak ditemukan.");
      const placeholders = idSoal.map(() => "?").join(",");
      const [soalGuru] = await connection.execute(
        `SELECT id FROM soal WHERE id_guru = ? AND dihapus = FALSE AND id IN (${placeholders})`,
        [req.user.id, ...idSoal]);
      if (soalGuru.length !== idSoal.length) throw gagal(400, "Pastikan semua soal berasal dari bank soal Anda.");

      const [hasil] = await connection.execute(
        "INSERT INTO kuis (id_kelas, judul, batas_menit, kesempatan, nilai_tuntas, acak) VALUES (?,?,?,?,?,?)",
        [kelasId, judul, batasMenit, kesempatan, nilaiTuntas, body.acak]);
      for (let index = 0; index < idSoal.length; index += 1) {
        await connection.execute(
          "INSERT INTO soal_kuis (id_kuis, id_soal, urutan) VALUES (?,?,?)",
          [hasil.insertId, idSoal[index], index + 1]);
      }
      await connection.execute(
        "INSERT INTO log_aktivitas (id_pengguna, aktivitas) VALUES (?,?)",
        [req.user.id, `Membuat kuis ${judul}`]);
      await connection.commit();
      res.status(201).json({ id: hasil.insertId, pesan: "Kuis dibuat dan ditugaskan ke kelas." });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  routes.use("/api/siswa", siswa);
  routes.use("/api/guru", guru);
  return routes;
};
