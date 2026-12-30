// החיבור למנוע החישוב בגרסה 3.2 (27.12.2026). המנוע עצמו, vendor/ya-engine.js, נטען כפי שנמסר ולא שונה.
// כל תוצאה כאן היא יתרה מותנית לפני מס: לא רווח מאומת, לא שומה ולא זכות.
import { YA } from './ya-data.js';

export { YA };
export const engine = globalThis.createYAEngine(YA);
export const SCENARIOS = YA.shownScenarios.map((k) => [k, YA.scenarios[k].name, YA.scenarios[k].desc]);
// ---------- תמחור לפי גובה המבנה (30.12.2026) ----------
// אומדן לשכת שמאי המקרקעין, יוני 2026, רמת גן וגבעתיים, ש"ח למ"ר עילי בלי מע"מ:
// בניין נמוך, עד 13 מטר: 6,700. בניין גבוה, עד 29 מטר: 7,500. בניין רב קומות: 7,900.
// המנוע של היזם לוקח 7,900 לכל השטח. כאן כל מבנה מתומחר לפי גובהו, והמנוע מקבל תעריף משוקלל. המנוע עצמו לא שונה.
export const EST = { low: 6700, high: 7500, tall: 7900, hLow: 13, hHigh: 29, ground: 5, floor: 3.3 };
export const bldHeight = (floors, ground = EST.ground, floor = EST.floor) => (floors > 0 ? ground + (floors - 1) * floor : 0);
export const rateByHeight = (h) => (h <= EST.hLow ? EST.low : h <= EST.hHigh ? EST.high : EST.tall);
// תעריף משוקלל לפי שטח: רשימה של [שטח, גובה] לכל מבנה
export function blendRate(parts) {
  const tot = parts.reduce((s, [a]) => s + a, 0);
  return tot > 0 ? parts.reduce((s, [a, h]) => s + a * rateByHeight(h), 0) / tot : EST.tall;
}
YA.rates.cham_h = { ...YA.rates.cham_pure, name: 'לשכת השמאים, לפי גובה המבנה', scope: 'כמו לשכת השמאים, וכל מבנה מתומחר לפי גובהו: 7,900 לרב קומות, 7,500 לבניין גבוה ו־6,700 לנמוך' };
function rateKey(rate, parts) {
  if (rate !== 'cham_h') return rate;
  const res = Math.round(blendRate(parts)), key = 'cham_h_' + res;
  if (!YA.rates[key]) YA.rates[key] = { ...YA.rates.cham_h, res };
  return key;
}
const altParts = (a) => (a.floors || []).map((f) => [f, bldHeight(f)]);
export const altRate = (id) => blendRate(altParts(yaAlt(id)));

export const RATE_BASES = ['cham_h', 'cham_pure', 'cham', 'dev'].map((k) => [k, YA.rates[k].name, YA.rates[k].scope]);
export const DEFAULTS = { scen: YA.defaultScenario, rate: 'cham_h', exist: 48 };
export const yaAlt = (id) => YA.alts.find((a) => a.id === String(id));

// חלופה מהחבילה, כפי שהיא: מספר היחידות קבוע, והשטח נגזר ממנו
export function yaCalc(id, o = {}) {
  const { scen = DEFAULTS.scen, rate = DEFAULTS.rate, exist = DEFAULTS.exist, ...over } = o;
  return engine.calc(yaAlt(id), rateKey(rate, altParts(yaAlt(id))), { ...engine.scen(scen), exist, ...over });
}

// השדות שתרחיש קובע במחולל. כשהתרחיש אינו קובע יחס חניה, נשארים עם מספר החניות של החלופה.
export function scenFields(scen, a) {
  const p = { ...YA.base, ...engine.scen(scen) };
  return { scen, grossFactor: p.grossF, price: p.price, m2PerStall: p.m2stall, target: p.target,
    comStalls: !!p.stallR, stallsPerUnit: p.stallR || (a ? a.stalls / a.units : 1) };
}

// מהמסה שבמחולל אל המנוע: היחידות נגזרות מהמסה, וכל השאר מהתרחיש ומבסיס העלויות
export function yaFromMass(p, units) {
  const o = { ...engine.scen(p.scen || DEFAULTS.scen), exist: p.existingUnits, existArea: p.existingArea, add: p.addPerUnit,
    grossF: p.grossFactor, balcony: p.balcony, landNet: p.lotNet, units, com: p.commerce, pub: p.publicArea,
    avgDev: p.avgDev, m2stall: p.m2PerStall, price: p.price, target: p.target };
  if (p.comStalls) o.stallR = p.stallsPerUnit; else { o.stallR = 0; o.stalls = Math.round(units * p.stallsPerUnit); }
  const parts = (p.buildings || []).filter((b) => b.floors > 0).map((b) => [b.floors * b.plate, bldHeight(b.floors, p.groundHeight, p.floorHeight)]);
  return engine.calc({}, rateKey(p.rate || DEFAULTS.rate, parts), o);
}

export const COST_LINES = [
  ['direct', 'בנייה ישירה, הריסה ופיתוח'], ['index', 'התייקרות תשומות'], ['bzm', 'בלתי צפוי'], ['excl', 'רזרבה לפריטים שאין להם סכום'],
  ['evac', 'דיירים: שכירות, ליווי והובלות'], ['levy', 'היטל השבחה'], ['ptax', 'מס רכישה'], ['vat', 'מע"מ שאינו מוחזר'],
  ['tenTax', 'חשיפת מס של דיירים'], ['init', 'ייזום'], ['soft', 'תכנון, ניהול וביטוח'], ['fees', 'אגרות וחיבורים'],
  ['sell', 'שיווק ומשפטיות'], ['extra', 'עלות נוספת'], ['fin', 'מימון וערבויות'],
];

// מחיר המכירה שמביא את היתרה על העלות לשיעור t. אומץ מהמודל של היזם: t=0 הוא מחיר האיזון.
export const priceFor = (x, t) => engine.solve(x, 'price', t).v;
// קומות מרתף: שטח המרתף חלקי השטח נטו, ב־62% כיסוי, כמו במנוע ובספר הפרויקט
export const BSMT_COVER = 0.62;
export const bsmtLevels = (x, net = x.p.landNet) => x.basement / (net * BSMT_COVER);
