function ambilIdYoutube(teksUrl) {
  let url;
  try {
    url = new URL(teksUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const bagian = url.pathname.split("/").filter(Boolean);
  let id = null;
  if (host === "youtu.be") {
    id = bagian[0];
  } else if (host === "youtube.com" || host.endsWith(".youtube.com")) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (["embed", "shorts", "live"].includes(bagian[0])) id = bagian[1];
  }
  return typeof id === "string" && /^[\w-]{11}$/.test(id) ? id : null;
}

function buatPratinjauYoutube(id) {
  const tautan = document.createElement("a");
  tautan.className = "pratinjau-youtube";
  tautan.href = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  tautan.target = "_blank";
  tautan.rel = "noopener noreferrer";
  tautan.setAttribute("aria-label", "Buka video materi di YouTube");

  const gambar = document.createElement("img");
  gambar.src = `https://img.youtube.com/vi/${id}/mqdefault.jpg`;
  gambar.alt = "Thumbnail video materi";
  gambar.loading = "lazy";

  const putar = document.createElement("span");
  putar.className = "tombol-putar-youtube";
  putar.setAttribute("aria-hidden", "true");
  putar.textContent = "▶";

  const label = document.createElement("span");
  label.className = "label-youtube";
  label.textContent = "Tonton video di YouTube";
  tautan.append(gambar, putar, label);
  return tautan;
}

function renderIsiMateri(isi, className = "isi-materi-publik") {
  const konten = document.createElement("div");
  konten.className = className;
  const polaUrl = /https?:\/\/[^\s<>"']+/gi;
  let posisi = 0;
  let cocok;
  while ((cocok = polaUrl.exec(isi))) {
    konten.appendChild(document.createTextNode(isi.slice(posisi, cocok.index)));
    const urlUtuh = cocok[0];
    const urlBersih = urlUtuh.replace(/[.,!?;:)\]}]+$/, "");
    const tandaAkhir = urlUtuh.slice(urlBersih.length);
    const id = ambilIdYoutube(urlBersih);
    if (id) {
      konten.appendChild(buatPratinjauYoutube(id));
      if (tandaAkhir) konten.appendChild(document.createTextNode(tandaAkhir));
    } else {
      konten.appendChild(document.createTextNode(urlUtuh));
    }
    posisi = polaUrl.lastIndex;
  }
  konten.appendChild(document.createTextNode(isi.slice(posisi)));
  return konten;
}
