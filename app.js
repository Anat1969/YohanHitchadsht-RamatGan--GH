import { compute, mixBreak } from './model.js';
import { PRESETS, CERTAINTY, LEVELS, GATES, LABELS, MIX_TYPES, DEFAULT_MIX, DEFAULT_PRESET, presetById, makePreset } from './data.js';
import { YA, SCENARIOS, RATE_BASES, DEFAULTS, scenFields } from './ya.js';
import { lights, VERDICT } from './lights.js';
import { docsLine, STAGE_META, VERSION } from './data.js';
import { renderAnswer } from './pages.js';
import { STAGES, LEGACY, loadKnowledge, renderStages, renderFoot, renderScreen, renderNeighbors, renderStage, renderSub, stageItems, neighborItems } from './journey.js';
import { pull, push } from './cloud.js';

const KEY = 'krinitsi-massa-1';
const TOL = 0.005; // ההשוואה לתקרה נעשית בדיוק של שתי ספרות, כמו בתצוגה
const $ = (id) => document.getElementById(id);
const clone = (o) => JSON.parse(JSON.stringify(o));
const n0 = (v) => Math.round(v).toLocaleString('he-IL');
const n2 = (v) => v.toFixed(2);
const pct = (v) => (v * 100).toFixed(1) + '%';
const mil = (v) => (v / 1e6).toFixed(1);
const USES = [
  ['dev', 'מגורים יזם', '#1b1b1b'], ['ret', 'מגורים תמורה', '#8d8d8d'],
  ['com', 'מסחר', '#6a4c93'], ['pub', 'ציבורי', '#2f6f9f'],
];
const COLOR = Object.fromEntries(USES.map((u) => [u[0], u[2]]));

// ---------- מצב ושמירה ----------
let state = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.params && s.params.buildings) return fix(s);
  } catch (e) { /* מתחילים מחדש */ }
  return fix({ params: clone(presetById(DEFAULT_PRESET).params), presetId: DEFAULT_PRESET, saved: [], gates: {}, group: 'mass', updatedAt: 0 });
}
function fix(s) {
  s.saved = s.saved || []; s.gates = s.gates || {}; s.notes = s.notes || ''; s.recommended = s.recommended || null;
  // מצב שנשמר לפני גרסה 3.2: המסה נשמרת, והכלכלה עוברת לתרחיש הריאלי ולבסיס השמאים
  [s, ...s.saved, ...(s.recommended ? [s.recommended] : [])].forEach((x) => { const p = x.params; if (!p.mix) p.mix = { ...DEFAULT_MIX };
    if (!p.scen) { p.scen = DEFAULTS.scen; p.rate = DEFAULTS.rate; p.target = YA.base.target; p.comStalls = false;
      if (p.existingUnits === 47) p.existingUnits = DEFAULTS.exist; } }); // 47 היה ברירת המחדל הישנה ולא בחירה. עד אימות משפטי ברירת המחדל היא 48
  // גרסה 8: בסיס השמאים מתומחר לפי גובה המבנה. מי שנשאר על הבסיס הקודם עובר אליו פעם אחת, ואפשר לחזור במחולל
  if ((s.ver || 0) < 8) { [s, ...s.saved].forEach((x) => { if (x.params.rate === 'cham_pure') x.params.rate = 'cham_h'; }); s.ver = 8; }
  if (!presetById(s.presetId)) s.presetId = null;
  return s;
}
function cloudStatus(st) {
  const el = $('cloud'); if (!el) return;
  el.className = 'cloud ' + st;
  el.textContent = { saved: 'נשמר בענן', saving: 'שומר', offline: 'נשמר במכשיר בלבד' }[st];
}
function save() {
  state.updatedAt = Date.now();
  localStorage.setItem(KEY, JSON.stringify(state));
  const { group, ...data } = state;
  push(data, cloudStatus);
}
function toast(t) {
  const el = $('toast'); el.textContent = t; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2200);
}

// ---------- סימון ודאות ----------
const lv = (key) => {
  const c = CERTAINTY[key]; if (!c) return '';
  return `<i class="lv ${c[0]}" title="${LEVELS[c[0]].name}: ${c[1]}"></i>`;
};

// ---------- פקדים ----------
const GROUPS = [
  ['mass', 'המסה', 'כמה מבנים, כמה קומות, וכמה שטח בקומה'],
  ['uses', 'השימושים', 'מסחר, ציבור וגודל דירה'],
  ['mix', 'התמהיל', 'חלוקת דירות היזם לגדלים'],
  ['lot', 'המגרש והתמורה', 'הבסיס שממנו נגזר הכול'],
  ['park', 'החניה', 'מקומות ומרתפים'],
  ['econ', 'הכלכלה', 'תרחיש, בסיס עלויות ומחיר'],
];
const range = (key, label, min, max, step, fmt, unit = '') => ({ key, label, min, max, step, fmt, unit });
const ROWS = {
  uses: [
    range('publicArea', 'שטח ציבורי', 0, 2000, 50, n0, 'מ"ר'),
    range('avgDev', 'דירת יזם ממוצעת', 60, 130, 1, n0, 'מ"ר'),
  ],
  lot: [
    range('existingArea', 'שטח דירות קיים', 3500, 4500, 1, n0, 'מ"ר'),
    range('addPerUnit', 'תוספת לדירת תמורה', 0, 25, 1, n0, 'מ"ר'),
    range('grossFactor', 'מקדם ברוטו', 1.1, 1.4, 0.01, n2),
    range('farCap', 'תקרת רח"ק לבדיקה', 3, 9, 0.01, n2),
  ],
  park: [
    range('stallsPerUnit', 'חניות ליחידה', 0.5, 1.5, 0.01, n2),
    range('basementCoverage', 'תכסית מרתף', 0.4, 0.9, 0.01, (v) => Math.round(v * 100) + '%'),
  ],
  econ: [
    range('price', 'מחיר למ"ר, כולל מע"מ', 34000, 48000, 500, n0, 'ש"ח'),
  ],
};
const CERT_ALIAS = { levyRate: 'levy' };

function rowHtml(r, value, attrs) {
  return `<label class="row"><span class="lab">${lv(CERT_ALIAS[r.key] || r.key)}${r.label}</span>
    <output>${r.fmt(value)}${r.unit ? ' <small>' + r.unit + '</small>' : ''}</output>
    <input type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${value}" ${attrs}></label>`;
}

function renderControls() {
  const p = state.params;
  const body = {
    mass: p.buildings.map((b, i) => `<div class="bld"><b>מבנה ${i + 1}</b>
      ${rowHtml(range('floors', 'קומות', 0, 36, 1, n0), b.floors, `data-b="${i}" data-f="floors"`)}
      ${rowHtml(range('plate', 'שטח קומה ברוטו', 300, 1200, 1, n0, 'מ"ר'), Math.round(b.plate), `data-b="${i}" data-f="plate"`)}
    </div>`).join(''),
    uses: `<div class="row chipsrow"><span class="lab">${lv('commerce')}מסחר, מ"ר</span>
        <div class="chips">${[0, 650, 750, 900, 1500, 2000].map((v) =>
          `<button data-set="commerce" data-v="${v}" class="${p.commerce === v ? 'on' : ''}">${n0(v)}</button>`).join('')}</div></div>
      <div class="row chipsrow"><span class="lab">המסחר ביחס למגורים</span>
        <div class="chips two">${[['replace', 'מחליף מגורים'], ['add', 'נוסף למעטפת']].map(([v, t]) =>
          `<button data-set="commerceMode" data-v="${v}" class="${p.commerceMode === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>`
      + ROWS.uses.map((r) => rowHtml(r, p[r.key], `data-k="${r.key}"`)).join(''),
    mix: MIX_TYPES.filter(([k]) => k !== 'r4').map(([k, name]) =>
        rowHtml(range(k, name, 0, 0.6, 0.01, (v) => Math.round(v * 100) + '%'), p.mix[k], `data-m="${k}"`)).join('')
      + `<p class="hint">4 חדרים משלימים ל־100%: <b id="r4v">${Math.round(p.mix.r4 * 100)}%</b>. הגדלים נגזרים מדירת היזם הממוצעת.</p>`,
    lot: `<div class="row chipsrow"><span class="lab">${lv('lotNet')}שטח מגרש לחישוב, מ"ר</span>
        <div class="chips">${[[3009, 'מערכת עירונית'], [3058, 'נטו משוער'], [3314, 'רשום']].map(([v, t]) =>
          `<button data-set="lotNet" data-v="${v}" class="${p.lotNet === v ? 'on' : ''}" title="${t}">${n0(v)}<small>${t}</small></button>`).join('')}</div></div>`
      + `<div class="row chipsrow"><span class="lab">קרקע לציבור, מהשטח הרשום</span>
        <div class="chips">${[[2817, '15%'], [2651, '20%'], [2386, '28%']].map(([v, t]) =>
          `<button data-set="lotNet" data-v="${v}" class="${p.lotNet === v ? 'on' : ''}" title="נשארים ${n0(v)} מ&quot;ר לבנייה">${t}<small>${n0(v)} מ"ר</small></button>`).join('')}</div></div>
        <p class="hint">היום מוקצית רצועת הדרך בלבד, 7.7%. השכנים הקצו 15.5% עד 59.4%. ההשלכות: מסך 5.6.</p>`
      + `<div class="row chipsrow"><span class="lab">${lv('existingUnits')}דירות קיימות</span>
        <div class="chips two">${[[47, 'אם השטר בקריניצי 47 יאומת'], [48, 'ברירת המחדל, עד אימות']].map(([v, t]) =>
          `<button data-set="existingUnits" data-v="${v}" class="${p.existingUnits === v ? 'on' : ''}" title="${t}">${v}<small>${t}</small></button>`).join('')}</div></div>`
      + ROWS.lot.map((r) => rowHtml(r, p[r.key], `data-k="${r.key}"`)).join(''),
    park: `<div class="row chipsrow"><span class="lab">${lv('m2PerStall')}מרתף למקום חניה, מ"ר</span>
        <div class="chips">${[[36, 'אופטימי'], [40, 'התייעלות, לא אומת'], [45, 'שמרני'], [55, 'שומה שכנה']].map(([v, t]) =>
          `<button data-set="m2PerStall" data-v="${v}" class="${p.m2PerStall === v ? 'on' : ''}" title="${t}">${v}<small>${t}</small></button>`).join('')}</div></div>`
      + ROWS.park.map((r) => rowHtml(r, p[r.key], `data-k="${r.key}"`)).join(''),
    econ: `<div class="row chipsrow"><span class="lab">תרחיש</span>
        <div class="chips">${SCENARIOS.map(([k, n, d]) => `<button data-set="scen" data-v="${k}" class="${p.scen === k ? 'on' : ''}" title="${d}">${n}</button>`).join('')}</div></div>
      <div class="row chipsrow"><span class="lab">${lv('rate')}בסיס העלויות</span>
        <div class="chips two">${RATE_BASES.map(([k, n, d]) => `<button data-set="rate" data-v="${k}" class="${p.rate === k ? 'on' : ''}" title="${d}">${n}</button>`).join('')}</div></div>`
      + ROWS.econ.map((r) => rowHtml(r, p[r.key], `data-k="${r.key}"`)).join('')
      + `<p class="hint">${YA.scenarios[p.scen].desc}. ${YA.scopeNote}</p>`,
  };
  $('controls').innerHTML = GROUPS.map(([id, name, hint]) =>
    `<details name="g" data-g="${id}" ${state.group === id ? 'open' : ''}>
      <summary><b>${name}</b><span>${hint}</span></summary><div class="gbody">${body[id]}</div></details>`).join('');
}

$('controls').addEventListener('input', (e) => {
  const t = e.target; if (t.type !== 'range') return;
  const v = Number(t.value);
  if (t.dataset.m) {
    const m = state.params.mix; m[t.dataset.m] = v;
    m.r4 = Math.max(0, 1 - m.r3 - m.r5 - m.ph);
    t.previousElementSibling.textContent = Math.round(v * 100) + '%';
    $('r4v').textContent = Math.round(m.r4 * 100) + '%';
    state.presetId = null; renderOut(); save(); return;
  }
  if (t.dataset.b) state.params.buildings[t.dataset.b][t.dataset.f] = v;
  else state.params[t.dataset.k] = v;
  state.presetId = null;
  const r = [...ROWS.uses, ...ROWS.lot, ...ROWS.park, ...ROWS.econ].find((x) => x.key === t.dataset.k);
  t.previousElementSibling.innerHTML = (r ? r.fmt(v) : n0(v)) + (r && r.unit ? ` <small>${r.unit}</small>` : t.dataset.f === 'plate' ? ' <small>מ"ר</small>' : '');
  renderOut(); save();
});
$('controls').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-set]'); if (!b) return;
  const k = b.dataset.set, v = /^(commerceMode|scen|rate)$/.test(k) ? b.dataset.v : Number(b.dataset.v), p = state.params;
  // תרחיש, בסיס עלויות ומספר הדירות הקיימות: בנקודת ייחוס המסה נבנית מחדש סביב אותן יחידות. במסה חופשית היא נשארת.
  if (/^(scen|rate|existingUnits)$/.test(k) && state.presetId) { const q = { scen: p.scen, rate: p.rate, existingUnits: p.existingUnits, [k]: v };
    state.params = { ...makePreset(state.presetId, q.scen, q.existingUnits, q.rate), mix: p.mix, lotNet: p.lotNet, farCap: p.farCap }; }
  else { if (k === 'scen') Object.assign(p, scenFields(v), { stallsPerUnit: scenFields(v).comStalls ? scenFields(v).stallsPerUnit : p.stallsPerUnit }); else p[k] = v; state.presetId = null; }
  renderControls(); renderOut(); save();
});
$('controls').addEventListener('toggle', (e) => {
  // פתיחת קבוצה היא העדפת תצוגה של המכשיר: נשמרת מקומית, בלי לגעת בענן ובלי לשנות את חותמת הזמן
  if (e.target.open) { state.group = e.target.dataset.g; localStorage.setItem(KEY, JSON.stringify(state)); }
}, true);

// ---------- חלוקת קומות לשימושים ----------
function shares(p, r) {
  const inMass = p.commerceMode === 'add' ? 0 : p.commerce;
  const dev = Math.max(0, r.residNet - r.returnArea);
  const ret = Math.min(r.returnArea, Math.max(0, r.residNet));
  const list = [['com', inMass], ['pub', p.publicArea], ['ret', ret], ['dev', dev]];
  const tot = list.reduce((s, x) => s + x[1], 0) || 1;
  let acc = 0;
  return list.map(([k, a]) => { acc += a / tot; return [k, acc]; });
}
const useAt = (sh, t) => (sh.find((s) => t < s[1]) || sh[sh.length - 1])[0];

// ---------- חזית ----------
const FRONT = 92, DEPTH = 34, BDEPTH = 22;
const PLOTS = [['43', 1154, '4 קומות', 4], ['45', 919, '7 עד 8 קומות', 7.5], ['47', 985, 'גובה לא ידוע', 0]];

function layout(p) {
  const act = p.buildings.map((b, i) => ({ ...b, i })).filter((b) => b.floors > 0);
  const widths = act.map((b) => b.plate / BDEPTH);
  const total = widths.reduce((a, b) => a + b, 0);
  const gap = (FRONT - total) / (act.length + 1);
  let x = FRONT - gap; // מתחילים מימין, מצפון
  return { over: total > FRONT, items: act.map((b, k) => {
    const w = widths[k]; const x0 = x - w; x = x0 - gap;
    return { ...b, w, x: x0 };
  }) };
}

function drawElev(p, r) {
  const S = 10, mx = 110, top = 60;
  const FR = Math.max(24, Math.ceil((r.maxFloors + 2) / 6) * 6);
  const hAbove = p.groundHeight + (FR - 1) * p.floorHeight;
  const below = 6 * 3 + 16;
  const W = FRONT * S + mx + 30, H = top + (hAbove + below) * S;
  const gy = top + hAbove * S, X = (m) => mx + m * S;
  const sh = shares(p, r), L = layout(p);
  let s = '';
  // ציר גובה
  for (let f = 0; f <= FR; f += 6) {
    const m = f === 0 ? 0 : p.groundHeight + (f - 1) * p.floorHeight, y = gy - m * S;
    s += `<line x1="${mx}" x2="${W - 30}" y1="${y}" y2="${y}" class="gridl"/>
      <text x="${mx - 8}" y="${y + 12}" class="ax">${f ? f + ' ק׳' : 'רחוב'}</text>
      ${f ? `<text x="${mx - 8}" y="${y + 44}" class="ax2">${Math.round(m)} מ׳</text>` : ''}`;
  }
  // הקיים, כרוח רפאים
  let px = FRONT; const tot = PLOTS.reduce((a, b) => a + b[1], 0);
  [...PLOTS].reverse().forEach(([name, area, txt, fl]) => {
    const w = (FRONT * area) / tot, x0 = px - w; px = x0;
    if (fl) s += `<rect x="${X(x0 + 3)}" y="${gy - fl * 3 * S}" width="${(w - 6) * S}" height="${fl * 3 * S}" class="ghost"/>`;
    s += `<line x1="${X(x0)}" x2="${X(x0)}" y1="${gy}" y2="${gy + below * S - 100}" class="plotl"/>
      <text x="${X(x0 + w / 2)}" y="${H - 52}" class="plot">קריניצי ${name}</text>
      <text x="${X(x0 + w / 2)}" y="${H - 12}" class="plot2">קיים: ${txt}</text>`;
  });
  // מרתפים
  const bf = Math.ceil(r.basementFloors - 1e-9);
  for (let i = 0; i < Math.min(bf, 6); i++) {
    s += `<rect x="${X(2)}" y="${gy + i * 30 + 2}" width="${(FRONT - 4) * S}" height="26" class="base"/>`;
  }
  if (bf > 0) s += `<text x="${X(FRONT / 2)}" y="${gy + Math.min(bf, 6) * 30 + 34}" class="note">${bf} מרתפים, כ־${bf * 3} מ׳ עומק. רדיוס מגן המים לא נבדק</text>`;
  // מסחר נוסף: פודיום
  if (p.commerceMode === 'add' && p.commerce > 0 && L.items.length) {
    s += `<rect x="${X(4)}" y="${gy - p.groundHeight * S}" width="${(FRONT - 8) * S}" height="${p.groundHeight * S}" fill="${COLOR.com}" opacity=".55"/>`;
  }
  // המבנים
  L.items.forEach((b) => {
    for (let f = 0; f < b.floors; f++) {
      const h = f === 0 ? p.groundHeight : p.floorHeight;
      const y0 = f === 0 ? 0 : p.groundHeight + (f - 1) * p.floorHeight;
      const use = useAt(sh, (f + 0.5) / b.floors);
      s += `<rect x="${X(b.x)}" y="${gy - (y0 + h) * S + 2}" width="${b.w * S}" height="${h * S - 3}" fill="${COLOR[use]}"/>`;
    }
    const hgt = p.groundHeight + (b.floors - 1) * p.floorHeight;
    s += `<text x="${X(b.x + b.w / 2)}" y="${gy - hgt * S - 14}" class="cap">${b.floors} קומות</text>`;
    if (L.over) s += `<rect x="${X(b.x)}" y="${gy - hgt * S}" width="${b.w * S}" height="${hgt * S}" class="overl"/>`;
  });
  s += `<line x1="${mx - 10}" x2="${W - 20}" y1="${gy}" y2="${gy}" class="ground"/>`;
  s += `<text x="${W - 34}" y="${top - 12}" class="ax" text-anchor="start">צפון</text><text x="${mx + 4}" y="${top - 12}" class="ax" text-anchor="end">דרום</text>`;
  const svg = $('elev'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = s;
}

function drawPlan(p, r) {
  const S = 10, m = 24, W = FRONT * S + m * 2, H = DEPTH * S + m * 2 + 44;
  const L = layout(p);
  let s = `<rect x="${m}" y="${m}" width="${FRONT * S}" height="${DEPTH * S}" class="lot"/>`;
  if (p.commerceMode === 'add' && p.commerce > 0) {
    const w = Math.min(FRONT - 4, (p.commerce * p.grossFactor) / 16);
    s += `<rect x="${m + (FRONT - w) / 2 * S}" y="${m + (DEPTH - 16) * S}" width="${w * S}" height="${16 * S}" fill="${COLOR.com}" opacity=".45"/>`;
  }
  L.items.forEach((b) => {
    s += `<rect x="${m + b.x * S}" y="${m + ((DEPTH - BDEPTH) / 2) * S}" width="${b.w * S}" height="${BDEPTH * S}" class="foot ${L.over ? 'bad' : ''}"/>
      <text x="${m + (b.x + b.w / 2) * S}" y="${m + (DEPTH / 2) * S + 12}" class="pf">${n0(b.plate)}</text>`;
  });
  s += `<text x="${W / 2}" y="${H - 8}" class="street">רחוב קריניצי</text>`;
  const svg = $('plan'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = s;
  $('planNote').textContent = L.over ? 'המסה רחבה מהחזית' : `תכסית ${Math.round(r.coverage * 100)}%, חזית כ־${FRONT} מ׳`;
  $('planNote').className = L.over ? 'bad' : '';
}

// ---------- טבלת שטחים ----------
function areaRows(p, r) {
  return [
    ['ret', 'מגורים תמורה', r.returnArea], ['dev', 'מגורים יזם', r.saleArea],
    ['com', p.commerceMode === 'add' ? 'מסחר, נוסף' : 'מסחר', p.commerce], ['pub', 'ציבורי', p.publicArea],
    ...(r.spare > 0.5 ? [['', 'יתרה שלא נוצלה', r.spare]] : []),
    ['', 'שטחי שירות', r.service], ['sum', 'ברוטו עילי', r.gross],
    ['', 'מרפסות', r.balconies], ['', 'מרתפים', r.basement],
  ];
}
function renderAreas(p, r) {
  $('areas').innerHTML = `<caption>טבלת שטחים, מ"ר</caption>` + areaRows(p, r).map(([k, name, v]) =>
    `<tr class="${k === 'sum' ? 'sum' : ''}"><th>${COLOR[k] ? `<i class="sw" style="background:${COLOR[k]}"></i>` : '<i class="sw none"></i>'}${name}</th>
     <td>${n0(v)}</td><td class="sh">${k !== 'sum' && r.gross ? Math.round((v / r.gross) * 100) + '%' : ''}</td></tr>`).join('');
  const mb = mixBreak(p, r.devUnits, MIX_TYPES), mxs = Math.max(...mb.map((x) => x.share), 0.01);
  $('mix').innerHTML = `<caption>תמהיל דירות היזם ${lv('avgDev')}</caption>` + mb.map((x) =>
    `<tr><th>${x.name}</th><td>${x.count}</td><td class="barcell"><i style="width:${Math.round((x.share / mxs) * 100)}%"></i></td><td class="sh">${n0(x.size)} מ"ר</td></tr>`).join('');
}

// ---------- תוצאות ----------
function certaintyCount() {
  const c = { fact: 0, estimate: 0, assumption: 0, open: 0 };
  Object.values(CERTAINTY).forEach(([l]) => c[l]++);
  return c;
}
function gauge(label, v, cap, max = 10) {
  const over = v > cap + TOL;
  return `<div class="gauge ${over ? 'bad' : 'ok'}"><div class="gl"><span>${label}</span><b>${n2(v)}</b></div>
    <div class="track"><i style="width:${Math.min(100, (v / max) * 100)}%"></i><em style="inset-inline-start:${(cap / max) * 100}%"></em></div>
    <small>${over ? 'חורג מהתקרה ב־' + n2(v - cap) : 'בתוך התקרה'}</small></div>`;
}
function renderResults(p, r) {
  const c = certaintyCount(), mg = r.margin, half = Math.min(50, (Math.abs(mg) / 0.2) * 50);
  $('results').innerHTML = `
    <div class="kpi"><b>${n0(r.totalUnits)}</b><span>יחידות דיור<small>${p.existingUnits} תמורה ועוד ${n0(r.devUnits)} ליזם, מכפיל ${n2(r.multiplier)}</small></span></div>
    <h3>אותה מסה, שתי הגדרות ${lv('farCap')}</h3>
    ${gauge('לפי שטח סחיר', r.ratioSell, p.farCap)}
    ${gauge('לפי ברוטו עילי', r.ratioGross, p.farCap)}
    <p class="mark">אם תקרה של ${n2(p.farCap)} חלה על הברוטו, נכנסות <b>${n0(r.capUnits)}</b> יחידות.</p>
    <dl class="facts">
      <div><dt>גובה</dt><dd>${r.maxFloors} ק׳<small>כ־${Math.round(r.height)} מ׳</small></dd></div>
      <div><dt>תכסית</dt><dd>${Math.round(r.coverage * 100)}%</dd></div>
      <div><dt>צפיפות</dt><dd>${r.density.toFixed(1)}<small>יח"ד לדונם</small></dd></div>
      <div><dt>חניות</dt><dd>${n0(r.stalls)}</dd></div>
      <div><dt>מרתפים</dt><dd>${r.basementFloors.toFixed(1)}<small>קומות</small></dd></div>
      <div><dt>הון עצמי</dt><dd>${mil(r.equity)}<small>מ׳ ש"ח</small></dd></div>
    </dl>
    <h3>יתרה מותנית, תרחיש ${YA.scenarios[p.scen].name.toLowerCase()} ${lv('price')}</h3>
    <div class="profit ${mg < 0 ? 'bad' : mg >= p.target ? 'ok' : 'mid'}">
      <b>${pct(mg)}</b><span>יתרה על העלות, לפני מס<small>${mil(r.profit)} מ׳ ש"ח, מול סף ${Math.round(p.target * 100)}%</small></span>
      <div class="div"><i style="${mg < 0 ? 'inset-inline-end:50%' : 'inset-inline-start:50%'};width:${half}%"></i><em style="inset-inline-start:${50 + (p.target / 0.2) * 50}%"></em><u></u></div>
    </div>
    <p class="rc">הכנסות ${mil(r.revenue)} מ׳ ש"ח, עלות ${mil(r.cost)} מ׳ ש"ח, לפי ${YA.rates[p.rate].name}. תשואה על ההון ${r.irr == null || r.irr < 0 ? 'שלילית' : pct(r.irr)}.</p>
    <p class="rc">מחיר המכירה שמביא לסף: <b>${n0(Math.round(r.priceTh / 10) * 10)}</b> ש"ח למ"ר, מול ${n0(p.price)} בתרחיש. מרתף: <b>${r.basementFloors.toFixed(1)}</b> קומות${r.basementFloors > 4.005 ? ', מעל ארבע' : ''}.</p>
    <p class="rc">על אותו בסיס של השכנים, ברוטו לשטח הרשום: רח"ק <b>${n2(r.farLandGross)}</b> ו־<b>${r.densityLandGross.toFixed(1)}</b> יח"ד לדונם. השכנים: 7.40 עד 7.89, ו־50.2 עד 58.4.</p>
    <p class="cert">המספרים האלה נשענים על <b>${c.fact} עובדות</b>, ${c.estimate} הערכות, ${c.assumption} הנחות ו־${c.open} שאלות פתוחות. <a href="#/gates">מה סוגר אותן</a></p>`;
}

function renderInsight(p, r) {
  const u = `<b>${n0(r.totalUnits)} יחידות</b>`;
  const gOver = r.ratioGross > p.farCap + TOL, sOver = r.ratioSell > p.farCap + TOL;
  let t, cls;
  if (r.deficit > 0) { t = `המסה קטנה משטח התמורה: חסרים <b>${n0(r.deficit)} מ"ר</b>`; cls = 'bad'; }
  else if (!gOver) { t = `${u} עומדות בתקרה, בשתי ההגדרות`; cls = 'ok'; }
  else if (!sOver) { t = `${u}: עומדות לפי סחיר, חורגות לפי ברוטו`; cls = 'bad'; }
  else { t = `${u} חורגות מהתקרה בשתי ההגדרות`; cls = 'bad'; }
  const L = state.presetId ? lights(state.presetId, { rate: p.rate, exist: p.existingUnits === 47 ? 47 : 48 }) : null;
  if (L) { t = `<i class="lt ${L.overall}"></i>${u}: ${L.line}`; cls = ''; }
  const assume = L ? ' <b>הרמזור:</b> תרחיש ריאלי ואומדן השמאים, סף 16% ורצועה צהובה של 2 נקודות. ההנחות והנימוקים במסך 5.5.' : '';
  $('insight').innerHTML = t; $('insight').className = cls;
  $('insightSub').innerHTML = `יחס סחיר <b>${n2(r.ratioSell)}</b> ויחס ברוטו <b>${n2(r.ratioGross)}</b>, מול תקרה של ${n2(p.farCap)} שהגדרתה עדיין פתוחה. יתרה מותנית <b>${pct(r.margin)}</b> בתרחיש ה${YA.scenarios[p.scen].name.toLowerCase()}, מול סף ${Math.round(p.target * 100)}%.` + assume + ` <b>נשען על</b> ${STAGE_META[4].docs.length} מסמכים, עדכון אחרון ${STAGE_META[4].upd}. הפירוט במסך 1.4.`;
}

// ---------- רצועת השוואה ----------
function mini(p) {
  const L = layout(p); let s = '';
  L.items.forEach((b) => { s += `<rect x="${b.x}" y="${40 - b.floors}" width="${b.w}" height="${b.floors}"/>`; });
  return `<svg viewBox="0 0 92 41" preserveAspectRatio="xMidYMax meet"><g>${s}</g><line x1="0" x2="92" y1="40.5" y2="40.5"/></svg>`;
}
function renderStrip() {
  const cur = JSON.stringify(state.params);
  const cards = [...PRESETS.map((x) => ({ ...x, ref: true })), ...state.saved];
  $('strip').classList.toggle('dense', cards.length > 4); $('strip').classList.toggle('dense7', cards.length > 6);
  $('strip').innerHTML = cards.map((c, i) => {
    const r = compute(c.params), on = JSON.stringify(c.params) === cur, L = c.ref ? lights(c.id, { rate: state.params.rate, exist: state.params.existingUnits === 47 ? 47 : 48 }) : null;
    return `<button class="card ${on ? 'on' : ''} ${L ? 'lt-' + L.overall : ''}" data-i="${i}" title="${L ? L.line : ''}">
      ${mini(c.params)}
      <span class="cn"><b>${L ? `<i class="lt ${L.overall}"></i>` : ''}${c.ref ? 'ייחוס ' + c.name : 'חלופה ' + (i - PRESETS.length + 1)}</b><small>${c.ref ? c.shape : c.name}</small></span>
      <span class="cu"><b>${n0(r.totalUnits)}</b><small>יח"ד</small></span>
      <span class="cr" title="יחס סחיר ויחס ברוטו עילי למגרש"><i class="${r.ratioSell > c.params.farCap + TOL ? 'bad' : 'ok'}">${n2(r.ratioSell)}</i><i class="${r.ratioGross > c.params.farCap + TOL ? 'bad' : 'ok'}">${n2(r.ratioGross)}</i></span>
      <span class="cp ${r.margin < 0 ? 'bad' : ''}"><b>${pct(r.margin)}</b><small>יתרה</small></span>
      ${c.ref ? '' : `<em data-del="${i - PRESETS.length}" title="מחיקה">הסרה</em>`}</button>`;
  }).join('') + `<button class="card add" data-save="1"><b>שמירה כחלופה שלי</b><small>עד שלוש, לצד נקודות הייחוס</small></button>`;
}
$('strip').addEventListener('click', (e) => {
  const del = e.target.closest('[data-del]');
  if (del) { state.saved.splice(Number(del.dataset.del), 1); save(); renderStrip(); return; }
  if (e.target.closest('[data-save]')) return saveCurrent();
  const b = e.target.closest('.card'); if (!b) return;
  const i = Number(b.dataset.i), c = i < PRESETS.length ? PRESETS[i] : state.saved[i - PRESETS.length];
  state.params = clone(c.params); state.presetId = c.id || null;
  save(); renderControls(); renderOut();
});
function saveCurrent() {
  if (state.saved.length >= 3) return toast('אפשר לשמור עד 3 חלופות. הסירי אחת כדי לשמור חדשה.');
  const r = compute(state.params);
  state.saved.push({ name: `${n0(r.totalUnits)} יח"ד, ${state.params.buildings.filter((b) => b.floors > 0).map((b) => b.floors).join(' ועוד ')} קומות`, params: clone(state.params) });
  save(); renderStrip(); toast(`נשמרה כחלופה ${state.saved.length}. היא מופיעה בשלב החלופות.`);
}

function recommend() {
  const r = compute(state.params);
  state.recommended = { name: `${n0(r.totalUnits)} יח"ד, ${state.params.buildings.filter((b) => b.floors > 0).map((b) => b.floors).join(' ועוד ')} קומות`, params: clone(state.params) };
  save(); toast('סומנה כחלופה המומלצת. היא מופיעה במסך ההמלצה ובתיק התשובה.');
}

function renderOut() {
  const p = state.params, r = compute(p);
  renderInsight(p, r); drawElev(p, r); drawPlan(p, r); renderAreas(p, r); renderResults(p, r); renderStrip();
}

// ---------- דף שערים ----------
function renderGates() {
  const done = GATES.filter((_, i) => state.gates[i]).length;
  $('gates').innerHTML = `
    <div class="headline"><h1><b>${done} מתוך ${GATES.length}</b> שערים נסגרו. עד אז כל תוצאה היא תרחיש</h1>
      <p>כל שער הופך הנחות לעובדות. הסימנים בכל שורה הם אותם סימנים שליד הפקדים במחולל.</p></div>
    <table class="gt"><thead><tr><th>עדיפות</th><th>אחריות</th><th>מה נסגר</th><th>מה נדרש</th><th>אילו נתונים במחולל זה מאמת</th><th></th></tr></thead>
    <tbody>${GATES.map(([pr, who, out, need, keys], i) => `<tr class="${state.gates[i] ? 'closed' : ''}">
      <td><b class="pr ${pr}">${pr.slice(1) === '0' ? 'מיידי' : pr.slice(1) === '1' ? 'שני' : 'שלישי'}</b></td><td>${who}</td><td><b>${out}</b></td><td>${need}</td>
      <td>${keys.map((k) => `<span class="tag">${lv(k)}${LABELS[k]}</span>`).join('') || 'אין'}</td>
      <td><button data-gate="${i}" class="${state.gates[i] ? 'on' : ''}">${state.gates[i] ? 'נסגר' : 'פתוח'}</button></td></tr>`).join('')}</tbody></table>
    <p class="small">סדר ההחלטה: קניין וספירה, מסלול ותכנון, ואחריהם שומה ותזרים. תיאום מול רמת גן נעשה בערוצים רשמיים על ידי הגורמים המוסמכים.</p>`;
}
$('gates').addEventListener('click', (e) => {
  const b = e.target.closest('[data-gate]'); if (!b) return;
  state.gates[b.dataset.gate] = !state.gates[b.dataset.gate]; save(); renderGates();
});

// ---------- ניווט: שמונה שלבים, מסך אחד לכל שאלה ----------
const legendHtml = () => Object.entries(LEVELS).map(([k, v]) => `<span><i class="lv ${k}"></i>${v.name}</span>`).join('');
const ctx = { get state() { return state; }, mini, layout, dims: { FRONT, DEPTH, BDEPTH } };
let pos = [1, 1];
function parse() {
  const h = location.hash.replace(/^#\/?/, ''), m = h.match(/^(\d)\/(\d)$/);
  if (m && STAGES[m[1] - 1] && STAGES[m[1] - 1].screens[m[2] - 1]) return [Number(m[1]), Number(m[2])];
  return LEGACY[h] || [1, 1];
}
// דף הפרויקטים הסמוכים נפתח מהסרגל העליון, ואינו חלק מרצף המסלול
// התלת־ממד שליד הנתונים: מפה אחת שעוברת ממסך למסך
let miniAlt = 'now';
const altList = () => [{ id: 'now', name: 'המחולל כרגע', params: state.params }, ...state.saved.map((x, i) => ({ id: 's' + i, name: `חלופה ${i + 1}`, params: x.params })), ...PRESETS.map((p, i) => ({ id: 'p' + i, name: 'ייחוס ' + p.name, params: p.params }))];
function mini3d(el, opt) {
  const h = el.querySelector('.mini3d, .coverart'); if (!h || !opt) return;
  const box = el.querySelector('.minialts'); let o = opt;
  if (opt.alts) { // במסכי המצב המוצע בוחרים איזו חלופה המודל מציג
    const L = altList(), cur = L.find((x) => x.id === miniAlt) || L[0]; o = { ...opt, params: cur.params, label: cur.name };
    if (box) { box.innerHTML = '<span>המודל מציג</span>' + L.map((x) => `<button data-alt="${x.id}" class="${x.id === cur.id ? 'on' : ''}">${x.name}</button>`).join('');
      box.onclick = (e) => { const t = e.target.closest('[data-alt]'); if (t) { miniAlt = t.dataset.alt; mini3d(el, opt); } }; }
  } else if (box) box.innerHTML = `<span>המודל מציג: ${opt.label || (opt.focus === 'site' ? 'המצב הקיים' : opt.focus === 'all' ? 'המתחם ושלושת השכנים' : 'הפרויקט הסמוך והמתחם')}</span>`;
  import('./map3d.js').then((m) => m.mountMini(h, ctx, o));
}
function routeStage(s) {
  document.querySelectorAll('.page').forEach((el) => (el.hidden = el.id !== 'screen'));
  document.body.dataset.page = 'screen'; document.body.dataset.stage = s; pos = [s, 1];
  renderStages($('tabs'), s); renderStage($('screen'), s, ctx);
  $('jfoot').innerHTML = `<span class="pv"></span><span class="lg">${legendHtml()}</span><a class="nx" href="#/${s}/1">למסך הראשון</a>`; subnav(stageItems(s, 0));
  document.title = `שלב ${s} ${STAGES[s - 1].name} · קריניצי 43–47`; $('screen').scrollTop = 0;
}
// שורת המסכים ושלושת כפתורי הרמה. הכפתורים מגלגלים בתוך הדף, ומסמנים איפה נמצאים בזמן הגלילה
const shown = () => document.querySelector('.page:not([hidden])');
function subnav(items) {
  const lv = [...shown().querySelectorAll('.lvs')].map((x) => Number(x.dataset.lv));
  renderSub($('subnav'), items, lv); $('subnav').hidden = !items.length;
  const st = $('tabs').querySelector('a.on'); if (st) st.scrollIntoView({ block: 'nearest', inline: 'center' }); // גם השלב הנוכחי תמיד נראה, גם במסך צר
  const on = $('subnav').querySelector('.subi a.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
$('subnav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lv]'); if (!b) return;
  const pg = shown(), t = pg.querySelector(`.lvs[data-lv="${b.dataset.lv}"]`);
  pg.scrollTo({ top: b.dataset.lv === '1' ? 0 : pg.scrollTop + t.getBoundingClientRect().top - pg.getBoundingClientRect().top - 12, behavior: 'smooth' });
});
function spy() {
  const pg = shown(), top = pg.getBoundingClientRect().top + pg.clientHeight * 0.35; let cur = '1';
  pg.querySelectorAll('.lvs').forEach((x) => { if (x.getBoundingClientRect().top <= top) cur = x.dataset.lv; });
  if (pg.scrollTop + pg.clientHeight >= pg.scrollHeight - 4) cur = [...pg.querySelectorAll('.lvs')].pop()?.dataset.lv || cur;
  $('subnav').querySelectorAll('[data-lv]').forEach((b) => b.classList.toggle('on', b.dataset.lv === cur));
}
['screen', 'nbpage'].forEach((id) => $(id).addEventListener('scroll', spy, { passive: true }));
function routeNeighbors(tab) {
  document.querySelectorAll('.page').forEach((el) => (el.hidden = el.id !== 'nbpage'));
  document.body.dataset.page = 'nbpage'; document.body.dataset.stage = '';
  renderStages($('tabs'), 0); $('nbbtn').classList.add('on');
  $('jfoot').innerHTML = `<a class="pv" href="#/${pos[0]}/${pos[1]}">חזרה למסלול</a><span class="lg">${legendHtml()}</span><a class="nx" href="#/6/4">להמלצה</a>`;
  mini3d($('nbpage'), renderNeighbors($('nbpage'), tab)); subnav(neighborItems(tab));
  document.title = 'פרויקטים סמוכים · קריניצי 43–47'; $('nbpage').scrollTop = 0;
}
function route() {
  const nb = location.hash.match(/^#\/nb(?:\/(\d))?$/);
  if (nb) return routeNeighbors(Number(nb[1] || 0));
  $('nbbtn').classList.remove('on');
  const so = location.hash.match(/^#\/(\d)$/);
  if (so && STAGES[so[1] - 1]) return routeStage(Number(so[1]));
  pos = parse(); const [s, k] = pos, x = STAGES[s - 1].screens[k - 1], id = x.host || 'screen';
  document.querySelectorAll('.page').forEach((el) => (el.hidden = el.id !== id));
  document.body.dataset.page = id; document.body.dataset.stage = s;
  renderStages($('tabs'), s); renderFoot($('jfoot'), s, k, legendHtml());
  if (id === 'gates') renderGates();
  if (id === 'gen') renderOut();
  if (id === 'answer') renderAnswer($('answer'), state);
  if (id === 'screen') mini3d($('screen'), renderScreen($('screen'), s, k, ctx));
  if (id === 'cover') mini3d($('cover'), { focus: 'all' });
  if (id === 'map3d') import('./map3d.js').then((m) => m.renderMap($('map3d'), ctx));
  subnav(stageItems(s, k));
  document.title = `${s}.${k} ${x.name} · קריניצי 43–47`;
  scrollTo(0, 0); $('screen').scrollTop = 0;
}
$('ver').innerHTML = `<b>גרסה ${VERSION.n}</b><span>${VERSION.name} · ${VERSION.date}</span>`;
loadKnowledge().then(() => { if (['screen', 'nbpage'].includes(document.body.dataset.page)) route(); }).catch(() => { $('screen').innerHTML = '<p class="bad">מודל הידע לא נטען. המחולל ותיק התשובה פועלים כרגיל.</p>'; });
$('screen').addEventListener('click', (e) => {
  const st = e.target.closest('[data-start]'), op = e.target.closest('[data-open]');
  if (st) { state.params = clone(PRESETS[st.dataset.start].params); state.presetId = PRESETS[st.dataset.start].id || null; save(); renderControls(); location.hash = '#/5/4'; }
  if (op) { state.params = clone(state.saved[op.dataset.open].params); state.presetId = null; save(); renderControls(); location.hash = '#/5/4'; }
  if (e.target.closest('[data-rec]')) { recommend(); route(); }
});
$('screen').addEventListener('input', (e) => { if (e.target.dataset.notes) { state.notes = e.target.value; save(); } });
addEventListener('keydown', (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
  const a = document.querySelector(e.key === 'ArrowLeft' ? '#jfoot a.nx' : e.key === 'ArrowRight' ? '#jfoot a.pv' : null);
  if (a) location.hash = a.hash;
});
$('answer').addEventListener('input', (e) => { if (e.target.id === 'notes') { state.notes = e.target.value; save(); } });
$('answer').addEventListener('click', (e) => { if (e.target.id === 'printAnswer') { renderAnswer($('answer'), state); print(); } });
addEventListener('hashchange', route);

// ---------- תפריט הלוגו ----------
customElements.define('ai-menu', class extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `<button class="logo" aria-label="תפריט פעולות" aria-expanded="false">ק</button>
      <div class="menu" hidden>
        <button data-a="save">שמירת החלופה הנוכחית</button>
        <button data-a="rec">סימון כחלופה המומלצת</button>
        <button data-a="csv">הורדת טבלת השטחים</button>
        <button data-a="print">הדפסה</button>
        <button data-a="reset">חזרה לחלופה ב</button>
        <button data-a="wipe">מחיקת כל מה שנשמר</button>
      </div>`;
    const btn = this.firstElementChild, menu = this.lastElementChild;
    const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); };
    document.addEventListener('click', close);
    document.addEventListener('keydown', (e) => e.key === 'Escape' && close());
    menu.onclick = (e) => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'save') saveCurrent();
      if (a === 'rec') recommend();
      if (a === 'print') print();
      if (a === 'csv') csv();
      if (a === 'reset') { state.params = clone(presetById(DEFAULT_PRESET).params); state.presetId = DEFAULT_PRESET; save(); renderControls(); route(); }
      if (a === 'wipe' && confirm('למחוק את החלופות השמורות ואת מצב השערים?')) { localStorage.removeItem(KEY); state = load(); renderControls(); route(); }
    };
  }
});
function csv() {
  const p = state.params, r = compute(p);
  const rows = [['סעיף', 'מ"ר'], ...areaRows(p, r).map(([, n, v]) => [n, Math.round(v)]),
    ['יחידות דיור', r.totalUnits], ['יחס סחיר למגרש', n2(r.ratioSell)], ['יחס ברוטו עילי למגרש', n2(r.ratioGross)],
    ['הערה', 'תרחיש לבדיקה בלבד. אינו זכות בנייה ואינו שומה']];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((x) => x.join(',')).join('\n')], { type: 'text/csv' }));
  a.download = 'טבלת שטחים קריניצי.csv'; a.click();
}



// מקרא בסרגל
renderControls();
route();

// סנכרון מהענן: הגרסה החדשה יותר מנצחת, ומה שלא נשלח נשלח עכשיו
pull().then((cloud) => {
  const valid = cloud && cloud.params && Array.isArray(cloud.params.buildings) && cloud.params.buildings.length === 3
    && cloud.params.buildings.every((b) => b && typeof b.floors === 'number' && typeof b.plate === 'number');
  if (cloud && !valid) cloud = null; // מצב פגום בענן לא נטען, והמצב התקין שבמכשיר יחליף אותו בשמירה הבאה
  if (cloud && (cloud.updatedAt || 0) > (state.updatedAt || 0)) {
    state = fix({ ...cloud, group: state.group });
    localStorage.setItem(KEY, JSON.stringify(state));
    renderControls(); route(); cloudStatus('saved');
  } else if (!cloud || (state.updatedAt || 0) > (cloud.updatedAt || 0)) {
    if (state.updatedAt) save(); else cloudStatus('saved');
  } else cloudStatus('saved');
}).catch(() => cloudStatus('offline'));
