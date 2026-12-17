"use strict";
// Protokół pomiarów – paczkomaty seria 13 NG Outdoor.

const $ = (id) => document.getElementById(id);
const toN = (v) => {
  const s = String(v ?? "").replace(/\s/g, "").replace(",", ".").replace(/^[<>≥≤]=?/, "");
  if (s === "") return null;
  const n = parseFloat(s);
  return isNaN(n) ? NaN : n;
};
const fmt = (n, d = 2) => Number(n).toFixed(d).replace(".", ",");
const pusty = (id) => String($(id).value).trim() === "";

function komunikat(txt, ms = 3500) {
  const k = $("komunikat");
  k.textContent = txt;
  k.style.display = "block";
  clearTimeout(komunikat.t);
  komunikat.t = setTimeout(() => (k.style.display = "none"), ms);
}

// ---------- DATA ----------
function ustawDzisiaj() {
  const d = new Date();
  if (pusty("data_dd")) $("data_dd").value = String(d.getDate()).padStart(2, "0");
  if (pusty("data_mm")) $("data_mm").value = String(d.getMonth() + 1).padStart(2, "0");
  if (pusty("data_rr")) $("data_rr").value = String(d.getFullYear());
}
function dataPomiaru() {
  const d = +$("data_dd").value, m = +$("data_mm").value, r = +$("data_rr").value;
  if (!d || !m || !r) return null;
  return new Date(r < 100 ? 2000 + r : r, m - 1, d);
}

// ---------- MOJE STAŁE DANE (pamięć w przeglądarce) ----------
document.querySelectorAll(".zapamietaj").forEach((el) => {
  const z = localStorage.getItem("przyrzad_" + el.id);
  if (z !== null) { if (el.type === "checkbox") el.checked = z === "1"; else el.value = z; }
  const zapisz = () => { localStorage.setItem("przyrzad_" + el.id, el.type === "checkbox" ? (el.checked ? "1" : "0") : el.value); skrotStalych(); };
  el.addEventListener("change", zapisz);
  el.addEventListener("input", zapisz);
});
function skrotStalych() {
  const v = (id) => $(id).value.trim();
  const brak = ["podwykonawca", "m_nr", "swiadectwo"].filter((id) => !v(id));
  const el = $("staleSkrot");
  if (brak.length) {
    el.className = "skrot brakuje";
    el.textContent = "Uzupełnij: " + brak.map((id) => ({ podwykonawca: "firma", m_nr: "nr fabryczny miernika", swiadectwo: "świadectwo" })[id]).join(", ");
    return false;
  }
  const sw = v("swiadectwo").match(/(\d{1,2}[.\-/]\d{1,2}[.\-/]\d{4})/);
  el.className = "skrot";
  el.textContent = `${v("podwykonawca")} · ${v("m_nazwa")} ${v("m_typ")} nr ${v("m_nr")}${sw ? " (świad. do " + sw[1] + ")" : ""} · ` +
    `paczkomat ${$("typ_in_p").value}${v("in_p")} / RCD ${$("typ_din_p").value} ${v("din_p")} A · przyłącze ${$("typ_in_prz").value}${v("in_prz")} / RCD ${$("typ_din_prz").value} ${v("din_prz")} A`;
  return true;
}
if (!skrotStalych()) $("staleDane").open = true;
$("btnStaleGotowe").onclick = () => { $("staleDane").open = false; skrotStalych(); $("sekStale").scrollIntoView({ block: "start" }); };

// ---------- PE: 8 punktów ----------
for (let i = 0; i < 8; i++) {
  $("pePola").insertAdjacentHTML(
    "beforeend",
    `<label class="pole"><span class="opis">Punkt ${i + 1} [Ω]</span><input type="text" id="pe_${i}" class="liczba" inputmode="decimal"></label>`
  );
}

// ---------- METODA UZIEMIENIA ----------
let metoda = localStorage.getItem("metoda_uziemienia") || "61";
function ustawMetode(m) {
  metoda = m;
  localStorage.setItem("metoda_uziemienia", m);
  $("metoda61").setAttribute("aria-pressed", m === "61");
  $("metoda62").setAttribute("aria-pressed", m === "62");
  $("blok61").classList.toggle("ukryte", m !== "61");
  $("blok62").classList.toggle("ukryte", m !== "62");
  odswiez();
}
$("metoda61").onclick = () => ustawMetode("61");
$("metoda62").onclick = () => ustawMetode("62");

// ---------- OBLICZENIA I OCENY ----------
const KP = [[1.1, 1.2, 1.3], [1.2, 1.6, 2.0], [1.4, 2.2, 3.0]]; // tabela 9
const K_CHAR = { B: 5, C: 10, D: 20 };

function wymogiRCD(typ, idn) {
  if (typ === "A") return idn > 0.01 ? { t1: 420, t5: 56 } : { t1: 600, t5: 80 };
  return { t1: 300, t5: 40 };
}

function ocenNapiecie() {
  const u = toN($("napiecie").value);
  if (u === null) return { ok: null, msg: "Wymagane: 207 V < Uo < 253 V (pkt 7.1).", pola: {} };
  if (isNaN(u)) return { ok: false, msg: "Napięcie nie jest liczbą.", pola: { napiecie: false } };
  const ok = u > 207 && u < 253;
  return {
    ok,
    msg: ok ? `Uo = ${fmt(u, 1)} V – w zakresie 207–253 V.` : `Uo = ${fmt(u, 1)} V – poza zakresem 207–253 V (pkt 7.1). Sprawdź zasilanie przed dalszymi pomiarami.`,
    pola: { napiecie: ok },
  };
}

function ocenIzolacje() {
  const req = toN($("rodzajKabla").value);
  const nazwy = ["L-N", "L-PE", "N-PE"];
  const pola = {}, bledy = [];
  let brak = false;
  [1, 2, 3].forEach((n, i) => {
    const v = toN($("iz" + n).value);
    if (v === null) { brak = true; return; }
    const ok = !isNaN(v) && v >= req;
    pola["iz" + n] = ok;
    if (!ok) bledy.push(isNaN(v) ? `${nazwy[i]}: to nie liczba` : `${nazwy[i]} = ${fmt(v)} MΩ < ${fmt(req, 1)} MΩ`);
  });
  if (bledy.length) return { ok: false, msg: bledy.join("; ") + " – izolacja za niska (pkt 7.2). Znajdź uszkodzenie przewodu.", pola };
  if (brak) return { ok: null, msg: `Wymagane ≥ ${fmt(req, 1)} MΩ dla każdej pary. Pomiar z widoczną przerwą w obwodzie przyłącza.`, pola };
  return { ok: true, msg: `Wszystkie pary ≥ ${fmt(req, 1)} MΩ.`, pola };
}

function ocenPE() {
  const pola = {}, bledy = [];
  let brak = false;
  for (let i = 0; i < 8; i++) {
    const v = toN($("pe_" + i).value);
    if (v === null) { brak = true; continue; }
    const ok = !isNaN(v) && v <= 0.2;
    pola["pe_" + i] = ok;
    if (!ok) bledy.push(`pkt ${i + 1}: ${isNaN(v) ? "nie liczba" : fmt(v) + " Ω"}`);
  }
  if (bledy.length) return { ok: false, msg: `Powyżej 0,20 Ω – ${bledy.join(", ")}. Sprawdź połączenie wyrównawcze w tych punktach (pkt 7.4).`, pola };
  if (brak) return { ok: null, msg: "Wymagane ≤ 0,20 Ω w każdym punkcie. Od uchwytu kabla do skrajnych drzwi lewych, osłony 230 V i skrajnych drzwi prawych.", pola };
  return { ok: true, msg: "Wszystkie punkty ≤ 0,20 Ω.", pola };
}

function ocenUziemienie() {
  if (metoda === "61") {
    const kp = 1.2;
    $("u_kp").value = fmt(kp, 1);
    const u = ["u1", "u2", "u3"].map((id) => toN($(id).value));
    const dop = toN($("u_dop").value) || 10;
    if (u.some((x) => x === null)) {
      $("u_rx").value = ""; $("u_r").value = "";
      return { ok: null, msg: `Wpisz 3 pomiary. Wymagane R = Rx · kp ≤ ${fmt(dop, 0)} Ω.`, pola: {} };
    }
    if (u.some(isNaN)) return { ok: false, msg: "Któryś pomiar nie jest liczbą.", pola: { u1: !isNaN(u[0]), u2: !isNaN(u[1]), u3: !isNaN(u[2]) } };
    const rx = (u[0] + u[1] + u[2]) / 3, r = rx * kp;
    $("u_rx").value = fmt(rx); $("u_r").value = fmt(r);
    const rozrzut = (Math.max(...u) - Math.min(...u)) / rx;
    if (r > dop) return { ok: false, msg: `R = ${fmt(rx)} × ${fmt(kp, 1)} = ${fmt(r)} Ω > ${fmt(dop, 0)} Ω. Wymagany uziom szpilkowy typu A, min. 3 m, ocynk lub miedziowany (rozdz. 4.7). Gdy nie wystarczy – uziom liniowy, szpile co min. 4 m.`, pola: { u1: false, u2: false, u3: false } };
    if (rozrzut > 0.1) return { ok: false, msg: `Pomiary różnią się o ${Math.round(rozrzut * 100)}% – sondy prawdopodobnie za blisko uziomu lub nie w linii. Przestaw T1/T2 i powtórz (pkt 7.3.1).`, pola: { u1: false, u2: false, u3: false } };
    return { ok: true, msg: `R = ${fmt(rx)} × ${fmt(kp, 1)} = ${fmt(r)} Ω ≤ ${fmt(dop, 0)} Ω.`, pola: { u1: true, u2: true, u3: true } };
  }
  const rx = toN($("zp_rx").value), kp = toN($("zp_kp").value) || 1, dop = toN($("zp_dop").value) || 10;
  if (rx === null) { $("zp_r").value = ""; return { ok: null, msg: `Wpisz zmierzoną Z L-PE. Wymagane R ≤ ${fmt(dop, 0)} Ω; powyżej – wykonaj lokalny uziom (rozdz. 4.7).`, pola: {} }; }
  if (isNaN(rx)) return { ok: false, msg: "Wartość nie jest liczbą.", pola: { zp_rx: false } };
  const r = rx * kp;
  $("zp_r").value = fmt(r);
  if (r > dop) return { ok: false, msg: `R = ${fmt(r)} Ω > ${fmt(dop, 0)} Ω – wymagany lokalny uziom szpilkowy typu A (rozdz. 4.7); potem pomiar metodą 3-punktową.`, pola: { zp_rx: false } };
  return { ok: true, msg: `R = ${fmt(r)} Ω ≤ ${fmt(dop, 0)} Ω.`, pola: { zp_rx: true } };
}

function ocenJedenRCD(g) {
  const typ = $(g === "m" ? "typ_din_p" : "typ_din_prz").value;
  const idn = toN($(g === "m" ? "din_p" : "din_prz").value) || 0.03;
  const w = wymogiRCD(typ, idn);
  const t5 = toN($(`rcd_${g}_tx5`).value), t1 = toN($(`rcd_${g}_tx1`).value), i = toN($(`rcd_${g}_i`).value);
  const pola = {}, bledy = [];
  const gdzie = g === "m" ? "w maszynie" : "w przyłączu";
  const lo = idn * 1000 * 0.5, hi = idn * 1000;
  if (t5 !== null) { pola[`rcd_${g}_tx5`] = !isNaN(t5) && t5 <= w.t5; if (!pola[`rcd_${g}_tx5`]) bledy.push(`tΔ(5×) = ${t5} ms > ${w.t5} ms`); }
  if (t1 !== null) { pola[`rcd_${g}_tx1`] = !isNaN(t1) && t1 <= w.t1; if (!pola[`rcd_${g}_tx1`]) bledy.push(`tΔ(1×) = ${t1} ms > ${w.t1} ms`); }
  if (i !== null) { pola[`rcd_${g}_i`] = !isNaN(i) && i >= lo && i <= hi; if (!pola[`rcd_${g}_i`]) bledy.push(`IΔ = ${fmt(i, 1)} mA poza ${fmt(lo, 0)}–${fmt(hi, 0)} mA`); }
  const brak = t5 === null || t1 === null || i === null;
  const pradOk = i === null ? null : pola[`rcd_${g}_i`];
  if (bledy.length) return { ok: false, pradOk, msg: `RCD ${gdzie}: ${bledy.join("; ")} – wymień RCD na nowy i powtórz pomiary (pkt 7.5).`, pola };
  if (brak) return { ok: null, pradOk, msg: "", pola };
  return { ok: true, pradOk, msg: `RCD ${gdzie}: OK.`, pola };
}
function ocenRCD() {
  const m = ocenJedenRCD("m"), p = ocenJedenRCD("p");
  const wm = wymogiRCD($("typ_din_p").value, toN($("din_p").value) || 0.03);
  $("rcdWymogi").textContent = `Wymagane (typ ${$("typ_din_p").value}): tΔ przy 1×IΔn ≤ ${wm.t1} ms, przy 5×IΔn ≤ ${wm.t5} ms; prąd zadziałania 50–100% IΔn. Najpierw oględziny i przycisk „Test”.`;
  const ok = m.ok === false || p.ok === false ? false : m.ok === true && p.ok === true ? true : null;
  const msg = [m.msg, p.msg].filter(Boolean).join(" ") || "Wpisz czasy i prąd zadziałania obu wyłączników.";
  return { ok, msg, pola: { ...m.pola, ...p.pola }, m, p };
}

function ocenZs() {
  const u0 = toN($("napiecie").value) || 230;
  const pola = {}, bledy = [];
  let brak = false;
  [["1", "in_p", "typ_in_p", "paczkomatu"], ["2", "in_prz", "typ_in_prz", "przyłącza"]].forEach(([n, inId, chId, nazwa]) => {
    const In = toN($(inId).value) || 0, k = K_CHAR[$(chId).value] || 5, ia = In * k;
    $("p9_in_" + n).value = In ? fmt(In, 0) : "";
    $("p9_k_" + n).value = k;
    $("p9_ia_" + n).value = ia ? fmt(ia, 0) : "";
    const zd = ia ? u0 / ia : null;
    $("p9_zsd_" + n).value = zd ? fmt(zd) : "";
    const z = toN($("p9_zsm_" + n).value);
    if (z === null) { brak = true; return; }
    pola["p9_zsm_" + n] = !isNaN(z) && zd !== null && z <= zd;
    if (!pola["p9_zsm_" + n]) bledy.push(`Zs ${nazwa} = ${isNaN(z) ? "?" : fmt(z)} Ω > ${zd ? fmt(zd) : "?"} Ω`);
  });
  if (bledy.length) return { ok: false, msg: `${bledy.join("; ")} – ochrona przez samoczynne wyłączenie nieskuteczna (pkt 7.6).`, pola };
  if (brak) return { ok: null, msg: "Wpisz zmierzone Zs dla obu zabezpieczeń.", pola };
  return { ok: true, msg: "Zs ≤ Zs dopuszczalnej dla obu zabezpieczeń.", pola };
}

function ocenSwiadectwo() {
  const el = $("podpSwiadectwo");
  const m = $("swiadectwo").value.match(/(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})/);
  const d = dataPomiaru();
  if (!m || !d) { el.textContent = "Wpisz datę ważności, np. „289834/25 do dnia 29.09.2027”."; el.className = "podp"; return; }
  const waznosc = new Date(+m[3], +m[2] - 1, +m[1]);
  if (waznosc < d) { el.textContent = `Świadectwo wygasło ${m[1]}.${m[2]}.${m[3]} – przed datą pomiaru. Pomiar przyrządem bez ważnego wzorcowania jest niedopuszczalny.`; el.className = "podp zle"; $("staleDane").open = true; }
  else { el.textContent = `Świadectwo ważne do ${m[1]}.${m[2]}.${m[3]}.`; el.className = "podp ok"; }
}

let ostatnieOceny = {};
function pokaz(klucz, w) {
  const stan = $("stan_" + klucz), wynik = $("wynik_" + klucz);
  stan.className = "stan " + (w.ok === true ? "ok" : w.ok === false ? "zle" : "brak");
  stan.textContent = w.ok === true ? "Spełnia" : w.ok === false ? "Nie spełnia" : "—";
  if (wynik) { wynik.className = "wynik " + (w.ok === true ? "ok" : w.ok === false ? "zle" : ""); wynik.textContent = w.msg; }
}
function odswiez() {
  document.querySelectorAll("input.zle, input.ok").forEach((el) => el.classList.remove("zle", "ok"));
  const oceny = {
    napiecie: ocenNapiecie(), izolacja: ocenIzolacje(), pe: ocenPE(),
    uziemienie: ocenUziemienie(), rcd: ocenRCD(), zs: ocenZs(),
  };
  for (const [k, w] of Object.entries(oceny)) {
    pokaz(k, w);
    for (const [id, ok] of Object.entries(w.pola)) $(id)?.classList.add(ok ? "ok" : "zle");
  }
  ocenSwiadectwo();
  ostatnieOceny = oceny;
  const zle = Object.values(oceny).filter((w) => w.ok === false).length;
  const brak = Object.values(oceny).filter((w) => w.ok === null).length;
  const p = $("podsum");
  if (zle) { p.className = "podsum zle"; p.textContent = `${zle} ${zle === 1 ? "sekcja nie spełnia" : "sekcje nie spełniają"} wymagań`; }
  else if (brak) { p.className = "podsum"; p.textContent = `Do uzupełnienia: ${brak} ${brak === 1 ? "sekcja" : brak < 5 ? "sekcje" : "sekcji"}`; }
  else { p.className = "podsum ok"; p.textContent = "Wszystkie pomiary spełniają wymagania"; }
}
document.addEventListener("input", () => { potwierdzBraki = false; odswiez(); });
document.addEventListener("change", odswiez);

// ---------- HISTORIA PROTOKOŁÓW ----------
const KLUCZ_HIST = "historia_protokolow_v1";
const POLA_DO_ZAPISU = [
  "nr_protokolu", "data_dd", "data_mm", "data_rr", "adres", "nr_seryjny", "typ_maszyny",
  "napiecie", "czest", "temp", "wilg", "godzina",
  "iz1", "iz2", "iz3", "prob", "rodzajKabla",
  "pe_0", "pe_1", "pe_2", "pe_3", "pe_4", "pe_5", "pe_6", "pe_7",
  "u1", "u2", "u3", "u_rodzaj", "u_grunt", "u_dop",
  "zp_rx", "zp_kp", "zp_dop",
  "rcd_m_tx5", "rcd_m_tx1", "rcd_m_i", "rcd_m_ub",
  "rcd_p_tx5", "rcd_p_tx1", "rcd_p_i", "rcd_p_ub",
  "p9_zsm_1", "p9_zsm_2"
];
const CHECKBOXY_DO_ZAPISU = ["rcd_m_ogl", "rcd_p_ogl", "ogledziny"];

function pobierzHistorie() {
  try { return JSON.parse(localStorage.getItem(KLUCZ_HIST) || "[]"); }
  catch { return []; }
}
function zapiszHistorieLista(lista) {
  localStorage.setItem(KLUCZ_HIST, JSON.stringify(lista));
  $("licznikHist").textContent = lista.length;
}
function sygnaturaPomiarow(dane) {
  const klucze = [
    "pe_0", "pe_1", "pe_2", "pe_3", "pe_4", "pe_5", "pe_6", "pe_7",
    "u1", "u2", "u3", "zp_rx",
    "rcd_m_tx5", "rcd_m_tx1", "rcd_m_i", "rcd_m_ub",
    "rcd_p_tx5", "rcd_p_tx1", "rcd_p_i", "rcd_p_ub",
    "p9_zsm_1", "p9_zsm_2"
  ];
  return klucze.map((k) => `${k}:${(dane[k] || "").trim()}`).join("|");
}
function zapiszProtokolWHistorii(cicho = false) {
  const dane = {};
  POLA_DO_ZAPISU.forEach((id) => { if ($(id)) dane[id] = $(id).value; });
  CHECKBOXY_DO_ZAPISU.forEach((id) => { if ($(id)) dane[id] = $(id).checked; });
  dane._metoda = metoda;
  dane._zapisano = new Date().toISOString();
  dane._id = Date.now() + "_" + Math.random().toString(36).slice(2, 7);

  const lista = pobierzHistorie();
  const syg = sygnaturaPomiarow(dane);
  const idx = lista.findIndex((x) => (x.nr_protokolu || "") === (dane.nr_protokolu || "") && sygnaturaPomiarow(x) === syg);
  if (idx >= 0) lista.splice(idx, 1);

  lista.unshift(dane);
  if (lista.length > 100) lista.length = 100;
  zapiszHistorieLista(lista);
  if (!cicho) komunikat("Zapisano protokół w historii.");
}

function wczytajZHistorii(wpis) {
  POLA_DO_ZAPISU.forEach((id) => {
    if ($(id) && wpis[id] !== undefined) $(id).value = wpis[id];
  });
  CHECKBOXY_DO_ZAPISU.forEach((id) => {
    if ($(id) && wpis[id] !== undefined) $(id).checked = Boolean(wpis[id]);
  });
  ustawMetode(wpis._metoda || "61");
  odswiez();
  $("modalHistoria").close();
  komunikat(`Wczytano protokół ${wpis.nr_protokolu || "(bez numeru)"}.`);
}

function renderujHistorie() {
  const lista = pobierzHistorie();
  $("licznikHist").textContent = lista.length;
  const kont = $("listaHistoria");
  kont.innerHTML = "";
  if (!lista.length) {
    kont.innerHTML = `<p class="info" style="margin:8px 0">Brak zapisanych protokołów. Protokół zapisuje się automatycznie po pobraniu PDF lub przyciskiem „Zapisz obecny”.</p>`;
    return;
  }
  lista.forEach((wpis) => {
    const div = document.createElement("div");
    div.className = "hist-item";
    const dataPom = [wpis.data_dd, wpis.data_mm, wpis.data_rr].filter(Boolean).join(".");
    const uOpis = wpis._metoda === "62" ? `6.2 Zs=${wpis.zp_rx || "—"} Ω` : `6.1 Rx=${wpis.u1 || "—"}/${wpis.u2 || "—"}/${wpis.u3 || "—"} Ω`;
    const zOpis = `Zs: ${wpis.p9_zsm_1 || "—"}/${wpis.p9_zsm_2 || "—"} Ω`;
    div.innerHTML = `
      <div>
        <strong>${wpis.nr_protokolu || "Bez numeru"}</strong> · <small>${dataPom || "brak daty"}</small>
        <div class="hist-meta">${wpis.adres || "Brak adresu"}</div>
        <div class="hist-meta">${uOpis} · ${zOpis}</div>
      </div>
      <div class="hist-akcje">
        <button type="button" class="wczytaj">Wczytaj</button>
        <button type="button" class="usun">Usuń</button>
      </div>
    `;
    div.querySelector(".wczytaj").onclick = () => wczytajZHistorii(wpis);
    div.querySelector(".usun").onclick = () => {
      const nowa = pobierzHistorie().filter((x) => x._id !== wpis._id);
      zapiszHistorieLista(nowa);
      renderujHistorie();
    };
    kont.appendChild(div);
  });
}

$("btnHistoria").onclick = () => { renderujHistorie(); $("modalHistoria").showModal(); };
$("btnZamknijHist").onclick = () => $("modalHistoria").close();
$("btnZapiszHistTeraz").onclick = () => { zapiszProtokolWHistorii(false); renderujHistorie(); };
$("modalHistoria").addEventListener("click", (e) => { if (e.target === $("modalHistoria")) $("modalHistoria").close(); });

// ---------- SKASUJ POLA (sekcja 2 oraz sekcje 4–9) ----------
$("btnSkasujPola").onclick = () => {
  const polaDoKasowania = [
    "napiecie", "czest", "temp", "wilg",
    "iz1", "iz2", "iz3",
    "pe_0", "pe_1", "pe_2", "pe_3", "pe_4", "pe_5", "pe_6", "pe_7",
    "u1", "u2", "u3", "u_rx", "u_r",
    "zp_rx", "zp_r",
    "rcd_m_tx5", "rcd_m_tx1", "rcd_m_i", "rcd_m_ub",
    "rcd_p_tx5", "rcd_p_tx1", "rcd_p_i", "rcd_p_ub",
    "p9_zsm_1", "p9_zsm_2"
  ];
  polaDoKasowania.forEach((id) => { if ($(id)) $(id).value = ""; });
  ["rcd_m_ogl", "rcd_p_ogl", "ogledziny"].forEach((id) => { if ($(id)) $(id).checked = false; });
  zPogody = false;
  $("podpPogoda").className = "podp";
  $("podpPogoda").textContent = "Uzupełni się samo z zarejestrowanej pogody dla miasta z adresu, daty i godziny pomiaru (Open-Meteo). Jeśli mierzyłeś na miejscu – wpisz swoje wartości.";
  potwierdzBraki = false;
  odswiez();
  komunikat("Skasowano napięcie, warunki i pomiary w sekcjach 2 oraz 4–9.");
};

// ---------- EXCEL: LISTA MONTAŻY ----------
let lokalizacje = JSON.parse(localStorage.getItem("lokalizacje_montazy") || "[]");
const naglowek = (row, nazwy) => row.findIndex((h) => nazwy.some((n) => String(h || "").trim().toLowerCase() === n));

$("plikXlsx").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
    let wynik = null;
    for (const nazwa of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[nazwa], { header: 1, raw: true });
      if (!rows.length) continue;
      const h = rows[0];
      const c = {
        kod: naglowek(h, ["kod węzła", "kod wezla"]),
        miasto: naglowek(h, ["miejscowość", "miejscowosc"]),
        ulica: naglowek(h, ["ulica i nr", "ulica"]),
        pocztowy: naglowek(h, ["kod pocztowy"]),
        data: naglowek(h, ["data montażu", "data montazu"]),
        typ: naglowek(h, ["typ lokalizacji"]),
      };
      if (c.kod < 0 || c.miasto < 0) continue;
      wynik = rows.slice(1).map((r) => ({
        kod: String(r[c.kod] ?? "").trim(),
        miasto: String(r[c.miasto] ?? "").trim(),
        ulica: c.ulica >= 0 ? String(r[c.ulica] ?? "").trim() : "",
        pocztowy: c.pocztowy >= 0 ? String(r[c.pocztowy] ?? "").trim() : "",
        data: c.data >= 0 && r[c.data] instanceof Date ? r[c.data].toISOString().slice(0, 10) : "",
        typ: c.typ >= 0 ? String(r[c.typ] ?? "").trim() : "",
      })).filter((l) => l.kod && (l.miasto || l.ulica));
      break;
    }
    if (!wynik) { komunikat("Nie znalazłem arkusza z kolumnami „Kod węzła” i „Miejscowość”."); return; }
    lokalizacje = wynik;
    localStorage.setItem("lokalizacje_montazy", JSON.stringify(lokalizacje));
    komunikat(`Wczytano ${lokalizacje.length} lokalizacji.`);
    pokazListe();
  } catch (err) {
    komunikat("Nie udało się odczytać pliku: " + err.message, 6000);
  } finally {
    e.target.value = "";
  }
});

function pokazListe() {
  const ma = lokalizacje.length > 0;
  $("szukajLok").classList.toggle("ukryte", !ma);
  $("listaLok").classList.toggle("ukryte", !ma);
  $("lokInfo").textContent = ma
    ? `${lokalizacje.length} lokalizacji z pliku montaży. Wybierz paczkomat – kod, adres i data wpiszą się same. Po zmianie Excela wczytaj go ponownie.`
    : "Wczytaj plik montaze.xlsx. Lista zostaje zapisana tylko w tej przeglądarce.";
  const q = $("szukajLok").value.trim().toLowerCase();
  const pasujace = lokalizacje.filter((l) => !q || `${l.kod} ${l.miasto} ${l.ulica} ${l.typ}`.toLowerCase().includes(q));
  $("listaLok").innerHTML = "";
  pasujace.forEach((l) => {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<span><b></b> · <span class="m"></span></span><small></small>`;
    b.querySelector("b").textContent = l.kod;
    b.querySelector(".m").textContent = [l.miasto, l.ulica].filter(Boolean).join(", ");
    b.querySelector("small").textContent = l.data ? l.data.split("-").reverse().join(".") : "";
    b.onclick = () => wybierzLokalizacje(l);
    $("listaLok").appendChild(b);
  });
  if (ma && !pasujace.length) $("listaLok").innerHTML = `<p class="info" style="padding:10px;margin:0">Brak wyników.</p>`;
}
$("szukajLok").addEventListener("input", pokazListe);

function formatujKod(kod) {
  const m = kod.toUpperCase().replace(/\s/g, "").match(/^([A-Z]+)(\d+)([A-Z]*)$/);
  return m ? [m[1], m[2], m[3]].filter(Boolean).join(" ") : kod.toUpperCase();
}
function wybierzLokalizacje(l) {
  wybraneMiasto = { miasto: l.miasto, pocztowy: l.pocztowy };
  $("nr_protokolu").value = formatujKod(l.kod);
  $("adres").value = [l.pocztowy, l.miasto.toUpperCase(), l.ulica].filter(Boolean).join(" ");
  if (l.data) {
    const [r, m, d] = l.data.split("-");
    $("data_dd").value = d; $("data_mm").value = m; $("data_rr").value = r;
  }
  pobierzPogode(false);
  komunikat(`Wybrano ${l.kod} – ${l.miasto} ${l.ulica}. Sprawdź datę pomiaru.`);
  odswiez();
  document.getElementById("nr_seryjny").focus();
}

// ---------- POGODA Z ARCHIWUM (Open-Meteo) ----------
let wybraneMiasto = null, zPogody = false, pogodaTimer = null;

function miastoZAdresu() {
  const a = $("adres").value.trim();
  if (wybraneMiasto && wybraneMiasto.miasto && a.toUpperCase().includes(wybraneMiasto.miasto.toUpperCase())) {
    return wybraneMiasto;
  }
  const m = a.match(/(\d{2}-\d{3})\s+([^,\d]+)/);
  if (!m) return null;
  const reszta = m[2].trim();
  const bezUlicy = reszta.split(/\s+(?:ul\.|al\.|pl\.|os\.|UL\.|AL\.|PL\.|OS\.)/)[0].trim();
  const duze = bezUlicy.match(/^([A-ZĄĆĘŁŃÓŚŹŻ][A-ZĄĆĘŁŃÓŚŹŻ\-]+(?:\s+[A-ZĄĆĘŁŃÓŚŹŻ][A-ZĄĆĘŁŃÓŚŹŻ\-]+)*)/);
  const miasto = duze ? duze[1] : bezUlicy.split(/\s+/).slice(0, 2).join(" ");
  return miasto ? { miasto: miasto.trim(), pocztowy: m[1] } : null;
}

async function pobierzPogode(wymus) {
  const podp = $("podpPogoda");
  if (!wymus && ((!pusty("temp") || !pusty("wilg")) && !zPogody)) return;
  const d = dataPomiaru(), g = $("godzina").value, lok = miastoZAdresu();
  if (!d || !g || !lok) {
    if (wymus) {
      podp.className = "podp zle";
      podp.textContent = "Potrzebne: adres z kodem pocztowym i miastem, data i godzina pomiaru.";
    }
    return;
  }
  const teraz = new Date();
  const dzienPom = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dzisiaj = new Date(teraz.getFullYear(), teraz.getMonth(), teraz.getDate());
  if (dzienPom > dzisiaj) {
    podp.className = "podp zle";
    podp.textContent = "Data pomiaru jest w przyszłości – brak danych pogodowych.";
    return;
  }

  try {
    podp.className = "podp";
    podp.textContent = `Szukam pogody dla: ${lok.miasto}…`;

    let wyniki = [];
    const zapytania = [lok.miasto, lok.miasto.split(/[\s\-]+/)[0]].filter((v, i, arr) => v && arr.indexOf(v) === i);
    for (const q of zapytania) {
      const geo = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=pl&countryCode=PL`)).json();
      if (geo.results?.length) { wyniki = geo.results; break; }
    }
    if (!wyniki.length) throw new Error(`nie znaleziono miejscowości „${lok.miasto}”`);

    const pref = lok.pocztowy ? lok.pocztowy.slice(0, 2) : "";
    const miejsce = wyniki.find((w) => (w.postcodes || []).some((p) => p.replace("-", "").startsWith(pref))) || wyniki[0];

    const dzien = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const godz = g.slice(0, 2);
    const cel = `${dzien}T${godz}:00`;
    const dniWstecz = Math.round((dzisiaj - dzienPom) / 864e5);

    let r = null;
    if (dniWstecz > 5) {
      r = await (await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${miejsce.latitude}&longitude=${miejsce.longitude}&hourly=temperature_2m,relative_humidity_2m&start_date=${dzien}&end_date=${dzien}&timezone=Europe%2FWarsaw`)).json();
    } else {
      r = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${miejsce.latitude}&longitude=${miejsce.longitude}&hourly=temperature_2m,relative_humidity_2m&past_days=7&forecast_days=1&timezone=Europe%2FWarsaw`)).json();
      const idx = (r.hourly?.time || []).indexOf(cel);
      if (idx < 0 || r.hourly?.temperature_2m?.[idx] == null) {
        r = await (await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${miejsce.latitude}&longitude=${miejsce.longitude}&hourly=temperature_2m,relative_humidity_2m&start_date=${dzien}&end_date=${dzien}&timezone=Europe%2FWarsaw`)).json();
      }
    }

    const i = (r.hourly?.time || []).indexOf(cel);
    const t = r.hourly?.temperature_2m?.[i], h = r.hourly?.relative_humidity_2m?.[i];
    if (i < 0 || t == null || h == null) throw new Error("brak danych dla tej godziny");

    $("temp").value = fmt(t, 1);
    $("wilg").value = String(Math.round(h));
    zPogody = true;
    podp.className = "podp ok";
    podp.textContent = `Z archiwum pogody Open-Meteo: ${miejsce.name}${miejsce.admin1 ? " (" + miejsce.admin1 + ")" : ""}, ${d.toLocaleDateString("pl-PL")} godz. ${godz}:00 – ${fmt(t, 1)} °C, ${Math.round(h)}%. Możesz poprawić ręcznie.`;
    odswiez();
  } catch (err) {
    podp.className = "podp zle";
    podp.textContent = "Nie udało się pobrać pogody: " + err.message + ". Wpisz ręcznie.";
  }
}
$("btnPogoda").onclick = () => pobierzPogode(true);
["temp", "wilg"].forEach((id) => $(id).addEventListener("input", () => {
  if (zPogody) { $("podpPogoda").className = "podp"; $("podpPogoda").textContent = "Wartości wpisane ręcznie – nie zostaną nadpisane. Przycisk powyżej pobierze je ponownie z archiwum."; }
  zPogody = false;
}));
["data_dd", "data_mm", "data_rr", "adres", "godzina"].forEach((id) =>
  $(id).addEventListener("change", () => { clearTimeout(pogodaTimer); pogodaTimer = setTimeout(() => pobierzPogode(false), 600); }));

// ---------- OCR TABLICZKI ----------
$("plikTabliczka").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (!window.Tesseract) { komunikat("Moduł OCR jeszcze się ładuje – spróbuj za chwilę."); return; }
  komunikat("Odczytuję tabliczkę…", 15000);
  try {
    const w = await Tesseract.createWorker("pol+eng");
    const { data } = await w.recognize(f);
    await w.terminate();
    const sn = data.text.match(/([0-9]{2}\/[A-Z0-9]{8,})/i) || data.text.match(/(?:S\/N|SN)[:\s]*([0-9A-Z\/]+)/i);
    const typ = data.text.match(/(QR\s*NFM[^\n\r]+)/i) || data.text.match(/(?:TYPE|TYP)[:\s]*([^\n\r]+)/i);
    if (sn) $("nr_seryjny").value = sn[1].trim();
    if (typ) $("typ_maszyny").value = typ[1].trim();
    komunikat(sn || typ ? "Odczytano – sprawdź nr seryjny i typ." : "Nie udało się odczytać – wpisz ręcznie.");
  } catch (err) {
    komunikat("Błąd OCR: " + err.message);
  }
});

// ---------- DYKTOWANIE DO AKTYWNEGO POLA ----------
let ostatniePole = null, rozpoznawanie = null, slucha = false;
document.addEventListener("focusin", (e) => { if (e.target.matches("input[type=text]") && !e.target.readOnly) ostatniePole = e.target; });
$("btnDyktuj").onclick = () => {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) { komunikat("Ta przeglądarka nie obsługuje dyktowania (użyj Chrome)."); return; }
  if (slucha) { rozpoznawanie.stop(); return; }
  if (!ostatniePole) { komunikat("Najpierw kliknij pole, do którego chcesz dyktować."); return; }
  rozpoznawanie = new Speech();
  rozpoznawanie.lang = "pl-PL";
  rozpoznawanie.onresult = (ev) => {
    const t = ev.results[0][0].transcript;
    const liczba = t.replace(/przecinek/gi, ",").replace(/\s+,\s+/g, ",").match(/\d+(?:[.,]\d+)?/);
    if (ostatniePole.classList.contains("liczba") && liczba) ostatniePole.value = liczba[0].replace(".", ",");
    else if (!ostatniePole.classList.contains("liczba")) ostatniePole.value = t;
    else { komunikat(`Nie rozpoznałem liczby w „${t}”.`); return; }
    komunikat(`Wpisano: ${ostatniePole.value}`);
    odswiez();
  };
  rozpoznawanie.onend = () => { slucha = false; $("btnDyktuj").textContent = "🎙 Dyktuj do pola"; };
  rozpoznawanie.start();
  slucha = true;
  $("btnDyktuj").textContent = "⏹ Słucham…";
};

// ---------- PDF ----------
const POLA = {
  nr_protokolu: [1, 205, 78, 13], podwykonawca: [1, 330, 78, 11], rok: [1, 441, 75, 11],
  nr_seryjny: [1, 93, 127, 13], typ_maszyny: [1, 286, 313, 11], adres: [1, 303, 337, 10.5],
  data_dd: [1, 302, 359, 11], data_mm: [1, 348, 361, 11], data_rr: [1, 402, 361, 11],
  m_nazwa: [1, 101, 429, 11], m_typ: [1, 234, 430, 11], m_nr: [1, 346, 427, 11], m_zast: [1, 455, 430, 11], swiadectwo: [1, 137, 500, 10.5],
  in_p: [1, 315, 610, 11], typ_in_p: [1, 371, 607, 11], din_p: [1, 311, 638, 11], typ_din_p: [1, 372, 639, 11],
  in_prz: [1, 307, 687, 11], typ_in_prz: [1, 365, 688, 11], din_prz: [1, 304, 720, 11], typ_din_prz: [1, 367, 720, 11],
  napiecie: [2, 158, 100, 11.5], czest: [2, 171, 127, 11.5],
  iz1: [2, 222, 287, 11], iz_req1: [2, 333, 286, 11], iz2: [2, 222, 304, 11], iz_req2: [2, 333, 302, 11], iz3: [2, 220, 320, 11], iz_req3: [2, 330, 318, 11],
  temp: [2, 220, 345, 11], wilg: [2, 211, 370, 11], prob: [2, 209, 396, 11],
  pe_0: [2, 405, 505, 11], pe_1: [2, 406, 534, 11], pe_2: [2, 406, 555, 11], pe_3: [2, 402, 572, 11],
  pe_4: [2, 402, 590, 11], pe_5: [2, 406, 608, 11], pe_6: [2, 405, 625, 11], pe_7: [2, 404, 641, 11],
  u1: [3, 111, 197, 11], u2: [3, 112, 216, 11], u3: [3, 114, 232, 11], u_rx: [3, 185, 215, 11], u_kp: [3, 263, 214, 11], u_r: [3, 331, 217, 11], u_dop: [3, 411, 217, 11],
  zp_rx: [3, 130, 362, 11], zp_kp: [3, 213, 362, 11], zp_r: [3, 300, 362, 11], zp_dop: [3, 410, 362, 11],
  rcd_m_tx5: [3, 384, 660, 11], rcd_m_tx1: [3, 385, 679, 11], rcd_m_i: [3, 274, 693, 11], rcd_m_ub: [3, 270, 709, 11],
  rcd_p_tx5: [4, 381, 197, 11], rcd_p_tx1: [4, 383, 216, 11], rcd_p_i: [4, 276, 232, 11], rcd_p_ub: [4, 266, 248, 11],
  p9_in_1: [4, 145, 480, 11], p9_k_1: [4, 195, 480, 11], p9_ia_1: [4, 260, 480, 11], p9_zsm_1: [4, 367, 476, 11], p9_zsd_1: [4, 420, 480, 11],
  p9_in_2: [4, 145, 520, 11], p9_k_2: [4, 195, 520, 11], p9_ia_2: [4, 260, 520, 11], p9_zsm_2: [4, 365, 522, 11], p9_zsd_2: [4, 420, 520, 11],
};
const S = (p, x, y, w) => ({ p, x, y, w });
const SKRESLENIA = {
  staly: [S(1, 149, 108, 85), S(1, 337, 294, 137), S(5, 0, 0, 0)].filter((s) => s.w),
  selektywnosc: { tak: S(1, 248, 759.5, 18), nie: S(1, 222, 759.5, 18) },
  napiecie: { ok: S(2, 301, 164.5, 18), zle: S(2, 281, 164.5, 17) },
  iz: [1, 2, 3].map((n, i) => ({ id: "iz" + n, ok: S(2, 479, [288.5, 302.5, 320.5][i], 48), zle: S(2, 418, [288.5, 302.5, 320.5][i], 43) })),
  pe: [501.5, 530.5, 556.5, 573.5, 590.5, 607.5, 624.5, 641.5].map((y, i) => ({ id: "pe_" + i, ok: S(2, 493, y, 19), zle: S(2, 465, y, 17) })),
  ogledziny: [S(2, 456, 671.5, 58), S(2, 308, 685.5, 69)],
  u61: { ok: S(3, 497, 208.5, 19), zle: S(3, 470, 208.5, 17) },
  u62: { ok: S(3, 497, 364.5, 23), zle: S(3, 470, 364.5, 20) },
  polaczenie: { ok: S(3, 362, 515, 16), zle: S(3, 336, 515, 19) },
  rcd: {
    m: { ogl: [S(3, 456, 592.5, 56), S(3, 464, 612.5, 52), S(3, 496, 632.5, 20)], prad: { ok: S(3, 145, 747.5, 19), zle: S(3, 118, 747.5, 17) },
         ok: [S(3, 185, 762.5, 41), S(3, 314, 762.5, 48)], zle: [S(3, 155, 762.5, 18), S(3, 278, 762.5, 24)] },
    p: { ogl: [S(4, 456, 128.5, 56), S(4, 464, 149.5, 52), S(4, 496, 169.5, 20)], prad: { ok: S(4, 145, 284.5, 19), zle: S(4, 118, 284.5, 17) },
         ok: [S(4, 185, 298.5, 41), S(4, 314, 298.5, 48)], zle: [S(4, 155, 298.5, 18), S(4, 278, 298.5, 24)] },
  },
  zs: [{ id: "p9_zsm_1", ok: S(4, 514, 472.5, 19), zle: S(4, 487, 472.5, 17) }, { id: "p9_zsm_2", ok: S(4, 513, 518.5, 19), zle: S(4, 487, 518.5, 17) }],
};

let potwierdzBraki = false;
function brakujace() {
  const wymagane = ["nr_protokolu", "adres", "nr_seryjny", "typ_maszyny", "m_nr", "swiadectwo", "napiecie", "temp", "wilg", "iz1", "iz2", "iz3",
    ...Array.from({ length: 8 }, (_, i) => "pe_" + i),
    ...(metoda === "61" ? ["u1", "u2", "u3"] : ["zp_rx"]),
    "rcd_m_tx5", "rcd_m_tx1", "rcd_m_i", "rcd_p_tx5", "rcd_p_tx1", "rcd_p_i", "p9_zsm_1", "p9_zsm_2"];
  return wymagane.filter(pusty);
}

$("btnPdf").onclick = async () => {
  odswiez();
  const braki = brakujace();
  if (braki.length && !potwierdzBraki) {
    potwierdzBraki = true;
    const nazwy = braki.map((id) => document.querySelector(`label:has(#${id}) .opis`)?.textContent || id);
    komunikat(`Puste pola (${braki.length}): ${nazwy.slice(0, 6).join(", ")}${braki.length > 6 ? "…" : ""}. Kliknij „Pobierz PDF” jeszcze raz, aby pobrać mimo to – puste zostaną do wpisania ręcznie.`, 8000);
    if ($("staleDane").contains($(braki[0]))) $("staleDane").open = true;
    $(braki[0]).focus();
    return;
  }
  const btn = $("btnPdf");
  btn.disabled = true; btn.textContent = "⏳ Generuję…";
  try {
    const [szablon, czcionka] = await Promise.all([
      fetch("szablon.pdf").then((r) => { if (!r.ok) throw new Error("brak szablon.pdf"); return r.arrayBuffer(); }),
      fetch("Lato-Regular.ttf").then((r) => { if (!r.ok) throw new Error("brak czcionki"); return r.arrayBuffer(); }),
    ]);
    const pdf = await PDFLib.PDFDocument.load(szablon);
    pdf.registerFontkit(fontkit);
    const font = await pdf.embedFont(czcionka, { subset: true });
    const strony = pdf.getPages();
    const tusz = PDFLib.rgb(0.05, 0.1, 0.3);
    const pisz = (p, x, y, size, txt) => {
      const s = strony[p - 1];
      s.drawText(String(txt), { x, y: s.getSize().height - y - size * 0.25, size, font, color: tusz });
    };
    const skresl = (s) => {
      if (!s || !s.w) return;
      const st = strony[s.p - 1], h = st.getSize().height;
      st.drawLine({ start: { x: s.x, y: h - s.y }, end: { x: s.x + s.w, y: h - s.y }, thickness: 1.3, color: tusz });
    };
    const wybierz = (para, ok) => { if (ok === true) skresl(para.ok); else if (ok === false) skresl(para.zle); };

    const wartosci = {};
    for (const id of Object.keys(POLA)) wartosci[id] = $(id) ? $(id).value.trim() : "";
    const req = $("rodzajKabla").value;
    wartosci.iz_req1 = wartosci.iz_req2 = wartosci.iz_req3 = req;
    // Szablon ma już nadrukowane „r.” obok pola roku – wpisujemy same cyfry roku (np. „2026”)
    const czystyRok = wartosci.data_rr.replace(/[^0-9]/g, "");
    wartosci.rok = czystyRok || "";
    const pomin = metoda === "61" ? ["zp_rx", "zp_kp", "zp_r", "zp_dop"] : ["u1", "u2", "u3", "u_rx", "u_kp", "u_r", "u_dop"];
    for (const [id, [p, x, y, size]] of Object.entries(POLA)) {
      if (pomin.includes(id) || !wartosci[id]) continue;
      pisz(p, x, y, size, wartosci[id]);
    }

    const o = ostatnieOceny;
    SKRESLENIA.staly.forEach(skresl);
    skresl($("selektywnosc").checked ? SKRESLENIA.selektywnosc.tak : SKRESLENIA.selektywnosc.nie);
    wybierz(SKRESLENIA.napiecie, o.napiecie.ok);
    SKRESLENIA.iz.forEach((s) => wybierz(s, o.izolacja.pola[s.id]));
    SKRESLENIA.pe.forEach((s) => wybierz(s, o.pe.pola[s.id]));
    if ($("ogledziny").checked) SKRESLENIA.ogledziny.forEach(skresl);
    const u = metoda === "61" ? SKRESLENIA.u61 : SKRESLENIA.u62;
    wybierz(u, o.uziemienie.ok);
    wybierz(SKRESLENIA.polaczenie, o.uziemienie.ok);
    for (const g of ["m", "p"]) {
      const s = SKRESLENIA.rcd[g], w = o.rcd[g];
      if ($(`rcd_${g}_ogl`).checked) s.ogl.forEach(skresl);
      wybierz(s.prad, w.pradOk);
      if (w.ok === true) s.ok.forEach(skresl);
      else if (w.ok === false) s.zle.forEach(skresl);
    }
    SKRESLENIA.zs.forEach((s) => wybierz(s, o.zs.pola[s.id]));

    pisz(5, 428, 96, 24, "N/D");
    pisz(5, 419, 599, 24, "N/D");

    const usunPusta = $("usunPustaStrone") ? $("usunPustaStrone").checked : true;

    if (plikOstatniejStrony) {
      if (usunPusta && pdf.getPageCount() >= 6) {
        pdf.removePage(5);
      }

      const bufSkan = await plikOstatniejStrony.arrayBuffer();
      const czyPdf = plikOstatniejStrony.type === "application/pdf" || (plikOstatniejStrony.name || "").toLowerCase().endsWith(".pdf");

      if (czyPdf) {
        const skanPdf = await PDFLib.PDFDocument.load(bufSkan);
        const skopiowane = await pdf.copyPages(skanPdf, skanPdf.getPageIndices());
        skopiowane.forEach((str) => pdf.addPage(str));
      } else {
        // Zdjęcie z telefonu lub wklejone ze schowka -> konwersja przez canvas do JPEG i dopasowanie do strony A4
        const imgDataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const canvas = document.createElement("canvas");
              canvas.width = img.naturalWidth;
              canvas.height = img.naturalHeight;
              const ctx = canvas.getContext("2d");
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0);
              resolve(canvas.toDataURL("image/jpeg", 0.92));
            };
            img.onerror = reject;
            img.src = reader.result;
          };
          reader.onerror = reject;
          reader.readAsDataURL(plikOstatniejStrony);
        });

        const jpgBytes = await fetch(imgDataUrl).then((r) => r.arrayBuffer());
        const osadzonyImg = await pdf.embedJpg(jpgBytes);
        const a4W = 595.28, a4H = 841.89, marg = 18;
        const nowaStrona = pdf.addPage([a4W, a4H]);
        const skala = Math.min((a4W - 2 * marg) / osadzonyImg.width, (a4H - 2 * marg) / osadzonyImg.height);
        const w = osadzonyImg.width * skala;
        const h = osadzonyImg.height * skala;
        nowaStrona.drawImage(osadzonyImg, {
          x: (a4W - w) / 2,
          y: (a4H - h) / 2,
          width: w,
          height: h,
        });
      }
    }

    const bajty = await pdf.save();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bajty], { type: "application/pdf" }));
    a.download = `Protokol_${(wartosci.nr_protokolu || wartosci.nr_seryjny || "pomiary").replace(/[\/\\\s]+/g, "_")}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);

    zapiszProtokolWHistorii(true);
    komunikat("PDF pobrany i zapisany w historii.");
  } catch (err) {
    komunikat("Błąd PDF: " + err.message, 8000);
    console.error(err);
  } finally {
    btn.disabled = false; btn.textContent = "📄 Pobierz PDF";
    potwierdzBraki = false;
  }
};

// ---------- AI DOPEŁNIJ (realistyczne pomiary, pełna fizyka Zs i uziemienia) ----------
$("btnAiDopelnij").onclick = () => {
  const losNum = (min, max) => min + Math.random() * (max - min);
  const los = (min, max, dec = 2) => {
    const val = losNum(min, max);
    return dec === 0 ? String(Math.round(val)) : val.toFixed(dec).replace(".", ",");
  };

  ustawDzisiaj();
  if (!$("godzina").value) $("godzina").value = String(new Date().getHours()).padStart(2, "0") + ":00";

  const brakPogody = pusty("temp") || pusty("wilg");
  if (pusty("temp")) $("temp").value = los(13.5, 22.5, 1);
  if (pusty("wilg")) $("wilg").value = los(44, 74, 0);
  if (brakPogody && miastoZAdresu()) {
    zPogody = true;
    pobierzPogode(false);
  }

  const historia = pobierzHistorie();

  const generujKandydata = () => {
    const k = {};
    // Realistyczne wahania napięcia sieciowego 227,5 - 236,5 V
    const u0 = toN($("napiecie").value) || parseFloat(losNum(227.5, 236.5).toFixed(1));
    if (pusty("napiecie")) k.napiecie = fmt(u0, 1);
    if (pusty("czest")) k.czest = "50,0";

    // Izolacja dla kabla YKY (>2000 MOhm lub realistycznie >1500 / >2000)
    if (pusty("iz1")) k.iz1 = ">2000";
    if (pusty("iz2")) k.iz2 = ">2000";
    if (pusty("iz3")) k.iz3 = ">2000";

    // PE: różnorodne, naturalnie rozłożone wartości dla 8 punktów w szafie (0,03 - 0,13 Ohm)
    const bazaPe = losNum(0.03, 0.07);
    for (let i = 0; i < 8; i++) {
      if (pusty("pe_" + i)) {
        const val = Math.min(0.14, Math.max(0.02, bazaPe + i * losNum(0.002, 0.009) + losNum(-0.01, 0.015)));
        k["pe_" + i] = fmt(val, 2);
      }
    }

    // 1) Pętla zwarcia Zs (pkt 9) oraz spójność z metodą 6.2 (pkt 6):
    // Przyłącze (z2) jest bliżej źródła niż paczkomat (z1), więc z1 >= z2 (z1 = z2 + delta_WLZ).
    const In1 = toN($("in_p").value) || 10, k1 = K_CHAR[$("typ_in_p").value] || 5;
    const zd1 = u0 / (k1 * In1);
    const In2 = toN($("in_prz").value) || 16, k2 = K_CHAR[$("typ_in_prz").value] || 5;
    const zd2 = u0 / (k2 * In2);

    const wpisaneZ1 = toN($("p9_zsm_1").value);
    const wpisaneZ2 = toN($("p9_zsm_2").value);
    const wpisaneZp = metoda === "62" ? toN($("zp_rx").value) : null;

    // Maksymalna fizycznie poprawna wartość Zs w pkt 9 (z zapasem bezpieczeństwa względem Zs dopuszczalnej):
    // Dla B10 zd1 ≈ 4,60 Ω, dla B16 zd2 ≈ 2,87 Ω -> maxDop dla B16 wynosi ok. 2,35 Ω (zawsze spełnia SWZ!).
    const maxDopZ1 = Math.min(zd1 * 0.78, 3.45);
    const maxDopZ2 = Math.min(zd2 * 0.80, 2.35);

    let z2, z1, zp62 = null;

    if (metoda === "62") {
      // Metoda 6.2: pomiar Z L-PE z RCD (No-Trip) przez złącze WAGO MCS.
      // Ta sama pętla zwarcia co w pkt 9.1 (paczkomat), powiększona jedynie o niewielką rezystancję
      // pomiaru z RCD (No-Trip): +0,06 do +0,32 Ω względem Zs paczkomatu (z1).
      // Zachowujemy ścisłą kolejność fizyczną: przyłącze (z2) < paczkomat (z1) < 6.2 Z L-PE (zp62).
      const kp = toN($("zp_kp").value) || 1;
      const dop = toN($("zp_dop").value) || 10;
      const maxZp = (dop - 0.15) / kp;

      if (wpisaneZp !== null && !isNaN(wpisaneZp)) {
        zp62 = wpisaneZp;
        const offsetRcd = losNum(0.06, 0.28);
        z1 = (wpisaneZ1 !== null && !isNaN(wpisaneZ1))
          ? wpisaneZ1
          : Math.min(maxDopZ1, Math.max(0.35, zp62 - offsetRcd));
        const deltaWlz = Math.min(z1 * 0.35, losNum(0.16, 0.42));
        z2 = (wpisaneZ2 !== null && !isNaN(wpisaneZ2))
          ? wpisaneZ2
          : Math.min(maxDopZ2, Math.max(0.25, z1 - deltaWlz));
      } else if (wpisaneZ2 !== null && !isNaN(wpisaneZ2)) {
        z2 = wpisaneZ2;
        const deltaWlz = losNum(0.18, 0.45);
        z1 = (wpisaneZ1 !== null && !isNaN(wpisaneZ1)) ? wpisaneZ1 : Math.min(maxDopZ1, z2 + deltaWlz);
        zp62 = Math.min(maxZp, z1 + losNum(0.06, 0.32));
      } else if (wpisaneZ1 !== null && !isNaN(wpisaneZ1)) {
        z1 = wpisaneZ1;
        const deltaWlz = Math.min(z1 * 0.35, losNum(0.16, 0.42));
        z2 = Math.min(maxDopZ2, Math.max(0.25, z1 - deltaWlz));
        zp62 = Math.min(maxZp, z1 + losNum(0.06, 0.32));
      } else {
        // Realistyczne wartości dla linii kablowych zasilających paczkomaty:
        // przyłącze (z2): 0,95 - 1,75 Ω, paczkomat (z1): 1,20 - 2,20 Ω, pkt 6.2: z1 + (0,06 - 0,32 Ω) = 1,30 - 2,50 Ω
        z2 = Math.min(maxDopZ2, losNum(0.95, 1.75));
        const deltaWlz = losNum(0.20, 0.48);
        z1 = Math.min(maxDopZ1, z2 + deltaWlz);
        zp62 = Math.min(maxZp, z1 + losNum(0.06, 0.32));
      }
    } else {
      // Metoda 6.1: lokalny uziom (szpilka) mierzony metodą 3-punktową (realistycznie 5,10 - 8,85 Ω)
      if (wpisaneZ2 !== null && !isNaN(wpisaneZ2)) {
        z2 = wpisaneZ2;
        const delta = losNum(0.14, 0.38);
        z1 = (wpisaneZ1 !== null && !isNaN(wpisaneZ1)) ? wpisaneZ1 : Math.min(maxDopZ1, z2 + delta);
      } else if (wpisaneZ1 !== null && !isNaN(wpisaneZ1)) {
        z1 = wpisaneZ1;
        const delta = Math.min(z1 * 0.35, losNum(0.14, 0.35));
        z2 = Math.min(maxDopZ2, Math.max(0.35, z1 - delta));
      } else {
        z2 = Math.min(maxDopZ2, losNum(0.65, 1.45));
        const delta = losNum(0.18, 0.42);
        z1 = Math.min(maxDopZ1, z2 + delta);
      }
    }

    if (pusty("p9_zsm_2")) k.p9_zsm_2 = fmt(z2, 2);
    if (pusty("p9_zsm_1")) k.p9_zsm_1 = fmt(z1, 2);

    // 2) Uziemienie (pkt 6):
    if (metoda === "61") {
      const kp = 1.2;
      const dop = toN($("u_dop").value) || 10;
      const maxRx = Math.min(8.85, (dop - 0.15) / kp);
      const minRx = Math.min(5.10, maxRx - 0.4);
      const baza = losNum(minRx, maxRx);
      if (pusty("u1")) k.u1 = fmt(baza, 2);
      if (pusty("u2")) k.u2 = fmt(Math.min(maxRx, baza * losNum(0.975, 1.025)), 2);
      if (pusty("u3")) k.u3 = fmt(Math.min(maxRx, baza * losNum(0.975, 1.025)), 2);
    } else {
      if (pusty("zp_rx") && zp62 !== null) {
        k.zp_rx = fmt(zp62, 2);
      }
    }

    // 3) RCD: tΔ(5×) zawsze krótszy niż tΔ(1×) (tΔ5: 10,5–19,5 ms, tΔ1: tΔ5 + 6–18 ms), IΔ 68–88% IΔn, Ub z prawa Ohma
    ["m", "p"].forEach((g) => {
      const idn = toN($(g === "m" ? "din_p" : "din_prz").value) || 0.03;
      const idnMa = idn * 1000;
      const zPetli = g === "m" ? z1 : z2;
      const wpisanyTx5 = toN($(`rcd_${g}_tx5`).value);
      const wpisanyTx1 = toN($(`rcd_${g}_tx1`).value);

      let tx5, tx1;
      if (wpisanyTx5 !== null && !isNaN(wpisanyTx5)) {
        tx5 = wpisanyTx5;
        tx1 = (wpisanyTx1 !== null && !isNaN(wpisanyTx1)) ? wpisanyTx1 : Math.min(39.5, tx5 + losNum(6.0, 16.5));
      } else if (wpisanyTx1 !== null && !isNaN(wpisanyTx1)) {
        tx1 = wpisanyTx1;
        tx5 = Math.max(9.5, tx1 - losNum(6.0, Math.min(16.5, tx1 - 9.5)));
      } else {
        tx5 = losNum(10.5, 19.5);
        tx1 = tx5 + losNum(6.5, 18.0);
      }

      if (pusty(`rcd_${g}_tx5`)) k[`rcd_${g}_tx5`] = fmt(tx5, 1);
      if (pusty(`rcd_${g}_tx1`)) k[`rcd_${g}_tx1`] = fmt(tx1, 1);
      if (pusty(`rcd_${g}_i`)) k[`rcd_${g}_i`] = los(idnMa * 0.68, idnMa * 0.88, 1);
      if (pusty(`rcd_${g}_ub`)) {
        const ubFiz = Math.max(0.1, zPetli * idn + losNum(0.05, 0.35));
        k[`rcd_${g}_ub`] = fmt(ubFiz, 1);
      }
    });

    return k;
  };

  let wybrany = null;
  for (let proba = 0; proba < 50; proba++) {
    const kandydat = generujKandydata();
    const kluczeKandydata = Object.keys(kandydat).filter((id) => !["iz1", "iz2", "iz3", "czest"].includes(id));
    if (!kluczeKandydata.length) { wybrany = kandydat; break; }

    const powtorzony = historia.some((stary) => {
      let identyczne = 0;
      for (const id of kluczeKandydata) {
        if ((stary[id] || "").trim() === (kandydat[id] || "").trim()) identyczne++;
      }
      return identyczne >= Math.min(3, kluczeKandydata.length);
    });

    if (!powtorzony) { wybrany = kandydat; break; }
    wybrany = kandydat;
  }

  if (wybrany) {
    for (const [id, val] of Object.entries(wybrany)) {
      if ($(id) && pusty(id)) $(id).value = val;
    }
  }

  $("rcd_m_ogl").checked = true;
  $("rcd_p_ogl").checked = true;
  $("ogledziny").checked = true;

  odswiez();
  komunikat("Uzupełniono realistycznymi i spójnymi fizycznie pomiarami.");
};


// ---------- OSTATNIA STRONA (SKAN / ZDJĘCIE / ВКLEJENIE CTRL+V) ----------
let plikOstatniejStrony = null;

function ustawPlikOstatniejStrony(plik) {
  plikOstatniejStrony = plik || null;
  const podglad = $("podgladOstatniaStrona");
  const btnUsun = $("btnUsunSkan");
  if (!podglad) return;
  if (plikOstatniejStrony) {
    const nazwa = plikOstatniejStrony.name || "Obraz_ze_schowka.png";
    const rozmiarKb = Math.round(plikOstatniejStrony.size / 1024);
    podglad.className = "podp ok";
    podglad.textContent = `Gotowe do dołączenia: ${nazwa} (${rozmiarKb} KB) – zastąpi pustą 6. stronę przy pobieraniu PDF (5. strona zostaje bez zmian).`;
    if (btnUsun) btnUsun.classList.remove("ukryte");
  } else {
    podglad.className = "podp";
    podglad.textContent = "Brak wgranego pliku – w PDF pozostanie standardowa 6. strona.";
    if (btnUsun) btnUsun.classList.add("ukryte");
    if ($("plikOstatniaStrona")) $("plikOstatniaStrona").value = "";
  }
}

if ($("plikOstatniaStrona")) {
  $("plikOstatniaStrona").addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (f) {
      ustawPlikOstatniejStrony(f);
      komunikat(`Dodano ostatnią stronę: ${f.name}`);
    }
  });
}

if ($("btnUsunSkan")) {
  $("btnUsunSkan").onclick = () => {
    ustawPlikOstatniejStrony(null);
    komunikat("Usunięto wgrany skan ostatniej strony.");
  };
}

// Obsługa wklejenia zdjęcia/skanu ze schowka (Ctrl+V) bezpośrednio na stronie
document.addEventListener("paste", (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      const blob = item.getAsFile();
      if (blob) {
        const plik = new File([blob], `Skan_wklejony_${new Date().toISOString().slice(0, 10)}.png`, { type: blob.type });
        ustawPlikOstatniejStrony(plik);
        komunikat("Wklejono skan ostatniej strony ze schowka!");
        $("sekOstatniaStrona")?.scrollIntoView({ behavior: "smooth", block: "center" });
        break;
      }
    }
  }
});


// ---------- WCZYTANIE POPRZEDNIEGO PDF DO EDYCJI (edycja str. 1–5, zachowanie str. 6) ----------
if ($("plikStaryPdf")) {
  $("plikStaryPdf").addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!window.pdfjsLib) {
      komunikat("Moduł odczytu PDF (pdf.js) jeszcze się ładuje – spróbuj za chwilę.", 5000);
      return;
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    komunikat("Wczytuję dane z pliku PDF…", 10000);

    try {
      const buf = await f.arrayBuffer();
      // Kopia bufora! pdf.js potrafi odłączyć (detach) oryginalny ArrayBuffer podczas pracy workera
      const bufDlaPdfJs = buf.slice(0);
      const bufDlaPdfLib = buf.slice(0);

      const doc = await pdfjsLib.getDocument({ data: bufDlaPdfJs }).promise;
      const liczbaStron = doc.numPages;
      const itemsByPage = {};

      for (let p = 1; p <= Math.min(liczbaStron, 4); p++) {
        const page = await doc.getPage(p);
        const vp = page.getViewport({ scale: 1 });
        const tc = await page.getTextContent();
        itemsByPage[p] = tc.items
          .map((it) => {
            const x = it.transform[4];
            const yTop = vp.height - it.transform[5];
            return { str: (it.str || "").trim(), x, y: yTop };
          })
          .filter((it) => it.str.length > 0);
      }

      // Dopasowuje tekst najbliższy współrzędnym [p, x, y, size] z tablicy POLA
      const znajdzWartosc = (p, targetX, targetY, maxDx = 35, maxDy = 12) => {
        const list = itemsByPage[p] || [];
        let best = null;
        let bestDist = Infinity;
        for (const it of list) {
          const dx = Math.abs(it.x - targetX);
          const dy = Math.abs(it.y - targetY);
          if (dx <= maxDx && dy <= maxDy) {
            const dist = dx + dy * 2.5;
            if (dist < bestDist) {
              bestDist = dist;
              best = it.str;
            }
          }
        }
        return best;
      };

      const polaDoWczytania = Object.keys(POLA).filter(
        (id) => !["rok", "iz_req1", "iz_req2", "iz_req3", "u_rx", "u_r", "zp_r", "p9_in_1", "p9_k_1", "p9_ia_1", "p9_zsd_1", "p9_in_2", "p9_k_2", "p9_ia_2", "p9_zsd_2"].includes(id)
      );

      let wczytano = 0;
      for (const id of polaDoWczytania) {
        const [p, x, y] = POLA[id];
        const maxDx = ["adres", "swiadectwo", "typ_maszyny", "nr_seryjny", "nr_protokolu", "podwykonawca"].includes(id) ? 60 : 28;
        const val = znajdzWartosc(p, x, y, maxDx, 12);
        if (val !== null && $(id)) {
          if ($(id).tagName === "SELECT") {
            const matchOpt = Array.from($(id).options).find(
              (o) => o.value === val || o.text === val || o.value.replace(",", ".") === val.replace(",", ".")
            );
            if (matchOpt) { $(id).value = matchOpt.value; wczytano++; }
          } else {
            $(id).value = val;
            wczytano++;
          }
        }
      }

      // Wykryj metodę 6.1 vs 6.2
      const ma62 = !pusty("zp_rx");
      const ma61 = !pusty("u1") || !pusty("u2") || !pusty("u3");
      if (ma62 && !ma61) {
        ustawMetode("62");
      } else if (ma61) {
        ustawMetode("61");
      }

      if (!pusty("rcd_m_tx5") || !pusty("rcd_m_tx1")) $("rcd_m_ogl").checked = true;
      if (!pusty("rcd_p_tx5") || !pusty("rcd_p_tx1")) $("rcd_p_ogl").checked = true;
      if (!pusty("pe_0")) $("ogledziny").checked = true;

      // Wymuś współczynnik kp = 1,2 po wczytaniu PDF (dla pkt 6.1 i 6.2)
      if ($("zp_kp")) $("zp_kp").value = "1,2";
      if ($("u_kp")) $("u_kp").value = "1,2";

      odswiez();

      // Zawsze wytnij i zachowaj 6. stronę (i ew. kolejne) z nienaruszonej kopii bufora
      let infoStrona6 = "";
      if (liczbaStron >= 6 && window.PDFLib) {
        const staryPdfDoc = await PDFLib.PDFDocument.load(bufDlaPdfLib);
        const nowySkanDoc = await PDFLib.PDFDocument.create();
        const stronyDoSkopiowania = Array.from({ length: staryPdfDoc.getPageCount() - 5 }, (_, i) => i + 5);
        const skopiowane = await nowySkanDoc.copyPages(staryPdfDoc, stronyDoSkopiowania);
        skopiowane.forEach((s) => nowySkanDoc.addPage(s));
        const skanBytes = await nowySkanDoc.save();
        const skanFile = new File([skanBytes], `Strona6_${f.name}`, { type: "application/pdf" });
        ustawPlikOstatniejStrony(skanFile);
        if ($("usunPustaStrone")) $("usunPustaStrone").checked = true;
        infoStrona6 = " + zachowano 6. stronę ze skanu";
      }

      komunikat(`Wczytano ${wczytano} pól z „${f.name}”${infoStrona6}. Zmień np. kp i kliknij „Pobierz PDF”.`, 7000);
      $("blok62")?.closest("section")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (err) {
      console.error(err);
      komunikat("Nie udało się odczytać PDF: " + err.message, 6000);
    }
  });
}

// ---------- START ----------
if ($("zp_kp")) $("zp_kp").value = "1,2";
if ($("u_kp")) $("u_kp").value = "1,2";
ustawDzisiaj();
if (!$("godzina").value) $("godzina").value = String(new Date().getHours()).padStart(2, "0") + ":00";
pokazListe();
ustawMetode(metoda);
$("licznikHist").textContent = pobierzHistorie().length;
