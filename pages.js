// רכיבי תוכן משותפים למסלול (מפה, ציר זמן, חסמים, שורת חלופה), ותיק התשובה.
import { compute, mixBreak, commerceMatrix } from './model.js';
import { PRESETS, EXISTING, PLANS, TIMELINE, BARRIERS, MIX_TYPES, LEVELS, CERTAINTY, GATES, VERSION, DOCS, presetById } from './data.js';
import { DEFAULTS } from './ya.js';
import { recParts, recHtml, ARCH_ALTS } from './rec.js';
import { ranked, VERDICT } from './lights.js';

const n0 = (v) => Math.round(v).toLocaleString('he-IL');
const n2 = (v) => v.toFixed(2);
const pct = (v) => (v * 100).toFixed(1) + '%';
const TOL = 0.005;
const mark = (level, tip = '') => `<i class="lv ${level}" title="${LEVELS[level].name}${tip ? ': ' + tip : ''}"></i>`;

// ---------- מפה סכמטית של המתחם ----------
export function siteMap() {
  const S = 9, D = 34, RD = 5, m = 30;
  const tot = EXISTING.reduce((s, e) => s + e[4], 0), F = 92;
  const W = F * S + m * 2, H = (D + RD) * S + m + 70;
  let x = F, s = '';
  // מצפון (ימין) לדרום (שמאל): 47, 45, 43
  [...EXISTING].reverse().forEach((e) => {
    const w = (F * e[4]) / tot, x0 = x - w; x = x0;
    const X = m + x0 * S, road = e[5] > 0;
    s += `<rect x="${X}" y="${m}" width="${w * S}" height="${D * S}" class="mp"/>
      <rect x="${X}" y="${m + D * S}" width="${w * S}" height="${RD * S}" class="${road ? 'mroad' : 'm404'}"/>
      <text x="${X + (w * S) / 2}" y="${m + 60}" class="mt">${e[0]}</text>
      <text x="${X + (w * S) / 2}" y="${m + 100}" class="ms">חלקה ${e[1]}</text>
      <text x="${X + (w * S) / 2}" y="${m + 170}" class="mn">${n0(e[6])}</text>
      <text x="${X + (w * S) / 2}" y="${m + 204}" class="ms">מ"ר נטו</text>
      <text x="${X + (w * S) / 2}" y="${m + 250}" class="ms">${e[12]}</text>
      <text x="${X + (w * S) / 2}" y="${m + D * S + 30}" class="mr">${road ? 'דרך ' + e[5] + ' מ"ר' : 'חלקה 404, דרך'}</text>`;
  });
  s += `<rect x="${m}" y="${m}" width="${F * S}" height="${D * S}" class="mblue"/>
    <text x="${W / 2}" y="${H - 14}" class="ms">רחוב קריניצי, ממזרח. צפון מימין</text>
    <text x="${m + 6}" y="${m - 8}" class="mb" text-anchor="end">קו כחול ראשוני, לא מדידה</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="מפה סכמטית של שלוש החלקות">${s}</svg>`;
}

export function timeline() {
  // מרווחים שווים בין האירועים: הציר מראה סדר, לא קנה מידה
  return `<div class="tl">${TIMELINE.map(([, d, t, l], i) =>
    `<div class="te ${l} ${i % 2 ? 'dn' : 'up'}"><i></i><span><b>${d}</b>${t}</span></div>`).join('')}</div>
    <p class="small">הציר מראה את סדר האירועים, לא את המרחק ביניהם.</p>`;
}

export function barriersHtml() {
  return `<table class="gt bar2"><caption>חסמים, ומה נדרש לברר</caption>
    <thead><tr><th>נושא</th><th>מה ידוע מהתיק</th><th>מה נדרש לברר בערוץ רשמי</th><th>מי מברר</th></tr></thead>
    <tbody>${BARRIERS.map(([a, b, c, d]) => `<tr><td><b>${a}</b></td><td>${b}</td><td>${c}</td><td>${d}</td></tr>`).join('')}</tbody></table>`;
}

// ---------- תיק התשובה ----------
export function altRow(name, p, cls = '') {
  const r = compute(p), g = r.ratioGross > p.farCap + TOL, s = r.ratioSell > p.farCap + TOL;
  const shape = p.buildings.filter((b) => b.floors > 0).map((b) => b.floors).join(' + ');
  return `<tr class="${cls}"><th>${name}</th><td>${shape} ק׳</td><td class="num">${n0(r.totalUnits)}</td><td class="num">${n0(r.gross)}</td>
    <td class="num ${s ? 'bad' : 'ok'}">${n2(r.ratioSell)}</td><td class="num ${g ? 'bad' : 'ok'}">${n2(r.ratioGross)}</td>
    <td class="num">${Math.round(r.coverage * 100)}%</td><td class="num">${n0(r.stalls)}</td><td class="num">${r.basementFloors.toFixed(1)}</td>
    <td class="num ${r.margin < 0 ? 'bad' : ''}" dir="ltr">${pct(r.margin)}</td></tr>`;
}

export function renderAnswer(el, state) {
  const view = { scen: 'real', rate: state.params.rate || DEFAULTS.rate, exist: state.params.existingUnits === 47 ? 47 : 48 };
  const RP = recParts(view, state.gates), leadId = RP.r.lead.id, R = ranked(view);
  const rec = state.recommended, p = presetById(leadId).params, r = compute(p);
  const mix = mixBreak(p, r.devUnits, MIX_TYPES), mx = commerceMatrix(p);
  const refs = PRESETS.map((x) => ({ name: 'חלופה ' + x.name, p: x.params, r: compute(x.params) }));
  const pass = refs.filter((x) => x.r.ratioGross <= x.p.farCap + TOL).map((x) => x.name);
  const best = [...refs].sort((a, b) => b.r.margin - a.r.margin)[0];
  const openGates = GATES.filter((_, i) => !state.gates[i]).length;
  const lost = mx[0][0].units - mx[0][2].units;
  const c = Object.values(CERTAINTY).reduce((a, [l]) => ((a[l] = (a[l] || 0) + 1), a), {});
  const recName = `החלופה המומלצת, ${leadId} יחידות`;
  const gOver = r.ratioGross > p.farCap + TOL;

  el.innerHTML = `
    <div class="headline noprint"><h1>תיק התשובה: <b>ההמלצה ושבעת התוצרים</b> שהתבקשו, במסמך אחד</h1>
      <p>המסמך נבנה מהניתוח, מהמנוע ומהתיק, ונפתח בהמלצה. ההערות שלך נכנסות בסוף.
      <button class="go sm" id="printAnswer">הדפסה או שמירה כקובץ</button></p></div>
    <article class="doc">
      <header><h1>קריניצי 43–47, רמת גן: מענה מקדמי לבקשת בדיקת היתכנות אדריכלית</h1>
        <p>גוש 6126, חלקות 401, 303, 302. מסמך עבודה, גרסה ${VERSION.n}, ${VERSION.date}. בחינה מקצועית מקדמית בלבד: אינה זכות בנייה, שומה, חוות דעת משפטית או אישור של מוסד תכנון. הרשות המוסמכת היא רמת גן.</p></header>

      <section class="recsec"><h2>השורה התחתונה: ${RP.short}</h2>${recHtml(view, state.gates, 'doc')}</section>

      <section><h2>1. מפה ותכנון סטטוטורי</h2>
        <p>שטח רשום <b>3,314 מ"ר</b>, נטו משוער <b>3,058 מ"ר</b>, ובמערכת העירונית כ־3,009. הפער לא נסגר, ונדרשת מפה מצבית.</p>
        <table class="tb"><tbody>${PLANS.map(([n, num, st, k, mean]) => `<tr><th>${n}</th><td class="pst ${k}">${st}</td><td>${mean}</td></tr>`).join('')}</tbody></table>
        <p><b>המסלול:</b> רג/1900 מגבילה איחוד ל־1,650 מ"ר, והמתחם חורג. רג/1 עדיין בהליך. אין כרגע מסלול מאושר לאיחוד שלושת המגרשים.</p></section>

      <section><h2>2. מצב קיים</h2>
        <table class="tb"><thead><tr><th>כתובת</th><th>רישום</th><th>נטו</th><th>יחידות</th><th>שטח דירות</th><th>הערה</th></tr></thead>
        <tbody>${EXISTING.map((e) => `<tr><th>${e[0]}</th><td>${e[3]}</td><td class="num">${n0(e[6])}</td><td class="num">${e[7]}</td><td class="num">${n0(e[10])}</td><td>${e[9]}</td></tr>`).join('')}</tbody></table>
        <p>מניין הדירות הקיימות, <b>47 או 48</b>, פתוח עד אימות משפטי. החישוב כאן לפי ${view.exist}. הצמדות, מושע וחוקיות הדירות עוברים לשלב המשפטי.</p></section>

      <section><h2>3. חלופות המסה</h2>
        <table class="tb"><thead><tr><th>חלופה</th><th>בינוי</th><th>יח"ד</th><th>ברוטו עילי</th><th>יחס סחיר</th><th>יחס ברוטו</th><th>תכסית</th><th>חניות</th><th>מרתפים</th><th>יתרה</th></tr></thead>
        <tbody>${refs.map((x) => altRow(x.name, x.p, x.p === p ? 'sum' : '')).join('')}${state.saved.map((x) => altRow(x.name, x.params)).join('')}</tbody></table>
        <p>שבע נקודות הייחוס מחבילת היזם, בתרחיש הריאלי. היחסים כאן למגרש נטו, מול תקרה של ${n2(p.farCap)} שהגדרתה המחייבת עדיין פתוחה. השורה המודגשת היא החלופה המומלצת.</p>
        <h3>סדר העדיפות לפי הרמזור</h3>
        <table class="tb"><thead><tr><th>עדיפות</th><th>חלופה</th><th>מסקנה</th><th>למה</th></tr></thead><tbody>${R.map((l, i) => `<tr><th>${i + 1}</th><td><b>${l.id}</b> יחידות</td><td><i class="lt ${l.overall}"></i>${VERDICT[l.overall]}</td><td>${l.line.replace(/^[^:.]+[:.]\s*/, '')}</td></tr>`).join('')}</tbody></table>
        <p>שלוש החלופות של האדריכלית: ${ARCH_ALTS.map((a, i) => `<b>${i + 1}.</b> ${a.id} יחידות, ${a.role}`).join('. ')}. הנחות המוצא של הרמזור: ${RP.base}, סף של 16% ורצועה צהובה של 2 נקודות.</p></section>

      <section><h2>4. טבלת שטחים: ${recName}</h2>
        <table class="tb half"><tbody>
          <tr><th>מגורים תמורה</th><td class="num">${n0(r.returnArea)}</td></tr><tr><th>מגורים יזם</th><td class="num">${n0(r.saleArea)}</td></tr>
          <tr><th>מסחר${p.commerceMode === 'add' ? ', נוסף למעטפת' : ''}</th><td class="num">${n0(p.commerce)}</td></tr><tr><th>ציבורי</th><td class="num">${n0(p.publicArea)}</td></tr>
          <tr><th>שטחי שירות</th><td class="num">${n0(r.service)}</td></tr><tr class="sum"><th>ברוטו עילי</th><td class="num">${n0(r.gross)}</td></tr>
          <tr><th>מרפסות</th><td class="num">${n0(r.balconies)}</td></tr><tr><th>מרתפים</th><td class="num">${n0(r.basement)}</td></tr>
          <tr><th>רח"ק לפי שטח סחיר</th><td class="num">${n2(r.ratioSell)}</td></tr><tr><th>רח"ק לפי ברוטו עילי</th><td class="num">${n2(r.ratioGross)}</td></tr></tbody></table>
        <h3>המסחר: שלושה היקפים, שתי דרכים</h3>
        <table class="tb"><thead><tr><th></th>${mx[0].map((x) => `<th class="num">${n0(x.commerce)} מ"ר</th>`).join('')}</tr></thead>
        <tbody>${mx.map((row) => `<tr><th>${row[0].mode === 'add' ? 'נוסף למעטפת' : 'מחליף מגורים'}</th>${row.map((x) =>
          `<td class="num"><b>${n0(x.units)}</b> יח"ד, ברוטו ${n0(x.gross)}, יחס ${n2(x.ratioGross)}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <p>באותה מעטפת, מעבר מ־900 ל־2,000 מ"ר מסחר גורע <b>${lost} יחידות</b>. כמסחר נוסף, מספר היחידות נשמר והברוטו גדל.</p></section>

      <section><h2>5. פרוגרמה</h2>
        <table class="tb half"><thead><tr><th>סוג דירה</th><th>שיעור</th><th>יחידות</th><th>שטח ממוצע</th></tr></thead>
        <tbody>${mix.map((x) => `<tr><th>${x.name}</th><td class="num">${Math.round(x.share * 100)}%</td><td class="num">${x.count}</td><td class="num">${n0(x.size)}</td></tr>`).join('')}
          <tr class="sum"><th>דירות יזם</th><td></td><td class="num">${r.devUnits}</td><td class="num">${n0(p.avgDev)}</td></tr></tbody></table>
        <p>ועוד <b>${p.existingUnits}</b> דירות תמורה בשטח ממוצע של ${n0(r.returnArea / p.existingUnits)} מ"ר. חניה: <b>${n0(r.stalls)}</b> מקומות, ${n0(r.basement)} מ"ר, כ־<b>${r.basementFloors.toFixed(1)}</b> קומות מרתף. גדלי הדירות ויחס החניה הם הנחות, לא תקן.</p></section>

      <section><h2>6. חסמים ופעולות</h2>
        <table class="tb"><thead><tr><th>נושא</th><th>מה נדרש לברר בערוץ רשמי</th><th>מי</th></tr></thead>
        <tbody>${BARRIERS.map(([a, , c2, d]) => `<tr><th>${a}</th><td>${c2}</td><td>${d}</td></tr>`).join('')}</tbody></table></section>

      <section><h2>7. מסקנה</h2>
        <p>ההמלצה המלאה, הנימוקים והסיכונים מופיעים בראש המסמך. כאן מה שנשאר פתוח.</p>
        <ul class="plain">
          <li>התוצאות נשענות על ${c.fact || 0} עובדות, ${c.estimate} הערכות ו־${c.assumption} הנחות. <b>${openGates} מתוך ${GATES.length}</b> שערי ההחלטה עדיין פתוחים.</li>
          <li>היתרה בכל מקום כאן היא יתרה מותנית לפני מס, ולא רווח מאומת. ל־14 פריטי עלות אין עדיין סכום מאומת.</li>
        </ul>
        <h3>הערות האדריכלית</h3>
        <textarea id="notes" class="noprint" maxlength="4000" placeholder="הערות והסתייגויות שלך. הטקסט נשמר, ומודפס כחלק מהמסמך.">${state.notes || ''}</textarea>
        <p class="printonly notes">${(state.notes || 'אין הערות נוספות.').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>
        <h3>נתונים חסרים, ואיך משלימים</h3>
        <ul class="plain">${GATES.filter((_, i) => !state.gates[i]).map(([, who, out, need]) => `<li><b>${out}</b> (${who}): ${need}.</li>`).join('')}</ul>
      </section>
      <section><h2>8. מקורות</h2>
        <table class="tb"><thead><tr><th>מסמך</th><th>תאריך</th></tr></thead><tbody>${Object.values(DOCS).map(([n, d]) => `<tr><th>${n}</th><td>${d}</td></tr>`).join('')}</tbody></table>
        <p>שרטוטים, תשריטים, נספחי בינוי וההיתרים הסרוקים לא נקראו. הפירוט המלא, מסמך מול מסמך, במסך 1.4 באפליקציה.</p></section>
    </article>`;
}
