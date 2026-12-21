// Hareket değiştirme penceresi: ekipman türüne göre filtrelenen alternatif listesi.
// Son seçilen filtre state.prefs.swapGear içinde hatırlanır.
import { state, save } from "../state/store.js";
import { GEAR, GEAR_LABEL, gearOf, EX, isAvailable } from "../data/exercises.js";
import { GROUPS } from "./library.js";
import { EXERCISE_INFO } from "../data/demos.js";
import { esc, icon, openSheet } from "./dom.js";
import { openDemo } from "./demo.js";

// day: program günü, exIndex: değişecek hareket. onPick(name) seçimde çağrılır.
export function openSwap(day, exIndex, onPick) {
  const ex = day.exercises[exIndex];
  const taken = new Set(day.exercises.map((e) => e.name));
  const alts = ex.alts.filter((n) => n !== ex.name);
  const counts = Object.fromEntries(GEAR.map(([g]) => [g, alts.filter((n) => gearOf(n) === g).length]));
  // Hatırlanan filtrede bu hareket için seçenek yoksa "Tümü"ne düş
  let gear = state.prefs.swapGear;
  if (!counts[gear]) gear = "all";

  const chip = (g, label, n) => `<button type="button" class="gear-chip" data-gear="${g}" aria-pressed="${g === gear}" ${n ? "" : "disabled"}>${esc(label)} <small>${n}</small></button>`;
  const sheet = openSheet(`
    <div class="between" style="align-items:flex-start">
      <div>
        <div class="eyebrow">Hareketi değiştir</div>
        <div class="h2">${esc(ex.name)}</div>
        <div class="small muted">Salonunda hangi ekipman varsa onu seç</div>
      </div>
      <button type="button" class="close" data-close aria-label="Kapat">${icon("x")}</button>
    </div>
    <div class="gear-chips" role="group" aria-label="Ekipman türü">
      ${chip("all", "Tümü", alts.length)}${GEAR.map(([g, l]) => chip(g, l, counts[g])).join("")}
    </div>
    <div class="swap-list" data-list></div>
  `, { label: ex.name + " yerine hareket seç" });

  const el = sheet.el;
  const list = el.querySelector("[data-list]");
  const draw = () => {
    const shown = alts.filter((n) => gear === "all" || gearOf(n) === gear);
    list.innerHTML = shown.map((n) => {
      const busy = taken.has(n);
      return `<div class="swap-row">
        <button type="button" class="swap-pick" data-pick="${esc(n)}" ${busy ? "disabled" : ""}>
          <b>${esc(n)}</b>
          <span class="tiny muted">${esc(GEAR_LABEL[gearOf(n)])}${EXERCISE_INFO[n]?.m ? " · " + esc(EXERCISE_INFO[n].m) : ""}${busy ? " · bu günde zaten var" : ""}</span>
        </button>
        <button type="button" class="swap-info" data-info="${esc(n)}" aria-label="${esc(n)} önizle">${icon("play")}<span>Önizle</span></button>
      </div>`;
    }).join("") || `<p class="small muted">Bu ekipmanla uygun alternatif yok.</p>`;
  };
  draw();

  el.addEventListener("click", (e) => {
    const g = e.target.closest("[data-gear]");
    if (g && !g.disabled) {
      gear = g.dataset.gear;
      state.prefs.swapGear = gear;
      save();
      el.querySelectorAll("[data-gear]").forEach((b) => b.setAttribute("aria-pressed", String(b === g)));
      return draw();
    }
    const info = e.target.closest("[data-info]");
    if (info) return openDemo(info.dataset.info);
    const pick = e.target.closest("[data-pick]");
    if (pick && !pick.disabled) { sheet.close(); onPick(pick.dataset.pick); }
  });
}

// Güne kütüphaneden hareket ekleme penceresi: arama + kas grubu başlıkları + ekipman filtresi.
// env: { location, equipment } — evde yalnızca eldeki ekipmanla yapılabilenler listelenir.
export function openAddExercise(day, env, onPick) {
  const taken = new Set((day.exercises || []).map((e) => e.name));
  const all = Object.entries(EX).flatMap(([pool, list]) => list.filter((e) => isAvailable(e.name, env)).map((e) => ({ pool, name: e.name })));
  let gear = "all", query = "";
  const norm = (s) => s.toLocaleLowerCase("tr");
  const counts = Object.fromEntries(GEAR.map(([g]) => [g, all.filter((x) => gearOf(x.name) === g).length]));
  const chip = (g, label, n) => `<button type="button" class="gear-chip" data-gear="${g}" aria-pressed="${g === gear}" ${n ? "" : "disabled"}>${esc(label)} <small>${n}</small></button>`;
  const sheet = openSheet(`
    <div class="between" style="align-items:flex-start">
      <div><div class="eyebrow">Hareket ekle</div><div class="h2">${esc(day.day)}${day.title ? " · " + esc(day.title) : ""}</div>
        <div class="small muted">${env.location === "ev" ? "Evdeki ekipmanınla yapılabilenler listeleniyor" : "Kütüphanedeki tüm hareketler"}</div></div>
      <button type="button" class="close" data-close aria-label="Kapat">${icon("x")}</button>
    </div>
    <input type="search" class="search" data-q placeholder="Ara: bench, curl, omuz…" aria-label="Hareket ara" style="margin-top:10px">
    <div class="gear-chips" role="group" aria-label="Ekipman türü">${chip("all", "Tümü", all.length)}${GEAR.map(([g, l]) => chip(g, l, counts[g])).join("")}</div>
    <div class="swap-list" data-list></div>
  `, { label: day.day + " gününe hareket ekle" });
  const el = sheet.el;
  const list = el.querySelector("[data-list]");
  const draw = () => {
    const q = norm(query.trim());
    const shown = all.filter((x) => (gear === "all" || gearOf(x.name) === gear) &&
      (!q || norm(`${x.name} ${GROUPS[x.pool] || ""} ${EXERCISE_INFO[x.name]?.m || ""}`).includes(q)));
    let lastPool = null;
    list.innerHTML = shown.map((x) => {
      const busy = taken.has(x.name);
      const head = x.pool !== lastPool ? `<div class="section-title" style="margin:10px 0 0">${esc(GROUPS[x.pool] || x.pool)}</div>` : "";
      lastPool = x.pool;
      return `${head}<div class="swap-row">
        <button type="button" class="swap-pick" data-pick="${esc(x.name)}" ${busy ? "disabled" : ""}>
          <b>${esc(x.name)}</b>
          <span class="tiny muted">${esc(GEAR_LABEL[gearOf(x.name)])}${EXERCISE_INFO[x.name]?.m ? " · " + esc(EXERCISE_INFO[x.name].m) : ""}${busy ? " · bu günde zaten var" : ""}</span>
        </button>
        <button type="button" class="swap-info" data-info="${esc(x.name)}" aria-label="${esc(x.name)} önizle">${icon("play")}<span>Önizle</span></button>
      </div>`;
    }).join("") || `<p class="small muted">Aramana uyan hareket yok.</p>`;
  };
  draw();
  el.querySelector("[data-q]").addEventListener("input", (e) => { query = e.target.value; draw(); });
  el.addEventListener("click", (e) => {
    const g = e.target.closest("[data-gear]");
    if (g && !g.disabled) {
      gear = g.dataset.gear;
      el.querySelectorAll("[data-gear]").forEach((b) => b.setAttribute("aria-pressed", String(b === g)));
      return draw();
    }
    const info = e.target.closest("[data-info]");
    if (info) return openDemo(info.dataset.info);
    const pick = e.target.closest("[data-pick]");
    if (pick && !pick.disabled) { sheet.close(); onPick(pick.dataset.pick); }
  });
}
