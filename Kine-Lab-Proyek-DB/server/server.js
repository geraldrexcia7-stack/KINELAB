const express = require("express");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("./db");
const authMiddleware = require("./auth-middleware");
const learningRoutes = require("./learning-routes");

if (!process.env.JWT_SECRET) throw new Error("Isi JWT_SECRET di file .env");
const app = express();
app.use(express.json({ limit: "1mb" }));
const frontend = path.resolve(__dirname, "../..");
app.get(["/", "/index.html"], (req, res) => res.sendFile(path.join(frontend, "index.html")));
app.get(/^\/(login|registrasi)\.html$/i, (req, res) => {
  res.redirect(`/?auth=${req.path.toLowerCase().startsWith("/registrasi") ? "daftar" : "login"}`);
});
app.get("/dashboard.html", (req, res) => res.sendFile(path.join(frontend, "dashboard.html")));
app.get("/bantuan.html", (req, res) => res.sendFile(path.join(frontend, "bantuan.html")));
app.use("/CSS", express.static(path.join(frontend, "CSS")));
app.use("/JS", express.static(path.join(frontend, "JS")));
app.get("/kinelab-ikon.png", (req, res) => res.sendFile(path.join(frontend, "kinelab-ikon.png")));
app.get("/kinelab-logo.png", (req, res) => res.sendFile(path.join(frontend, "kinelab-logo.png")));

const PERAN = ["siswa", "guru", "admin"];
const STATUS = ["belum_verifikasi", "aktif", "nonaktif"];
const gagal = (kode, pesan) => Object.assign(new Error(pesan), { kode });
const rute = (fn) => (req, res, next) => fn(req, res).catch(next);
const catat = (id, teks) => db.execute("INSERT INTO log_aktivitas (id_pengguna, aktivitas) VALUES (?, ?)", [id, teks]);
const butuhPengguna = authMiddleware(db, process.env.JWT_SECRET);

function periksa({ nama, email, sandi, peran, status }, wajibSandi) {
  if (typeof nama !== "string" || !nama.trim() || nama.trim().length > 100) throw gagal(400, "Nama wajib diisi (maksimal 100 karakter).");
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw gagal(400, "Format email belum benar.");
  if ((wajibSandi || sandi) && (typeof sandi !== "string" || sandi.length < 8 || Buffer.byteLength(sandi, "utf8") > 72)) {
    throw gagal(400, "Kata sandi harus 8 sampai 72 byte UTF-8.");
  }
  if (!PERAN.includes(peran) || !STATUS.includes(status)) throw gagal(400, "Peran atau status tidak dikenal.");
}

function rahasiaSama(nilai, rahasia) {
  const a = Buffer.from(String(nilai || ""), "utf8");
  const b = Buffer.from(String(rahasia || ""), "utf8");
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

app.post("/api/register", rute(async (req, res) => {
  const body = req.body || {};
  const peran = String(body.peran || "siswa").toLowerCase();
  const status = "aktif";
  const d = { ...body, peran, status };
  periksa(d, true);
  if (d.setuju !== true) throw gagal(400, "Persetujuan wajib dicentang.");
  if (peran === "admin") {
    const emailAdmin = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    if (!emailAdmin || !process.env.ADMIN_PASSWORD) {
      throw gagal(503, "Akun Admin demo belum dikonfigurasi di server.");
    }
    if (d.email.trim().toLowerCase() !== emailAdmin || !rahasiaSama(d.sandi, process.env.ADMIN_PASSWORD)) {
      throw gagal(403, "Gunakan kredensial Admin demo yang sudah dikonfigurasi.");
    }
    const [[admin]] = await db.execute("SELECT id FROM pengguna WHERE peran = 'admin' LIMIT 1");
    if (admin) throw gagal(409, "Akun Admin demo sudah tersedia. Silakan masuk.");
  }
  await db.execute(
    `INSERT INTO pengguna (nama, email, hash_sandi, peran, status, nama_kelas, persetujuan_wali)
     VALUES (?,?,?,?,?,?,TRUE)`,
    [d.nama.trim(), d.email.toLowerCase(), await bcrypt.hash(d.sandi, 10), d.peran, d.status,
      String(d.kelas || "").slice(0, 30)]);
  const pesan = d.peran === "siswa"
    ? "Pendaftaran berhasil. Akun siswa langsung aktif. Permintaan bergabung ke kelas akan ditinjau guru."
    : d.peran === "guru"
      ? "Pendaftaran berhasil. Akun Guru langsung aktif."
      : "Akun Admin demo berhasil dibuat dan langsung aktif.";
  res.status(201).json({ pesan });
}));

app.post("/api/login", rute(async (req, res) => {
  const email = String((req.body || {}).email || "").trim().toLowerCase();
  const sandi = String((req.body || {}).sandi || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || sandi.length < 8) {
    throw gagal(400, "Email atau kata sandi belum valid.");
  }
  const [[u]] = await db.execute(
    "SELECT id, nama, email, hash_sandi, peran, status, gagal_login, terkunci_sampai > NOW() AS terkunci FROM pengguna WHERE email = ?", [email]);
  if (u?.terkunci) throw gagal(429, "Terlalu banyak percobaan. Coba lagi dalam 15 menit.");
  if (!u || !(await bcrypt.compare(sandi, u.hash_sandi))) {
    if (u) await db.execute(
      `UPDATE pengguna SET terkunci_sampai = IF(gagal_login >= 4, NOW() + INTERVAL 15 MINUTE, NULL),
       gagal_login = IF(gagal_login >= 4, 0, gagal_login + 1) WHERE id = ?`, [u.id]);
    throw gagal(401, "Email atau kata sandi salah.");
  }
  if (u.status === "belum_verifikasi" && u.peran === "admin"
      && email === String(process.env.ADMIN_EMAIL || "").trim().toLowerCase()
      && rahasiaSama(sandi, process.env.ADMIN_PASSWORD)) {
    const [hasil] = await db.execute(
      "UPDATE pengguna SET status = 'aktif' WHERE id = ? AND status = 'belum_verifikasi'", [u.id]);
    if (hasil.affectedRows === 1) {
      u.status = "aktif";
    } else {
      const [[akunTerbaru]] = await db.execute("SELECT status FROM pengguna WHERE id = ?", [u.id]);
      u.status = akunTerbaru?.status;
    }
  }
  if (u.status !== "aktif") throw gagal(403, "Akun belum aktif atau dinonaktifkan.");
  await db.execute("UPDATE pengguna SET gagal_login = 0, terkunci_sampai = NULL WHERE id = ?", [u.id]);
  await catat(u.id, "Login");
  res.json({
    id: u.id,
    nama: u.nama,
    email: u.email,
    peran: u.peran,
    token: jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: "2h" })
  });
}));

app.get("/api/me", butuhPengguna, rute(async (req, res) => {
  const [[user]] = await db.execute(
    "SELECT id, nama, email, peran, foto_profil FROM pengguna WHERE id = ?", [req.user.id]);
  if (!user) throw gagal(404, "Akun tidak ditemukan.");
  res.json(user);
}));
app.put("/api/me/profile", butuhPengguna, rute(async (req, res) => {
  const body = req.body || {};
  const nama = body.nama;
  const foto = body.foto_profil;
  if (typeof nama !== "string" || !nama.trim() || nama.trim().length > 100) {
    throw gagal(400, "Nama wajib diisi (maksimal 100 karakter).");
  }
  if (!Object.prototype.hasOwnProperty.call(body, "foto_profil")) {
    throw gagal(400, "Data foto profil belum dikirim.");
  }
  if (foto !== null) {
    if (typeof foto !== "string" || Buffer.byteLength(foto, "utf8") > 512 * 1024) {
      throw gagal(400, "Ukuran foto profil terlalu besar.");
    }
    const cocok = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(foto);
    if (!cocok) throw gagal(400, "Format foto profil tidak valid.");
    const bytes = Buffer.from(cocok[1], "base64");
    if (bytes.toString("base64") !== cocok[1] || bytes.length < 3
        || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      throw gagal(400, "File harus berupa gambar JPEG yang valid.");
    }
  }
  await db.execute(
    "UPDATE pengguna SET nama = ?, foto_profil = ? WHERE id = ?",
    [nama.trim(), foto, req.user.id]);
  await catat(req.user.id, "Memperbarui profil");
  res.json({
    id: req.user.id,
    nama: nama.trim(),
    email: req.user.email,
    peran: req.user.peran,
    foto_profil: foto
  });
}));
app.use(learningRoutes({ express, db, gagal, rute, catat, butuhPengguna }));

const admin = express.Router();
admin.use(butuhPengguna);
admin.use((req, res, next) => req.user.peran === "admin"
  ? next()
  : res.status(403).json({ pesan: "Fitur ini khusus admin." }));

admin.get("/pengguna", rute(async (req, res) => {
  const q = `%${req.query.cari || ""}%`;
  const [baris] = await db.execute(
    "SELECT id, nama, email, peran, status FROM pengguna WHERE nama LIKE ? OR email LIKE ? ORDER BY id DESC LIMIT 100", [q, q]);
  res.json(baris);
}));

admin.post("/pengguna", rute(async (req, res) => {
  const d = req.body || {};
  periksa(d, true);
  await db.execute("INSERT INTO pengguna (nama, email, hash_sandi, peran, status) VALUES (?,?,?,?,?)",
    [d.nama.trim(), d.email.toLowerCase(), await bcrypt.hash(d.sandi, 10), d.peran, d.status]);
  await catat(req.user.id, `Membuat akun ${d.email} (${d.peran})`);
  res.status(201).json({ pesan: "Akun dibuat." });
}));

admin.put("/pengguna/:id/password", rute(async (req, res) => {
  const id = Number(req.params.id);
  const sandi = (req.body || {}).sandi;
  if (!Number.isSafeInteger(id) || id < 1) throw gagal(400, "ID pengguna tidak valid.");
  if (typeof sandi !== "string" || sandi.length < 8 || Buffer.byteLength(sandi, "utf8") > 72) {
    throw gagal(400, "Kata sandi harus 8 sampai 72 byte UTF-8.");
  }
  const [[pengguna]] = await db.execute("SELECT id, email FROM pengguna WHERE id = ?", [id]);
  if (!pengguna) throw gagal(404, "Pengguna tidak ditemukan.");
  await db.execute(
    "UPDATE pengguna SET hash_sandi = ?, gagal_login = 0, terkunci_sampai = NULL WHERE id = ?",
    [await bcrypt.hash(sandi, 10), id]);
  await catat(req.user.id, `Mengatur ulang kata sandi akun #${id} (${pengguna.email})`);
  res.json({ pesan: "Kata sandi berhasil diatur ulang." });
}));

// Ubah dan hapus memakai transaksi agar admin aktif terakhir tidak hilang (REQ-4.10.4)
async function jagaAdmin(id, tetapAdmin, aksi) {
  const k = await db.getConnection();
  try {
    await k.beginTransaction();
    const [a] = await k.query("SELECT id FROM pengguna WHERE peran='admin' AND status='aktif' FOR UPDATE");
    const [[pengguna]] = await k.query("SELECT id FROM pengguna WHERE id = ? FOR UPDATE", [id]);
    if (!pengguna) throw gagal(404, "Pengguna tidak ditemukan.");
    if (!tetapAdmin && a.length === 1 && a[0].id === id) throw gagal(409, "Admin aktif terakhir tidak boleh diubah atau dihapus.");
    await aksi(k);
    await k.commit();
  } catch (e) {
    await k.rollback();
    throw e;
  } finally {
    k.release();
  }
}

admin.put("/pengguna/:id", rute(async (req, res) => {
  const d = req.body || {}, id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw gagal(400, "ID pengguna tidak valid.");
  periksa(d, false);
  const hash = d.sandi ? await bcrypt.hash(d.sandi, 10) : null;
  await jagaAdmin(id, d.peran === "admin" && d.status === "aktif", (k) => k.execute(
    "UPDATE pengguna SET nama=?, email=?, peran=?, status=?, hash_sandi=COALESCE(?, hash_sandi) WHERE id=?",
    [d.nama.trim(), d.email.toLowerCase(), d.peran, d.status, hash, id]));
  await catat(req.user.id, `Mengubah akun #${id} (${d.peran}, ${d.status})`);
  res.json({ pesan: "Perubahan disimpan." });
}));

admin.delete("/pengguna/:id", rute(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw gagal(400, "ID pengguna tidak valid.");
  if (id === req.user.id) throw gagal(409, "Tidak bisa menghapus akun sendiri.");
  await jagaAdmin(id, false, (k) => k.execute("DELETE FROM pengguna WHERE id=?", [id]));
  await catat(req.user.id, `Menghapus akun #${id}`);
  res.json({ pesan: "Akun dihapus." });
}));

admin.get("/log", rute(async (req, res) => {
  const [baris] = await db.query(
    `SELECT l.waktu, p.nama, l.aktivitas FROM log_aktivitas l
     LEFT JOIN pengguna p ON p.id = l.id_pengguna ORDER BY l.id DESC LIMIT 30`);
  res.json(baris);
}));
app.use("/api/admin", admin);

app.use((err, req, res, next) => {
  if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ pesan: "Email sudah terdaftar." });
  if (err.code === "ER_ROW_IS_REFERENCED_2") return res.status(409).json({ pesan: "Akun masih punya data terkait. Nonaktifkan saja." });
  if (!err.kode) console.error(err);
  res.status(err.kode || 500).json({ pesan: err.kode ? err.message : "Terjadi kesalahan di server." });
});

const port = process.env.PORT || 3000;
app.listen(port, "0.0.0.0", () => console.log(`KineLab berjalan di port ${port}`));
