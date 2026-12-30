// הקצאת קרקע לציבור: מה קורה לחלופה כשמקצים 15% עד 28% מהשטח הרשום.
// המנוע של היזם מראה שהקצאה אינה משנה כמעט את היתרה, כל עוד המסה נשמרת. המחיר הוא פיזי: תכסית ועומק מרתף.
// לכן כל שיעור הקצאה נבדק בשתי דרכים: שומרים על היחידות, או שומרים על עומק המרתף.
// מקורות: סטודיו התכנון של היזם, גרסה 8.2 (29.12.2026), רגישות לקרקע; ספר הפרויקט, עמ׳ 10 ו־13.
import { YA, yaCalc, yaAlt, bsmtLevels } from './ya.js';

const REG = YA.base.landGross, NET0 = YA.base.landNet, T = YA.base.target;
export const TODAY = 1 - NET0 / REG; // 7.7%: רצועת הדרך בלבד
export const ALLOC = [0.15, 0.2, 0.28];
export const NB_ALLOC = [0.155, 0.28, 0.594];
const light3 = (v, g, y) => (v <= g ? 'g' : v <= y ? 'y' : 'r');

// הספים, ולמה. מוצגים במסך ליד הטבלה.
export const ALLOC_RULES = [
  ['קרקע לציבור', 'ירוק: 15% ומעלה. צהוב: יותר מהיום. אדום: 7.7%, רצועת הדרך בלבד', 'כל שלוש התכניות הסמוכות הקצו 15.5% ומעלה, והבחינה האדריכלית הציעה 15% עד 28%'],
  ['קומות מרתף', 'ירוק: עד 4. צהוב: עד 5. אדום: יותר', 'המודל של היזם מתריע מעל ארבעה מפלסים, והמתחם ברדיוס מגן של קידוח מים'],
  ['תכסית', 'ירוק: עד 45% מהשטח שנשאר. צהוב: עד 55%. אדום: יותר', 'הנחה שלי, בלי מקור: מעל חצי מגרש בנוי לא נשאר שטח פתוח מעבר לרמפה ולמעברים. סקיצה תכריע'],
  ['יתרה על העלות', 'ירוק: 16% ומעלה. צהוב: 14% עד 16%. אדום: פחות', 'אותו סף ואותה רצועה כמו ברמזור החלופות'],
];

export function allocCase(id, pct, mode, view = {}) {
  const a = yaAlt(id), v = { rate: view.rate, exist: view.exist, scen: 'real' }, net = REG * (1 - pct);
  const base = yaCalc(id, v), foot = (base.gross / a.floors.reduce((s, f) => s + f, 0)) * a.floors.length, lv0 = bsmtLevels(base, NET0);
  let units = a.units, x = yaCalc(id, { ...v, landNet: net });
  // שומרים על עומק המרתף: מורידים יחידות עד שמספר קומות המרתף חוזר למה שהיה לפני ההקצאה
  if (mode === 'depth') while (units > 1 && bsmtLevels(x, net) > lv0 + 0.005) { units -= 1; x = yaCalc(id, { ...v, landNet: net, units }); }
  const lv = bsmtLevels(x, net), cover = foot / net, floors = Math.round(x.gross / (foot / a.floors.length)) - a.floors.slice(1).reduce((s, f) => s + f, 0);
  const L = { pub: pct >= 0.15 ? 'g' : pct > TODAY + 0.001 ? 'y' : 'r', bsmt: light3(lv, 4.005, 5), cover: light3(cover, 0.45, 0.55), econ: x.onCost >= T ? 'g' : x.onCost >= T - 0.02 ? 'y' : 'r' };
  const all = Object.values(L), overall = all.includes('r') ? 'r' : all.every((c) => c === 'g') ? 'g' : 'y';
  return { id, pct, mode, net, units, lost: a.units - units, x, lv, lv0, cover, floors, on: x.onCost, bal: x.bal, farN: x.farN, L, overall };
}
// כל השיעורים, בשתי הדרכים, לחלופה אחת. השורה הראשונה היא המצב היום.
export const allocTable = (id, view) => [allocCase(id, TODAY, 'units', view), ...ALLOC.flatMap((p) => [allocCase(id, p, 'units', view), allocCase(id, p, 'depth', view)])];
