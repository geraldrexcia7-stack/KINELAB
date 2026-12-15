const jwt = require("jsonwebtoken");

module.exports = function authMiddleware(db, secret, roles = []) {
  return (req, res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get("authorization") || "");
    if (!match) return res.status(401).json({ pesan: "Silakan masuk terlebih dahulu." });

    let payload;
    try {
      payload = jwt.verify(match[1], secret);
    } catch {
      return res.status(401).json({ pesan: "Sesi berakhir, silakan masuk lagi." });
    }

    if (!payload || typeof payload !== "object" || !Number.isSafeInteger(payload.id)) {
      return res.status(401).json({ pesan: "Sesi tidak valid, silakan masuk lagi." });
    }

    db.execute("SELECT id, nama, email, peran, status FROM pengguna WHERE id = ?", [payload.id])
      .then(([[user]]) => {
        if (!user || user.status !== "aktif") {
          return res.status(401).json({ pesan: "Akun tidak aktif atau sesi berakhir." });
        }
        if (roles.length && !roles.includes(user.peran)) {
          return res.status(403).json({ pesan: "Anda tidak memiliki akses ke fitur ini." });
        }
        req.user = user;
        next();
      })
      .catch(next);
  };
};
