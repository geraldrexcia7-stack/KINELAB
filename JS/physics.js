// Modul perhitungan, terpisah dari tampilan (SRS 2.5) agar bisa diuji di Node.js
function hitungGerak({ x0, v0, a, t, rem }) {
  const tNol = a !== 0 ? -v0 / a : null;                       // saat v = 0
  const berhenti = rem && tNol !== null && tNol > 0 && tNol <= t;
  const te = berhenti ? tNol : t;                              // waktu efektif bergerak
  const posisi = (w) => v0 * w + 0.5 * a * w * w;
  const s = posisi(te);
  let jarak = Math.abs(s);
  if (tNol !== null && tNol > 0 && tNol < te) {                // benda berbalik arah
    jarak = Math.abs(posisi(tNol)) + Math.abs(s - posisi(tNol));
  }
  return {
    x: x0 + s,
    v: berhenti ? 0 : v0 + a * t,
    s, jarak,
    rata: s / t,
    tNol: tNol !== null && tNol >= 0 && tNol <= t ? tNol : null
  };
}
if (typeof module !== "undefined") module.exports = { hitungGerak };