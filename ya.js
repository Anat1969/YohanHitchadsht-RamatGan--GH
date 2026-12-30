// החיבור למנוע החישוב בגרסה 3.2 (27.12.2026). המנוע עצמו, vendor/ya-engine.js, נטען כפי שנמסר ולא שונה.
// כל תוצאה כאן היא יתרה מותנית לפני מס: לא רווח מאומת, לא שומה ולא זכות.
import { YA } from './ya-data.js';

export { YA };
export const engine = globalThis.createYAEngine(YA);
export const SCENARIOS = YA.shownScenarios.map((k) => [k, YA.scenarios[k].name, YA.scenarios[k].desc]);
export const RATE_BASES = ['cham_pure', 'cham', 'dev'].map((k) => [k, YA.rates[k].name, YA.rates[k].scope]);
export const DEFAULTS = { scen: YA.defaultScenario, rate: YA.defaultRate, exist: 48 };
export const yaAlt = (id) => YA.alts.find((a) => a.id === String(id));

// חלופה מהחבילה, כפי שהיא: מספר היחידות קבוע, והשטח נגזר ממנו
export function yaCalc(id, o = {}) {
  const { scen = DEFAULTS.scen, rate = DEFAULTS.rate, exist = DEFAULTS.exist, ...over } = o;
  return engine.calc(yaAlt(id), rate, { ...engine.scen(scen), exist, ...over });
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
  return engine.calc({}, p.rate || DEFAULTS.rate, o);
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
