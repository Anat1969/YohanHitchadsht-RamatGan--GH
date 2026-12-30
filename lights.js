// רמזור החלופות: ירוק, צהוב ואדום לכל קריטריון, ועדיפות כוללת. הספים הם הנחות, והם כתובים כאן במפורש.
// מקורות: ספר הפרויקט (FINAL MASTER, 27.12.2026), מנוע החישוב בגרסה 3.2, ומסמך ההעברה מיום 28.12.2026.
import { YA, engine, yaCalc, yaAlt } from './ya.js';

const T = YA.base.target, TOL = 0.02; // סף 16%. בתכנית השכנה התקבלה סטייה של 2 נקודות
const sorted = (k) => YA.benchmarks.map((b) => b[k]).sort((a, b) => a - b);
const vsNb = (v, k) => { const s = sorted(k); return v > s[2] + 0.005 ? 'r' : v > s[1] + 0.005 ? 'y' : 'g'; };
const econ = (v) => (v >= T ? 'g' : v >= T - TOL ? 'y' : 'r');
const p1 = (v) => (v * 100).toFixed(1) + '%';
const CUT = 72 / 82; // ההפחתה שנדרשה בקריניצי 52–54: מ־82 ל־72 דירות

// gate: קריטריון סף. אדום בו פוסל את החלופה.
export const CRITERIA = [
  { k: 'dens', gate: 1, name: 'צפיפות', what: 'יחידות לדונם ברוטו, מול שלוש התכניות הסמוכות', rule: 'ירוק: לא מעל שתיים מהן. צהוב: מעל שתיים. אדום: מעל כולן', src: 'ספר הפרויקט, עמ׳ 11' },
  { k: 'far', gate: 1, name: 'רח"ק', what: 'ברוטו עילי חלקי השטח הרשום, מול השכנים', rule: 'כמו בצפיפות', src: 'ספר הפרויקט, עמ׳ 11' },
  { k: 'real', gate: 1, name: 'ריאלי', what: 'יתרה על העלות בתרחיש הריאלי', rule: 'ירוק: 16% ומעלה. צהוב: 14% עד 16%. אדום: פחות', src: 'מנוע 3.2. הסף: מכתב השמאי הממשלתי הראשי, 22.12.2025' },
  { k: 'prev', name: 'חניה', what: 'אותה יתרה, אם יעילות החניה לא תתאמת: 55 מ"ר ו־0.8 מקום', rule: 'כמו בריאלי', src: 'ספר הפרויקט, עמ׳ 22' },
  { k: 'cut', name: 'הפחתה', what: 'אותה יתרה, אם העירייה תפחית 12.2% מהיחידות, כמו בקריניצי 52–54', rule: 'כמו בריאלי', src: 'ספר הפרויקט, עמ׳ 12, וחישוב במנוע' },
  { k: 'aff', name: 'בהישג יד', what: 'אותה יתרה, עם 15% דיור בהישג יד בהנחה של 40%', rule: 'כמו בריאלי', src: 'ספר הפרויקט, עמ׳ 10, וחישוב במנוע' },
  { k: 'cons', name: 'שמרני', what: 'יתרה על העלות בתרחיש השמרני', rule: 'ירוק: 16% ומעלה. צהוב: חיובית. אדום: שלילית', src: 'מנוע 3.2; ספר הפרויקט, עמ׳ 23' },
  { k: 'com', name: 'מסחר', what: 'היקף המסחר, מול 350 עד 525 מ"ר שהומלצו ושקיבלו השכנים', rule: 'ירוק: עד 525. צהוב: עד 750. אדום: יותר', src: 'ספר הפרויקט, עמ׳ 13 ו־29' },
];

const WEAK = {
  dens: ['בקצה העליון של צפיפות השכנים', 'צפופה מכל השכנים'], far: ['בקצה העליון של הרח"ק אצל השכנים', 'רח"ק מעל כל השכנים'],
  real: ['מתחת לסף בתרחיש הריאלי', 'רחוקה מהסף גם בתרחיש הריאלי'], prev: ['גבולית אם יעילות החניה לא תתאמת', 'נופלת אם יעילות החניה לא תתאמת'],
  cut: ['גבולית אם העירייה תפחית יחידות', 'נופלת אם העירייה תפחית יחידות'], aff: ['גבולית עם דיור בהישג יד', 'נופלת עם דיור בהישג יד'],
  cons: ['קרובה לאפס בתרחיש השמרני', 'שלילית בתרחיש השמרני'], com: ['מסחר מעל מה שקיבלו השכנים', 'מסחר הרבה מעל השכנים'],
};

export function lights(id, view = {}) {
  const a = yaAlt(id), v = { rate: view.rate, exist: view.exist, scen: 'real' };
  const x = yaCalc(id, v), on = (o) => yaCalc(id, { ...v, ...o }).onCost;
  const val = { dens: x.densG, far: x.farG, real: x.onCost, prev: on({ scen: 'real_prev' }), cut: on({ units: Math.round(a.units * CUT) }),
    aff: on(engine.leverOver(YA.levers.find((l) => l.id === 'aff15'), x.p)), cons: on({ scen: 'cons' }), com: a.com };
  const light = { dens: vsNb(val.dens, 'densGross'), far: vsNb(val.far, 'farGross'), real: econ(val.real), prev: econ(val.prev), cut: econ(val.cut), aff: econ(val.aff),
    cons: val.cons >= T ? 'g' : val.cons >= 0 ? 'y' : 'r', com: a.com <= 525 ? 'g' : a.com <= 750 ? 'y' : 'r' };
  const text = { dens: val.dens.toFixed(1), far: val.far.toFixed(2), com: Math.round(a.com).toLocaleString('he-IL') };
  const cells = CRITERIA.map((c) => ({ ...c, light: light[c.k], val: val[c.k], text: text[c.k] || p1(val[c.k]) }));
  const gateRed = cells.filter((c) => c.gate && c.light === 'r'), softRed = cells.filter((c) => !c.gate && c.light === 'r'), yellow = cells.filter((c) => c.light === 'y');
  const overall = gateRed.length ? 'r' : softRed.length || yellow.length > 1 ? 'y' : 'g';
  const score = cells.reduce((s, c) => s + (c.light === 'g' ? 2 : c.light === 'y' ? 1 : 0) * (c.gate ? 2 : 1), 0);
  // השורה התחתונה: ההכרעה, ואחריה הסיכונים הכבדים ביותר. עד שלושה, והשאר במטריצה.
  const weak = softRed.length ? softRed.map((c) => WEAK[c.k][1]) : yellow.map((c) => WEAK[c.k][0]);
  const more = weak.length > 3 ? `, ועוד ${weak.length - 3}` : '';
  const line = overall === 'r' ? `${a.hist ? 'ייחוס בלבד' : 'לא לקדם'}: ${gateRed.map((c) => WEAK[c.k][1]).join(', ')}.`
    : overall === 'g' ? `לקדם${weak.length ? '. לבדוק: ' + weak.join(', ') : ''}.` : `לקדם בתנאים: ${weak.slice(0, 3).join(', ')}${more}.`;
  return { id, a, x, cells, overall, score, line, units: Math.round(a.units * CUT) };
}

export const allLights = (view) => YA.alts.map((a) => lights(a.id, view));
export const ranked = (view) => allLights(view).sort((a, b) => 'gyr'.indexOf(a.overall) - 'gyr'.indexOf(b.overall) || b.score - a.score);
export const LIGHT_NAME = { g: 'ירוק', y: 'צהוב', r: 'אדום' };
export const VERDICT = { g: 'לקדם', y: 'לקדם בתנאים', r: 'לא לקדם' };
// קריטריון שאינו מבדיל בין החלופות, ולכן אינו בטבלה: בכולן הוא אדום
export const COMMON_GAP = 'קרקע לציבור: אדום בכל החלופות. המתחם מקצה 7.7%, רצועת דרך בלבד. השכנים הקצו 15.5% עד 59.4%, והבחינה האדריכלית הציעה 15% עד 28%. התחשיב אינו מתמחר הקצאה כזו.';
