const mysql = require("mysql2/promise");
const host = process.env.DB_HOST;
const hostLokal = ["localhost", "127.0.0.1", "::1"].includes((host || "").toLowerCase());

module.exports = mysql.createPool({
  host, user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
  ...(hostLokal ? { allowPublicKeyRetrieval: true } : {})
});
