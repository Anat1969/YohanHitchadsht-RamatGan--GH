// נתוני הבסיס. מקור יחיד: התיק המאוחד והמודל הביקורתי מיום 22.12.2026.
// כל נתון נושא רמת ודאות: עובדה, הערכה, הנחה או פתוח.

export const LEVELS = {
  fact: { name: 'עובדה', note: 'רשום במסמך מקור' },
  estimate: { name: 'הערכה', note: 'חושב ממקור, טעון מדידה' },
  assumption: { name: 'הנחה', note: 'נקבע לצורך בדיקה בלבד' },
  open: { name: 'פתוח', note: 'אין עדיין תשובה מוסמכת' },
};

// הנחות משותפות לכל החלופות
export const BASE = {
  existingUnits: 47, lotNet: 3058, existingArea: 4061, addPerUnit: 12,
  grossFactor: 1.22, balcony: 12, m2PerStall: 36, basementCoverage: 0.62,
  farCap: 6.77, commerceMode: 'replace',
  floorHeight: 3.3, groundHeight: 5,
  price: 40000, vat: 0.18, commercePrice: 28800, premium: 0, balconyPrem: 0, surplus: 0,
  costBalcony: 3800, demolition: 2100000, rent: 7000, moving: 12000,
  sub1: 2200000, interest: 0.065, debtShare: 0.32, target: 0.18, reserve: 0,
};

// ארבע נקודות הייחוס מהתיק. הקומות והיקף הברוטו מהתיק, שטח הקומה נגזר מהם.
function preset(id, name, shape, floors, gross, o) {
  const total = floors.reduce((a, b) => a + b, 0);
  const plate = gross / total;
  const buildings = [0, 1, 2].map((i) => ({ floors: floors[i] || 0, plate }));
  const p = { ...BASE, ...o, buildings };
  p.stallsPerUnit = o.stalls / o.units;
  p.levyRate = o.levy / ((o.units - BASE.existingUnits) * o.avgDev);
  delete p.stalls; delete p.units; delete p.levy;
  return { id, name, shape, params: p };
}

export const PRESETS = [
  preset('a', 'א', '3 מבנים של 10 קומות', [10, 10, 10], 15414.7,
    { units: 115, avgDev: 95, commerce: 650, publicArea: 900, stalls: 145, costAbove: 9200, costBasement: 6200, devPerM2: 1800, evacMonths: 36, levy: 11376000 }),
  preset('b', 'ב', '18 ועוד 12 קומות', [18, 12], 19904.3,
    { units: 152, avgDev: 98, commerce: 750, publicArea: 650, stalls: 175, costAbove: 9568, costBasement: 6572, devPerM2: 2100, evacMonths: 42, levy: 19872000 }),
  preset('t', 'מבחן', 'נגזרת מחלופה ב', [18, 12], 20262.98,
    { units: 155, avgDev: 98, commerce: 750, publicArea: 650, stalls: 178, costAbove: 9568, costBasement: 6572, devPerM2: 2100, evacMonths: 42, levy: 20430600 }),
  preset('c', 'ג', '25 ועוד 12 קומות', [25, 12], 26309.3,
    { units: 202, avgDev: 98, commerce: 900, publicArea: 850, stalls: 210, costAbove: 10028, costBasement: 6944, devPerM2: 2400, evacMonths: 46, levy: 30571000 }),
];

// רמת ודאות ומקור לכל נתון קלט
export const CERTAINTY = {
  lotNet: ['estimate', '3,058 מ"ר מחישוב חלקות פחות דרך. רשום 3,314, ובמערכת העירונית כ־3,009. נדרשת מפה מצבית ממודד.'],
  existingUnits: ['assumption', '30 תתי־חלקות רשומות ועוד 17 חכירות במושע. תרחיש בלבד, לא מניין חוקי.'],
  existingArea: ['estimate', '4,061 מ"ר, כולל אומדן של 1,224 מ"ר לבניין 47. שטח רשום אינו בהכרח שטח מזכה.'],
  addPerUnit: ['assumption', 'תוספת לדירת תמורה לצורך בדיקה בלבד. אינה הצעה ואינה התחייבות.'],
  grossFactor: ['assumption', 'מקדם מנטו לברוטו עילי, לפני מרפסות. אינו הגדרת רח"ק סטטוטורית.'],
  farCap: ['open', 'ההגדרה המחייבת של הרח"ק לא אומתה. 6.77 הוא היחס שהוצג לפי שטח סחיר בלבד.'],
  commerce: ['assumption', 'היקף המסחר לא אושר תכנונית ולא נבדק שיווקית.'],
  publicArea: ['assumption', 'אומדן, לא דרישת רשות.'],
  avgDev: ['assumption', 'גודל ממוצע לדירת יזם. אינו תמהיל.'],
  stallsPerUnit: ['assumption', 'אומדן, לא תקן חניה.'],
  basementCoverage: ['assumption', 'נגזר מ־4 מרתפים ל־7,560 מ"ר. תלוי ברדיוס מגן המים, שלא נבדק.'],
  price: ['assumption', 'מחיר לבדיקת לחץ, כולל מע"מ. אינו שומה.'],
  costAbove: ['assumption', 'עלות בנייה לפי המודל הקודם. טעונה מפרט וכמויות.'],
  levy: ['assumption', 'סכום תרחיש. שיעור ותחולה דורשים שמאי.'],
};

// שערי ההחלטה, לפי סעיף 07 בתיק המאוחד
export const GATES = [
  ['P0', 'מודד ואדריכל', 'גאומטריה מוסכמת', 'מפת מדידה, קו כחול, שטחי דרך, שטח נטו והגדרת רח"ק', ['lotNet', 'farCap']],
  ['P0', 'עורך דין עצמאי', 'טבלת דירות וזכויות', 'נסחים מלאים, תשריטי בית משותף, חוקיות דירות, מושע והצמדות', ['existingUnits', 'existingArea']],
  ['P0', 'אדריכל', 'מענה כתוב וסקיצות', 'שיוך לתכניות, מסלול, 3 חלופות, תמהיל, שטחים, קומות, תכסית וחניה', ['commerce', 'publicArea', 'avgDev', 'grossFactor']],
  ['P1', 'גיאוטכניקה ותנועה', 'פתרון הנדסי אפשרי', 'רדיוס מגן, עומק חפירה, תשתיות, רמפות, אשפה, כיבוי ונגישות', ['basementCoverage', 'stallsPerUnit']],
  ['P1', 'שמאי ויועץ מס', 'שומת כדאיות לפי תכנון', 'עסקאות מאומתות, דירות תמורה, היטל, מטלות ציבור ומיסוי', ['price', 'levy', 'addPerUnit']],
  ['P1', 'כלכלן ומלווה', 'החלטת השקעה', 'אומדן עלויות ומפרט, רזרבה, מימון ותזרים חודשי', ['costAbove']],
  ['P2', 'צוות יזמי', 'התקשרות מותנית', 'הסכמים, תנאים מתלים וחלוקת סיכון, רק אחרי סגירת השערים', []],
];

export const LABELS = {
  lotNet: 'שטח מגרש נטו', existingUnits: 'יחידות קיימות', existingArea: 'שטח דירות קיים',
  addPerUnit: 'תוספת לדירת תמורה', grossFactor: 'מקדם ברוטו', farCap: 'תקרת רח"ק',
  commerce: 'מסחר', publicArea: 'שטח ציבורי', avgDev: 'דירת יזם ממוצעת',
  stallsPerUnit: 'חניות ליחידה', basementCoverage: 'תכסית מרתף', price: 'מחיר למ"ר',
  costAbove: 'עלות בנייה עילית', levy: 'היטל השבחה',
};
