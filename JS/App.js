const $ = (id) => document.getElementById(id);
const angka = (n) => (Math.abs(n) < 0.005 ? 0 : n).toLocaleString("id-ID", { maximumFractionDigits: 2 });
let data = null, waktu = 0, jalan = false;
let nomorMuatMateriPublik = 0;

const alurMasuk = $("alur-masuk");
const formMasuk = $("form-masuk");
const formDaftar = $("form-daftar");
const tombolAkun = $("tombol-akun");
const PESAN_SERVER_OFFLINE = "Server belum terhubung. Jalankan server KineLab dan buka http://localhost:3000.";

async function permintaanApi(url, options = {}) {
  let response;
  try {
    const headers = {};
    if (options.data !== undefined) headers["Content-Type"] = "application/json";
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    response = await fetch(url, {
      method: options.method || "GET",
      headers,
      ...(options.data === undefined ? {} : { body: JSON.stringify(options.data) })
    });
  } catch {
    throw new Error(PESAN_SERVER_OFFLINE);
  }
  let hasil;
  try {
    hasil = await response.json();
  } catch {
    throw new Error(PESAN_SERVER_OFFLINE);
  }
  if (!response.ok) {
    const error = new Error(hasil.pesan || "Permintaan tidak berhasil.");
    error.status = response.status;
    throw error;
  }
  return hasil;
}

function kirimApi(url, data, token) {
  return permintaanApi(url, { method: "POST", data, token });
}

function tampilkanPesan(elemen, teks, jenis = "") {
  elemen.textContent = teks;
  elemen.className = `pesan-masuk${jenis ? ` ${jenis}` : ""}`;
}

function bukaMasuk(tab = "masuk") {
  alurMasuk.classList.remove("d-none");
  document.body.classList.add("masuk-terbuka");
  pilihTabMasuk(tab);
  setTimeout(() => $(tab === "daftar" ? "daftar-nama" : "login-email").focus(), 50);
}

function tutupMasuk() {
  alurMasuk.classList.add("d-none");
  document.body.classList.remove("masuk-terbuka");
}

function pilihTabMasuk(tab) {
  const daftar = tab === "daftar";
  formMasuk.classList.toggle("d-none", daftar);
  formDaftar.classList.toggle("d-none", !daftar);
  $("tab-masuk").classList.toggle("aktif", !daftar);
  $("tab-daftar").classList.toggle("aktif", daftar);
  $("tab-masuk").setAttribute("aria-selected", String(!daftar));
  $("tab-daftar").setAttribute("aria-selected", String(daftar));
  $("judul-masuk").textContent = daftar ? "Buat akun KineLab" : "Selamat datang";
  $("deskripsi-masuk").textContent = daftar
    ? "Daftar untuk menyimpan progres belajar Anda."
    : "Masuk atau buat akun untuk melanjutkan belajar.";
}

function formatEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function ambilSesi() {
  try {
    const tersimpan = localStorage.getItem("kinelab-sesi");
    const sesiLama = sessionStorage.getItem("kinelab-sesi");
    const raw = tersimpan || sesiLama;
    if (!raw) return null;
    const sesi = JSON.parse(raw);
    if (tersimpan) {
      sessionStorage.removeItem("kinelab-sesi");
    } else if (sesi && !sesi.tamu) {
      localStorage.setItem("kinelab-sesi", raw);
      sessionStorage.removeItem("kinelab-sesi");
    }
    return sesi;
  } catch {
    return null;
  }
}

function simpanSesi(sesi) {
  if (sesi.tamu) {
    localStorage.removeItem("kinelab-sesi");
    sessionStorage.setItem("kinelab-sesi", JSON.stringify(sesi));
    return;
  }
  localStorage.setItem("kinelab-sesi", JSON.stringify(sesi));
  sessionStorage.removeItem("kinelab-sesi");
}

function hapusSesi() {
  localStorage.removeItem("kinelab-sesi");
  sessionStorage.removeItem("kinelab-sesi");
}

function tutupMenuAkun() {
  $("menu-akun").classList.add("d-none");
  tombolAkun.setAttribute("aria-expanded", "false");
}

function perbaruiAkun() {
  const sesi = ambilSesi();
  const masuk = Boolean(sesi && !sesi.tamu);
  $("menu-akun").classList.toggle("d-none", !masuk);
  tutupMenuAkun();
  const foto = $("foto-akun");
  if (masuk) {
    const peran = { siswa: "Siswa", guru: "Guru", admin: "Admin" }[sesi.peran] || "Akun";
    $("tautan-dashboard").textContent = sesi.peran === "siswa" || sesi.peran === "guru" ? "Dashboard" : `Dasbor ${peran}`;
    $("nama-akun").textContent = sesi.nama;
    tombolAkun.title = "Keluar atau ganti akun";
    if (sesi.foto_profil) {
      foto.src = sesi.foto_profil;
      foto.alt = `Foto profil ${sesi.nama}`;
      foto.classList.remove("d-none");
    } else {
      foto.removeAttribute("src");
      foto.classList.add("d-none");
    }
  } else if (sesi && sesi.tamu) {
    $("nama-akun").textContent = "Masuk";
    tombolAkun.title = "Masuk dengan akun KineLab";
    foto.removeAttribute("src");
    foto.classList.add("d-none");
  } else {
    $("nama-akun").textContent = "Masuk";
    tombolAkun.title = "Masuk atau daftar";
    foto.removeAttribute("src");
    foto.classList.add("d-none");
  }
}

function keluarAkun() {
  hapusSesi();
  perbaruiAkun();
  bukaMasuk();
  void muatMateriPublik();
}

$("tab-masuk").onclick = () => pilihTabMasuk("masuk");
$("tab-daftar").onclick = () => pilihTabMasuk("daftar");
window.addEventListener("storage", (event) => {
  if (event.key !== "kinelab-sesi") return;
  perbaruiAkun();
  if (event.newValue) tutupMasuk();
  else bukaMasuk();
  void muatMateriPublik();
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".akun-navbar")) tutupMenuAkun();
});

function aturLihatPassword(inputId, tombolId) {
  $(tombolId).onclick = () => {
    const input = $(inputId);
    const tampil = input.type === "password";
    input.type = tampil ? "text" : "password";
    $(tombolId).textContent = tampil ? "Sembunyikan" : "Tampilkan";
  };
}
aturLihatPassword("login-password", "lihat-login");
aturLihatPassword("daftar-password", "lihat-daftar");

function lanjutSebagaiTamu() {
  simpanSesi({ tamu: true, role: "Tamu" });
  perbaruiAkun();
  tutupMasuk();
  void muatMateriPublik();
}

async function bukaLampiranSiswa(id, nama, token) {
  const tab = window.open("about:blank", "_blank");
  try {
    const response = await fetch(`/api/materi/${id}/lampiran`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) {
      let body = {};
      try {
        body = await response.json();
      } catch {
        body = {};
      }
      throw new Error(body.pesan || "Lampiran tidak dapat dibuka.");
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const bisaDitampilkan = blob.type === "application/pdf"
      || blob.type.startsWith("image/")
      || blob.type.startsWith("audio/")
      || blob.type.startsWith("video/");
    if (tab && bisaDitampilkan) {
      tab.location.href = url;
      if (blob.type.startsWith("audio/") || blob.type.startsWith("video/")) {
        const cabutSaatTabDitutup = () => {
          if (tab.closed) URL.revokeObjectURL(url);
          else window.setTimeout(cabutSaatTabDitutup, 1000);
        };
        cabutSaatTabDitutup();
      } else {
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } else {
      if (tab) tab.close();
      const link = document.createElement("a");
      link.href = url;
      link.download = nama;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  } catch (error) {
    if (tab && !tab.closed) tab.close();
    tampilkanPesan($("pesan-materi-publik"), error.message);
  }
}

async function muatMateriPublik() {
  const nomorMuat = ++nomorMuatMateriPublik;
  const daftar = $("materi-publik");
  const pesan = $("pesan-materi-publik");
  const bagianMateriGuru = daftar.closest(".materi-guru");
  const sesi = ambilSesi();
  pesan.className = "small text-secondary mb-0";
  if (!sesi || sesi.tamu || sesi.peran !== "siswa" || !sesi.token) {
    bagianMateriGuru.classList.add("d-none");
    daftar.replaceChildren();
    pesan.textContent = "";
    return;
  }
  bagianMateriGuru.classList.remove("d-none");
  try {
    const materi = await permintaanApi("/api/materi", { token: sesi.token });
    if (nomorMuat !== nomorMuatMateriPublik) return;
    const progres = await permintaanApi("/api/siswa/progres", { token: sesi.token });
    if (nomorMuat !== nomorMuatMateriPublik) return;
    const selesai = new Set(progres.filter((item) => item.selesai).map((item) => item.id));
    daftar.replaceChildren();
    pesan.textContent = "";
    if (!materi.length) {
      pesan.textContent = "Belum ada materi tambahan yang diterbitkan guru.";
      return;
    }

    materi.forEach((item) => {
      const col = document.createElement("div");
      col.className = "col-md-6";
      const card = document.createElement("article");
      card.className = `kotak materi-publik ${item.topik === "glbb" ? "glbb" : "glb"}`;
      const label = document.createElement("span");
      label.className = "lab-label";
      label.textContent = item.topik.toUpperCase();
      const judul = document.createElement("h3");
      judul.textContent = item.judul;
      card.append(label, judul);
      if (item.isi) {
        card.appendChild(renderIsiMateri(item.isi));
      }
      if (item.lampiran_nama) {
        const lampiran = document.createElement("button");
        lampiran.type = "button";
        lampiran.className = "btn btn-outline-primary btn-sm mb-3";
        lampiran.textContent = `Buka lampiran: ${item.lampiran_nama}`;
        lampiran.onclick = () => bukaLampiranSiswa(item.id, item.lampiran_nama, sesi.token);
        card.appendChild(lampiran);
      }

      if (sesi && sesi.token && sesi.peran === "siswa") {
        if (selesai.has(item.id)) {
          const status = document.createElement("span");
          status.className = "badge-status aktif";
          status.textContent = "Materi selesai";
          card.appendChild(status);
        } else {
          const button = document.createElement("button");
          button.className = "btn btn-outline-primary";
          button.type = "button";
          button.textContent = "Tandai selesai";
          button.onclick = async () => {
            button.disabled = true;
            try {
              const result = await kirimApi(`/api/siswa/progres/${item.id}`, { selesai: true }, sesi.token);
              tampilkanPesan(pesan, result.pesan, "sukses");
              await muatMateriPublik();
            } catch (error) {
              tampilkanPesan(pesan, error.message);
              button.disabled = false;
            }
          };
          card.appendChild(button);
        }
      }
      col.appendChild(card);
      daftar.appendChild(col);
    });
  } catch (error) {
    if (nomorMuat !== nomorMuatMateriPublik) return;
    daftar.replaceChildren();
    pesan.className = "small text-secondary mb-0";
    pesan.textContent = `Materi guru belum dapat dimuat. Materi dasar tetap tersedia. ${error.message}`;
  }
}

document.querySelectorAll('input[name="peran"]').forEach((input) => {
  input.addEventListener("change", () => {
    document.querySelectorAll(".peran").forEach((label) => label.classList.remove("aktif"));
    input.closest(".peran").classList.add("aktif");
  });
});

$("lanjut-tamu").onclick = () => {
  lanjutSebagaiTamu();
};
$("tutup-masuk").onclick = lanjutSebagaiTamu;
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!$("menu-akun").classList.contains("d-none")) {
    tutupMenuAkun();
    return;
  }
  if (!alurMasuk.classList.contains("d-none")) lanjutSebagaiTamu();
});

tombolAkun.onclick = () => {
  const sesi = ambilSesi();
  if (sesi && !sesi.tamu) {
    const menu = $("menu-akun");
    const buka = menu.classList.contains("d-none");
    menu.classList.toggle("d-none", !buka);
    tombolAkun.setAttribute("aria-expanded", String(buka));
  } else {
    bukaMasuk();
  }
};
$("keluar-akun").onclick = () => {
  tutupMenuAkun();
  if (window.confirm("Keluar dari akun KINELAB?")) keluarAkun();
};

formDaftar.addEventListener("submit", async (event) => {
  event.preventDefault();
  const nama = $("daftar-nama").value.trim();
  const kelas = $("daftar-kelas").value.trim();
  const email = $("daftar-email").value.trim().toLowerCase();
  const password = $("daftar-password").value;
  const peran = formDaftar.querySelector('input[name="peran"]:checked').value.toLowerCase();
  const pesan = $("pesan-daftar");
  pesan.classList.add("d-none");

  if (nama.length < 3 || nama.length > 100) {
    tampilkanPesan(pesan, "Nama harus berisi 3 sampai 100 karakter.");
    return;
  }
  if (!formatEmail(email)) {
    tampilkanPesan(pesan, "Masukkan format email yang benar.");
    return;
  }
  if (password.length < 8) {
    tampilkanPesan(pesan, "Kata sandi minimal 8 karakter.");
    return;
  }
  if (kelas.length > 30) {
    tampilkanPesan(pesan, "Nama kelas maksimal 30 karakter.");
    return;
  }
  if (!$("daftar-setuju").checked) {
    tampilkanPesan(pesan, "Persetujuan penggunaan data perlu dicentang.");
    return;
  }
  try {
    const hasil = await kirimApi("/api/register", {
      nama, kelas, email, sandi: password, peran, setuju: true
    });
    let akun;
    try {
      akun = await kirimApi("/api/login", { email, sandi: password });
    } catch (error) {
      formDaftar.reset();
      document.querySelectorAll(".peran").forEach((label) => label.classList.remove("aktif"));
      document.querySelector(".peran").classList.add("aktif");
      pilihTabMasuk("masuk");
      $("login-email").value = email;
      tampilkanPesan(
        $("pesan-masuk"),
        `${hasil.pesan} Namun masuk otomatis gagal: ${error.message} Silakan masuk dengan akun yang baru dibuat.`,
        "info"
      );
      return;
    }
    simpanSesi({
      id: akun.id,
      nama: akun.nama,
      email: akun.email,
      peran: akun.peran,
      token: akun.token,
      tamu: false
    });
    formDaftar.reset();
    document.querySelectorAll(".peran").forEach((label) => label.classList.remove("aktif"));
    document.querySelector(".peran").classList.add("aktif");
    perbaruiAkun();
    tutupMasuk();
    await muatMateriPublik();
  } catch (error) {
    tampilkanPesan(pesan, error.message);
  }
});

formMasuk.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("login-email").value.trim().toLowerCase();
  const password = $("login-password").value;
  const pesan = $("pesan-masuk");
  pesan.classList.add("d-none");

  if (!formatEmail(email)) {
    tampilkanPesan(pesan, "Masukkan format email yang benar.");
    return;
  }
  if (password.length < 8) {
    tampilkanPesan(pesan, "Kata sandi minimal 8 karakter.");
    return;
  }
  try {
    const akun = await kirimApi("/api/login", { email, sandi: password });
    simpanSesi({
      id: akun.id,
      nama: akun.nama,
      email: akun.email,
      peran: akun.peran,
      token: akun.token,
      tamu: false
    });
    location.href = "dashboard.html";
  } catch (error) {
    tampilkanPesan(pesan, error.message);
  }
});

$("lupa-password").onclick = () => {
  const pesan = $("pesan-masuk");
  tampilkanPesan(pesan, "Hubungi Admin untuk meminta pengaturan ulang kata sandi.", "info");
};

function baca(id, label, min, maks) {
  const n = Number($(id).value.trim().replace(",", ".") || NaN);
  if (!(n >= min && n <= maks)) throw new Error(`${label} harus berupa angka ${angka(min)} sampai ${angka(maks)}.`);
  return n;
}

function aturMode() {
  const glbb = $("mode").value === "glbb";
  document.querySelector(".khusus-glbb").classList.toggle("d-none", !glbb);
  document.querySelectorAll(".lab-mode button").forEach((tombol) => {
    tombol.classList.toggle("aktif", tombol.dataset.mode === $("mode").value);
  });
  data = null; jalan = false;
}

function jalankan(e) {
  if (e) e.preventDefault();
  $("galat").classList.add("d-none");
  try {
    const glbb = $("mode").value === "glbb";
    const k = Number($("satuan").value);
    const d = {
      glbb,
      x0: baca("x0", "Posisi awal", -1000, 1000),
      v0: baca("v0", "Kecepatan", -100 * k, 100 * k) / k,
      a: glbb ? baca("a", "Percepatan", -50, 50) : 0,
      t: baca("t", "Waktu", 0, 3600),
      rem: glbb && $("rem").checked,
      banding: glbb && $("banding").checked
    };
    if (d.t <= 0) throw new Error("Waktu harus lebih dari 0.");
    data = d; waktu = 0; jalan = true;
    $("jeda").textContent = "Jeda";
    tulisHasil(d);
  } catch (err) {
    data = null; jalan = false;
    $("galat").textContent = err.message;
    $("galat").classList.remove("d-none");
    $("hasil").textContent = "Perbaiki masukan, lalu tekan Jalankan.";
  }
}

function tulisHasil(d) {
  const h = hitungGerak(d);
  const baris = [
    `Diketahui: x₀ = ${angka(d.x0)} m, v₀ = ${angka(d.v0)} m/s, a = ${angka(d.a)} m/s², t = ${angka(d.t)} s`
  ];
  if (d.glbb) {
    const te = d.rem && h.tNol > 0 ? h.tNol : d.t;
    if (te < d.t) baris.push(`Kendaraan berhenti pada t = ${angka(te)} s, jadi perhitungan memakai waktu tersebut.`);
    baris.push(
      `v = v₀ + a×t = ${angka(d.v0)} + (${angka(d.a)})(${angka(te)}) = <b>${angka(h.v)} m/s</b>`,
      `s = v₀×t + ½×a×t² = (${angka(d.v0)})(${angka(te)}) + ½(${angka(d.a)})(${angka(te)})² = <b>${angka(h.s)} m</b>`
    );
  } else {
    baris.push(`s = v×t = (${angka(d.v0)})(${angka(d.t)}) = <b>${angka(h.s)} m</b>`);
  }
  baris.push(
    `x = x₀ + s = <b>${angka(h.x)} m</b>`,
    `Jarak tempuh = <b>${angka(h.jarak)} m</b>, kecepatan rata-rata = <b>${angka(h.rata)} m/s</b>`
  );
  if (d.glbb && h.tNol !== null) {
    baris.push(`v = 0 pada t = ${angka(h.tNol)} s, posisi ${angka(hitungGerak({ ...d, t: h.tNol }).x)} m`);
  }
  $("hasil").innerHTML = baris.map((b) => `<p class="mb-1">${b}</p>`).join("");
}

new p5((p) => {
  const lebar = () => $("kanvas").clientWidth;
  const tinggi = () => window.innerWidth <= 575 ? 360 : 420;
  p.setup = () => { p.createCanvas(lebar(), tinggi()).parent("kanvas"); p.textFont("Lexend"); };
  p.windowResized = () => p.resizeCanvas(lebar(), tinggi());

  p.draw = () => {
    p.background(255);
    p.noStroke(); p.fill(31, 49, 71); p.rect(0, 35, p.width, 50);
    p.fill(255, 200, 61);
    for (let i = 10; i < p.width; i += 40) p.rect(i, 58, 20, 4);
    if (!data) { p.fill(60); p.text("Isi nilai lalu tekan Jalankan", 12, 20); return; }

    const durasi = Math.min(data.t, 5);                        // putar paling lama 5 detik
    if (jalan) waktu = Math.min(waktu + p.deltaTime / 1000, durasi);
    const tau = (waktu / durasi) * data.t;
    const di = (w, d) => hitungGerak({ ...d, t: Math.max(w, 1e-9) });
    const daftar = [{ d: data, warna: data.glbb ? "#c2520a" : "#1769c2", nama: data.glbb ? "GLBB" : "GLB", y: 48 }];
    if (data.banding) daftar.push({ d: { ...data, a: 0, rem: false }, warna: "#1769c2", nama: "GLB", y: 72 });
    daftar.forEach((o) => (o.titik = Array.from({ length: 101 }, (_, i) => di((data.t * i) / 100, o.d))));

    const xs = daftar.flatMap((o) => o.titik.map((q) => q.x));
    const xMin = Math.min(...xs), xMaks = Math.max(...xs, xMin + 1);
    daftar.forEach((o) => {
      p.noStroke(); p.fill(o.warna); p.stroke(255);
      p.circle(p.map(di(tau, o.d).x, xMin, xMaks, 14, p.width - 14), o.y, 20);
    });
    p.noStroke(); p.fill(40); p.textSize(13);
    p.text(`t = ${angka(tau)} s`, 12, 22);
    p.text(`${angka(xMin)} m`, 8, 102);
    p.textAlign(p.RIGHT); p.text(`${angka(xMaks)} m`, p.width - 8, 102); p.textAlign(p.LEFT);

    const tampilanMobile = p.height <= 360;
    const tinggiGrafik = tampilanMobile ? 72 : 100;
    grafik("Posisi x (m) terhadap waktu (s)", "x", 125, tinggiGrafik);
    grafik("Kecepatan v (m/s) terhadap waktu (s)", "v", tampilanMobile ? 230 : 275, tinggiGrafik);

    function grafik(judul, kunci, atas, tinggiPlot) {
      const nilai = daftar.flatMap((o) => o.titik.map((q) => q[kunci])).concat(0);
      const min = Math.min(...nilai), maks = Math.max(...nilai, min + 1);
      const bawahPlot = atas + tinggiPlot + 20;
      const py = (n) => p.map(n, min, maks, bawahPlot, atas + 20);
      p.noStroke(); p.fill(40); p.text(judul, 12, atas + 8);
      p.textSize(11); p.text(angka(maks), 4, atas + 25); p.text(angka(min), 4, bawahPlot);
      p.stroke(190); p.line(45, py(0), p.width - 10, py(0));
      daftar.forEach((o) => {
        p.noFill(); p.stroke(o.warna); p.strokeWeight(2.5);
        p.beginShape();
        o.titik.forEach((q, i) => { if ((data.t * i) / 100 <= tau) p.vertex(p.map(i, 0, 100, 45, p.width - 10), py(q[kunci])); });
        p.endShape(); p.strokeWeight(1);
      });
      p.noStroke(); p.fill(40); p.textSize(13);
    }

    const info = (data.t > 5 ? "Animasi dipercepat. " : "") + (data.banding ? "Oranye: GLBB, biru: GLB." : "");
    if ($("status").textContent !== info) $("status").textContent = info;
  };
});

function diagramContoh(jenis, index) {
  const adegan = {
    eskalator: {
      label: "Orang bergerak naik di atas eskalator.",
      latar: `<rect width="320" height="120" fill="#edf5fd"/><path d="M0 106H320" stroke="#94a3b8" stroke-width="4"/><path d="M28 102 250 32" stroke="#64748b" stroke-width="8" stroke-linecap="round"/><path d="M28 94 250 24" stroke="#334155" stroke-width="3"/><path d="M38 99v-8h22v-8h22v-8h22v-8h22v-8h22v-8h22v-8h22v-8h22v-8h22" fill="none" stroke="#9aaabd" stroke-width="3"/><path d="M22 104h24M246 31h28" stroke="#1f3147" stroke-width="4" stroke-linecap="round"/>`,
      aktor: `<svg viewBox="0 0 36 48"><circle cx="18" cy="7" r="6" fill="#ffc83d" stroke="#1f3147" stroke-width="2"/><path d="M18 14v16m0-10-9 7m9-7 9 7m-9 3-8 13m8-13 8 13" fill="none" stroke="#1769c2" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    },
    kereta: {
      label: "Kereta melaju lurus dengan kecepatan tetap.",
      latar: `<rect width="320" height="120" fill="#edf5fd"/><path d="M0 82H320" stroke="#94a3b8" stroke-width="3"/><path d="M0 96H320" stroke="#475569" stroke-width="4"/><path d="M0 106H320" stroke="#475569" stroke-width="4"/><path d="M20 96v10m34-10v10m34-10v10m34-10v10m34-10v10m34-10v10m34-10v10m34-10v10m34-10v10" stroke="#cbd5e1" stroke-width="4"/>`,
      aktor: `<svg viewBox="0 0 76 46"><path d="M5 8h53a12 12 0 0 1 12 12v17H5z" fill="#1769c2" stroke="#1f3147" stroke-width="3"/><path d="M13 13h15v12H13zm21 0h15v12H34z" fill="#dbeafe"/><path d="M2 32h68" stroke="#ffc83d" stroke-width="3"/><circle cx="20" cy="38" r="5" fill="#1f3147"/><circle cx="57" cy="38" r="5" fill="#1f3147"/></svg>`
    },
    motor: {
      label: "Motor berakselerasi di jalan lurus.",
      latar: `<rect width="320" height="120" fill="#edf5fd"/><path d="M0 79H320v41H0z" fill="#64748b"/><path d="M0 83H320" stroke="#475569" stroke-width="4"/><path d="M12 102h45m28 0h45m28 0h45m28 0h45" stroke="#fff" stroke-width="4" stroke-dasharray="22 12"/>`,
      aktor: `<svg viewBox="0 0 68 50"><circle cx="15" cy="38" r="9" fill="#fff" stroke="#1f3147" stroke-width="4"/><circle cx="53" cy="38" r="9" fill="#fff" stroke="#1f3147" stroke-width="4"/><path d="m15 38 14-17 11 17H15l11-12h17l10 12m-27-17h11" fill="none" stroke="#c2520a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="33" cy="8" r="5" fill="#ffc83d" stroke="#1f3147" stroke-width="2"/><path d="m31 14-7 10 11 5m-8-7 12-4" fill="none" stroke="#1769c2" stroke-width="4" stroke-linecap="round"/></svg>`
    },
    mangga: {
      label: "Mangga jatuh dari pohon menuju tanah.",
      latar: `<rect width="320" height="120" fill="#eff8ee"/><path d="M0 100H320" stroke="#4d7c3a" stroke-width="5"/><path d="M88 98V33m0 12L57 25m31 22 36-25" stroke="#805b35" stroke-width="10" stroke-linecap="round"/><circle cx="53" cy="24" r="22" fill="#8bbf68"/><circle cx="87" cy="24" r="26" fill="#79ad5a"/><circle cx="125" cy="24" r="22" fill="#8bbf68"/><path d="M0 106h320" stroke="#a3c987" stroke-width="14"/>`,
      aktor: `<svg viewBox="0 0 40 48"><path d="M21 13c-12-2-17 8-14 20 2 9 8 13 14 13s12-4 14-13c3-12-2-22-14-20z" fill="#f3a712" stroke="#b65c19" stroke-width="2"/><path d="M20 13c0-6 4-9 10-9" fill="none" stroke="#72502c" stroke-width="3" stroke-linecap="round"/><path d="M25 8c5-5 10-4 12 0-5 4-9 4-12 0z" fill="#4d9a53"/></svg>`
    },
    rem: {
      label: "Mobil melaju lalu melambat saat direm.",
      latar: `<rect width="320" height="120" fill="#edf5fd"/><path d="M0 78H320v42H0z" fill="#64748b"/><path d="M0 82H320" stroke="#475569" stroke-width="4"/><path d="M0 103h320" stroke="#fff" stroke-width="3" stroke-dasharray="24 16"/><path d="M5 52h24m-10 8h35m-22 8h19" stroke="#c2520a" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
      aktor: `<svg viewBox="0 0 72 48"><path d="M8 28 17 14h30l14 14v12H8z" fill="#1769c2" stroke="#1f3147" stroke-width="3" stroke-linejoin="round"/><path d="m21 18-7 10h19V18zm16 0v10h19l-10-10z" fill="#dbeafe"/><circle cx="21" cy="40" r="6" fill="#1f3147"/><circle cx="51" cy="40" r="6" fill="#1f3147"/><path d="M5 32h5" stroke="#ffc83d" stroke-width="4"/></svg>`
    }
  }[jenis];
  return `<div id="diagram-contoh-${index}" class="diagram-contoh adegan-${jenis}" role="img" aria-label="${adegan.label}">
    <svg class="diagram-latar" viewBox="0 0 320 120" preserveAspectRatio="none" aria-hidden="true">${adegan.latar}</svg>
    <div class="diagram-aktor" aria-hidden="true">${adegan.aktor}</div>
  </div>`;
}

const contoh = [
  ["Eskalator", "Bergerak 0,5 m/s selama 24 s.", "glb", 0.5, 0, 24, false, "eskalator"],
  ["Kereta", "Melaju tetap 25 m/s selama 120 s.", "glb", 25, 0, 120, false, "kereta"],
  ["Motor mulai berjalan", "Dari diam, dipercepat 2,5 m/s² selama 4 s.", "glbb", 0, 2.5, 4, false, "motor"],
  ["Mangga jatuh", "Jatuh selama 1 s, g = 9,8 m/s², arah bawah positif.", "glbb", 0, 9.8, 1, false, "mangga"],
  ["Mengerem", "Dari 20 m/s, diperlambat 4 m/s² selama 5 s.", "glbb", 20, -4, 5, true, "rem"]
];
contoh.forEach(([judul, cerita, mode, v0, a, t, rem, adegan], index) => {
  const el = document.createElement("div");
  el.className = "col-sm-6 col-lg-4";
  el.innerHTML = `<div class="kotak ${mode}"><h3>${judul}</h3><p>${cerita}</p>${diagramContoh(adegan, index)}<div class="aksi-contoh"><button type="button" class="btn btn-outline-secondary" data-putar-contoh aria-controls="diagram-contoh-${index}">Putar animasi</button><button type="button" class="btn btn-outline-primary" data-simulasi>Coba di simulasi</button></div></div>`;
  const tombolPutar = el.querySelector("[data-putar-contoh]");
  tombolPutar.setAttribute("aria-label", `Putar animasi: ${judul}`);
  tombolPutar.onclick = () => {
    const diagram = el.querySelector(".diagram-contoh");
    diagram.classList.remove("diputar");
    void diagram.offsetWidth;
    diagram.classList.add("diputar");
    tombolPutar.textContent = "Putar ulang";
    tombolPutar.setAttribute("aria-label", `Putar ulang animasi: ${judul}`);
  };
  el.querySelector("[data-simulasi]").onclick = () => {
    $("mode").value = mode; aturMode();
    Object.entries({ x0: 0, v0, a, t, satuan: 1 }).forEach(([id, n]) => ($(id).value = n));
    $("rem").checked = rem; $("banding").checked = false;
    jalankan();
    $("simulasi").scrollIntoView();
  };
  $("daftar").appendChild(el);
});

$("form").addEventListener("submit", jalankan);
$("mode").addEventListener("change", aturMode);
$("jeda").onclick = () => { if (data) { jalan = !jalan; $("jeda").textContent = jalan ? "Jeda" : "Lanjut"; } };
$("ulang").onclick = () => { if (data) { waktu = 0; jalan = true; $("jeda").textContent = "Jeda"; } };

function gantiModeLab(mode, jalankanOtomatis = true) {
  if (!["glb", "glbb"].includes(mode)) return;
  $("mode").value = mode;
  aturMode();
  if (jalankanOtomatis) {
    jalankan();
  }
}

document.querySelectorAll(".lab-mode button").forEach((tombol) => {
  tombol.onclick = () => gantiModeLab(tombol.dataset.mode);
});

const kanvasLab = $("kanvas");
let geserAwal = null;

kanvasLab.addEventListener("pointerdown", (event) => {
  geserAwal = event.clientX;
  kanvasLab.classList.add("lab-geser");
  if (kanvasLab.setPointerCapture) kanvasLab.setPointerCapture(event.pointerId);
});

kanvasLab.addEventListener("pointerup", (event) => {
  if (geserAwal === null) return;
  const jarak = event.clientX - geserAwal;
  kanvasLab.classList.remove("lab-geser");
  geserAwal = null;
  if (Math.abs(jarak) < 45) return;
  gantiModeLab(jarak < 0 ? "glbb" : "glb");
});

kanvasLab.addEventListener("pointercancel", () => {
  geserAwal = null;
  kanvasLab.classList.remove("lab-geser");
});

kanvasLab.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    gantiModeLab("glb");
  }
  if (event.key === "ArrowRight") {
    event.preventDefault();
    gantiModeLab("glbb");
  }
});

aturMode();
async function mulaiAplikasi() {
  let sesiAwal = ambilSesi();
  if (sesiAwal && (sesiAwal.tamu || sesiAwal.token)) {
    perbaruiAkun();
    tutupMasuk();
  }
  if (sesiAwal && !sesiAwal.tamu && !sesiAwal.token) {
    hapusSesi();
    sesiAwal = null;
  }
  if (sesiAwal && !sesiAwal.tamu) {
    try {
      const profil = await permintaanApi("/api/me", { token: sesiAwal.token });
      sesiAwal = {
        ...sesiAwal,
        nama: profil.nama,
        email: profil.email,
        peran: profil.peran,
        foto_profil: profil.foto_profil
      };
      simpanSesi(sesiAwal);
    } catch (error) {
      if ([401, 403, 404].includes(error.status)) {
        hapusSesi();
        sesiAwal = null;
      }
    }
  }
  perbaruiAkun();
  const tabAuth = new URLSearchParams(location.search).get("auth");
  if (!ambilSesi()) bukaMasuk(tabAuth === "daftar" ? "daftar" : "masuk");
  else tutupMasuk();
  await muatMateriPublik();
}
mulaiAplikasi();