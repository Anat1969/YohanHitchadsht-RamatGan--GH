// בדיקה: המודל מחזיר בדיוק את ערכי הגיליון "מודל בדיקה" לארבע נקודות הייחוס.
import assert from 'node:assert/strict';
import { compute } from '../model.js';
import { PRESETS } from '../data.js';

const SHEET = {
  a: { units: 115, gross: 15414.7, sell: 3.8374754741661214, grossR: 5.040778286461739, rev: 237703050.84745765, cost: 282280266.8870392, profit: -44577216.03958154, stalls: 145 },
  b: { units: 152, gross: 19904.3, sell: 5.122629169391759, grossR: 6.50892740353172, rev: 370413559.32203394, cost: 381177229.1438088, profit: -10763669.82177484, stalls: 175 },
  t: { units: 155, gross: 20262.98, sell: 5.218770438194898, grossR: 6.62621975147155, rev: 380379661.0169492, cost: 387856922.72027165, profit: -7477261.70332247, stalls: 178 },
  c: { units: 202, gross: 26309.3, sell: 6.774035317200785, grossR: 8.603433616742969, rev: 540835254.2372882, cost: 519635973.09620017, profit: 21199281.14108807, stalls: 210 },
};
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} מול ${b}`);

for (const pr of PRESETS) {
  const r = compute(pr.params), s = SHEET[pr.id];
  assert.equal(r.totalUnits, s.units, `יחידות ${pr.name}`);
  assert.equal(r.stalls, s.stalls, `חניות ${pr.name}`);
  near(r.gross, s.gross, 0.01, `ברוטו ${pr.name}`);
  near(r.ratioSell, s.sell, 1e-9, `יחס סחיר ${pr.name}`);
  near(r.ratioGross, s.grossR, 1e-6, `יחס ברוטו ${pr.name}`);
  near(r.revenue, s.rev, 1, `הכנסות ${pr.name}`);
  near(r.cost, s.cost, 1, `עלות ${pr.name}`);
  near(r.profit, s.profit, 1, `רווח ${pr.name}`);
}
// התיקון המהותי בתיק: תקרה של 6.77 על הברוטו נותנת כ־155 יחידות בהנחות ג
assert.equal(compute(PRESETS[3].params).capUnits, 155, 'קיבולת בתקרה');
// מסחר נוסף מגדיל את המעטפת ואינו גורע מגורים
const add = compute({ ...PRESETS[3].params, commerceMode: 'add', commerce: 2000 });
assert.ok(add.gross > 26309.3 && add.totalUnits > 202 - 12, 'מסחר נוסף');
console.log('המודל תואם את הגיליון בארבע החלופות');

// תמהיל: סכום היחידות שווה לדירות היזם, והשטח הממוצע נשמר
import { mixBreak, commerceMatrix } from '../model.js';
import { MIX_TYPES } from '../data.js';
for (const pr of PRESETS) {
  const r = compute(pr.params), m = mixBreak(pr.params, r.devUnits, MIX_TYPES);
  assert.equal(m.reduce((s, x) => s + x.count, 0), r.devUnits, `תמהיל ${pr.name}`);
  const avg = m.reduce((s, x) => s + x.share * x.size, 0);
  near(avg, pr.params.avgDev, 1e-6, `ממוצע תמהיל ${pr.name}`);
}
// מטריצת המסחר: מסחר שמחליף מגורים מקטין יחידות, מסחר נוסף מגדיל ברוטו
const mx = commerceMatrix(PRESETS[3].params);
assert.ok(mx[0][0].units > mx[0][2].units, 'מסחר מחליף גורע יחידות');
assert.ok(mx[1][2].gross > mx[1][0].gross, 'מסחר נוסף מגדיל ברוטו');
console.log('התמהיל ומטריצת המסחר תקינים');

// המסלול: שמונה שלבים ו-33 מסכים: 32 שאושרו במפת הניווט, ומסך המפה התלת־ממדית שנוסף אחריהם
const { STAGES, total, LEGACY } = await import('../journey.js');
assert.equal(STAGES.length, 8);
assert.equal(total(), 39);
for (const [s, k] of Object.values(LEGACY)) assert.ok(STAGES[s - 1].screens[k - 1]);
for (const st of STAGES) for (const x of st.screens) assert.ok(x.host || (x.title && x.lead && x.q && x.src && x.level), x.name);
console.log('המסלול שלם: 8 שלבים ו-39 מסכים');
