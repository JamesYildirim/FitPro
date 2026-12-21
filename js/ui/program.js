// Program sekmesi: hedef/gün/deneyim seçimi, haftalık program, hareket değiştirme
import { state, save } from "../state/store.js";
import { replaceExercise, supersetGroup, continuesSuperset, toggleSuperset, editPrescription, resetPrescription, repsUnit, repsRange, restText,
  addExercise, removeExercise, moveExercise } from "../core/program.js";
import { settings } from "../state/settings.js";
import { openSwap, openAddExercise } from "./swap.js";
import { EX, EQUIPMENT } from "../data/exercises.js";
import { esc, fmt, fmtDate, icon, toast, DAY_MS, shortDay, todayName, openSheet, ask } from "./dom.js";
import { bindDemoClicks } from "./demo.js";
import { createProgram, profileChanges, sexLabel } from "./plan.js";
import { startSession } from "./workout.js";

const OPTIONS = {
  location: [["salon", "Spor salonu"], ["ev", "Ev"]],
  goal: [["kas", "Kas kütlesi"], ["guc", "Güç"], ["yag", "Yağ yakımı"], ["kondisyon", "Kondisyon"]],
  days: [["3", "3 gün"], ["4", "4 gün"], ["5", "5 gün"]],
  level: [["baslangic", "Başlangıç"], ["orta", "Orta / İleri"]],
};
const LABELS = { location: "Nerede çalışacaksın?", goal: "Hedef", days: "Haftada kaç gün", level: "Deneyim" };

const equipmentBox = (location, equipment) => `
  <div class="field ${location === "ev" ? "" : "hidden"}" data-eqbox>
    <span class="label">Evdeki ekipmanların</span>
    <div class="chips">${EQUIPMENT.map(([k, l]) => `<input type="checkbox" name="eq" id="eq-${k}" value="${k}" ${equipment.includes(k) ? "checked" : ""}><label for="eq-${k}">${l}</label>`).join("")}</div>
    <p class="tiny muted" style="margin:8px 0 0">Hiçbirini seçmezsen program yalnızca vücut ağırlığıyla kurulur.</p>
  </div>`;
let selectedDay = null; // programda seçili gün indeksi

const chips = (key, value) => `
  <div class="field"><span class="label">${LABELS[key]}</span><div class="chips">
    ${OPTIONS[key].map(([v, l]) => `<input type="radio" name="${key}" id="${key}-${v}" value="${v}" ${String(value) === v ? "checked" : ""}><label for="${key}-${v}">${l}</label>`).join("")}
  </div></div>`;

function profileCard() {
  const p = state.profile;
  if (!p) return `<div class="notice orange"><b>Önce profilini doldur.</b> Yaş, boy ve kilo bilgilerin programı ve beslenme hedefini belirler.
    <div style="margin-top:10px"><button type="button" class="btn sm primary" data-go="profile">Profile git</button></div></div>`;
  return `<div class="between notice" style="margin-bottom:14px">
    <div><b>${p.age} yaş · ${sexLabel(p.sex)}</b><div class="tiny muted">${p.height} cm · ${fmt(p.weight)} kg → hedef ${fmt(p.target)} kg</div></div>
    <button type="button" class="btn sm outline" data-go="profile">Düzenle</button></div>`;
}

function changeBanner() {
  const ch = profileChanges();
  if (!ch.length) return "";
  return `<div class="notice orange"><b>Profilin bu program oluşturulduktan sonra değişti</b>
    <ul>${ch.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
    <div class="small">Program, beslenme hedefi ve yaşa göre ayarlar eski bilgilere göre.</div>
    <button type="button" class="btn primary block" style="margin-top:10px" data-act="regen">Programı yeni profile göre oluştur</button></div>`;
}

function lockInfo(p) {
  const week = Math.floor((Date.now() - p.createdAt) / (7 * DAY_MS)) + 1;
  return `<div class="notice small">📌 <b>${fmtDate(p.createdAt, { day: "numeric", month: "long" })}</b> tarihinde oluşturuldu (${week}. hafta).
    İlerlemeyi takip edebilmek için aynı programa <b>6–8 hafta</b> devam et; önerilen yenileme: <b>${fmtDate(p.createdAt + 42 * DAY_MS, { day: "numeric", month: "long" })}</b> sonrası.</div>`;
}

function dayView(p, i) {
  const d = p.week[i];
  if (d.rest) return `<div class="card"><div class="h3">${esc(d.day)}</div><div class="small muted" style="margin-top:4px">Dinlenme / aktif toparlanma: yürüyüş, hafif esneme, iyi uyku.</div>
    <button type="button" class="btn outline block" style="margin-top:12px" data-act="add">${icon("plus")} Bu güne hareket ekle</button></div>`;
  return `<div class="card">
    <div class="between" style="margin-bottom:8px">
      <div><div class="eyebrow">${esc(d.day)}${d.day === todayName() ? " · bugün" : ""}</div><div class="h2">${esc(d.title)}</div>
        <div class="tiny muted">${d.exercises.length} hareket${d.minutes ? ` · ~${d.minutes} dk` : ""}</div></div>
    </div>
    ${d.exercises.map((e, j) => {
      const g = supersetGroup(d.exercises, j);
      const linked = continuesSuperset(d.exercises, j);
      const next = d.exercises[j + 1];
      return `
      <div class="plan-ex${g ? " ss" : ""}${g && g.pos === 1 ? " ss-first" : ""}${g && g.pos === g.size ? " ss-last" : ""}">
        <div style="min-width:0">
          ${g && g.pos === 1 ? `<span class="tag lime ss-tag">Süper set · ${g.size} hareket</span>` : ""}
          <button type="button" class="ex-name" data-demo="${esc(e.name)}">${esc(e.name)}</button>
          <div class="ex-sub">${esc(e.role)} · ${linked ? "dinlenmeden sıradakine geç" : `dinlenme ${esc(e.rest)}`}</div>
        </div>
        <div class="rx"><button type="button" class="rx-edit" data-edit="${j}" aria-label="${esc(e.name)}: ${e.sets} set, ${esc(e.reps)}. Set ve tekrarı düzenle">
            <b>${e.sets} × ${esc(e.reps)}</b><span>${e.custom ? "düzenlendi ✎" : "düzenle ✎"}</span></button>
          <button type="button" class="swap" data-swap="${j}" aria-label="${esc(e.name)} yerine alternatif seç" ${e.alts.length < 2 ? "disabled" : ""}>${icon("swap")}</button></div>
      </div>
      ${next ? `<div class="ss-link${linked ? " on" : ""}"><button type="button" data-link="${j}" aria-pressed="${linked}"
        aria-label="${esc(e.name)} ve ${esc(next.name)} ${linked ? "süper setini ayır" : "süper set yap"}">${linked ? `${icon("x")} Süper seti ayır` : `${icon("plus")} Süper set`}</button></div>` : ""}`;
    }).join("")}
    <button type="button" class="btn outline block" style="margin-top:12px" data-act="add">${icon("plus")} Hareket ekle</button>
    <button type="button" class="btn primary block" style="margin-top:8px" data-act="start">${icon("play")} Bu antrenmanı başlat</button>
  </div>`;
}

// Set / tekrar / dinlenme düzenleme penceresi
function openEditSheet(p, dayIndex, exIndex, onDone) {
  const e = p.week[dayIndex].exercises[exIndex];
  const count = p.week[dayIndex].exercises.length;
  const unit = repsUnit(e.reps);
  const [lo0, hi0] = repsRange(e.reps) || [8, 12];
  const v = { sets: e.sets, lo: lo0, hi: hi0, restS: e.restS || 90 };
  const step = { sets: 1, lo: unit ? 5 : 1, hi: unit ? 5 : 1, restS: 15 };
  const unitLabel = unit === "sn" ? "saniye" : unit === "m" ? "metre" : "tekrar";
  const o = e.orig || e;
  const s = settings();
  const restNote = s.restMode === "off" ? "Dinlenme sayacı ayarlardan kapalı; bu süre yalnızca bilgi olarak görünür."
    : s.restMode === "fixed" ? "Dinlenme ayarın “sabit süre” olduğu için antrenmanda o süre kullanılır."
    : s.restByEx[e.name] ? `Bu hareket için antrenman ekranında özel süre (${restText(s.restByEx[e.name])}) var; kaydedince bu değerle değişir.` : "";
  const row = (k, label) => `
    <div class="field" style="margin-bottom:10px"><span class="label">${label}</span>
      <div class="stepper sm">
        <button type="button" data-k="${k}" data-d="-1" aria-label="${label} azalt">−</button>
        <b data-v="${k}" aria-live="polite"></b>
        <button type="button" data-k="${k}" data-d="1" aria-label="${label} artır">+</button>
      </div></div>`;
  const sheet = openSheet(`
    <div class="between"><div><div class="eyebrow">Set ve tekrar</div><div class="h2">${esc(e.name)}</div></div>
      <button type="button" class="close" data-close aria-label="Kapat">${icon("x")}</button></div>
    <p class="small muted" style="margin:6px 0 14px">Bilimsel öneri: <b>${o.sets} × ${esc(o.reps)}</b> · dinlenme ${esc(o.rest)}</p>
    ${row("sets", "Set sayısı")}${row("lo", `En az ${unitLabel}`)}${row("hi", `En çok ${unitLabel}`)}${row("restS", "Setler arası dinlenme")}
    ${unit ? "" : `<p class="tiny muted" style="margin:0 0 10px">Ağırlık önerisi bu aralığa göre çalışır: tüm setlerde üst sınıra ulaşınca kilo artar.</p>`}
    ${restNote ? `<p class="tiny muted" style="margin:0 0 10px">${esc(restNote)}</p>` : ""}
    <button type="button" class="btn primary block" data-save>Kaydet</button>
    ${e.orig ? `<button type="button" class="btn block" style="margin-top:8px" data-reset>Bilimsel öneriye dön</button>` : ""}
    <div class="ex-tools">
      <button type="button" class="btn sm" data-move="-1" ${exIndex === 0 ? "disabled" : ""}>${icon("arrowUp")} Yukarı</button>
      <button type="button" class="btn sm" data-move="1" ${exIndex === count - 1 ? "disabled" : ""}><span style="display:inline-flex;transform:rotate(180deg)">${icon("arrowUp")}</span> Aşağı</button>
      <button type="button" class="btn sm danger" data-remove>${icon("trash")} Programdan çıkar</button>
    </div>
  `, { label: e.name + " set ve tekrar düzenle" });
  const el = sheet.el;
  const max = { sets: 10, lo: unit === "sn" ? 600 : unit === "m" ? 400 : 100, restS: 600 };
  max.hi = max.lo;
  const min = { sets: 1, lo: 1, hi: 1, restS: 0 };
  const paint = () => {
    el.querySelector('[data-v="sets"]').textContent = v.sets;
    el.querySelector('[data-v="lo"]').textContent = v.lo + (unit ? " " + unit : "");
    el.querySelector('[data-v="hi"]').textContent = v.hi + (unit ? " " + unit : "");
    el.querySelector('[data-v="restS"]').textContent = restText(v.restS);
  };
  el.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.k;
    v[k] = Math.min(max[k], Math.max(min[k], v[k] + step[k] * +b.dataset.d));
    if (k === "lo" && v.lo > v.hi) v.hi = v.lo; // aralık tutarlı kalsın
    if (k === "hi" && v.hi < v.lo) v.lo = v.hi;
    paint();
  }));
  el.querySelector("[data-save]").addEventListener("click", () => {
    if (v.restS !== e.restS && s.restByEx[e.name]) delete s.restByEx[e.name];
    editPrescription(p, dayIndex, exIndex, v);
    save(); sheet.close(); onDone(e.custom ? "Kaydedildi · kendi değerlerin kullanılacak" : "Bilimsel öneriyle aynı");
  });
  el.querySelector("[data-reset]")?.addEventListener("click", () => {
    resetPrescription(p, dayIndex, exIndex);
    save(); sheet.close(); onDone("Bilimsel öneriye dönüldü");
  });
  el.querySelectorAll("[data-move]").forEach((b) => b.addEventListener("click", () => {
    if (moveExercise(p, dayIndex, exIndex, +b.dataset.move)) { save(); sheet.close(); onDone(b.dataset.move === "-1" ? "Yukarı taşındı" : "Aşağı taşındı"); }
  }));
  el.querySelector("[data-remove]").addEventListener("click", async () => {
    const last = count === 1;
    const ok = await ask(last ? `${e.name} bu günün tek hareketi. Çıkarınca ${p.week[dayIndex].day} dinlenme günü olur.` : `${e.name} bu günden çıkarılacak. İstersen sonra "Hareket ekle" ile geri ekleyebilirsin.`,
      { title: "Hareket çıkarılsın mı?", ok: "Çıkar", cancel: "Vazgeç", danger: true });
    if (!ok) return;
    removeExercise(p, dayIndex, exIndex);
    save(); sheet.close(); onDone(`${e.name} çıkarıldı`);
  });
  paint();
}

export function render(main, ctx) {
  const p = state.program;
  const prefs = state.prefs;
  if (p && (selectedDay == null || !p.week[selectedDay])) {
    const t = p.week.findIndex((d) => d.day === todayName());
    selectedDay = t >= 0 && !p.week[t].rest ? t : p.week.findIndex((d) => !d.rest);
  }

  main.innerHTML = `<div class="tab">
    ${profileCard()}
    <button type="button" class="btn block" style="margin-bottom:14px" data-go="library">${icon("grid")} Hareket kütüphanesi (${Object.values(EX).flat().length} hareket)</button>
    <form class="card" data-form>
      <div class="eyebrow" style="margin-bottom:10px">Program oluşturucu</div>
      ${chips("location", prefs.location || "salon")}${equipmentBox(prefs.location || "salon", prefs.equipment || [])}
      ${chips("goal", prefs.goal)}${chips("days", prefs.days)}${chips("level", prefs.level)}
      <button type="submit" class="btn primary block" ${state.profile ? "" : "disabled"}>${icon("bolt")} ${p ? "Yeni program oluştur" : "Program oluştur"}</button>
    </form>
    ${p ? `
      ${changeBanner()}
      <div class="tags" style="margin-bottom:10px">
        <span class="tag lime">${esc(p.meta.goal)}</span>${p.meta.place ? `<span class="tag orange">${esc(p.meta.place)}</span>` : ""}<span class="tag">${esc(p.meta.split)}</span><span class="tag">${esc(p.meta.level)}</span>
      </div>
      ${lockInfo(p)}
      <div class="day-pills" role="tablist" aria-label="Günler">
        ${p.week.map((d, i) => `<button type="button" role="tab" data-day="${i}" class="${d.rest ? "" : "train"}" aria-selected="${i === selectedDay}" aria-label="${esc(d.day)}${d.rest ? " (dinlenme)" : ""}">${esc(shortDay(d.day))}<i></i></button>`).join("")}
      </div>
      ${dayView(p, selectedDay)}
      <button type="button" class="btn outline block" data-act="reroll">${icon("swap")} Farklı varyasyon üret</button>
      <div class="section-title">Notlar ve ilerleme kuralları</div>
      <div class="card"><ul class="cues">${(p.notes || []).map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>
      <p class="tiny muted" style="text-align:center">Genel bilgilendirme amaçlıdır. Sağlık sorunun varsa başlamadan önce bir uzmana danış.</p>
    ` : ""}
  </div>`;

  const root = main.firstElementChild;
  bindDemoClicks(root);
  const form = root.querySelector("[data-form]");
  const readForm = () => ({
    ...Object.fromEntries(["location", "goal", "days", "level"].map((k) => [k, form.elements[k].value])),
    equipment: [...form.querySelectorAll('input[name="eq"]:checked')].map((i) => i.value),
  });
  // Ev seçilince ekipman kutucukları görünür
  form.addEventListener("change", (e) => {
    if (e.target.name === "location") form.querySelector("[data-eqbox]").classList.toggle("hidden", e.target.value !== "ev");
  });
  const create = async (prefs) => {
    if (await createProgram(prefs)) { selectedDay = null; toast("Program oluşturuldu ve kas hacmi dengelendi"); ctx.refresh(); }
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); create(readForm()); });
  root.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) return ctx.go(go.dataset.go);
    const day = e.target.closest("[data-day]");
    if (day) { selectedDay = +day.dataset.day; return ctx.refresh(); }
    const ed = e.target.closest("[data-edit]");
    if (ed) {
      openEditSheet(p, selectedDay, +ed.dataset.edit, (msg) => { ctx.refresh(); toast(msg); });
      return;
    }
    const link = e.target.closest("[data-link]");
    if (link) {
      const was = link.getAttribute("aria-pressed") === "true";
      if (toggleSuperset(p.week[selectedDay], +link.dataset.link)) {
        save(); ctx.refresh();
        toast(was ? "Süper set ayrıldı" : "Süper set yapıldı · aralarında dinlenme yok");
      }
      return;
    }
    const sw = e.target.closest("[data-swap]");
    if (sw) {
      const dayIndex = selectedDay, exIndex = +sw.dataset.swap;
      openSwap(p.week[dayIndex], exIndex, (name) => {
        if (replaceExercise(p, dayIndex, exIndex, name)) { save(); ctx.refresh(); toast("Hareket değiştirildi"); }
      });
      return;
    }
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "regen") create(p.input);
    if (act === "reroll") create(p.input);
    if (act === "add") {
      const dayIndex = selectedDay;
      const env = { location: p.input?.location || "salon", equipment: p.input?.equipment || [] };
      openAddExercise(p.week[dayIndex], env, (name) => {
        if (addExercise(p, dayIndex, name)) { save(); ctx.refresh(); toast(`${name} eklendi · set/tekrarı düzenleyebilirsin`); }
      });
    }
    if (act === "start") startSession(selectedDay).then((ok) => ok && ctx.go("workout"));
  });
}
