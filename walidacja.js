// Podpowiedzi przy polach pomiarowych wg „Instrukcji podłączenia elektrycznego maszyn serii 13 – NG Outdoor” (wersja A5).
// Tylko sprawdza wpisane wartości i pokazuje komunikaty. Niczego nie wpisuje do pól.
(function () {
  const liczba = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const s = String(el.value).replace(/\s/g, "").replace(",", ".").replace(/^[<>≥≤]=?/, "");
    if (s === "") return null;
    const n = parseFloat(s);
    return isNaN(n) ? NaN : n;
  };
  const fmt = (n, d = 2) => Number(n).toFixed(d).replace(".", ",");

  // Reguły: każda zwraca { ok: true|false|null, msg }
  const reguly = {};

  reguly.napiecie = () => {
    const u = liczba("napiecie");
    if (u === null) return { ok: null, msg: "Wymagane: 207 V < Uo < 253 V (230 V ±10%)" };
    if (isNaN(u)) return { ok: false, msg: "To nie jest liczba" };
    if (u <= 207 || u >= 253) return { ok: false, msg: `${fmt(u, 1)} V poza zakresem 207–253 V (pkt 7.1)` };
    return { ok: true, msg: "Mieści się w 207–253 V" };
  };

  ["1", "2", "3"].forEach((n, i) => {
    const nazwy = ["L-N", "L-PE", "N-PE"];
    reguly["iz" + n] = () => {
      const v = liczba("iz" + n);
      const req = liczba("iz_req" + n) || 1;
      if (v === null) return { ok: null, msg: `${nazwy[i]}: wymagane ≥ ${fmt(req, 1)} MΩ (kabel ziemny 1 MΩ, zwykły 0,5 MΩ)` };
      if (isNaN(v)) return { ok: false, msg: "To nie jest liczba" };
      if (v < req) return { ok: false, msg: `${nazwy[i]}: ${fmt(v)} MΩ < ${fmt(req, 1)} MΩ – izolacja za niska (pkt 7.2)` };
      return { ok: true, msg: `${nazwy[i]}: OK (≥ ${fmt(req, 1)} MΩ)` };
    };
  });

  for (let i = 0; i < 8; i++) {
    reguly["pe_" + i] = () => {
      const v = liczba("pe_" + i);
      if (v === null) return { ok: null, msg: "≤ 0,20 Ω" };
      if (isNaN(v)) return { ok: false, msg: "Nie liczba" };
      if (v > 0.2) return { ok: false, msg: `${fmt(v)} Ω > 0,20 Ω` };
      return { ok: true, msg: "OK" };
    };
  }

  const uziemienie = () => {
    const u = ["u1", "u2", "u3"].map(liczba);
    const kp = liczba("u_kp") || 1;
    const dop = liczba("u_dop") || 10;
    if (u.some((x) => x === null)) return { ok: null, msg: `Wpisz 3 pomiary (sonda T2 przesuwana o ok. 3 m). Wymagane R = Rx·kp ≤ ${fmt(dop, 0)} Ω` };
    if (u.some(isNaN)) return { ok: false, msg: "Któryś pomiar nie jest liczbą" };
    const rx = (u[0] + u[1] + u[2]) / 3;
    const r = rx * kp;
    const rozrzut = (Math.max(...u) - Math.min(...u)) / rx;
    if (r > dop) return { ok: false, msg: `R = ${fmt(rx)} × ${fmt(kp, 1)} = ${fmt(r)} Ω > ${fmt(dop, 0)} Ω – wymagany uziom szpilkowy typu A, min. 3 m (rozdz. 4.7)` };
    if (rozrzut > 0.1) return { ok: false, msg: `Rozrzut pomiarów ${Math.round(rozrzut * 100)}% – sondy prawdopodobnie za blisko uziomu, przestaw T1/T2 (min. 10 m, pkt 7.3.1)` };
    return { ok: true, msg: `R = ${fmt(r)} Ω ≤ ${fmt(dop, 0)} Ω` };
  };
  ["u1", "u2", "u3", "u_kp", "u_dop"].forEach((id) => (reguly[id] = uziemienie));

  // RCD typ AC, IΔn = 30 mA (tabela 11): tΔ(1×) ≤ 300 ms, tΔ(5×) ≤ 40 ms, prąd zadziałania 50–100% IΔn
  ["m", "p"].forEach((g) => {
    const gdzie = g === "m" ? "maszynie" : "przyłączu";
    reguly[`rcd_${g}_tx5`] = () => {
      const t = liczba(`rcd_${g}_tx5`);
      if (t === null) return { ok: null, msg: "tΔ przy 5×IΔn: ≤ 40 ms" };
      if (isNaN(t)) return { ok: false, msg: "Nie liczba" };
      if (t > 40) return { ok: false, msg: `RCD w ${gdzie}: ${t} ms > 40 ms – wymień RCD i powtórz (pkt 7.5)` };
      return { ok: true, msg: "5×IΔn: ≤ 40 ms OK" };
    };
    reguly[`rcd_${g}_tx1`] = () => {
      const t = liczba(`rcd_${g}_tx1`);
      if (t === null) return { ok: null, msg: "tΔ przy 1×IΔn: ≤ 300 ms" };
      if (isNaN(t)) return { ok: false, msg: "Nie liczba" };
      if (t > 300) return { ok: false, msg: `RCD w ${gdzie}: ${t} ms > 300 ms – wymień RCD i powtórz (pkt 7.5)` };
      return { ok: true, msg: "1×IΔn: ≤ 300 ms OK" };
    };
    reguly[`rcd_${g}_i`] = () => {
      const i = liczba(`rcd_${g}_i`);
      if (i === null) return { ok: null, msg: "Prąd zadziałania: 15–30 mA (50–100% IΔn)" };
      if (isNaN(i)) return { ok: false, msg: "Nie liczba" };
      if (i < 15) return { ok: false, msg: `${fmt(i, 1)} mA < 15 mA – RCD zadziałał poniżej 50% IΔn` };
      if (i > 30) return { ok: false, msg: `${fmt(i, 1)} mA > 30 mA – RCD nie zadziałał przy IΔn` };
      return { ok: true, msg: "W zakresie 15–30 mA" };
    };
  });

  // Pętla zwarcia (pkt 7.6): Zs zmierzona ≤ Zs dopuszczalna = Uo / (k·In)
  [["1", "Zabezpieczenie paczkomatu"], ["2", "Zabezpieczenie w przyłączu"]].forEach(([n, opis]) => {
    const zs = () => {
      const z = liczba(`p9_zsm_${n}`);
      const zd = liczba(`p9_zsd_${n}`);
      if (z === null) return { ok: null, msg: `${opis}: Zs zmierzona ≤ Zs dop. = Uo / (k·In)` };
      if (isNaN(z)) return { ok: false, msg: "Zs nie jest liczbą" };
      if (zd && z > zd) return { ok: false, msg: `${opis}: Zs = ${fmt(z)} Ω > ${fmt(zd)} Ω – ochrona nieskuteczna (pkt 7.6)` };
      return { ok: true, msg: `${opis}: Zs ${fmt(z)} Ω ≤ ${fmt(zd || 0)} Ω` };
    };
    reguly[`p9_zsm_${n}`] = zs;
  });

  // Gdzie wstawić podpowiedź: pod polem albo pod całym blokiem (dla grup)
  const kotwice = {
    u1: "u_dop", u2: "u_dop", u3: "u_dop", u_kp: "u_dop", u_dop: "u_dop",
  };

  const css = document.createElement("style");
  css.textContent = `
    .wl-zle { border-color: #f43f5e !important; box-shadow: 0 0 0 3px rgba(244,63,94,.25) !important; }
    .wl-ok  { border-color: rgba(16,185,129,.7) !important; }
    .wl-hint { font-size: 11px; line-height: 1.35; margin-top: 4px; color: #94a3b8; }
    .wl-hint.zle { color: #fda4af; font-weight: 700; }
    .wl-hint.ok  { color: #6ee7b7; }
    .wl-blok { grid-column: 1 / -1; padding: 6px 10px; border-radius: 10px; background: rgba(2,6,23,.5); }
    #wlPodsumowanie { position: sticky; top: 64px; z-index: 30; }
  `;
  document.head.appendChild(css);

  const hinty = {};
  function hintDla(id) {
    const celId = kotwice[id] || id;
    if (hinty[celId]) return hinty[celId];
    const el = document.getElementById(celId);
    if (!el) return null;
    const h = document.createElement("div");
    h.className = "wl-hint";
    if (kotwice[id]) {
      // podpowiedź dla całej grupy uziemienia: pod siatką wyników
      h.classList.add("wl-blok");
      el.closest(".grid").after(h);
    } else if (/^pe_/.test(id) || /^p9_/.test(id) || /^rcd_/.test(id) || /^iz/.test(id)) {
      const kontener = el.closest(".grid")?.parentElement || el.parentElement;
      // jedna linia komunikatów pod wierszem
      let lista = kontener.querySelector(":scope > .wl-lista");
      if (!lista) {
        lista = document.createElement("div");
        lista.className = "wl-lista";
        kontener.appendChild(lista);
      }
      lista.appendChild(h);
    } else {
      el.after(h);
    }
    hinty[celId] = h;
    return h;
  }

  function odmiana(n) {
    if (n === 1) return "pomiar nie spełnia";
    const j = n % 10, d = n % 100;
    return j >= 2 && j <= 4 && (d < 12 || d > 14) ? "pomiary nie spełniają" : "pomiarów nie spełnia";
  }

  // Sekcja 9 na telefonie: nagłówki kolumn są ukryte, więc dopisz podpis nad każdym polem
  function podpiszPolaSekcji9() {
    ["1", "2"].forEach((n) => {
      [["p9_in_", "Prąd In [A]"], ["p9_k_", "Współcz. k"], ["p9_ia_", "Prąd Ia [A]"], ["p9_zsm_", "Zs zmierzona [Ω]"], ["p9_zsd_", "Zs dopuszczalna [Ω]"]].forEach(([pref, txt]) => {
        const el = document.getElementById(pref + n);
        if (!el || el.dataset.wlPodpis) return;
        el.dataset.wlPodpis = "1";
        const box = document.createElement("div");
        const lab = document.createElement("span");
        lab.className = "sm:hidden block text-[10px] text-slate-400 mb-1 text-center";
        lab.textContent = txt;
        el.parentNode.insertBefore(box, el);
        box.appendChild(lab);
        box.appendChild(el);
        el.classList.add("w-full");
      });
    });
  }

  function sprawdz() {
    let bledy = [];
    const zrobione = new Set();
    for (const [id, regula] of Object.entries(reguly)) {
      const el = document.getElementById(id);
      if (!el) continue;
      const w = regula();
      const tylkoPodpowiedz = id === "u_kp" || id === "u_dop";
      el.classList.toggle("wl-zle", !tylkoPodpowiedz && w.ok === false);
      el.classList.toggle("wl-ok", !tylkoPodpowiedz && w.ok === true);
      const celId = kotwice[id] || id;
      if (zrobione.has(celId)) continue;
      zrobione.add(celId);
      const h = hintDla(id);
      if (!h) continue;
      // pe_: pokazuj tylko błędy, żeby nie zaśmiecać 8 kafelków
      if (/^pe_/.test(id) && w.ok !== false) { h.textContent = ""; h.style.display = "none"; }
      else { h.style.display = ""; h.textContent = (/^pe_/.test(id) ? `Pkt ${+id.slice(3) + 1}: ` : "") + w.msg; }
      h.className = h.className.replace(/\b(zle|ok)\b/g, "").trim() + (w.ok === false ? " zle" : w.ok === true ? " ok" : "");
      if (w.ok === false) bledy.push(w.msg);
    }
    const p = document.getElementById("wlPodsumowanie");
    if (p) {
      if (bledy.length) {
        p.className = "rounded-2xl p-3 text-xs border border-rose-500/50 bg-rose-950/80 text-rose-200";
        p.innerHTML = `<b>⚠ ${bledy.length} ${odmiana(bledy.length)} wymagań</b> – szczegóły pod czerwonymi polami.`;
      } else {
        p.className = "rounded-2xl p-3 text-xs border border-emerald-500/40 bg-emerald-950/70 text-emerald-200";
        p.innerHTML = "✓ Wpisane pomiary spełniają wymagania instrukcji A5.";
      }
    }
  }

  function start() {
    const form = document.getElementById("viewForm");
    if (form && !document.getElementById("wlPodsumowanie")) {
      const p = document.createElement("div");
      p.id = "wlPodsumowanie";
      form.prepend(p);
    }
    podpiszPolaSekcji9();
    document.addEventListener("input", sprawdz);
    document.addEventListener("change", sprawdz);
    // pola bywają zmieniane z kodu (dyktowanie, OCR, historia) – odśwież co chwilę
    setInterval(sprawdz, 1000);
    sprawdz();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
