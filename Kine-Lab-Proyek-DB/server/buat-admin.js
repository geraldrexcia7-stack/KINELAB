// Membuat admin pertama dari ADMIN_EMAIL dan ADMIN_PASSWORD di .env
const bcrypt = require("bcryptjs");
const db = require("./db");
(async () => {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: sandi } = process.env;
  if (!email || !sandi || sandi.length < 8) throw new Error("Isi ADMIN_EMAIL dan ADMIN_PASSWORD (min. 8 karakter).");
  await db.execute("INSERT INTO pengguna (nama,email,hash_sandi,peran,status) VALUES ('Admin',?,?,'admin','aktif')",
    [email.toLowerCase(), await bcrypt.hash(sandi, 10)]);
  console.log("Admin dibuat:", email);
  await db.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
