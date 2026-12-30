// בדיקה: המנוע בגרסה 3.2 מחזיר בדיוק את 140 תוצאות הייחוס שנמסרו, והמחולל מגיע לאותן תוצאות דרך המסה.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// המנוע נטען כפי שנמסר, בלי שינוי. בדפדפן הוא נטען בתג script רגיל.
globalThis.createYAEngine = new Function(readFileSync(new URL('../vendor/ya-engine.js', import.meta.url), 'utf8') + '; return createYAEngine;')();
const { yaCalc, YA } = await import('../ya.js');
const { compute } = await import('../model.js');
const { PRESETS, makePreset } = await import('../data.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} מול ${b}`);
const [head, ...lines] = readFileSync(new URL('./ya-reference.csv', import.meta.url), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
const cols = head.split(',');
const REF = lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])));
assert.equal(REF.length, 140, 'מספר מקרי הייחוס');

const num = (v) => (v === '' ? null : Number(v));
const irrEq = (a, b, msg) => (b === null ? assert.equal(a, null, msg) : near(a, b, 1e-7, msg));
for (const c of REF) {
  const id = String(Number(c.units)), exist = Number(c.existing_units), tag = `${id}/${exist}/${c.scenario}/${c.rate}`;
  // 1. המנוע עצמו, על החלופה כפי שנמסרה
  const x = yaCalc(id, { scen: c.scenario, rate: c.rate, exist });
  near(x.gross, num(c.gross_above_m2), 1e-4, `ברוטו ${tag}`);
  near(x.basement, num(c.basement_m2), 1e-4, `מרתף ${tag}`);
  near(x.rev, num(c.revenue_NIS), 0.01, `הכנסות ${tag}`);
  near(x.cost, num(c.cost_NIS), 0.01, `עלות ${tag}`);
  near(x.bal, num(c.conditional_balance_NIS), 0.01, `יתרה ${tag}`);
  near(x.onCost, num(c.balance_on_cost), 1e-7, `יתרה על עלות ${tag}`);
  near(x.f.equity, num(c.equity_NIS), 0.01, `הון עצמי ${tag}`);
  irrEq(x.f.irrE, num(c.IRR_equity_pre_tax), `תשואה ${tag}`);
  irrEq(x.f.irrEAfterTax, num(c.IRR_equity_after_tax), `תשואה אחרי מס ${tag}`);
  near(x.f.npvE, num(c.NPV_equity_NIS), 0.01, `ערך נוכחי ${tag}`);
  // 2. המחולל: המסה מחזיקה בדיוק את היחידות, והכלכלה זהה
  const r = compute(makePreset(id, c.scenario, exist, c.rate));
  assert.equal(r.totalUnits, Number(c.units), `יחידות במחולל ${tag}`);
  near(r.gross, num(c.gross_above_m2), 1e-4, `ברוטו במחולל ${tag}`);
  near(r.revenue, num(c.revenue_NIS), 0.01, `הכנסות במחולל ${tag}`);
  near(r.cost, num(c.cost_NIS), 0.01, `עלות במחולל ${tag}`);
  near(r.margin, num(c.balance_on_cost), 1e-7, `יתרה על עלות במחולל ${tag}`);
}
console.log('המנוע והמחולל תואמים את 140 תוצאות הייחוס');

// שינוי קומות, מסחר וחניה משפיע על הכמויות ועל הכלכלה
const base = PRESETS.find((x) => x.id === '185').params, r0 = compute(base);
const taller = compute({ ...base, buildings: base.buildings.map((b, i) => (i ? b : { ...b, floors: b.floors + 2 })) });
assert.ok(taller.totalUnits > r0.totalUnits && taller.cost > r0.cost && taller.revenue > r0.revenue, 'קומות');
assert.ok(compute({ ...base, commerce: 900 }).totalUnits < r0.totalUnits, 'מסחר מחליף גורע יחידות');
assert.ok(compute({ ...base, m2PerStall: 55 }).cost > r0.cost, 'מרתף גדול מייקר');
assert.ok(compute({ ...base, existingUnits: 47 }).margin !== r0.margin, '47 מול 48');
// השוואה לשכנים על אותו בסיס: ברוטו עילי לשטח הרשום
near(r0.farLandGross, 7.50, 0.005, 'רח"ק ברוטו 185'); near(r0.densityLandGross, 55.8, 0.05, 'צפיפות ברוטו 185');
const add = compute({ ...base, commerceMode: 'add', commerce: 2000 });
assert.ok(add.gross > r0.gross, 'מסחר נוסף מגדיל ברוטו');
console.log('המחולל מגיב לקומות, למסחר, לחניה ולמספר הדירות הקיימות');

// תמהיל: סכום היחידות שווה לדירות היזם, והשטח הממוצע נשמר
const { mixBreak, commerceMatrix } = await import('../model.js');
const { MIX_TYPES } = await import('../data.js');
for (const pr of PRESETS) {
  const r = compute(pr.params), m = mixBreak(pr.params, r.devUnits, MIX_TYPES);
  assert.equal(m.reduce((s, x) => s + x.count, 0), r.devUnits, `תמהיל ${pr.name}`);
  const avg = m.reduce((s, x) => s + x.share * x.size, 0);
  near(avg, pr.params.avgDev, 1e-6, `ממוצע תמהיל ${pr.name}`);
}
// מטריצת המסחר: מסחר שמחליף מגורים מקטין יחידות, מסחר נוסף מגדיל ברוטו
const mx = commerceMatrix(PRESETS[6].params);
assert.ok(mx[0][0].units > mx[0][2].units, 'מסחר מחליף גורע יחידות');
assert.ok(mx[1][2].gross > mx[1][0].gross, 'מסחר נוסף מגדיל ברוטו');
console.log('התמהיל ומטריצת המסחר תקינים');

// המסלול: שמונה שלבים ו-41 מסכים
const { STAGES, total, LEGACY } = await import('../journey.js');
assert.equal(STAGES.length, 8);
assert.equal(total(), 41);
for (const [s, k] of Object.values(LEGACY)) assert.ok(STAGES[s - 1].screens[k - 1]);
for (const st of STAGES) for (const x of st.screens) assert.ok(x.host || (x.title && x.lead && x.q && x.src && x.level), x.name);
// הרמזור: סדר העדיפות, והכלל שאדום בקריטריון סף פוסל
{ const { ranked, lights } = await import('../lights.js'); const R = ranked({ rate: 'cham_pure', exist: 48 });
  assert.deepEqual(R.slice(0, 4).map((l) => l.id), ['190', '185', '175', '202']);
  assert.equal(lights('202', { rate: 'cham_pure', exist: 48 }).overall, 'r');
  assert.ok(R.every((l) => l.cells.length === 9 && l.line.length > 5));
  console.log('הרמזור: 190, 185 ו־175 בתנאים, 202 והייחוסים באדום'); }
// הקצאה לציבור: היתרה כמעט אינה משתנה כשהיחידות נשמרות, ועומק המרתף עולה. מול סטודיו 8.2 של היזם.
{ const { allocCase } = await import('../alloc.js'); const v = { rate: 'cham_pure', exist: 48 };
  const a = allocCase('190', 0.15, 'units', v), b = allocCase('190', 0.28, 'units', v), d = allocCase('190', 0.15, 'depth', v);
  near(a.net, 2817, 1, 'נטו ב-15%'); near(a.on, 0.1973, 0.0006, 'יתרה ב-15%'); near(a.lv, 4.56, 0.02, 'מרתף ב-15%'); near(a.farN, 8.96, 0.01, 'רח"ק נטו');
  near(b.lv, 5.38, 0.02, 'מרתף ב-28%'); assert.equal(b.overall, 'r'); assert.ok(d.units < 190 && d.lv <= a.lv0 + 0.006);
  console.log('הקצאה לציבור: תואמת את רגישות הקרקע של היזם ב-15% וב-28%'); }
// תמחור לפי גובה: מבנה של 6 קומות זול יותר ממגדל, והמנוע של היזם נשאר זהה כשהבסיס הוא 7,900 לכל השטח
{ const { yaCalc, altRate, rateByHeight, bldHeight } = await import('../ya.js');
  assert.equal(rateByHeight(bldHeight(6)), 7500); assert.equal(rateByHeight(bldHeight(35)), 7900); assert.equal(rateByHeight(bldHeight(3)), 6700);
  assert.equal(altRate('202'), 7900); assert.ok(altRate('190') < 7900 && altRate('190') > 7800);
  const h = yaCalc('190', { rate: 'cham_h' }), f = yaCalc('190', { rate: 'cham_pure' });
  assert.ok(f.cost - h.cost > 1e6 && f.cost - h.cost < 2.5e6, 'ההפרש בעלות'); assert.ok(h.onCost > f.onCost && h.onCost - f.onCost < 0.01);
  near(yaCalc('202', { rate: 'cham_h' }).onCost, yaCalc('202', { rate: 'cham_pure' }).onCost, 1e-12, '202 בלי שינוי');
  console.log('תמחור לפי גובה: 190 זולה בכ־1.7 מיליון, 202 בלי שינוי'); }
// ההמלצה: נגזרת מהרמזור, ומחזיקה את כל החלקים שמסמך ליזם צריך
{ const { recParts, ARCH_ALTS, archAlt } = await import('../rec.js'); const P = recParts({ rate: 'cham_h', exist: 48, scen: 'real' }, {});
  assert.equal(P.r.lead.id, '190'); assert.equal(P.r.backup.id, '185'); assert.equal(P.why.length, 5); assert.equal(P.answers.length, 4);
  assert.ok(P.basis.length >= 5 && P.risks.length >= 4 && P.steps.length === 3);
  for (const s of [P.what, ...P.why.flat(), ...P.risks.flat(), ...P.answers.flat()]) assert.ok(!/undefined|NaN|null/.test(String(s)), s);
  assert.equal(ARCH_ALTS.length, 3); assert.equal(archAlt(2, { rate: 'cham_h', exist: 48 }).L.overall, 'r');
  console.log('ההמלצה: 190 עם 185 כגיבוי, חמישה נימוקים וארבע תשובות'); }
console.log('המסלול שלם: 8 שלבים ו-41 מסכים');
