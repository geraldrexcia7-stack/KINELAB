const $ = (id) => document.getElementById(id);
let sesi;
let idPenggunaReset = null;
let penggunaAktif = null;
let fotoProfilDraf = null;
let editorFotoProfil = null;
function ambilSesi() {
  try {
    const tersimpan = localStorage.getItem("kinelab-sesi");
    const sesiLama = sessionStorage.getItem("kinelab-sesi");
    const raw = tersimpan || sesiLama;
    if (!raw) return null;
    const sesi = JSON.parse(raw);
    if (tersimpan) {
      sessionStorage.removeItem("kinelab-sesi");
    } else {
      localStorage.setItem("kinelab-sesi", raw);
      sessionStorage.removeItem("kinelab-sesi");
    }
    return sesi;
  } catch {
    return null;
  }
}

function simpanSesi() {
  localStorage.setItem("kinelab-sesi", JSON.stringify(sesi));
  sessionStorage.removeItem("kinelab-sesi");
}

try {
  sesi = ambilSesi();
} catch {
  sesi = null;
}

function keluar() {
  localStorage.removeItem("kinelab-sesi");
  sessionStorage.removeItem("kinelab-sesi");
  location.replace("/");
}

function tutupMenuProfil() {
  $("menu-akun-dashboard").classList.add("d-none");
  $("buka-profil").setAttribute("aria-expanded", "false");
}

if (!sesi || !sesi.token) {
  keluar();
} else {
  document.getElementById("keluar").addEventListener("click", keluar);
  $("buka-profil").onclick = () => {
    const menu = $("menu-akun-dashboard");
    const buka = menu.classList.contains("d-none");
    menu.classList.toggle("d-none", !buka);
    $("buka-profil").setAttribute("aria-expanded", String(buka));
  };
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".akun-navbar")) tutupMenuProfil();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") tutupMenuProfil();
  });
  jalankanDasbor();
}

async function api(url, options = {}) {
  let response;
  try {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${sesi.token}`,
      ...(options.headers || {})
    };
    if (options.body instanceof FormData) delete headers["Content-Type"];
    response = await fetch(url, {
      ...options,
      headers
    });
  } catch {
    throw new Error("Server tidak terhubung. Buka KineLab melalui http://localhost:3000.");
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("Server memberi respons yang tidak dapat dibaca.");
  }
  if (response.status === 401) {
    keluar();
    throw new Error(body.pesan || "Sesi berakhir. Silakan masuk kembali.");
  }
  if (!response.ok) throw new Error(body.pesan || "Permintaan tidak berhasil.");
  return body;
}

function jsonOptions(method, data) {
  return { method, body: JSON.stringify(data) };
}

function beriPesan(teks, jenis = "success") {
  const pesan = $("pesan-dashboard");
  pesan.textContent = teks;
  pesan.className = `alert alert-${jenis}`;
  pesan.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function bersihkan(element) {
  element.replaceChildren();
}

function buat(tag, className = "", teks = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (teks !== "") element.textContent = teks;
  return element;
}

function kosongkan(element, teks) {
  bersihkan(element);
  element.appendChild(buat("p", "empty-state mb-0", teks));
}

function buatBaris(judul, detail = "") {
  const item = buat("article", "list-row");
  item.appendChild(buat("h3", "", judul));
  if (detail) item.appendChild(buat("p", "", detail));
  return item;
}

function tambahAksi(parent, label, handler, className = "btn btn-outline-primary btn-sm") {
  const button = buat("button", className, label);
  button.type = "button";
  button.addEventListener("click", handler);
  parent.appendChild(button);
  return button;
}

function inisialNama(nama) {
  return nama.trim().split(/\s+/).slice(0, 2).map((bagian) => bagian[0]).join("").toUpperCase() || "K";
}

function renderAvatarNavbar(nama, foto) {
  const avatar = $("avatar-navbar");
  const inisialAvatar = $("inisial-profil");
  inisialAvatar.textContent = inisialNama(nama);
  if (foto) {
    avatar.src = foto;
    avatar.classList.remove("d-none");
    inisialAvatar.classList.add("d-none");
  } else {
    avatar.removeAttribute("src");
    avatar.classList.add("d-none");
    inisialAvatar.classList.remove("d-none");
  }
  $("buka-profil").setAttribute("aria-label", `Menu akun ${nama}`);
}

function renderPratinjauProfil(nama, foto) {
  const preview = $("foto-profil-preview");
  const inisialPreview = $("inisial-profil-preview");
  inisialPreview.textContent = inisialNama(nama);
  if (foto) {
    preview.src = foto;
    preview.classList.remove("d-none");
    inisialPreview.classList.add("d-none");
  } else {
    preview.removeAttribute("src");
    preview.classList.add("d-none");
    inisialPreview.classList.remove("d-none");
  }
}

function renderFotoProfil(nama, foto) {
  renderAvatarNavbar(nama, foto);
  renderPratinjauProfil(nama, foto);
}

async function bacaFotoProfil(file) {
  const tipeDidukung = ["image/jpeg", "image/png", "image/webp"];
  if (!tipeDidukung.includes(file.type)) throw new Error("Pilih foto berformat JPG, PNG, atau WEBP.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Ukuran file foto maksimal 10 MB.");

  const url = URL.createObjectURL(file);
  let gambar;
  try {
    gambar = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("File tidak dapat dibaca sebagai gambar."));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  if (gambar.naturalWidth * gambar.naturalHeight > 50000000) {
    throw new Error("Resolusi gambar terlalu besar. Pilih foto lain.");
  }
  return gambar;
}

function batasGeserFotoProfil() {
  if (!editorFotoProfil) return;
  const batas = 512 * (editorFotoProfil.zoom - 1) / 2;
  editorFotoProfil.x = Math.max(-batas, Math.min(batas, editorFotoProfil.x));
  editorFotoProfil.y = Math.max(-batas, Math.min(batas, editorFotoProfil.y));
}

function gambarPotonganFotoProfil() {
  if (!editorFotoProfil) return;
  const kanvas = $("kanvas-potong-foto");
  const konteks = kanvas.getContext("2d");
  if (!konteks) throw new Error("Foto tidak dapat diproses di browser ini.");
  const gambar = editorFotoProfil.gambar;
  const skala = kanvas.width / Math.min(gambar.naturalWidth, gambar.naturalHeight) * editorFotoProfil.zoom;
  konteks.clearRect(0, 0, kanvas.width, kanvas.height);
  konteks.fillStyle = "#ffffff";
  konteks.fillRect(0, 0, kanvas.width, kanvas.height);
  konteks.save();
  konteks.translate(kanvas.width / 2 + editorFotoProfil.x, kanvas.height / 2 + editorFotoProfil.y);
  konteks.rotate(editorFotoProfil.rotasi * Math.PI / 180);
  konteks.scale(skala, skala);
  konteks.drawImage(gambar, -gambar.naturalWidth / 2, -gambar.naturalHeight / 2);
  konteks.restore();
}

function tutupEditorPotonganFotoProfil() {
  editorFotoProfil = null;
  $("editor-potong-foto").classList.add("d-none");
  $("pratinjau-foto-profil-wrap").classList.remove("d-none");
  $("form-profil").querySelector('[type="submit"]').disabled = false;
  const kanvas = $("kanvas-potong-foto");
  const konteks = kanvas.getContext("2d");
  if (konteks) konteks.clearRect(0, 0, kanvas.width, kanvas.height);
}

function optimalkanPotonganFotoProfil() {
  const kanvas = $("kanvas-potong-foto");
  let kualitas = 0.84;
  let foto = kanvas.toDataURL("image/jpeg", kualitas);
  while (foto.length > 512 * 1024 && kualitas > 0.54) {
    kualitas = Math.max(0.54, kualitas - 0.1);
    foto = kanvas.toDataURL("image/jpeg", kualitas);
  }
  if (foto.length > 512 * 1024) throw new Error("Foto terlalu besar setelah diproses. Pilih foto lain.");
  return foto;
}

function buatTabel(headers, rows) {
  const wrap = buat("div", "table-responsive");
  const table = buat("table", "table table-sm align-middle mb-0");
  const thead = buat("thead");
  const headRow = buat("tr");
  headers.forEach((value) => headRow.appendChild(buat("th", "", value)));
  thead.appendChild(headRow);
  const tbody = buat("tbody");
  rows.forEach((values) => {
    const row = buat("tr");
    values.forEach((value) => {
      const cell = buat("td");
      if (value instanceof Node) cell.appendChild(value);
      else cell.textContent = value == null ? "—" : String(value);
      row.appendChild(cell);
    });
    tbody.appendChild(row);
  });
  table.append(thead, tbody);
  wrap.appendChild(table);
  return wrap;
}

const TAB_PERAN = {
  siswa: [
    ["Ringkasan", "panel-ringkasan"],
    ["Kelas", "panel-kelas"],
    ["Materi", "panel-materi"],
    ["Kuis", "panel-kuis"],
    ["Nilai & progres", "panel-progres"]
  ],
  guru: [
    ["Ringkasan", "panel-ringkasan"],
    ["Kelas & nilai", "panel-guru-kelas"],
    ["Materi", "panel-guru-materi"],
    ["Bank soal", "panel-guru-soal"],
    ["Kuis", "panel-guru-kuis"]
  ],
  admin: [
    ["Pengguna", "panel-admin-pengguna"],
    ["Aktivitas", "panel-admin-log"]
  ]
};

function pilihTab(button, panelId) {
  document.querySelectorAll(".dashboard-panel").forEach((panel) => panel.classList.add("d-none"));
  document.querySelectorAll("#navigasi-dashboard .nav-link").forEach((tab) => {
    tab.classList.toggle("active", tab === button);
    tab.setAttribute("aria-selected", String(tab === button));
  });
  $(panelId).classList.remove("d-none");
}

function pasangTab(peran) {
  const nav = $("navigasi-dashboard");
  bersihkan(nav);
  TAB_PERAN[peran].forEach(([judul, panelId], index) => {
    const button = buat("button", `nav-link${index === 0 ? " active" : ""}`, judul);
    button.type = "button";
    button.setAttribute("aria-selected", String(index === 0));
    button.addEventListener("click", () => pilihTab(button, panelId));
    nav.appendChild(button);
  });
  document.querySelectorAll(".dashboard-panel").forEach((panel) => panel.classList.add("d-none"));
  $(TAB_PERAN[peran][0][1]).classList.remove("d-none");
}

function pasangPengaturanProfil() {
  const dialog = $("dialog-profil");
  $("aksi-pengaturan-profil").onclick = () => {
    tutupMenuProfil();
    tutupEditorPotonganFotoProfil();
    $("profil-nama").value = penggunaAktif.nama;
    $("profil-email").value = penggunaAktif.email;
    $("profil-peran").value = penggunaAktif.peran.toUpperCase();
    fotoProfilDraf = penggunaAktif.foto_profil;
    renderPratinjauProfil(penggunaAktif.nama, fotoProfilDraf);
    $("pesan-foto-profil").classList.add("d-none");
    dialog.showModal();
  };
  $("pilih-foto-profil").onclick = () => $("file-foto-profil").click();
  $("hapus-foto-profil").onclick = () => {
    tutupEditorPotonganFotoProfil();
    fotoProfilDraf = null;
    renderPratinjauProfil(penggunaAktif.nama, fotoProfilDraf);
    $("file-foto-profil").value = "";
    $("pesan-foto-profil").classList.add("d-none");
  };
  $("file-foto-profil").onchange = async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    try {
      const gambar = await bacaFotoProfil(file);
      editorFotoProfil = { gambar, zoom: 1, rotasi: 0, x: 0, y: 0 };
      $("zoom-foto-profil").value = "1";
      $("nilai-zoom-foto-profil").textContent = "100%";
      $("rotasi-foto-profil").value = "0";
      $("nilai-rotasi-foto-profil").textContent = "0°";
      $("pratinjau-foto-profil-wrap").classList.add("d-none");
      $("editor-potong-foto").classList.remove("d-none");
      $("form-profil").querySelector('[type="submit"]').disabled = true;
      gambarPotonganFotoProfil();
      $("pesan-foto-profil").classList.add("d-none");
    } catch (error) {
      $("pesan-foto-profil").textContent = error.message;
      $("pesan-foto-profil").classList.remove("d-none");
    } finally {
      event.target.value = "";
    }
  };
  const kanvasPotong = $("kanvas-potong-foto");
  let posisiPointer = null;
  kanvasPotong.addEventListener("pointerdown", (event) => {
    if (!editorFotoProfil) return;
    event.preventDefault();
    posisiPointer = { x: event.clientX, y: event.clientY };
    kanvasPotong.classList.add("is-dragging");
    kanvasPotong.setPointerCapture(event.pointerId);
  });
  kanvasPotong.addEventListener("pointermove", (event) => {
    if (!posisiPointer || !editorFotoProfil) return;
    const batas = kanvasPotong.getBoundingClientRect();
    if (!batas.width || !batas.height) return;
    editorFotoProfil.x += (event.clientX - posisiPointer.x) * kanvasPotong.width / batas.width;
    editorFotoProfil.y += (event.clientY - posisiPointer.y) * kanvasPotong.height / batas.height;
    posisiPointer = { x: event.clientX, y: event.clientY };
    batasGeserFotoProfil();
    try {
      gambarPotonganFotoProfil();
    } catch (error) {
      $("pesan-foto-profil").textContent = error.message;
      $("pesan-foto-profil").classList.remove("d-none");
    }
  });
  const akhiriGeserFoto = () => {
    posisiPointer = null;
    kanvasPotong.classList.remove("is-dragging");
  };
  kanvasPotong.addEventListener("pointerup", akhiriGeserFoto);
  kanvasPotong.addEventListener("pointercancel", akhiriGeserFoto);
  kanvasPotong.addEventListener("lostpointercapture", akhiriGeserFoto);
  $("zoom-foto-profil").oninput = (event) => {
    if (!editorFotoProfil) return;
    editorFotoProfil.zoom = Number(event.target.value);
    $("nilai-zoom-foto-profil").textContent = `${Math.round(editorFotoProfil.zoom * 100)}%`;
    batasGeserFotoProfil();
    try {
      gambarPotonganFotoProfil();
    } catch (error) {
      $("pesan-foto-profil").textContent = error.message;
      $("pesan-foto-profil").classList.remove("d-none");
    }
  };
  $("rotasi-foto-profil").oninput = (event) => {
    if (!editorFotoProfil) return;
    editorFotoProfil.rotasi = Number(event.target.value);
    $("nilai-rotasi-foto-profil").textContent = `${editorFotoProfil.rotasi}°`;
    try {
      gambarPotonganFotoProfil();
    } catch (error) {
      $("pesan-foto-profil").textContent = error.message;
      $("pesan-foto-profil").classList.remove("d-none");
    }
  };
  $("atur-ulang-potong-foto").onclick = () => {
    if (!editorFotoProfil) return;
    editorFotoProfil.zoom = 1;
    editorFotoProfil.rotasi = 0;
    editorFotoProfil.x = 0;
    editorFotoProfil.y = 0;
    $("zoom-foto-profil").value = "1";
    $("nilai-zoom-foto-profil").textContent = "100%";
    $("rotasi-foto-profil").value = "0";
    $("nilai-rotasi-foto-profil").textContent = "0°";
    try {
      gambarPotonganFotoProfil();
    } catch (error) {
      $("pesan-foto-profil").textContent = error.message;
      $("pesan-foto-profil").classList.remove("d-none");
    }
  };
  $("gunakan-potongan-foto").onclick = () => {
    try {
      fotoProfilDraf = optimalkanPotonganFotoProfil();
      tutupEditorPotonganFotoProfil();
      renderPratinjauProfil($("profil-nama").value || penggunaAktif.nama, fotoProfilDraf);
      $("file-foto-profil").value = "";
      $("pesan-foto-profil").classList.add("d-none");
    } catch (error) {
      $("pesan-foto-profil").textContent = error.message;
      $("pesan-foto-profil").classList.remove("d-none");
    }
  };
  $("batalkan-potongan-foto").onclick = () => {
    tutupEditorPotonganFotoProfil();
    $("file-foto-profil").value = "";
    $("pesan-foto-profil").classList.add("d-none");
  };
  $("tutup-profil").onclick = () => dialog.close();
  $("batal-profil").onclick = () => dialog.close();
  $("profil-nama").oninput = () => renderPratinjauProfil(
    $("profil-nama").value || penggunaAktif.nama,
    fotoProfilDraf
  );
  dialog.addEventListener("close", () => {
    tutupEditorPotonganFotoProfil();
    $("form-profil").reset();
    $("file-foto-profil").value = "";
    fotoProfilDraf = penggunaAktif?.foto_profil || null;
    renderPratinjauProfil(penggunaAktif?.nama || "", fotoProfilDraf);
  });
  $("form-profil").onsubmit = async (event) => {
    event.preventDefault();
    if (editorFotoProfil) {
      $("pesan-foto-profil").textContent = "Gunakan atau batalkan penyesuaian foto sebelum menyimpan profil.";
      $("pesan-foto-profil").classList.remove("d-none");
      return;
    }
    const tombol = $("form-profil").querySelector('[type="submit"]');
    tombol.disabled = true;
    try {
      const updated = await api("/api/me/profile", jsonOptions("PUT", {
        nama: $("profil-nama").value.trim(),
        foto_profil: fotoProfilDraf
      }));
      penggunaAktif = updated;
      sesi = { ...sesi, nama: updated.nama, email: updated.email, peran: updated.peran, foto_profil: updated.foto_profil };
      simpanSesi();
      $("identitas-pengguna").textContent = `${updated.nama} · ${updated.peran.toUpperCase()}`;
      $("judul-dashboard").textContent = updated.peran === "siswa"
        ? `Halo, ${updated.nama}`
        : updated.peran === "guru" ? `Selamat mengajar, ${updated.nama}` : "Panel administrasi";
      renderFotoProfil(updated.nama, updated.foto_profil);
      dialog.close();
      beriPesan("Profil berhasil diperbarui.");
    } catch (error) {
      $("pesan-foto-profil").textContent = error.message;
      $("pesan-foto-profil").classList.remove("d-none");
    } finally {
      tombol.disabled = false;
    }
  };
}

async function jalankanDasbor() {
  try {
    const user = await api("/api/me");
    penggunaAktif = user;
    sesi = { ...sesi, nama: user.nama, email: user.email, peran: user.peran, foto_profil: user.foto_profil };
    simpanSesi();
    const peran = user.peran;
    if (!TAB_PERAN[peran]) return keluar();
    $("identitas-pengguna").textContent = `${user.nama} · ${peran.toUpperCase()}`;
    renderFotoProfil(user.nama, user.foto_profil);
    pasangPengaturanProfil();
    if (new URLSearchParams(location.search).get("settings") === "profile") {
      $("aksi-pengaturan-profil").click();
    }
    $("label-peran").textContent = peran === "siswa"
      ? "Ruang belajar siswa"
      : peran === "guru" ? "Dashboard Guru" : `Dasbor ${peran}`;
    $("judul-dashboard").textContent = peran === "siswa" ? `Halo, ${user.nama}` : peran === "guru" ? `Selamat mengajar, ${user.nama}` : "Panel administrasi";
    $("deskripsi-dashboard").textContent = peran === "siswa"
      ? "Kelola kelas, pelajari materi, kerjakan kuis, dan pantau progresmu."
      : peran === "guru"
        ? "Kelola materi, bank soal, kelas, serta pantau hasil belajar siswa."
        : "Kelola akun dan pantau aktivitas sistem KineLab.";
    pasangTab(peran);
    if (peran === "siswa") {
      $("ringkasan-kelas-siswa").classList.remove("d-none");
      $("buka-tab-kelas").onclick = () => {
        const tabKelas = Array.from($("navigasi-dashboard").querySelectorAll(".nav-link"))
          .find((button) => button.textContent === "Kelas");
        if (tabKelas) tabKelas.click();
      };
      await muatSiswa();
    }
    if (peran === "guru") await muatGuru();
    if (peran === "admin") await muatAdmin();
  } catch (error) {
    beriPesan(error.message, "danger");
  }
}

function kartuMetrik(label, nilai) {
  const column = buat("div", "col-sm-6 col-xl-3");
  const card = buat("div", "metric-card");
  card.append(buat("span", "", label), buat("strong", "", nilai));
  column.appendChild(card);
  return column;
}

async function muatSiswa() {
  const [kelas, materi, kuis, nilai, progres, permintaan] = await Promise.all([
    api("/api/siswa/kelas"),
    api("/api/materi"),
    api("/api/siswa/kuis"),
    api("/api/siswa/nilai"),
    api("/api/siswa/progres"),
    api("/api/siswa/permintaan-kelas")
  ]);
  const materiSelesai = progres.filter((item) => item.selesai).length;
  const rataNilai = nilai.length
    ? `${(nilai.reduce((jumlah, item) => jumlah + Number(item.nilai), 0) / nilai.length).toFixed(1)}`
    : "—";
  const metrik = $("ringkasan-kartu");
  bersihkan(metrik);
  [
    ["Kelas diikuti", kelas.length],
    ["Kuis tersedia", kuis.length],
    ["Materi selesai", materiSelesai],
    ["Rata-rata nilai", rataNilai]
  ].forEach(([label, total]) => metrik.appendChild(kartuMetrik(label, total)));

  renderMateri(materi, progres, $("materi-ringkasan"), kelas.length > 0);
  renderMateri(materi, progres, $("materi-siswa"), kelas.length > 0);
  renderKelasSiswa(kelas);
  renderKelasSiswa(
    kelas,
    "kelas-ringkasan",
    "Belum ada kelas yang disetujui. Buka tab Kelas untuk mengajukan kode dari Guru atau memeriksa permintaanmu."
  );
  renderPermintaanKelasSiswa(permintaan);
  renderKuisSiswa(kuis);
  renderNilai(nilai);
  renderProgres(progres);

  $("form-gabung").onsubmit = async (event) => {
    event.preventDefault();
    try {
      const result = await api("/api/siswa/kelas", jsonOptions("POST", { kode: $("kode-kelas").value.trim() }));
      $("form-gabung").reset();
      beriPesan(result.pesan);
      await muatSiswa();
    } catch (error) {
      beriPesan(error.message, "danger");
    }
  };
}

function renderPermintaanKelasSiswa(permintaan) {
  const target = $("permintaan-kelas-siswa");
  bersihkan(target);
  if (!permintaan.length) return kosongkan(target, "Belum ada permintaan bergabung.");
  permintaan.forEach((item) => {
    const status = item.status === "menunggu"
      ? "Menunggu persetujuan guru"
      : "Ditolak · Kamu dapat mengajukan ulang dengan kode kelas";
    target.appendChild(buatBaris(item.nama_kelas, `${item.kode} · ${status}`));
  });
}

function renderMateri(materi, progres, target, sudahGabungKelas) {
  bersihkan(target);
  if (!materi.length) {
    const pesanKosong = sudahGabungKelas
      ? "Belum ada materi yang diterbitkan untuk kelas yang kamu ikuti."
      : "Gabung kelas terlebih dahulu untuk melihat materi yang dibagikan guru.";
    return kosongkan(target, pesanKosong);
  }
  const selesai = new Set(progres.filter((item) => item.selesai).map((item) => item.id));
  materi.forEach((data) => {
    const col = buat("div", "col-md-6 col-xl-4");
    const card = buat("article", "list-row h-100");
    card.append(buat("span", "dashboard-kicker", data.topik.toUpperCase()), buat("h3", "mt-2", data.judul));
    if (data.isi) card.appendChild(renderIsiMateri(data.isi, "content-copy mt-2"));
    if (data.lampiran_nama) {
      const tombolLampiran = buat("button", "btn btn-outline-primary btn-sm mt-2", `Buka lampiran: ${data.lampiran_nama}`);
      tombolLampiran.type = "button";
      tombolLampiran.onclick = () => bukaLampiranSiswa(data.id, data.lampiran_nama);
      card.appendChild(tombolLampiran);
    }
    const actions = buat("div", "row-actions");
    if (selesai.has(data.id)) {
      actions.appendChild(buat("span", "badge-status aktif", "Selesai"));
    } else {
      tambahAksi(actions, "Tandai selesai", async () => {
        try {
          const result = await api(`/api/siswa/progres/${data.id}`, jsonOptions("POST", { selesai: true }));
          beriPesan(result.pesan);
          await muatSiswa();
        } catch (error) {
          beriPesan(error.message, "danger");
        }
      });
    }
    card.appendChild(actions);
    col.appendChild(card);
    target.appendChild(col);
  });
}

function renderKelasSiswa(
  kelas,
  targetId = "kelas-siswa",
  pesanKosong = "Belum bergabung ke kelas. Masukkan kode yang diberikan guru."
) {
  const target = $(targetId);
  bersihkan(target);
  if (!kelas.length) return kosongkan(target, pesanKosong);
  kelas.forEach((data) => {
    const col = buat("div", "col-md-6 col-xl-4");
    const card = buat("article", "list-row h-100");
    card.append(buat("h3", "", data.nama), buat("p", "", `Guru: ${data.nama_guru}`), buat("p", "mt-1", `Kode kelas: ${data.kode}`));
    col.appendChild(card);
    target.appendChild(col);
  });
}

function renderKuisSiswa(kuis) {
  const target = $("kuis-siswa");
  bersihkan(target);
  if (!kuis.length) kosongkan(target, "Belum ada kuis. Bergabunglah ke kelas untuk melihat kuis.");
  kuis.forEach((data) => {
    const item = buatBaris(data.judul, `${data.nama_kelas} · ${data.jumlah_soal} soal · ${data.batas_menit} menit · ${data.jumlah_percobaan}/${data.kesempatan} percobaan`);
    const aksi = buat("div", "row-actions");
    if (data.nilai_terbaik !== null) aksi.appendChild(buat("span", "badge-status", `Nilai terbaik: ${Number(data.nilai_terbaik).toFixed(1)}`));
    if (Number(data.jumlah_percobaan) < Number(data.kesempatan)) {
      tambahAksi(aksi, "Mulai kuis", () => mulaiKuis(data.id));
    } else {
      aksi.appendChild(buat("span", "badge-status nonaktif", "Kesempatan habis"));
    }
    item.appendChild(aksi);
    target.appendChild(item);
  });
}

async function mulaiKuis(id) {
  const area = $("area-kuis");
  try {
    const data = await api(`/api/siswa/kuis/${id}/mulai`, jsonOptions("POST", {}));
    renderFormKuis(data);
    area.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    beriPesan(error.message, "danger");
  }
}

function pilihanSoal(data) {
  if (Array.isArray(data.pilihan)) return data.pilihan;
  if (typeof data.pilihan === "string") {
    try {
      const pilihan = JSON.parse(data.pilihan);
      return Array.isArray(pilihan) ? pilihan : [];
    } catch {
      return [];
    }
  }
  return [];
}

function renderFormKuis(data) {
  const area = $("area-kuis");
  bersihkan(area);
  area.classList.remove("d-none");
  area.classList.add("quiz-running");
  area.appendChild(buat("h3", "h5", data.judul));
  const timer = buat("div", "quiz-timer", "");
  area.appendChild(timer);
  const form = buat("form");
  const durasiAwal = Number(data.sisaDetik ?? Number(data.batasMenit) * 60);
  let sisa = durasiAwal;
  let sudahKirim = false;
  const interval = window.setInterval(() => {
    sisa -= 1;
    timer.textContent = `Sisa waktu ${Math.floor(Math.max(sisa, 0) / 60)}:${String(Math.max(sisa, 0) % 60).padStart(2, "0")}`;
    if (sisa <= 0) {
      window.clearInterval(interval);
      if (!sudahKirim) form.requestSubmit();
    }
  }, 1000);
  timer.textContent = `Sisa waktu ${Math.floor(sisa / 60)}:${String(sisa % 60).padStart(2, "0")}`;

  data.questions.forEach((question, index) => {
    const fieldset = buat("fieldset", "quiz-question");
    const questionTitle = buat("h4", "quiz-question-title", `${index + 1}. ${question.pertanyaan}`);
    questionTitle.id = `quiz-question-${question.id}`;
    fieldset.setAttribute("aria-labelledby", questionTitle.id);
    fieldset.appendChild(questionTitle);
    if (question.jenis === "pilihan_ganda") {
      pilihanSoal(question).forEach((choice, choiceIndex) => {
        const label = buat("label", "form-check d-block mb-2");
        const input = document.createElement("input");
        input.className = "form-check-input";
        input.type = "radio";
        input.name = `jawaban-${question.id}`;
        input.value = choice;
        label.append(input, document.createTextNode(` ${choice}`));
        fieldset.appendChild(label);
      });
    } else {
      const input = buat("input", "form-control");
      input.type = question.jenis === "isian_singkat" ? "text" : "number";
      if (question.jenis === "isian_singkat") {
        input.maxLength = 255;
        input.placeholder = "Tulis jawaban singkat";
        input.autocomplete = "off";
      } else {
        input.step = "any";
      }
      input.name = `jawaban-${question.id}`;
      input.setAttribute("aria-label", `Jawaban soal ${index + 1}`);
      fieldset.appendChild(input);
    }
    form.appendChild(fieldset);
  });

  const buttons = buat("div", "d-flex gap-2 mt-3");
  const submit = buat("button", "btn btn-primary", "Kirim jawaban");
  submit.type = "submit";
  const cancel = buat("button", "btn btn-outline-secondary", "Tutup kuis");
  cancel.type = "button";
  cancel.addEventListener("click", () => {
    window.clearInterval(interval);
    area.classList.add("d-none");
    area.classList.remove("quiz-running");
  });
  buttons.append(submit, cancel);
  form.appendChild(buttons);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sudahKirim) return;
    sudahKirim = true;
    window.clearInterval(interval);
    submit.disabled = true;
    const jawaban = data.questions.map((question) => {
      const input = form.querySelector(`[name="jawaban-${question.id}"]:checked`)
        || form.querySelector(`[name="jawaban-${question.id}"]`);
      return { id_soal: question.id, jawaban: input ? input.value.trim() : "" };
    });
    try {
      const result = await api(`/api/siswa/kuis/attempts/${data.attemptId}/submit`, jsonOptions("POST", { jawaban }));
      area.classList.remove("quiz-running");
      bersihkan(area);
      area.append(
        buat("h3", "h5", "Kuis selesai"),
        buat("p", "mb-1", `Nilai: ${Number(result.nilai).toFixed(1)} · ${result.jumlahBenar} dari ${result.jumlahSoal} jawaban benar.`),
        buat("p", "text-secondary mb-0", result.pesan)
      );
      await muatSiswa();
    } catch (error) {
      sudahKirim = false;
      submit.disabled = false;
      beriPesan(error.message, "danger");
    }
  });
  area.appendChild(form);
}

function renderNilai(nilai) {
  const target = $("nilai-siswa");
  bersihkan(target);
  if (!nilai.length) return kosongkan(target, "Nilai akan muncul setelah kamu menyelesaikan kuis.");
  nilai.forEach((item) => {
    const status = Number(item.nilai) >= Number(item.nilai_tuntas) ? "Tuntas" : "Perlu latihan";
    const row = buatBaris(item.judul, `${item.nama_kelas} · Nilai ${Number(item.nilai).toFixed(1)} · ${status}`);
    target.appendChild(row);
  });
}

function renderProgres(progres) {
  const target = $("progres-siswa");
  bersihkan(target);
  if (!progres.length) return kosongkan(target, "Progres materi belum tercatat.");
  progres.forEach((item) => {
    target.appendChild(buatBaris(item.judul, `${item.topik.toUpperCase()} · ${item.selesai ? "Selesai" : "Sedang dipelajari"}`));
  });
}

async function muatGuru() {
  pasangFormGuru();
  pasangFormKelasGuru();
  const labels = ["Daftar kelas", "Materi", "Bank soal", "Kuis", "Permintaan bergabung"];
  const hasil = await Promise.allSettled([
    api("/api/guru/kelas"),
    api("/api/guru/materi"),
    api("/api/guru/soal"),
    api("/api/guru/kuis"),
    api("/api/guru/permintaan-kelas")
  ]);
  const errors = [];
  const [kelas, materi, soal, kuis, permintaan] = hasil.map((result, index) => {
    if (result.status === "fulfilled") return result.value;
    errors.push(`${labels[index]}: ${result.reason.message}`);
    return null;
  });

  if (kelas) {
    renderKelasGuru(kelas);
    isiPilihanKelas(kelas);
  } else {
    kosongkan($("kelas-guru"), "Daftar kelas gagal dimuat. Formulir buat kelas tetap dapat digunakan.");
    isiPilihanKelas([]);
    ["kuis-kelas", "pilih-kelas-nilai"].forEach((id) => {
      $(id).options[0].textContent = "Daftar kelas gagal dimuat";
    });
  }
  if (permintaan) renderPermintaanKelasGuru(permintaan);
  else kosongkan($("permintaan-kelas-guru"), "Permintaan bergabung gagal dimuat.");
  if (materi) renderMateriGuru(materi);
  else kosongkan($("daftar-materi-guru"), "Materi gagal dimuat.");
  if (soal) renderSoalGuru(soal);
  else kosongkan($("daftar-soal-guru"), "Bank soal gagal dimuat.");
  if (kuis) renderKuisGuru(kuis);
  else kosongkan($("daftar-kuis-guru"), "Kuis gagal dimuat.");
  isiPilihanSoal(soal || []);
  $("pilih-kelas-nilai").onchange = muatRingkasanKelas;
  if (kelas && kelas.length) await muatRingkasanKelas();
  if (errors.length) beriPesan(`Sebagian data dasbor guru gagal dimuat. ${errors.join(" · ")}`, "danger");
  return errors;
}

function pasangFormKelasGuru() {
  $("form-buat-kelas").onsubmit = async (event) => {
    event.preventDefault();
    try {
      const result = await api("/api/guru/kelas", jsonOptions("POST", { nama: $("nama-kelas").value.trim() }));
      $("form-buat-kelas").reset();
      const errors = await muatGuru();
      const pesan = `Kelas berhasil dibuat. Kode bergabung: ${result.kode}`;
      beriPesan(errors.length ? `${pesan} Namun sebagian data dasbor gagal dimuat: ${errors.join(" · ")}` : pesan, errors.length ? "warning" : "success");
    } catch (error) {
      beriPesan(error.message, "danger");
    }
  };
}

function renderPermintaanKelasGuru(permintaan) {
  const target = $("permintaan-kelas-guru");
  bersihkan(target);
  if (!permintaan.length) return kosongkan(target, "Belum ada permintaan bergabung yang menunggu.");
  if (permintaan.length > 1) {
    const aksiMassal = buat("div", "d-flex flex-wrap justify-content-end gap-2 mb-2");
    const setujuiSemua = buat("button", "btn btn-primary btn-sm", "Setujui semua");
    setujuiSemua.type = "button";
    setujuiSemua.onclick = () => prosesSemuaPermintaanKelas("terima", permintaan.length);
    const tolakSemua = buat("button", "btn btn-outline-danger btn-sm", "Tolak semua");
    tolakSemua.type = "button";
    tolakSemua.onclick = () => prosesSemuaPermintaanKelas("tolak", permintaan.length);
    aksiMassal.append(setujuiSemua, tolakSemua);
    target.appendChild(aksiMassal);
  }
  permintaan.forEach((item) => {
    const row = buatBaris(item.nama_siswa, `${item.email_siswa} · ${item.nama_kelas} · Kode ${item.kode}`);
    const actions = buat("div", "row-actions");
    const proses = async (keputusan) => {
      try {
        const result = await api(
          `/api/guru/kelas/${item.id_kelas}/permintaan/${item.id_siswa}`,
          jsonOptions("POST", { keputusan })
        );
        beriPesan(result.pesan);
        await muatGuru();
      } catch (error) {
        beriPesan(error.message, "danger");
      }
    };
    tambahAksi(actions, "Setujui", () => proses("terima"));
    tambahAksi(actions, "Tolak", () => proses("tolak"), "btn btn-outline-danger btn-sm");
    row.appendChild(actions);
    target.appendChild(row);
  });
}

async function prosesSemuaPermintaanKelas(keputusan, jumlah) {
  const aksi = keputusan === "terima" ? "menyetujui" : "menolak";
  if (!window.confirm(`Apakah Anda yakin ingin ${aksi} semua ${jumlah} permintaan yang menunggu?`)) return;
  const target = $("permintaan-kelas-guru");
  target.querySelectorAll("button").forEach((button) => {
    button.disabled = true;
  });
  try {
    const result = await api("/api/guru/permintaan-kelas/semua", jsonOptions("POST", { keputusan }));
    beriPesan(result.pesan);
    await muatGuru();
  } catch (error) {
    beriPesan(error.message, "danger");
    await muatGuru();
  }
}

function renderKelasGuru(kelas) {
  const target = $("kelas-guru");
  bersihkan(target);
  if (!kelas.length) kosongkan(target, "Belum ada kelas. Buat kelas agar siswa dapat bergabung.");
  kelas.forEach((item) => {
    const col = buat("div", "col-md-6 col-xl-4");
    const card = buat("article", "list-row h-100");
    card.append(
      buat("h3", "", item.nama),
      buat("p", "", `Kode: ${item.kode}`),
      buat("p", "mt-1", `${item.jumlah_siswa} siswa · ${item.aktif ? "Aktif" : "Nonaktif"}`)
    );
    const actions = buat("div", "row-actions");
    tambahAksi(actions, item.aktif ? "Nonaktifkan" : "Aktifkan", async () => {
      try {
        await api(`/api/guru/kelas/${item.id}`, jsonOptions("PUT", { nama: item.nama, aktif: !item.aktif }));
        await muatGuru();
      } catch (error) {
        beriPesan(error.message, "danger");
      }
    });
    tambahAksi(actions, "Hapus", async () => {
      const konfirmasi = window.confirm(
        `Hapus kelas "${item.nama}"? Siswa yang tergabung dan permintaan bergabung akan ikut dihapus. Kelas yang memiliki kuis tidak dapat dihapus.`
      );
      if (!konfirmasi) return;
      try {
        const result = await api(`/api/guru/kelas/${item.id}`, { method: "DELETE" });
        const errors = await muatGuru();
        beriPesan(
          errors.length ? `${result.pesan} Namun sebagian data dasbor gagal dimuat: ${errors.join(" · ")}` : result.pesan,
          errors.length ? "warning" : "success"
        );
      } catch (error) {
        beriPesan(error.message, "danger");
      }
    }, "btn btn-outline-danger btn-sm");
    card.appendChild(actions);
    const formNama = buat("form", "row g-2 mt-2");
    const colInput = buat("div", "col");
    const inputNama = buat("input", "form-control form-control-sm");
    inputNama.value = item.nama;
    inputNama.maxLength = 60;
    inputNama.required = true;
    inputNama.setAttribute("aria-label", `Nama baru untuk ${item.nama}`);
    colInput.appendChild(inputNama);
    const colButton = buat("div", "col-auto");
    const simpanNama = buat("button", "btn btn-outline-secondary btn-sm", "Simpan nama");
    simpanNama.type = "submit";
    colButton.appendChild(simpanNama);
    formNama.append(colInput, colButton);
    formNama.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await api(`/api/guru/kelas/${item.id}`, jsonOptions("PUT", { nama: inputNama.value.trim(), aktif: Boolean(item.aktif) }));
        beriPesan("Nama kelas diperbarui.");
        await muatGuru();
      } catch (error) {
        beriPesan(error.message, "danger");
      }
    });
    card.appendChild(formNama);
    col.appendChild(card);
    target.appendChild(col);
  });
}

function isiPilihanKelas(kelas) {
  ["kuis-kelas", "pilih-kelas-nilai"].forEach((id) => {
    const select = $(id);
    bersihkan(select);
    if (!kelas.length) {
      const option = buat("option", "", "Buat kelas terlebih dahulu");
      option.value = "";
      select.appendChild(option);
      select.disabled = true;
      return;
    }
    select.disabled = false;
    kelas.forEach((item) => {
      const option = buat("option", "", item.nama);
      option.value = item.id;
      select.appendChild(option);
    });
  });
}

async function muatRingkasanKelas() {
  const kelasId = $("pilih-kelas-nilai").value;
  const target = $("ringkasan-kelas-guru");
  if (!kelasId) return kosongkan(target, "Pilih kelas untuk melihat ringkasan.");
  try {
    const data = await api(`/api/guru/kelas/${kelasId}/ringkasan`);
    bersihkan(target);
    target.appendChild(buat("h3", "h6", `${data.kelas.nama} · ${data.kelas.kode}`));
    if (!data.siswa.length) {
      target.appendChild(buat("p", "empty-state", "Belum ada siswa yang bergabung ke kelas ini."));
    } else {
      const rows = data.siswa.map((item) => [
        item.nama,
        item.email,
        item.jumlah_percobaan,
        item.rata_nilai === null ? "—" : Number(item.rata_nilai).toFixed(1),
        item.materi_selesai
      ]);
      target.appendChild(buatTabel(["Siswa", "Email", "Percobaan", "Rata-rata", "Materi selesai"], rows));
    }
    target.appendChild(buat("h3", "h6 mt-4", "Nilai kuis"));
    if (!data.nilai.length) target.appendChild(buat("p", "empty-state", "Belum ada hasil kuis."));
    else {
      target.appendChild(buatTabel(
        ["Siswa", "Kuis", "Nilai"],
        data.nilai.map((item) => [item.nama_siswa, item.judul_kuis, item.nilai === null ? "Belum selesai" : Number(item.nilai).toFixed(1)])
      ));
    }
  } catch (error) {
    beriPesan(error.message, "danger");
  }
}

function pasangFormGuru() {
  $("form-materi").onsubmit = async (event) => {
    event.preventDefault();
    const id = $("materi-id").value;
    const isi = $("materi-isi").value.trim();
    const file = $("materi-lampiran").files[0];
    const lampiranSaatIni = !$("lampiran-materi-tersimpan").classList.contains("d-none")
      && !$("hapus-lampiran-materi").checked;
    if (!isi && !file && !lampiranSaatIni) {
      beriPesan("Isi materi atau pilih file lampiran terlebih dahulu.", "danger");
      return;
    }
    const data = new FormData();
    data.append("judul", $("materi-judul").value.trim());
    data.append("topik", $("materi-topik").value);
    data.append("isi", isi);
    data.append("terbit", String($("materi-terbit").checked));
    data.append("hapus_lampiran", String($("hapus-lampiran-materi").checked));
    if (file) data.append("lampiran", file, file.name);
    try {
      const result = await api(
        id ? `/api/guru/materi/${id}` : "/api/guru/materi",
        { method: id ? "PUT" : "POST", body: data }
      );
      resetFormMateri();
      beriPesan(result.pesan || "Materi disimpan.");
      await muatGuru();
    } catch (error) {
      beriPesan(error.message, "danger");
    }
  };
  $("materi-lampiran").onchange = () => {
    const [file] = $("materi-lampiran").files;
    $("pesan-lampiran-materi").classList.add("d-none");
    if (!file) {
      $("nama-lampiran-terpilih").classList.add("d-none");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      $("materi-lampiran").value = "";
      $("pesan-lampiran-materi").textContent = "Ukuran lampiran maksimal 50 MB.";
      $("pesan-lampiran-materi").classList.remove("d-none");
      $("nama-lampiran-terpilih").classList.add("d-none");
      return;
    }
    $("hapus-lampiran-materi").checked = false;
    $("nama-lampiran-terpilih").textContent = `File dipilih: ${file.name}`;
    $("nama-lampiran-terpilih").classList.remove("d-none");
  };
  $("hapus-lampiran-materi").onchange = () => {
    if ($("hapus-lampiran-materi").checked) {
      $("materi-lampiran").value = "";
      $("nama-lampiran-terpilih").classList.add("d-none");
    }
  };
  $("batal-materi").onclick = resetFormMateri;
  $("soal-jenis").onchange = () => {
    const jenis = $("soal-jenis").value;
    const angka = jenis === "isian_angka";
    $("pilihan-soal-wrap").classList.toggle("d-none", jenis !== "pilihan_ganda");
    $("soal-toleransi-wrap").classList.toggle("d-none", !angka);
    $("soal-toleransi").disabled = !angka;
    $("soal-kunci-bantuan").textContent = jenis === "isian_singkat"
      ? "Dinilai otomatis; kapitalisasi dan spasi berlebih tidak dibedakan."
      : angka
        ? "Isian angka lama dinilai menggunakan toleransi."
        : "Pilih kunci yang sama persis dengan salah satu pilihan.";
  };
  $("soal-jenis").dispatchEvent(new Event("change"));
  $("form-soal").onsubmit = async (event) => {
    event.preventDefault();
    const id = $("soal-id").value;
    const data = {
      topik: $("soal-topik").value,
      jenis: $("soal-jenis").value,
      pertanyaan: $("soal-pertanyaan").value.trim(),
      pilihan: $("soal-jenis").value === "pilihan_ganda"
        ? $("soal-pilihan").value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)
        : null,
      kunci: $("soal-kunci").value.trim(),
      toleransi_persen: Number($("soal-toleransi").value),
      pembahasan: $("soal-pembahasan").value.trim()
    };
    try {
      const result = await api(id ? `/api/guru/soal/${id}` : "/api/guru/soal", jsonOptions(id ? "PUT" : "POST", data));
      resetFormSoal();
      beriPesan(result.pesan || "Soal disimpan.");
      await muatGuru();
    } catch (error) {
      beriPesan(error.message, "danger");
    }
  };
  $("batal-soal").onclick = resetFormSoal;
  $("form-kuis").onsubmit = async (event) => {
    event.preventDefault();
    const selected = [...$("pilihan-kuis").querySelectorAll('input[name="soal-kuis"]:checked')].map((item) => Number(item.value));
    const data = {
      id_kelas: Number($("kuis-kelas").value),
      judul: $("kuis-judul").value.trim(),
      batas_menit: Number($("kuis-durasi").value),
      kesempatan: Number($("kuis-kesempatan").value),
      nilai_tuntas: Number($("kuis-tuntas").value),
      acak: $("kuis-acak").checked,
      id_soal: selected
    };
    try {
      const result = await api("/api/guru/kuis", jsonOptions("POST", data));
      $("form-kuis").reset();
      beriPesan(result.pesan);
      await muatGuru();
    } catch (error) {
      beriPesan(error.message, "danger");
    }
  };
}

function resetFormMateri() {
  $("form-materi").reset();
  $("materi-id").value = "";
  $("judul-form-materi").textContent = "Tambah materi";
  $("batal-materi").classList.add("d-none");
  $("materi-lampiran").value = "";
  $("nama-lampiran-terpilih").classList.add("d-none");
  $("lampiran-materi-tersimpan").classList.add("d-none");
  $("pesan-lampiran-materi").classList.add("d-none");
}

function bukaLampiranGuru(id, nama) {
  return bukaLampiranMateri(`/api/guru/materi/${id}/lampiran`, nama);
}

function bukaLampiranSiswa(id, nama) {
  return bukaLampiranMateri(`/api/materi/${id}/lampiran`, nama);
}

async function bukaLampiranMateri(urlLampiran, nama) {
  const tab = window.open("about:blank", "_blank");
  try {
    const response = await fetch(urlLampiran, {
      headers: { Authorization: `Bearer ${sesi.token}` }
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
    beriPesan(error.message, "danger");
  }
}

function renderMateriGuru(materi) {
  const target = $("daftar-materi-guru");
  bersihkan(target);
  if (!materi.length) return kosongkan(target, "Materi yang dibuat akan muncul di sini.");
  materi.forEach((item) => {
    const detail = [
      item.topik.toUpperCase(),
      item.terbit ? "Terbit" : "Draf",
      item.isi ? item.isi.slice(0, 180) : "",
      item.lampiran_nama ? `Lampiran: ${item.lampiran_nama}` : ""
    ].filter(Boolean).join(" · ");
    const row = buatBaris(item.judul, detail);
    const actions = buat("div", "row-actions");
    if (item.lampiran_nama) {
      tambahAksi(actions, "Buka lampiran", () => bukaLampiranGuru(item.id, item.lampiran_nama));
    }
    tambahAksi(actions, "Edit", () => {
      $("materi-id").value = item.id;
      $("materi-judul").value = item.judul;
      $("materi-topik").value = item.topik;
      $("materi-isi").value = item.isi;
      $("materi-terbit").checked = Boolean(item.terbit);
      $("materi-lampiran").value = "";
      $("nama-lampiran-terpilih").classList.add("d-none");
      $("hapus-lampiran-materi").checked = false;
      $("lampiran-materi-tersimpan").classList.toggle("d-none", !item.lampiran_nama);
      $("nama-lampiran-tersimpan").textContent = item.lampiran_nama || "";
      $("buka-lampiran-tersimpan").onclick = () => bukaLampiranGuru(item.id, item.lampiran_nama);
      $("pesan-lampiran-materi").classList.add("d-none");
      $("judul-form-materi").textContent = "Edit materi";
      $("batal-materi").classList.remove("d-none");
      $("form-materi").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    tambahAksi(actions, "Hapus", async () => {
      if (!window.confirm(`Hapus materi "${item.judul}"?`)) return;
      try {
        const result = await api(`/api/guru/materi/${item.id}`, { method: "DELETE" });
        beriPesan(result.pesan);
        await muatGuru();
      } catch (error) {
        beriPesan(error.message, "danger");
      }
    }, "btn btn-outline-danger btn-sm");
    row.appendChild(actions);
    target.appendChild(row);
  });
}

function resetFormSoal() {
  $("form-soal").reset();
  $("soal-id").value = "";
  const opsiAngkaLama = $("soal-jenis").querySelector('option[data-legacy="true"]');
  if (opsiAngkaLama) opsiAngkaLama.remove();
  $("soal-jenis").value = "pilihan_ganda";
  $("judul-form-soal").textContent = "Tambah soal";
  $("batal-soal").classList.add("d-none");
  $("pilihan-soal-wrap").classList.remove("d-none");
  $("soal-toleransi-wrap").classList.add("d-none");
  $("soal-toleransi").disabled = true;
  $("soal-kunci-bantuan").textContent = "Pilih kunci yang sama persis dengan salah satu pilihan.";
}

function renderSoalGuru(soal) {
  const target = $("daftar-soal-guru");
  bersihkan(target);
  if (!soal.length) return kosongkan(target, "Soal yang dibuat akan muncul di sini.");
  soal.forEach((item) => {
    const labelJenis = item.jenis === "pilihan_ganda"
      ? "Pilihan ganda"
      : item.jenis === "isian_singkat" ? "Isian singkat" : "Isian angka (lama)";
    const row = buatBaris(item.pertanyaan, `${item.topik.toUpperCase()} · ${labelJenis}`);
    const actions = buat("div", "row-actions");
    tambahAksi(actions, "Edit", () => {
      $("soal-id").value = item.id;
      $("soal-topik").value = item.topik;
      const opsiAngkaLama = $("soal-jenis").querySelector('option[data-legacy="true"]');
      if (item.jenis === "isian_angka" && !$("soal-jenis").querySelector('option[value="isian_angka"]')) {
        const opsiBaru = buat("option", "", "Isian angka (soal lama)");
        opsiBaru.value = "isian_angka";
        opsiBaru.dataset.legacy = "true";
        $("soal-jenis").appendChild(opsiBaru);
      } else if (item.jenis !== "isian_angka" && opsiAngkaLama) {
        opsiAngkaLama.remove();
      }
      $("soal-jenis").value = item.jenis;
      $("soal-pertanyaan").value = item.pertanyaan;
      $("soal-pilihan").value = pilihanSoal(item).join("\n");
      $("soal-kunci").value = item.kunci;
      $("soal-toleransi").value = item.toleransi_persen;
      $("soal-pembahasan").value = item.pembahasan;
      $("judul-form-soal").textContent = "Edit soal";
      $("batal-soal").classList.remove("d-none");
      $("soal-jenis").dispatchEvent(new Event("change"));
      $("form-soal").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    tambahAksi(actions, "Arsipkan", async () => {
      if (!window.confirm("Arsipkan soal ini dari bank soal?")) return;
      try {
        const result = await api(`/api/guru/soal/${item.id}`, { method: "DELETE" });
        beriPesan(result.pesan);
        await muatGuru();
      } catch (error) {
        beriPesan(error.message, "danger");
      }
    }, "btn btn-outline-danger btn-sm");
    row.appendChild(actions);
    target.appendChild(row);
  });
}

function isiPilihanSoal(soal) {
  const target = $("pilihan-kuis");
  bersihkan(target);
  if (!soal.length) return kosongkan(target, "Buat soal terlebih dahulu sebelum membuat kuis.");
  soal.forEach((item) => {
    const label = buat("label", "question-option");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "form-check-input mt-1";
    checkbox.name = "soal-kuis";
    checkbox.value = item.id;
    const title = buat("span", "", `${item.topik.toUpperCase()} · ${item.pertanyaan}`);
    label.append(checkbox, title);
    target.appendChild(label);
  });
}

function renderKuisGuru(kuis) {
  const target = $("daftar-kuis-guru");
  bersihkan(target);
  if (!kuis.length) return kosongkan(target, "Kuis yang dibuat akan muncul di sini.");
  kuis.forEach((item) => {
    target.appendChild(buatBaris(item.judul, `${item.nama_kelas} · ${item.jumlah_soal} soal · ${item.batas_menit} menit · ${item.kesempatan} kesempatan`));
  });
}

async function muatAdmin() {
  $("form-admin-pengguna").onsubmit = async (event) => {
    event.preventDefault();
    const data = {
      nama: $("admin-nama").value.trim(),
      email: $("admin-email").value.trim(),
      sandi: $("admin-sandi").value,
      peran: $("admin-peran").value,
      status: $("admin-status").value
    };
    try {
      const result = await api("/api/admin/pengguna", jsonOptions("POST", data));
      $("form-admin-pengguna").reset();
      beriPesan(result.pesan);
      await muatPengguna();
    } catch (error) {
      beriPesan(error.message, "danger");
    }
  };
  $("cari-pengguna").oninput = muatPengguna;
  $("batal-reset-password").onclick = () => $("dialog-reset-password").close();
  $("dialog-reset-password").addEventListener("close", () => {
    $("form-reset-password").reset();
    $("pesan-reset-password").classList.add("d-none");
    idPenggunaReset = null;
  });
  $("form-reset-password").onsubmit = async (event) => {
    event.preventDefault();
    const sandi = $("password-reset-baru").value;
    if (sandi !== $("password-reset-konfirmasi").value) {
      $("pesan-reset-password").textContent = "Konfirmasi password tidak sama.";
      $("pesan-reset-password").classList.remove("d-none");
      return;
    }
    const tombol = $("form-reset-password").querySelector('[type="submit"]');
    tombol.disabled = true;
    try {
      const result = await api(
        `/api/admin/pengguna/${idPenggunaReset}/password`,
        jsonOptions("PUT", { sandi })
      );
      $("dialog-reset-password").close();
      beriPesan(result.pesan);
    } catch (error) {
      $("pesan-reset-password").textContent = error.message;
      $("pesan-reset-password").classList.remove("d-none");
    } finally {
      tombol.disabled = false;
    }
  };
  await Promise.all([muatPengguna(), muatLog()]);
}

async function muatPengguna() {
  const users = await api(`/api/admin/pengguna?cari=${encodeURIComponent($("cari-pengguna").value.trim())}`);
  const target = $("tabel-pengguna");
  bersihkan(target);
  if (!users.length) {
    const row = buat("tr");
    const cell = buat("td", "text-secondary text-center py-4", "Pengguna tidak ditemukan.");
    cell.colSpan = 5;
    row.appendChild(cell);
    target.appendChild(row);
    return;
  }
  users.forEach((user) => {
    const row = buat("tr");
    row.append(buat("td", "", user.nama), buat("td", "", user.email));
    const roleCell = buat("td");
    const role = document.createElement("select");
    role.className = "form-select form-select-sm";
    role.setAttribute("aria-label", `Peran ${user.email}`);
    [["siswa", "Siswa"], ["guru", "Guru"], ["admin", "Admin"]].forEach(([value, label]) => {
      const option = buat("option", "", label);
      option.value = value;
      option.selected = user.peran === value;
      role.appendChild(option);
    });
    roleCell.appendChild(role);
    const statusCell = buat("td");
    const status = document.createElement("select");
    status.className = "form-select form-select-sm";
    status.setAttribute("aria-label", `Status ${user.email}`);
    [["belum_verifikasi", "Menunggu"], ["aktif", "Aktif"], ["nonaktif", "Nonaktif"]].forEach(([value, label]) => {
      const option = buat("option", "", label);
      option.value = value;
      option.selected = user.status === value;
      status.appendChild(option);
    });
    statusCell.appendChild(status);
    const actionCell = buat("td");
    const actions = buat("div", "d-flex flex-wrap gap-2");
    tambahAksi(actions, "Atur password", () => {
      idPenggunaReset = user.id;
      $("form-reset-password").reset();
      $("pesan-reset-password").classList.add("d-none");
      $("pengguna-reset-password").textContent = `${user.nama} · ${user.email}`;
      $("dialog-reset-password").showModal();
      $("password-reset-baru").focus();
    }, "btn btn-outline-secondary btn-sm");
    tambahAksi(actions, "Simpan", async () => {
      try {
        const result = await api(`/api/admin/pengguna/${user.id}`, jsonOptions("PUT", {
          nama: user.nama, email: user.email, peran: role.value, status: status.value, sandi: ""
        }));
        beriPesan(result.pesan);
        await muatPengguna();
      } catch (error) {
        beriPesan(error.message, "danger");
      }
    });
    tambahAksi(actions, "Hapus", async () => {
      if (!window.confirm(`Hapus akun ${user.email}?`)) return;
      try {
        const result = await api(`/api/admin/pengguna/${user.id}`, { method: "DELETE" });
        beriPesan(result.pesan);
        await muatPengguna();
      } catch (error) {
        beriPesan(error.message, "danger");
      }
    }, "btn btn-outline-danger btn-sm");
    actionCell.appendChild(actions);
    row.append(roleCell, statusCell, actionCell);
    target.appendChild(row);
  });
}

async function muatLog() {
  const logs = await api("/api/admin/log");
  const target = $("daftar-log");
  bersihkan(target);
  if (!logs.length) return kosongkan(target, "Belum ada aktivitas tercatat.");
  logs.forEach((item) => {
    const waktu = item.waktu ? new Date(item.waktu).toLocaleString("id-ID") : "";
    target.appendChild(buatBaris(item.aktivitas, `${item.nama || "Sistem"} · ${waktu}`));
  });
}
