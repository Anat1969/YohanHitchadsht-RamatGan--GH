// המסלול: שמונה שלבים, מסך אחד לכל שאלה. כל מסך בנוי משלוש שכבות: השורה, הפירוט, המקור.
import { compute, mixBreak, commerceMatrix } from './model.js';
import { YA, engine, yaCalc, SCENARIOS, RATE_BASES, DEFAULTS, altRate, EST } from './ya.js';
import { COL } from './colors.js';
import { PRESETS, EXISTING, TIMELINE, BARRIERS, MIX_TYPES, LEVELS, CERTAINTY, GATES, STAGE_META, NB_DOCS, docsLine, CHANGELOG, BOOK_NEWS, APP_GOAL, STAGE_GOALS, EST_NOTES, ADOPTED, VERSION } from './data.js';
import { recParts, recHtml, archAlt, ARCH_ALTS } from './rec.js';
import { CRITERIA, ASSUMPTIONS, ranked, allLights, LIGHT_NAME, VERDICT, COMMON_GAP } from './lights.js';
import { allocTable, allocCase, ALLOC, ALLOC_RULES, TODAY } from './alloc.js';
import { siteMap, timeline, barriersHtml, altRow } from './pages.js';

const TOL = 0.005;
const n0 = (v) => Math.round(v).toLocaleString('he-IL');
const n2 = (v) => v.toFixed(2);
const pct = (v) => (v * 100).toFixed(1) + '%';
const esc = (t) => String(t).replace(/</g, '&lt;');
const LV = { 'עובדה': 'fact', 'הערכה': 'estimate', 'הנחה': 'assumption', 'פתוח': 'open' };
const mk = (level) => `<i class="lv ${LV[level] || level}" title="${level}"></i>`;
const fv = (f) => `${mk(f.level)}${typeof f.value === 'number' ? n0(f.value) : f.value}`;
const big = (v, l, cls = '') => `<div class="big ${cls}"><b>${v}</b><span>${l}</span></div>`;
const list = (a) => `<ul class="plain">${a.map((t) => `<li>${t}</li>`).join('')}</ul>`;
const tb = (head, rows, cls = '') => `<table class="tb ${cls}">${head ? `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;
const shapeOf = (a) => (a.floors.length === 2 && a.floors[1] <= 8 ? `מגדל של ${a.floors[0]} קומות ומבנה של ${a.floors[1]} קומות` : a.floors.join(' ועוד ') + ' קומות');
const toGen = '<a class="go sm" href="#/5/4">לשנות במחולל</a>';

// ---------- טעינת מודל הידע ----------
let K = null;
export async function loadKnowledge() {
  if (K) return K;
  const names = ['existing', 'planning', 'alternatives', 'economics', 'gaps', 'decisions', 'rights', 'neighbors'];
  const got = await Promise.all([...names.map((n) => fetch(`knowledge/model/${n}.json`).then((r) => r.json())), fetch('knowledge/sources/index.json').then((r) => r.json())]);
  K = Object.fromEntries(names.map((n, i) => [n, got[i]])); K.sources = got[names.length];
  return K;
}

// ---------- יתרונות, חסרונות ומשמעויות של חלופה, מחושבים מהמודל ----------
function verdict(p) {
  const r = compute(p), pro = [], con = [], mean = [];
  const top = Math.max(...p.buildings.map((b) => b.floors));
  (r.ratioSell <= p.farCap + TOL ? pro : con).push(`יחס לפי שטח סחיר ${n2(r.ratioSell)}, מול תקרה של ${n2(p.farCap)}`);
  (r.ratioGross <= p.farCap + TOL ? pro : con).push(`יחס לפי ברוטו עילי ${n2(r.ratioGross)}`);
  (r.margin >= p.target ? pro : con).push(`יתרה מותנית <span dir="ltr">${pct(r.margin)}</span> בתרחיש ה${YA.scenarios[p.scen].name.toLowerCase()}, מול סף של ${Math.round(p.target * 100)}%`);
  (r.basementFloors <= 4 ? pro : con).push(`כ־${r.basementFloors.toFixed(1)} קומות מרתף ל־${n0(r.stalls)} חניות`);
  (r.coverage <= 0.5 ? pro : con).push(`תכסית ${Math.round(r.coverage * 100)}%`);
  mean.push(top <= 10 ? 'גובה של עד 10 קומות מתאים למסלול ההיתרים הנפרדים, שמוגבל ב־1,650 מ"ר לאיחוד.' : `גובה של ${top} קומות מחייב תכנית מפורטת, והיא נשענת על רג/1 שעדיין בהליך.`);
  mean.push(`מכפיל של ${(r.totalUnits / p.existingUnits).toFixed(2)} על ${p.existingUnits} דירות קיימות. התקדים ברחוב: כ־3.21.`);
  mean.push(`על בסיס השכנים: רח"ק ברוטו ${n2(r.farLandGross)} ו־${r.densityLandGross.toFixed(1)} יחידות לדונם. אצלם 7.40 עד 7.89, ו־50.2 עד 58.4.`);
  return { r, pro, con, mean, top };
}

function altScreen(i) {
  return {
    name: `חלופה ${i + 1}`, family: 'alt', mini: (c) => (c.state.saved[i] ? { focus: 'site', params: c.state.saved[i].params, label: `חלופה ${i + 1}` } : { focus: 'site', params: PRESETS.find((x) => x.id === ARCH_ALTS[i].id).params, label: `חלופה ${i + 1} · ${ARCH_ALTS[i].id} יחידות` }),
    q: 'מה החלופה הזו נותנת, מה היא עולה, ומה היא מחייבת?', docs: ['ya', 'est', 'studio', 'nb', 'book'], upd: '30.12.2026',
    title: (c) => { const s = c.state.saved[i]; if (!s) return archAlt(i, view(c)).title; const r = compute(s.params); return `חלופה ${i + 1}: <b>${n0(r.totalUnits)} יחידות</b>, ${r.ratioGross > s.params.farCap + TOL ? 'חורגת לפי ברוטו' : 'עומדת בתקרה בשתי ההגדרות'}`; },
    lead: (c) => {
      const s = c.state.saved[i];
      if (!s) { const v = view(c), { A, L, al, good, bad } = archAlt(i, v), cl = (c2) => `${dot(c2.light)}<b>${c2.name}</b> ${c2.text}`;
        return `<div class="altc lt-${L.overall}"><div class="altn">${i + 1}</div><div class="altd"><b>${A.role}</b><span>${shapeOf(L.a)}</span><span>${n0(L.a.com)} מ"ר מסחר, ${Math.round(A.pub * 100)}% מהקרקע לציבור</span></div>
          <div class="bigs">${big(A.id, 'יחידות')}${big(L.cells[0].text, 'יח"ד לדונם')}${big(L.cells[1].text, 'רח"ק ברוטו')}${big(`<span dir="ltr">${pct(al.on)}</span>`, 'יתרה על העלות')}${big(al.lv.toFixed(1), A.pub > 0.1 ? 'קומות מרתף, עם ההקצאה' : 'קומות מרתף')}</div></div>
          <p class="bl">${dot(L.overall)}${L.line}</p>
          <div class="pc"><div><h3>מה עובד, לפני ההקצאה</h3>${good.length ? list(good.map(cl)) : '<p class="mid">אין קריטריון ירוק.</p>'}</div>
            <div><h3>מה פתוח או נכשל</h3>${bad.length ? list(bad.map(cl)) : '<p class="mid">אין.</p>'}</div>
            <div><h3>למה היא כאן</h3><p>${A.why}.</p><p class="small">הרמזור: תרחיש ריאלי, ${YA.rates[v.rate].name}, ${v.exist} דירות קיימות. סף של 16% ורצועה צהובה של 2 נקודות. הנימוקים במסך <a href="#/5/5">5.5</a>.</p>
              <p class="small">אלה שלוש החלופות שעולות מהניתוח. חלופה שתישמר במחולל תחליף אותה כאן. <button class="go sm" data-start="${PRESETS.findIndex((x) => x.id === A.id)}">פתיחה במחולל</button></p></div></div>`; }
      const v = verdict(s.params);
      return `<div class="altc"><div class="altn">${i + 1}</div><div class="altd">${c.mini(s.params)}<b>${esc(s.name)}</b>
          <span>${s.params.buildings.filter((b) => b.floors > 0).map((b) => b.floors).join(' ועוד ')} קומות</span>
          <button class="go sm" data-open="${i}">פתיחה במחולל</button></div>
        <div class="bigs">${big(n0(v.r.totalUnits), 'יחידות')}${big(n0(v.r.gross), 'מ"ר ברוטו עילי')}${big(n2(v.r.ratioGross), 'יחס ברוטו', v.r.ratioGross > s.params.farCap + TOL ? 'bad' : 'ok')}${big(`<span dir="ltr">${pct(v.r.margin)}</span>`, 'יתרה על העלות', v.r.margin < 0 ? 'bad' : '')}</div></div>
        <div class="pc"><div><h3>יתרונות</h3>${v.pro.length ? list(v.pro) : '<p class="mid">אין, לפי המדדים שנבדקו.</p>'}</div>
          <div><h3>חסרונות</h3>${v.con.length ? list(v.con) : '<p class="mid">אין, לפי המדדים שנבדקו.</p>'}</div>
          <div><h3>משמעויות</h3>${list(v.mean)}</div></div>`;
    },
    src: 'חישוב המחולל, והכלכלה במנוע בגרסה 3.2 מיום 27.12.2026. ספי ההשוואה הם הנחות: תקרת הרח"ק, סף היתרה, 4 מרתפים ותכסית של 50%.', level: 'הנחה',
  };
}


// ---------- שבע החלופות של גרסה 3.2, כפי שנמסרו: היחידות קבועות, והתרחיש, בסיס העלויות ומספר הדירות הקיימות לפי המחולל ----------
const view = (c) => ({ scen: c.state.params.scen || YA.defaultScenario, rate: c.state.params.rate || DEFAULTS.rate, exist: c.state.params.existingUnits === 47 ? 47 : 48 });
const NB = YA.benchmarks, nbRange = (k) => [Math.min(...NB.map((b) => b[k])), Math.max(...NB.map((b) => b[k]))];
const within = (v, [lo, hi]) => (v > hi + 0.005 ? 'bad' : v < lo - 0.005 ? '' : 'ok');
const bal = (v) => `<span dir="ltr">${pct(v)}</span>`;

// ---------- הרמזור על המסך: שורה תחתונה, כרטיס לכל חלופה, ומטריצה של חלופות מול קריטריונים ----------
const dot = (l, t = '') => `<i class="lt ${l}" title="${LIGHT_NAME[l]}${t ? ': ' + t : ''}"></i>`;
export function bottomLine(v) {
  const R = ranked(v), g = R.filter((l) => l.overall === 'g'), y = R.filter((l) => l.overall === 'y' && !l.a.hist), r = R.filter((l) => l.overall === 'r' && !l.a.hist);
  const first = g[0] || y[0];
  if (!first) return 'השורה התחתונה: <b>אף חלופה אינה ראויה לקידום</b> בהנחות האלה';
  return `השורה התחתונה: ${g.length ? '' : '<b>אין חלופה ירוקה.</b> '}לקדם את <b>${first.id}</b>${g.length ? '' : ' בתנאים'}${y.filter((l) => l !== first).length ? `, עם ${y.filter((l) => l !== first)[0].id} כגיבוי` : ''}${r.length ? `, ולא את ${r.map((l) => l.id).join(' ו־')}` : ''}`;
}
export function lightsHtml(v, compact = false) {
  const R = ranked(v), A = allLights(v);
  const cards = `<div class="lights">${R.map((l, i) => `<div class="lc ${l.overall}"><span class="lr">${i + 1}</span><b>${l.id}</b><em>${VERDICT[l.overall]}</em><p>${l.line.replace(/^[^:.]+[:.]\s*/, '')}</p></div>`).join('')}</div>`;
  if (compact) return cards + `<p class="small assume"><b>הנחות המוצא:</b> תרחיש ריאלי, ${YA.rates[v.rate].name}, ${v.exist} דירות קיימות. סף של 16% עם רצועה צהובה של 2 נקודות. אדום בצפיפות, ברח"ק או ביתרה הריאלית פוסל. הספים שלי, והנימוק לכל אחד במסך <a href="#/5/5">5.5</a>.</p>`;
  return `${cards}
    <div class="lmxw"><table class="tb lmx"><thead><tr><th>חלופה</th>${CRITERIA.map((k) => `<th title="${k.what}. ${k.rule}.">${k.name}${k.gate ? '<small>סף</small>' : ''}</th>`).join('')}<th>עדיפות</th></tr></thead><tbody>
      ${R.map((l) => `<tr><th>${l.id}<small>${l.a.floors.join(' + ')} ק׳</small></th>${l.cells.map((k) => `<td class="lx ${k.light}" title="${k.what}">${k.text}</td>`).join('')}<td class="lx ${l.overall} lo">${R.findIndex((q) => q.id === l.id) + 1}. ${VERDICT[l.overall]}</td></tr>`).join('')}</tbody></table></div>
    <p class="mark">${COMMON_GAP}</p>
    <p class="small">תרחיש ריאלי, עלויות לפי <b>${YA.rates[v.rate].name}</b>, <b>${v.exist}</b> דירות קיימות. ${toGen} · ירוק: עומד. צהוב: גבולי. אדום: נופל. העמודות המסומנות "סף" פוסלות חלופה כשהן אדומות.</p>
    <h3>הנחות המוצא של הרמזור, ולמה</h3>
    ${tb(['מה קבעתי', 'הכלל', 'למה'], [...ASSUMPTIONS, ...CRITERIA.map((k) => [`${k.name}${k.gate ? '<small>קריטריון סף</small>' : ''}`, `${k.what}. ${k.rule}`, `${k.why}<small>${k.src}</small>`])])}`;
}

// ---------- מסך 5.6: הקצאת קרקע לציבור, 15% עד 28% ----------
const pc0 = (v) => Math.round(v * 100) + '%', pc1b = (v) => (v * 100).toFixed(1) + '%';
function allocLine(id, v) {
  const u = ALLOC.map((p) => allocCase(id, p, 'units', v)), d = ALLOC.map((p) => allocCase(id, p, 'depth', v));
  const ok = u.filter((c) => c.overall !== 'r'), top = ok[ok.length - 1], bad = u.find((c) => c.overall === 'r');
  if (!top) return `ב־${id}, <b>אף שיעור הקצאה אינו עובר</b> בלי לוותר על דירות`;
  return `ב־${id} אפשר להקצות <b>עד ${pc0(top.pct)} בלי לאבד דירה</b>, במחיר של ${top.lv.toFixed(1)} קומות מרתף במקום ${top.lv0.toFixed(1)}`;
}
function publicScreen() {
  const lead = (c) => ranked(view(c)).filter((l) => !l.a.hist)[0].id;
  return {
    name: 'קרקע לציבור', mini: (c) => { const id = lead(c); return { focus: 'site', params: PRESETS.find((x) => x.id === id).params, label: `${id} יחידות` }; },
    q: 'מה קורה לחלופה המובילה כשמקצים 15% עד 28% מהקרקע לציבור?',
    title: (c) => 'השורה התחתונה: ' + allocLine(lead(c), view(c)),
    lead: (c) => { const v = view(c), id = lead(c), rows = allocTable(id, v), cell = (l, t) => `<td class="lx ${l}">${t}</td>`;
      const cards = ALLOC.map((p) => { const a = allocCase(id, p, 'units', v), b = allocCase(id, p, 'depth', v), best = 'gyr'.indexOf(a.overall) <= 'gyr'.indexOf(b.overall) ? a : b;
        return `<div class="lc ${best.overall}"><b>${pc0(p)}</b><em>${best.overall === 'r' ? 'לא בלי שינוי בבינוי' : best.overall === 'g' ? 'אפשרי' : 'אפשרי בתנאים'}</em>
          <p>שומרים על ${a.units} דירות: ${a.lv.toFixed(1)} קומות מרתף ותכסית ${pc0(a.cover)}.</p><p>שומרים על עומק המרתף: ${b.units} דירות, ${b.lost} פחות, ויתרה של ${pc1b(b.on)}.</p></div>`; }).join('');
      return `<div class="lights three">${cards}</div>
        <div class="lmxw"><table class="tb lmx"><thead><tr><th>לציבור</th><th>מה שומרים</th><th>נשאר לבנייה</th><th>דירות</th><th>קומות במגדל</th><th>לציבור</th><th>מרתף</th><th>תכסית</th><th>יתרה</th><th>סיכום</th></tr></thead><tbody>
          ${rows.map((r, i) => `<tr><th>${i ? pc0(r.pct) : pc1b(r.pct) + '<small>היום</small>'}</th><td>${i ? (r.mode === 'units' ? 'את הדירות' : 'את עומק המרתף') : 'רצועת הדרך בלבד'}</td><td class="num">${n0(r.net)} מ"ר</td><td class="num">${r.units}${r.lost ? `<small>${r.lost} פחות</small>` : ''}</td><td class="num">${r.floors}</td>
            ${cell(r.L.pub, pc0(r.pct))}${cell(r.L.bsmt, r.lv.toFixed(1))}${cell(r.L.cover, pc0(r.cover))}${cell(r.L.econ, pc1b(r.on))}<td class="lx ${r.overall} lo">${r.overall === 'g' ? 'אפשרי' : r.overall === 'y' ? 'בתנאים' : 'לא'}</td></tr>`).join('')}</tbody></table></div>
        <p class="mark"><b>מה למדנו:</b> ההקצאה כמעט אינה משנה את היתרה, כל עוד מספר הדירות נשמר. המחיר שלה פיזי: פחות קרקע לאותה מסה ולאותו מרתף. לכן מה שמכריע הוא עומק המרתף ותקן החניה, ולא הכלכלה.</p>
        <h3>הנחות המוצא של הרמזור כאן, ולמה</h3>${tb(['קריטריון', 'הכלל', 'למה'], ALLOC_RULES)}
        <p class="small">חלופה ${id}, תרחיש ריאלי, עלויות לפי <b>${YA.rates[v.rate].name}</b>, <b>${v.exist}</b> דירות קיימות. ההקצאה מחושבת מהשטח הרשום, 3,314 מ"ר, כמו אצל השכנים. ${toGen}</p>`; },
    more: (c) => { const v = view(c), ids = ranked(v).filter((l) => !l.a.hist).map((l) => l.id);
      return `<h3>אותה בדיקה, בכל החלופות שאינן ייחוס</h3>${tb(['חלופה', ...ALLOC.flatMap((p) => [`${pc0(p)}, שומרים דירות`, `${pc0(p)}, שומרים מרתף`])], ids.map((id) => [id, ...ALLOC.flatMap((p) => ['units', 'depth'].map((m) => { const r = allocCase(id, p, m, v); return `${dot(r.overall)}${m === 'units' ? r.lv.toFixed(1) + ' קומות מרתף' : r.units + ' דירות, ' + pc1b(r.on)}`; }))]))}
        <h3>מה החישוב מניח, ומה הוא אינו בודק</h3>${list(['המסה אינה מצטמצמת מעצמה כשהקרקע קטנה. זו ההנחה של המנוע, והיא דורשת סקיצה: עומק המגרש כ־34 מטר בלבד.', 'כיסוי המרתף נשאר 62% מהשטח שנותר, ושטח המרתף למקום חניה נשאר 40 מ"ר. שניהם לא אומתו.', 'החישוב אינו מתמחר את בניית השטח הציבורי על הקרקע המוקצית, ואינו בודק אם הקרקע רציפה ושמישה.', 'מיקום ההקצאה לא נקבע. הקצאה בחזית מקצרת את המסחר, והקצאה בעורף מצמצמת את המרתף.', 'תקן חניה נמוך יותר, 0.8 מקום לדירה, מחזיר את המרתף לארבע קומות, אבל מוריד את היתרה. זה אותו ויכוח כמו בעמודת החניה ברמזור.'])}
        <h3>מה קיבלו השכנים</h3>${tb(['תכנית', 'קרקע לציבור', 'צפיפות, יח"ד לדונם'], [['קריניצי ונחלת יוסף, רג/1875', '15.5%', '57.6'], ['קריניצי 52–54 והזיתים 16', '28.0%', '50.2'], ['הרצל וקריניצי, רג/1881', '59.4%', '58.4']])}`; },
    src: 'רגישות לגריעת קרקע מסטודיו התכנון של היזם, גרסה 8.2, מיום 29.12.2026, שחושבה כאן מחדש במנוע 3.2. הטווח של 15% עד 28% מהבחינה האדריכלית, ספר הפרויקט עמ׳ 13. שתי הדרכים והספים הם שלי.', level: 'הנחה',
    docs: ['ya', 'studio', 'book', 'nb'], upd: '30.12.2026',
  };
}
function sevenScreen() {
  return {
    name: 'שבע החלופות', mini: (c) => { const id = ranked(view(c))[0].id; return { focus: 'site', params: PRESETS.find((x) => x.id === id).params, label: `${id} יחידות, ראשונה בעדיפות` }; },
    q: 'מה נותנת כל אחת משבע החלופות, ואיפה היא ביחס לשכנים?',
    title: (c) => bottomLine(view(c)),
    lead: (c) => lightsHtml(view(c)),
    more: (c) => { const v = view(c), fr = nbRange('farGross'), dr = nbRange('densGross'), F = YA.focus;
      const data = `<table class="tb cmp"><thead><tr><th>חלופה</th><th>בינוי</th><th>מסחר</th><th>רח"ק ברוטו</th><th>יח"ד לדונם</th><th>יתרה על העלות</th></tr></thead><tbody>
        ${YA.alts.map((a) => { const x = yaCalc(a.id, v), irr = x.f.irrE;
          return `<tr class="${a.lead ? 'mine' : ''}"><th>${a.id}<small>${a.role}</small></th><td class="nw">${a.floors.join(' + ')} ק׳<small>${Math.round(a.heightM)} מ׳, תכסית ${a.coveragePct}%</small></td><td>${n0(a.com)}</td>
            <td class="num ${within(x.farG, fr)}">${n2(x.farG)}</td><td class="num ${within(x.densG, dr)}">${x.densG.toFixed(1)}</td>
            <td class="num ${x.onCost < 0 ? 'bad' : x.onCost >= YA.base.target ? 'ok' : ''}">${bal(x.onCost)}<small>תשואה להון ${irr == null || irr < 0 ? 'שלילית' : bal(irr)}</small></td></tr>`; }).join('')}
        <tr><th>השכנים<small>שלוש תכניות, אף אחת לא אומתה כתקפה</small></th><td class="nw">18 עד 40 ק׳<small>68 עד 155 מ׳</small></td><td class="nw">150 עד 525</td><td class="num">${n2(fr[0])} עד ${n2(fr[1])}</td><td class="num">${dr[0]} עד ${dr[1]}</td><td class="num">15.3%<small>בתכנית אחת</small></td></tr></tbody></table>
        <p class="mark">תרחיש <b>${YA.scenarios[v.scen].name}</b>, עלויות לפי <b>${YA.rates[v.rate].name}</b>, <b>${v.exist}</b> דירות קיימות. ${toGen}</p>
        <p class="small">רח"ק וצפיפות על אותו בסיס של השכנים: ברוטו עילי ויחידות, חלקי השטח הרשום, 3,314 מ"ר.</p>`;
      const sc = tb(['יתרה על העלות', ...SCENARIOS.map(([, n]) => n)], F.flatMap((id) => RATE_BASES.map(([rk, rn]) => [`${id}<small>${rn}</small>`, ...SCENARIOS.map(([k]) => { const o = yaCalc(id, { ...v, scen: k, rate: rk }).onCost; return `<span class="${o < 0 ? 'bad' : o >= YA.base.target ? 'ok' : ''}">${bal(o)}</span>`; })])));
      const ex = tb(['דירות קיימות', ...F], [47, 48].map((e) => [String(e), ...F.map((id) => bal(yaCalc(id, { ...v, exist: e }).onCost))]), 'half');
      const R = allLights(v), nis = (x) => n0(Math.round(x / 10) * 10);
      return `<h3>מרווח הביטחון במחיר המכירה</h3>${tb(['חלופה', 'מחיר לסף של 16%', 'מחיר לאיזון', 'המרווח מהמחיר בתרחיש'], R.map((l) => [l.id, `${nis(l.pTh)} ש"ח למ"ר`, `${nis(l.pBe)} ש"ח למ"ר`, `<span class="${l.cushion >= 0 ? '' : 'bad'}" dir="ltr">${(l.cushion * 100).toFixed(1)}%</span>`]))}
        <p class="small">המחיר בתרחיש הריאלי: 40,000 ש"ח למ"ר, כולל מע"מ. המרווח אומר בכמה המחיר יכול לרדת לפני שהיתרה יורדת מהסף. החישוב אומץ מהמודל האינטראקטיבי של היזם.</p>
        <h3>תמחור לפי גובה המבנה, מול המנוע של היזם</h3>${tb(['חלופה', 'בינוי', 'תעריף משוקלל למ"ר עילי', 'יתרה לפי גובה', 'יתרה ב־7,900 לכל השטח', 'ההפרש בעלות'], R.map((l) => { const h = yaCalc(l.id, { ...v, scen: 'real', rate: 'cham_h' }), f = yaCalc(l.id, { ...v, scen: 'real', rate: 'cham_pure' }); return [l.id, l.a.text, `${n0(altRate(l.id))} ש"ח`, bal(h.onCost), bal(f.onCost), Math.abs(h.cost - f.cost) < 1 ? 'אין' : `${((f.cost - h.cost) / 1e6).toFixed(1)} מ׳ ש"ח`]; }))}
        <p class="small">אומדן לשכת השמאים, יוני 2026, רמת גן וגבעתיים: ${n0(EST.tall)} ש"ח למ"ר בבניין רב קומות, מעל ${EST.hHigh} מטר. ${n0(EST.high)} בבניין גבוה, עד ${EST.hHigh} מטר. ${n0(EST.low)} בבניין נמוך, עד ${EST.hLow} מטר. הגובה מחושב לפי ${EST.ground} מטר לקומת הקרקע ו־${EST.floor} מטר לקומה. המנוע של היזם לא שונה: הוא מקבל תעריף משוקלל לפי שטח.</p>
        <h3>הנתונים של שבע החלופות</h3>${data}
        <h3>אותן חלופות, בחמישה תרחישים ובשני בסיסי עלויות</h3>${sc}
        <p class="mark">${YA.scopeNote}</p>
        <h3>47 או 48 דירות קיימות</h3>${ex}<p class="small">${YA.paramNotes.exist.note}.</p>
        <h3>חניה ומרתף</h3><p>${YA.parkNote} ${YA.basementNote}.</p>
        <h3>פריטי עלות שאין להם סכום</h3>${list(YA.missingCosts)}
        <h3>שאלות פתוחות, ומי עונה</h3>${tb(['מי', 'מה'], YA.questions.map((q) => [q.role, q.text]))}
        <h3>מה למדנו מהשכנים</h3>${list(YA.nbLesson)}
        <h3>מה התחדש בספר הפרויקט</h3>${tb(['נושא', 'מה נאמר', 'איפה', 'מעמד'], BOOK_NEWS)}
        <h3>מה אומר אומדן לשכת השמאים, יוני 2026</h3>${tb(['נושא', 'מה נמצא', 'מעמד'], EST_NOTES)}
        <h3>מה אומץ מהמודלים של היזם</h3>${tb(['פיצ׳ר', 'מאיפה', 'מה נעשה'], ADOPTED)}`; },
    src: 'מנוע החישוב בגרסה 3.2 וקובץ הפרויקט מיום 27.12.2026, וספר הפרויקט מאותו יום. התוצאות זהות ל־140 מקרי הייחוס שנמסרו. הרמזור הוא כלי סינון שספיו הנחות. יתרה מותנית לפני מס: לא רווח מאומת, לא שומה ולא זכות.', level: 'הנחה',
  };
}

// מנופים: מה מזיז את היתרה של חלופה, ובכמה נקודות אחוז
function leverRows(id, v) {
  const x0 = yaCalc(id, v);
  return YA.levers.map((lv) => { const x = yaCalc(id, { ...v, ...engine.leverOver(lv, x0.p) }); return { ...lv, d: (x.onCost - x0.onCost) * 100 }; }).sort((a, b) => b.d - a.d);
}

const K0 = (k) => ({ toString: () => K[k].source }); // מקור שנקרא ממודל הידע בזמן ההצגה

// שורות ההשוואה: שלוש התכניות הסמוכות ושלוש נקודות הייחוס של המתחם, על שטח ברוטו ושטח בנייה כולל
function cmpRows() {
  const s = K.neighbors.site, d = s.areaGross / 1000;
  const nb = K.neighbors.plans.map((p) => ({ name: `${p.id}<small>${p.name}</small>`, floors: p.floors.value, units: p.units.value, upd: p.units.value / (p.areaGross.value / 1000), m2d: p.areaAbove.value / (p.areaGross.value / 1000),
    mult: p.units.value / p.existingUnits.value, pub: Math.round(p.publicLandPct.value), com: p.commerce, emp: p.employment || 'אין', col: COL[p.id] }));
  const mine = PRESETS.filter((x) => !x.hist).map((x) => { const r = compute(x.params); return { mine: true, name: `המתחם, ${x.name} יחידות<small>${x.shape}</small>`, floors: Math.max(...x.params.buildings.map((b) => b.floors)), units: r.totalUnits, upd: r.totalUnits / d, m2d: r.gross / d,
    mult: r.totalUnits / s.existingUnits, pub: Math.round(s.publicLandPct), com: x.params.commerce, emp: 'אין', col: COL.site }; });
  return [...nb, ...mine];
}
function gapRows() {
  const P = K.neighbors.plans, R = cmpRows().filter((r) => r.mine), rng = (a) => `${Math.min(...a)} עד ${Math.max(...a)}`;
  return [
    ['גובה', `${rng(R.map((r) => r.floors))} קומות`, `${rng(P.map((p) => p.floors.value))} קומות`, 'המגדל כבר בטווח השכנים, ומתחת לגבוה שבהם'],
    ['יחידות לדונם ברוטו', rng(R.map((r) => Math.round(r.upd))), rng(P.map((p) => Math.round(p.units.value / (p.areaGross.value / 1000)))), '202 מעל כל השכנים. 175 עד 190 בתוך הטווח'],
    ['מכפיל על הקיים', `${Math.min(...R.map((r) => r.mult)).toFixed(2)} עד ${Math.max(...R.map((r) => r.mult)).toFixed(2)}`, `${Math.min(...P.map((p) => p.units.value / p.existingUnits.value)).toFixed(2)} עד ${Math.max(...P.map((p) => p.units.value / p.existingUnits.value)).toFixed(2)}`, 'בטווח של השכנים'],
    ['קרקע לציבור', `${K.neighbors.site.publicLandPct}%, דרך בלבד`, `${rng(P.map((p) => Math.round(p.publicLandPct.value)))}%`, 'הפער הגדול ביותר. הקצאה תידרש'],
    ['מסחר', `${rng(R.map((r) => r.com))} מ"ר`, `${rng(P.map((p) => p.commerce))} מ"ר`, 'המתחם כבר מציע יותר מהשכנים'],
    ['תעסוקה', 'אין', 'אין, באף אחת', 'אין תקדים בסביבה'],
    ['דיור בהישג יד', 'אין', '32 יחידות בתכנית אחת, אין בשתיים', 'עשוי להידרש כתמורה לגובה'],
    ['יתרה יזמית', 'סף של 16% במחולל', '15.3% מול רף של 16%, בתכנית אחת', 'אותו רף. 185 ו־190 עוברות אותו רק בתרחיש הריאלי'],
  ];
}

// ---------- השלבים והמסכים ----------
export const STAGES = [
  { name: 'התחלה', screens: [
    { name: 'כריכה', host: 'cover' },
    { name: 'הפנייה', q: 'מה התבקש?', title: () => 'ארבע שאלות, שבעה תוצרים, ו<b>מספר יחידות שאסור לקבע מראש</b>',
      lead: () => `<ol class="qs">${K.decisions.questions.map((x) => `<li>${x.text}</li>`).join('')}</ol>`,
      more: () => tb(['תוצר מבוקש', 'עונה על', 'איפה במסלול'], K.decisions.deliverables.map((d, i) => [d.name, d.answers.map((a) => 'שאלה ' + a.slice(1)).join(', '),
        ['<a href="#/2/4">2.4</a>', '<a href="#/2/2">2.2</a>', '<a href="#/5/1">שלב 5</a>', '<a href="#/4/2">4.2</a>', '<a href="#/4/3">4.3</a>', '<a href="#/3/4">3.4</a>', '<a href="#/6/4">6.4</a>'][i]])),
      src: 'בקשה לבדיקת היתכנות אדריכלית (D06), עמ׳ 1 ו־2.', level: 'עובדה' },
    { name: 'גבולות הבחינה', q: 'מה מותר ומה לא, ואיך קוראים את המספרים?', title: () => 'בחינה מקצועית בלבד: <b>כל מספר כאן הוא תרחיש</b>, לא זכות',
      lead: () => { const c = Object.values(CERTAINTY).reduce((a, [l]) => ((a[l] = (a[l] || 0) + 1), a), {});
        return `<div class="two"><div><h3>הגבולות</h3>${list(K.decisions.boundaries)}</div><div><h3>ארבע רמות ודאות</h3>
          <ul class="lvlist">${Object.entries(LEVELS).map(([k, v]) => `<li><i class="lv ${k}"></i><b>${v.name}</b> ${v.note}</li>`).join('')}</ul>
          <p class="mark">המחולל נשען היום על ${c.fact || 0} עובדות, ${c.estimate || 0} הערכות ו־${c.assumption || 0} הנחות.</p></div></div>`; },
      more: () => `<h3>עקרונות העבודה</h3>${list(K.decisions.principles)}<p><b>החלטת הביניים:</b> ${K.decisions.interimDecision.value}. ${K.decisions.interimDecision.note}.</p>`,
      src: 'התיק המאוחד (D02), עמ׳ 1 ו־8.', level: 'עובדה' },
    { name: 'המקורות', q: 'על מה נשענים, ומה עוד לא נקרא?', title: () => `<b>${K.sources.driveRead.opened} מסמכי מקור נפתחו</b>, והשרטוטים עדיין לא נקראו`,
      lead: () => { const d = K.sources.derived, rd = d.filter((x) => x.status.startsWith('נקרא במלואו')).length;
        return `<div class="bigs">${big(K.sources.driveRead.opened, 'מסמכים נפתחו בדרייב')}${big(K.sources.driveRead.textRead, 'מהם נקרא הטקסט', 'ok')}${big(K.sources.driveRead.graphicUnread, 'שרטוטים, סריקות ותמונות שלא נקראו', 'bad')}${big(`${rd} מתוך ${d.length}`, 'מסמכים מעובדים שנקראו')}</div>
          <p class="mark">התקנונים, דפי המידע וחוות הדעת נקראו מהמקור. התשריטים, נספחי הבינוי וההיתרים הסרוקים עדיין לא: הכלי אינו מחזיר תוכן חזותי.</p>`; },
      more: () => tb(['מנת קריאה', 'מסמכים', 'מה נקרא ומה לא'], K.sources.driveRead.batches) + tb(['תיקייה בארכיון', 'קבצים'], Object.entries(K.sources.totals.byFolder).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v]), 'half')
        + tb(['מסמך מעובד', 'תפקיד', 'מצב'], K.sources.derived.map((x) => [`${x.id} · ${x.title}`, x.role, x.status])),
      src: 'קריאת תיקיית הדרייב ב־23.12.2026. הספירה היא הערכה. הארכיון הדחוס, 184 קבצים, לא נפתח.', level: 'הערכה' },
  ] },
  { name: 'מצב קיים', family: 'existing', screens: [
    { name: 'המתחם', mini: () => ({ focus: 'site' }), q: 'איפה, כמה שטח, ומה הקו הכחול?', title: () => '<b>3,314 מ"ר רשומים</b>, 3,058 נטו משוער, ו־49 מ"ר שאיש לא מדד',
      lead: () => `<figure class="smap">${siteMap()}</figure>`,
      more: () => { const s = K.existing.site; return tb(['נתון', 'ערך', 'הערה'], [['שטח רשום', fv(s.registeredArea), ''], ['רצועת דרך', fv(s.roadStrip), s.roadStrip.note], ['נטו משוער', fv(s.netArea), s.netArea.note],
        ['במערכת העירונית', fv(s.gisArea), s.gisArea.note], ['חזית לרחוב, מטר', fv(s.frontage), s.frontage.note], ['עומק, מטר', fv(s.depth), s.depth.note], ['חלקה 404', mk(s.parcel404.level), s.parcel404.value + '. ' + s.parcel404.note]]); },
      src: 'התיק המאוחד (D02), עמ׳ 2 ו־3. הקו הכחול ראשוני ואינו מדידה.', level: 'הערכה' },
    { name: 'מפה תלת־ממדית', host: 'map3d' },
    { name: 'שלושת הבניינים', mini: () => ({ focus: 'site' }), q: 'מה עומד היום, בניין אחר בניין?', title: () => 'שלושה בניינים, <b>47 דירות</b> לצורך חישוב בלבד',
      lead: () => `<div class="cards3">${K.existing.buildings.map((b) => `<div class="bc"><h3>${b.address}</h3><span>חלקה ${b.parcel}</span>
        <b>${fv(b.units)}</b><span>יחידות</span><b>${fv(b.unitArea)}</b><span>מ"ר דירות</span><p>${b.floors.value || 'גובה לא ידוע'}</p></div>`).join('')}</div>`,
      more: () => tb(['כתובת', 'רשום', 'נטו', 'ממוצע לדירה', 'הערת המקור', 'היתרים'], K.existing.buildings.map((b) => [b.address, fv(b.registered), fv(b.net), b.avgUnit ? fv(b.avgUnit) : 'לא ידוע', b.units.note || b.basis || '', b.permits || 'אין בתיק']))
        + `<p class="small">${K.existing.totals.units.note}. שטח רשום אינו בהכרח שטח מזכה.</p>`,
      src: 'נסחים מיום 21.12.2026 (S01 עד S03), דרך התיק המאוחד, עמ׳ 2.', level: 'עובדה' },
    { name: 'רישום וקניין', q: 'איך רשומים הבניינים, ומה עובר לשלב המשפטי?', title: () => 'שני בתים משותפים ומושע אחד: <b>בבניין 47 אין דירות רשומות</b>',
      lead: () => `<div class="cards3">${K.existing.buildings.map((b) => `<div class="bc"><h3>${b.address}</h3><b class="reg">${b.registration}</b><p>${b.units.note || b.units.value + ' תתי חלקות'}</p></div>`).join('')}</div>`,
      more: () => `<h3>נושאים לשלב המשפטי</h3>${list(K.existing.legalStage.items)}<p class="small">${K.existing.legalStage.note}</p>`,
      src: 'התיק המאוחד (D02), עמ׳ 2. הנסחים המרוכזים אינם תחליף לנסחים מלאים.', level: 'עובדה' },
    { name: 'התכנון החל', q: 'מה בתוקף, ומה עדיין בהליך?', title: () => 'מה שבתוקף נותן <b>130% וארבע קומות</b>, וכל השאר תלוי בתכנית חדשה',
      lead: () => { const P = K.planning.plans, inF = P.filter((p) => !/בהליך|לא נבדקה|לפי גרוק/.test(p.status.value)), rest = P.filter((p) => !inF.includes(p));
        const col = (t, a, cls) => `<div class="pcol ${cls}"><h3>${t}</h3>${a.map((p) => `<p><b>${p.id}</b> ${p.meaning}.</p>`).join('')}</div>`;
        return `<div class="two">${col('בתוקף', inF, 'in')}${col('בהליך או לא נבדק', rest, 'out')}</div><p class="mark">${K.planning.principle}</p>`; },
      more: () => tb(['תכנית', 'מעמד', 'תחולה', 'תוכן'], K.planning.plans.map((p) => [`${p.id}<small>${p.number || ''}</small>`, fv(p.status) + (p.status.note ? `<small>${p.status.note}</small>` : ''), p.applies, p.content])),
      src: 'דפי המידע מיום 21.12.2026 והוראות התכניות, שנקראו מהמקור. התשריטים לא נקראו.', level: 'עובדה' },
    { name: 'הזכויות היום', q: 'מה מותר לבנות היום, בכל חלקה בנפרד?', title: () => 'היום מותר <b>ארבע עד שבע קומות</b> בכל חלקה, בלי קשר בין השלוש',
      lead: () => tb(['חלקה', 'ייעוד', 'אחוזי בנייה', 'קומות', 'צפיפות', 'קווי בניין', 'רצועת דרך'], K.rights.parcels.map((p) => [`${p.address}<small>חלקה ${p.parcel}, ${n0(p.registered)} מ"ר</small>`, p.zoning, p.percent, p.floors, p.density, p.lines, p.road]))
        + `<p class="mark">${K.rights.g100.name}, ${K.rights.g100.status}, מעגנת את ההקלות כזכות. ${K.rights.g100.limit}</p>`,
      more: () => `<div class="two"><div><h3>מה מוסיפה ${K.rights.g100.name}</h3>${list(K.rights.g100.adds)}</div><div><h3>מגבלות</h3>${list(K.rights.restrictions)}</div></div><p>${K.rights.unused}</p>`,
      src: K0('rights'), level: 'עובדה' },
    { name: 'מגבלות השטח', q: 'מה מגביל את העומק ואת הרוחב?', title: () => 'שלוש מגבלות קובעות <b>כמה עמוק וכמה רחב</b> אפשר לבנות',
      lead: () => `<div class="cards3">
        <div class="bc"><h3>רדיוס מגן מים</h3><b class="reg">${mk('עובדה')}בתוך התחום</b><p>תנאי להיתר: אישור משרד הבריאות. העומק המותר לא נקבע.</p></div>
        <div class="bc"><h3>רצועת דרך</h3><b class="reg">${mk('הערכה')}256 מ"ר</b><p>127 בחלקה 303 ו־129 בחלקה 302. גורעת מהשטח נטו.</p></div>
        <div class="bc"><h3>דיפון ושכנים</h3><b class="reg">${mk('פתוח')}לא נבדק</b><p>אזור בנוי בצפיפות. תכנית עוגני הדיפון לא נבדקה במלואה.</p></div></div>`,
      more: () => tb(['נושא', 'מה ידוע', 'מה נדרש לברר'], BARRIERS.filter((b) => /רדיוס|קו כחול|שכנים|תנועה/.test(b[0])).map((b) => [b[0], b[1], b[2]])),
      src: 'התיק המאוחד (D02), עמ׳ 3, ודפי המידע התכנוני (S04).', level: 'הערכה' },
    { name: 'ציר הזמן', q: 'מה קרה ומתי, ומה עוד פתוח?', title: () => 'התאריך שהכול תלוי בו <b>עוד לא נקבע</b>',
      lead: () => timeline(),
      more: () => tb(['מתי', 'מה'], TIMELINE.map(([, d, t, l]) => [d, `<i class="lv ${l}"></i>${t}`]), 'half'),
      src: 'התיק המאוחד (D02), עמ׳ 4 ו־9.', level: 'עובדה' },
  ] },
  { name: 'ניתוח', screens: [
    { name: 'שלושת הפערים', q: 'איפה המספרים מתפצלים?', title: () => 'שלושה פערים מפרידים בין <b>202</b> יחידות ל־<b>155</b>',
      lead: () => `<div class="cards3">
        <div class="gap"><h3>שטח</h3><div><b>3,058</b><i>מול</i><b>3,009</b></div><p>נטו משוער מול המערכת העירונית. בסיס החישוב של הרח"ק.</p></div>
        <div class="gap"><h3>רח"ק</h3><div><b>6.77</b><i>מול</i><b class="bad">8.60</b></div><p>לפי שטח סחיר בלבד, מול הברוטו העילי כולו.</p></div>
        <div class="gap"><h3>כדאיות</h3><div><b>17.6%</b><i>מול</i><b class="bad">4.1%</b></div><p>עם הכנסות נלוות שלא אומתו, ובלעדיהן.</p></div></div>`,
      more: () => `<p>${K.alternatives.keyCorrection}</p>` + tb(['הגשר בחלופת 202', 'מיליון שקלים', 'הסבר'], K.economics.bridge202),
      src: 'התיק המאוחד (D02), עמ׳ 5 ו־6.', level: 'הערכה' },
    { name: 'סתירות בין המקורות', q: 'איפה המקורות חלוקים, ומי גובר?', title: () => { const o = K.gaps.contradictions.filter((c) => c.resolution.startsWith('פתוח')).length; return `<b>${K.gaps.contradictions.length} סתירות</b> בין המקורות, ו־${o} מהן עדיין פתוחות`; },
      lead: () => tb(['נושא', 'גרסה אחת', 'גרסה שנייה', 'מה זה קובע'], K.gaps.contradictions.filter((c) => c.resolution.startsWith('פתוח')).map((c) => [c.subject, c.a, c.b, c.impact])),
      more: () => tb(['נושא', 'גרסה אחת', 'גרסה שנייה', 'הכרעה'], K.gaps.contradictions.filter((c) => !c.resolution.startsWith('פתוח')).map((c) => [c.subject, c.a, c.b, c.resolution])),
      src: 'השוואה בין התיק המאוחד (D02) לדוח גרוק (G02). בסתירה, התיק גובר.', level: 'עובדה' },
    { name: 'שני המסלולים', q: 'נפרד או מאוחד, ומה חוסם כל אחד?', title: () => 'שני מסלולים אפשריים, <b>ולכל אחד חסם משלו</b>',
      lead: () => `<div class="two">${K.planning.routes.map((r) => `<div class="pcol"><h3>${r.name}</h3><p><b>הבסיס:</b> ${r.basis}.</p><p><b>מתאים ל:</b> ${r.fits}.</p><p class="bad"><b>החסם:</b> ${r.barrier}.</p></div>`).join('')}</div>
        <p class="mark">בלי החלטה מוסמכת אין להציג 18 ועוד 12 או 25 ועוד 12 קומות כמתווה מאושר.</p>`,
      more: () => `<h3>מה צריך לברר כדי להכריע</h3>${list(K.planning.openWithCity)}`,
      src: 'התיק המאוחד (D02), עמ׳ 4.', level: 'הערכה' },
    { name: 'רג/1900 והמתחם', q: 'האם התכנית להתחדשות בניינית חלה כאן?', title: () => 'רג/1900 ככל הנראה <b>אינה חלה על המתחם</b>: נשאר מסלול התכנית המתחמית',
      lead: () => `<ol class="qs">${K.rights.rg1900.reasons.map((t) => `<li>${t}</li>`).join('')}</ol><p class="mark">${K.rights.rg1900.unverified}</p>`,
      more: () => `<p><b>מעמד התכנית:</b> ${K.rights.rg1900.status}</p><p>גם הוועדה המקומית רשאית לסרב להיתר מכוחה ולהפנות לתכנית מתחמית, שהיא ההעדפה העירונית המוצהרת.</p>`,
      src: 'רג/1900, הוראות התכנית, מונה 26 ומונה 35. התשריט ונספח אזורי התכנון לא נקראו.', level: 'הערכה' },
    { name: 'הפרויקטים הסמוכים', mini: () => ({ focus: 'all' }), q: 'מה קיבלו השכנים, ובאיזה מחיר?', title: () => 'שלושה שכנים באותו גוש קיבלו <b>18, 36 ו־40 קומות</b>, ואף אחד מהם עוד לא בתוקף',
      lead: () => `<div class="cards3">${K.neighbors.plans.map((p) => `<div class="nb" style="--pc:${COL[p.id]}"><h3>${p.id}</h3><span>${p.name}. ${p.where}.</span>
        <div class="nbn"><div><b>${p.floors.value}</b><i>קומות</i></div><div><b>${n0(p.units.value)}</b><i>יחידות</i></div><div><b>${Math.round(p.publicLandPct.value)}%</b><i>קרקע לציבור</i></div></div>
        <p>${p.lesson}</p><p class="small">${mk(p.status.level)}${p.status.value}. ${p.authority}.</p></div>`).join('')}</div>`,
      more: () => K.neighbors.plans.map((p) => `<h3>${p.id} · ${p.number}</h3>` + tb(null, [['שטח התכנית', `${n0(p.areaGross.value)} מ"ר${p.areaGross.note ? '<small>' + p.areaGross.note + '</small>' : ''}`], ['קיים', `${p.existingUnits.value} יחידות${p.existingUnits.note ? '<small>' + p.existingUnits.note + '</small>' : ''}`],
        ['מוצע', `${n0(p.units.value)} יחידות, ${p.floors.value} קומות, ${p.height.value} מטר<small>${p.units.note}. ${p.floors.note}.</small>`], ['שטח מעל הקרקע', `${n0(p.areaAbove.value)} מ"ר<small>${p.areaAbove.note}</small>`],
        ['תכסית וחניה', `${p.coverage}. ${p.parking}.`], ['תמהיל', `${p.smallUnits}. דיור בהישג יד: ${p.affordable}.`], ['מטלות ותנאים', p.extras.join('. ') + '.']])
        + (p.economics ? `<p class="small"><b>כלכלה:</b> מחיר מכירה ${n0(p.economics.price)} שקלים למ"ר כולל מע"מ, עלות בנייה ${n0(p.economics.buildCost)}, רווח ${p.economics.profit}% מול רף של ${p.economics.threshold}%, היטל השבחה ${p.economics.levyM} מיליון. ${p.economics.note}</p>` : '')).join(''),
      src: 'תקנוני שלוש התכניות, חוות דעת מהנדסת העיר וחוות הדעת השמאית. נספחי הבינוי והתשריטים לא נקראו.', level: 'עובדה' },
    { name: 'השוואה לשכנים', mini: () => ({ focus: 'all' }), q: 'איפה המתחם ביחס לשכנים, על אותו סרגל?', title: () => 'על בסיס אחיד, <b>175 עד 190 יחידות נמצאות בטווח השכנים</b>, ו־202 מעל כולם',
      lead: () => { const rows = cmpRows(), mx = Math.max(...rows.map((r) => r.upd));
        return `<table class="tb cmp"><thead><tr><th>תכנית</th><th>קומות</th><th>יחידות</th><th>יחידות לדונם</th><th></th><th>מ"ר לדונם</th><th>מכפיל</th><th>קרקע לציבור</th><th>מסחר</th><th>תעסוקה</th></tr></thead><tbody>
          ${rows.map((r) => `<tr class="${r.mine ? 'mine' : ''}"><th>${r.name}</th><td>${r.floors}</td><td>${n0(r.units)}</td><td class="num">${r.upd.toFixed(1)}</td><td class="barcell"><i style="background:${r.col};width:${(r.upd / mx) * 100}%"></i></td><td>${n0(r.m2d)}</td><td>${r.mult.toFixed(2)}</td><td>${r.pub}%</td><td>${n0(r.com)}</td><td>${r.emp}</td></tr>`).join('')}</tbody></table>
          <p class="mark">${K.neighbors.basis}</p>`; },
      more: () => `<h3>רח"ק לפי מספר קומות, ברג/1</h3>` + tb(['קומות', 'רח"ק'], K.neighbors.framework.far, 'half') + list(K.neighbors.framework.rules) + `<p class="small">${K.neighbors.framework.status} ${K.neighbors.framework.source}</p><h3>הסתייגויות</h3>${list(K.neighbors.caveats)}`,
      src: 'חישוב על נתוני התקנונים ועל חלופות גרסה 3.2. רח"ק אינו נקוב באף תקנון.', level: 'הערכה' },
    { name: 'מה הצענו ומה קיבלו', mini: () => ({ focus: 'all' }), q: 'איפה המתחם מציע פחות מהשכנים, ואיפה יותר?', title: () => 'בגובה ובצפיפות המתחם כבר בטווח. <b>הפער שנשאר הוא קרקע לציבור</b>',
      lead: () => { const g = gapRows(); return tb(['נושא', 'המתחם, בחלופות היום', 'השכנים', 'המשמעות'], g); },
      more: () => `<p>${K.neighbors.site.note}</p><p>ההשוואה אינה מלמדת על זכות. היא מלמדת מה הוועדות היו מוכנות לקדם באותו גוש, ובאיזה מחיר ציבורי.</p>`,
      src: 'השוואה בין חלופות גרסה 3.2 לבין תקנוני שלוש התכניות הסמוכות.', level: 'הערכה' },
    { name: 'חסמים', q: 'מה עלול לעצור, ומי מברר?', title: () => `<b>${BARRIERS.length} חסמים</b>, ורובם שאלה אחת לרשות`,
      lead: () => barriersHtml(), src: 'התיק המאוחד (D02), עמ׳ 3, 4 ו־8, והבקשה (D06).', level: 'הערכה' },
    { name: 'הזדמנויות', q: 'מה פועל לטובת המתחם?', title: () => 'שני דברים פועלים לטובת המתחם, <b>ואף אחד מהם אינו זכות</b>',
      lead: () => { const p = K.planning.precedent, m = K.planning.plans.find((x) => x.id === 'תמ"א 70');
        return `<div class="two"><div class="pcol"><h3>תקדים ברחוב</h3><div class="big"><b>3.21</b><span>מכפיל במגרש שכן</span></div><p>${p.name}. ${p.fact}.</p><p class="mid">${p.limit}.</p></div>
          <div class="pcol"><h3>קרבה למטרו</h3><div class="big"><b>${mk('פתוח')}טבעת</b><span>טעון אימות</span></div><p>${m.content}.</p><p class="mid">${m.meaning}.</p></div></div>`; },
      src: 'התיק המאוחד (D02), עמ׳ 4. המרחק מהתחנה לפי גרוק ולא אומת.', level: 'הערכה' },
  ] },
  { name: 'מצב מוצע', family: 'proposed', screens: [
    { name: 'עקרונות', q: 'לפי מה מתכננים?', title: () => 'המסה היא הקלט, <b>והיחידות הן התוצאה</b>',
      lead: () => `<ol class="qs">${K.decisions.principles.map((t) => `<li>${t}</li>`).join('')}</ol>`,
      more: () => `<p>${K.alternatives.generator}</p><p>${K.alternatives.status}</p>`,
      src: 'התיק המאוחד (D02), עמ׳ 5: "לא לתכנן לאחור כדי להצדיק מספר יעד".', level: 'עובדה' },
    { name: 'שימושים', q: 'מגורים, מסחר וציבור: כמה מכל אחד?', title: (c) => { const r = compute(c.state.params); return `ארבעה שימושים חולקים מעטפת אחת של <b>${n0(r.gross)} מ"ר</b>`; },
      lead: (c) => { const p = c.state.params, r = compute(p), parts = [['מגורים תמורה', r.returnArea, '#8a8582'], ['מגורים יזם', r.saleArea, '#4a121c'], ['מסחר', p.commerce, '#c98a2b'], ['ציבורי', p.publicArea, '#2f6f9f'], ['שטחי שירות', r.service, '#d9c7a8']];
        return `<div class="stack">${parts.map(([n, v, col]) => `<i style="flex:${Math.max(v, 1)};background:${col}" title="${n}"></i>`).join('')}</div>
          <div class="bigs">${parts.map(([n, v, col]) => `<div class="big"><b><i class="sw" style="background:${col}"></i>${n0(v)}</b><span>${n}, ${Math.round((v / r.gross) * 100)}%</span></div>`).join('')}</div><p>${toGen}</p>`; },
      more: () => `<p><b>השאלה על המסחר:</b> ${K.alternatives.commerceQuestion.ask}. התשובה במסך <a href="#/6/3">6.3</a>.</p><p class="small">${K.alternatives.shared.excluded}.</p>`,
      src: 'החלופה שבמחולל כרגע. היקפי המסחר והציבור הם הנחות, לא דרישת רשות.', level: 'הנחה' },
    { name: 'תמהיל', q: 'אילו דירות, ובאיזה גודל?', title: (c) => { const r = compute(c.state.params); return `<b>${r.devUnits} דירות יזם</b> ועוד ${c.state.params.existingUnits} דירות תמורה`; },
      lead: (c) => { const p = c.state.params, r = compute(p), mix = mixBreak(p, r.devUnits, MIX_TYPES), mx = Math.max(...mix.map((x) => x.count), 1);
        return `<table class="tb mixl"><tbody>${mix.map((x) => `<tr><th>${x.name}</th><td class="num">${x.count}</td><td class="barcell"><i style="width:${(x.count / mx) * 100}%"></i></td><td>${n0(x.size)} מ"ר</td></tr>`).join('')}</tbody></table><p>${toGen}</p>`; },
      more: (c) => { const p = c.state.params, r = compute(p); return `<p>דירת תמורה ממוצעת: <b>${n0(r.returnArea / p.existingUnits)} מ"ר</b>. ${K.economics.returnRule}</p>`; },
      src: 'החלופה שבמחולל כרגע. גדלי הדירות והחלוקה הם הנחות, לא תקן.', level: 'הנחה' },
    { name: 'חניה ומרתף', q: 'כמה חניות, כמה קומות מרתף, ומה מגביל?', title: (c) => { const r = compute(c.state.params); return `<b>${n0(r.stalls)} חניות</b> דורשות כ־${r.basementFloors.toFixed(1)} קומות מרתף, בתוך רדיוס מגן`; },
      lead: (c) => { const r = compute(c.state.params); return `<div class="bigs">${big(n0(r.stalls), 'מקומות חניה')}${big(n0(r.basement), 'מ"ר מרתף')}${big(r.basementFloors.toFixed(1), 'קומות מרתף', r.basementFloors > 4 ? 'bad' : '')}</div>
        <p class="mark">העומק המותר תלוי בחוות דעת הידרולוגית שעוד לא הוזמנה. רמפות, אשפה, כיבוי ונגישות לא תוכננו.</p><p>${toGen}</p>`; },
      more: () => tb(['נקודת ייחוס', 'חניות', 'מרתף, מ"ר'], K.alternatives.alternatives.map((a) => [a.name, n0(a.stalls), n0(a.basement)]), 'half'),
      src: 'החלופה שבמחולל כרגע. יחס החניה הוא אומדן, לא תקן.', level: 'הנחה' },
  ] },
  { name: 'חלופות', family: 'alt', screens: [altScreen(0), altScreen(1), altScreen(2), { name: 'המחולל', host: 'gen' }, sevenScreen(), publicScreen()] },
  { name: 'בחירה', screens: [
    { name: 'השוואה', q: 'איך החלופות נראות זו לצד זו?', title: (c) => { const T = YA.base.target, n = PRESETS.filter((x) => compute(x.params).margin >= T).length, nc = YA.alts.filter((a) => yaCalc(a.id, { ...view(c), scen: 'cons' }).onCost >= T).length;
        return `<b>${n} מתוך ${PRESETS.length}</b> חלופות עוברות את סף ה־${Math.round(T * 100)}% בתרחיש הריאלי, ו<b>${nc ? nc : 'אף אחת'}</b> בשמרני`; },
      lead: (c) => `<table class="tb"><thead><tr><th>חלופה</th><th>בינוי</th><th>יח"ד</th><th>ברוטו עילי</th><th>יחס סחיר</th><th>יחס ברוטו</th><th>תכסית</th><th>חניות</th><th>מרתפים</th><th>יתרה</th></tr></thead><tbody>
        ${c.state.saved.map((x, i) => altRow(`חלופה ${i + 1}: ${esc(x.name)}`, x.params, 'mine')).join('')}${PRESETS.map((x) => altRow('ייחוס ' + x.name, x.params)).join('')}</tbody></table>
        ${c.state.saved.length ? '' : '<p class="mid">החלופות שלך יופיעו כאן אחרי שתישמרנה במחולל.</p>'}`,
      src: 'חישוב המחולל, בתרחיש הריאלי ובבסיס השמאים. שבע החלופות מגרסה 3.2, 27.12.2026. יחס הברוטו כאן הוא למגרש נטו, ולכן גבוה מהרח"ק שבהשוואה לשכנים.', level: 'הנחה' },
    { name: 'רגישות', q: 'מה מזיז את היתרה, ובכמה?', mini: () => ({ focus: 'site', params: PRESETS.find((x) => x.id === '185').params, label: '185 יחידות' }),
      title: (c) => { const L = leverRows('185', view(c)), w = L[L.length - 1]; return `ב־185 יחידות, <b>${w.name}</b> לבדו מוריד את היתרה ב־${Math.abs(w.d).toFixed(1)} נקודות`; },
      lead: (c) => { const v = view(c), L = leverRows('185', v).filter((l) => l.dir === 'down'), mx = Math.max(...L.map((l) => Math.abs(l.d)));
        return `<table class="tb sens"><tbody>${L.map((l) => `<tr><th>${l.name}<small>${l.cat}</small></th><td class="num" dir="ltr">${l.d.toFixed(1)}</td><td class="barcell"><i class="neg" style="width:${(Math.abs(l.d) / mx) * 100}%;opacity:${(0.25 + 0.75 * Math.abs(l.d) / mx).toFixed(2)}"></i></td><td>${l.who}</td></tr>`).join('')}</tbody></table>
          <p class="small">שינוי ביתרה על העלות, בנקודות אחוז, בחלופת 185. בסיס: <b>${bal(yaCalc('185', v).onCost)}</b>, תרחיש ${YA.scenarios[v.scen].name.toLowerCase()}, ${YA.rates[v.rate].name}, ${v.exist} דירות קיימות.</p>`; },
      more: (c) => { const v = view(c), L = leverRows('185', v).filter((l) => l.dir === 'up');
        return `<h3>מה יכול לשפר, ומה נדרש כדי להישען על זה</h3>` + tb(['מנוף', 'נקודות אחוז', 'מעמד', 'מי מאשר'], L.map((l) => [`${l.name}<small>${l.desc}</small>`, `<span dir="ltr" class="${l.d < 0 ? 'bad' : ''}">${l.d > 0 ? '+' : ''}${l.d.toFixed(1)}</span>`, l.cert, l.who]))
          + `<p class="mark">כל מנוף נבדק לבדו. מנופים אינם מצטברים אוטומטית, ורובם דורשים אישור מקצועי.</p><p>${K.economics.returnRule}</p>`; },
      src: 'מנוע החישוב בגרסה 3.2, 27.12.2026: 24 מנופים שהוגדרו בקובץ הפרויקט. כלי סינון, לא שומה.', level: 'הנחה' },
    { name: 'מסחר', q: 'מסחר של 900, 1,500 או 2,000 מ"ר: נוסף או מחליף?', title: (c) => { const mx = commerceMatrix(c.state.params); return `באותה מעטפת, מסחר גדול <b>גורע ${mx[0][0].units - mx[0][2].units} יחידות</b>`; },
      lead: (c) => { const mx = commerceMatrix(c.state.params); return `<table class="tb"><thead><tr><th></th>${mx[0].map((x) => `<th>${n0(x.commerce)} מ"ר</th>`).join('')}</tr></thead>
        <tbody>${mx.map((row) => `<tr><th>${row[0].mode === 'add' ? 'נוסף למעטפת' : 'מחליף מגורים'}</th>${row.map((x) => `<td><b>${n0(x.units)}</b> יח"ד · ברוטו ${n0(x.gross)} · יחס ${n2(x.ratioGross)}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <p class="mark">כמסחר נוסף, מספר היחידות נשמר והברוטו גדל. השאלה "נוסף או מחליף" משנה יותר מהיקף המסחר עצמו.</p>`; },
      src: 'חישוב המחולל על החלופה הנוכחית. שאלה 3 בבקשה (D06).', level: 'הנחה' },
    { name: 'מיצוי הזכויות', q: 'מה אפשר לבקש יותר, על סמך מה שקודם בסמוך?', title: () => `ההמלצה מההשוואה: <b>${K.neighbors.recommendation.headline}</b>`,
      lead: () => tb(['נושא', 'ההמלצה', 'על מה היא נשענת'], K.neighbors.recommendation.items.map(([a, b, c]) => [a, `<b>${b}</b>`, c]), 'rec'),
      more: () => `<h3>מה צריך לאמת לפני שנשענים על ההמלצה</h3>${list(K.neighbors.recommendation.conditions)}<p class="mark">${K.neighbors.recommendation.not}</p>`,
      src: 'ניתוח ההשוואה לשלוש התכניות הסמוכות ולרג/1. זו הערכה, לא זכות ולא חוות דעת.', level: 'הערכה' },
    { name: 'ההמלצה', q: 'מה אני ממליצה ליזם, למה, ועל בסיס מה?', docs: ['ya', 'est', 'studio', 'ymodel', 'nb', 'book', 'handoff'], upd: '30.12.2026',
      mini: (c) => { const id = recParts(view(c), c.state.gates).r.lead.id; return { focus: 'site', params: PRESETS.find((x) => x.id === id).params, label: `המומלצת · ${id} יחידות` }; },
      title: (c) => `ההמלצה: ${recParts(view(c), c.state.gates).short}`,
      lead: (c) => recHtml(view(c), c.state.gates, 'lead') + `<h3>הרמזור שמאחורי ההמלצה</h3>${lightsHtml(view(c), true)}`,
      more: (c) => recHtml(view(c), c.state.gates, 'more') + `<h3>הערות האדריכלית</h3><textarea data-notes="1" maxlength="4000" placeholder="הערות והסתייגויות שלך. הטקסט נשמר ונכנס לתיק התשובה.">${esc(c.state.notes || '')}</textarea>`,
      src: 'ההמלצה נגזרת מהרמזור, מבדיקת ההקצאה ומהמנוע בגרסה 3.2. הנוסח הוא של האדריכלית. אינה זכות בנייה, שומה או אישור של מוסד תכנון.', level: 'הערכה' },

  ] },
  { name: 'יישום', screens: [
    { name: 'השערים', host: 'gates' },
    { name: 'משימות ואחריות', q: 'מי עושה מה, ובאיזה סדר?', title: () => { const t = K.decisions.tasks.filter((x) => x.priority === 'מיידי'); return `<b>${t.length} משימות מיידיות</b>, ו־${t.filter((x) => x.owner.includes('אדריכל')).length} מהן נוגעות לאדריכל`; },
      lead: () => tb(['עדיפות', 'אחריות', 'מה נדרש', 'תנאי המשך'], K.decisions.tasks.map((t) => [`<b class="prio">${t.priority}</b>`, t.owner, t.need, t.exit])),
      more: () => `<h3>ארבעה שערי החלטה</h3>${list(K.decisions.gates.map((g) => `<b>${g.id}</b> ${g.name}`))}<h3>לוח זמנים משוער</h3>${list(K.decisions.roadmapEstimate.phases)}<p class="small">${K.decisions.roadmapEstimate.note}.</p>`,
      src: 'התיק המאוחד (D02), עמ׳ 8. לוח הזמנים מדוח גרוק (G02), פרק 11.', level: 'עובדה' },
    { name: 'מול רמת גן', q: 'מה צריך לברר ברשות?', title: () => `<b>${K.planning.openWithCity.length} שאלות לרשות</b>, בערוץ רשמי בלבד`,
      lead: () => `<ol class="qs">${K.planning.openWithCity.map((t) => `<li>${t}</li>`).join('')}</ol><p class="mark">תיאום מול רמת גן נעשה בערוצים רשמיים, בידי הגורמים המוסמכים.</p>`,
      more: () => tb(['נושא', 'מה נדרש לברר', 'מי'], BARRIERS.map((b) => [b[0], b[2], b[3]])),
      src: 'התיק המאוחד (D02), עמ׳ 4 ו־8.', level: 'עובדה' },
  ] },
  { name: 'סיכום', screens: [
    { name: 'תיק התשובה', host: 'answer' },
    { name: 'מה חסר', q: 'אילו נתונים חסרים, ואיך משלימים?', title: () => { const m = K.gaps.missing; return `<b>${m.length} נתונים חסרים</b>, ו־${m.filter((x) => x.priority === 'מיידי').length} מהם מיידיים`; },
      lead: () => tb(['מה חסר', 'מי משלים', 'עדיפות', 'מה זה חוסם'], K.gaps.missing.map((m) => [m.need, m.who, `<b class="prio">${m.priority}</b>`, m.blocks])),
      more: (c) => `<p>${K.gaps.unread.consequence}.</p><p><b>${GATES.filter((_, i) => !c.state.gates[i]).length} מתוך ${GATES.length}</b> שערי ההחלטה עדיין פתוחים.</p>`,
      src: 'התיק המאוחד (D02), עמ׳ 8, ואינדקס הפערים של גרוק (G08).', level: 'עובדה' },
  ] },
];

// מסכים שנשענים על מסמכים אחרים מהשלב שלהם, או שעודכנו במועד אחר
for (const k of [5, 6, 7]) Object.assign(STAGES[2].screens[k - 1], { docs: ['nb', 'ya', 'book'], upd: '30.12.2026' });
Object.assign(STAGES[5].screens[3], { docs: ['nb', 'dossier'], upd: '23.12.2026' });
{ const src = STAGES[0].screens[3], old = src.more;
  src.docs = ['dossier', 'tabu', 'nb', 'ya', 'book', 'handoff', 'studio', 'ymodel', 'est']; src.upd = '30.12.2026';
  src.more = (c) => (old ? old(c) : '') + `<h3>המסמכים שהתקבלו ב־29.12.2026 וב־30.12.2026</h3>${tb(['מסמך', 'תאריך', 'מה נקרא'], [['ספר הפרויקט, לקט אדריכלי', '27.12.2026', '20 עמודים: מדיניות, שכנים, חלופות, שטחים, חניה, תרחישים ומנופים'], ['חבילת נתונים ומנוע חישוב', '27.12.2026', 'קובץ הפרויקט, המנוע ו־140 תוצאות ייחוס. נבדק אחד לאחד'], ['מסמך ההעברה המקצועי', '28.12.2026', 'שני עמודים: מה לעדכן, שאלות פתוחות ובקרת התאמה'], ['המודל האינטראקטיבי של היזם', '28.12.2026', 'נקרא 30.12.2026: שמונה לשוניות. אומצו ממנו מחיר לסף וההחלטה בשלוש רמות'], ['סטודיו התכנון של היזם, גרסה 8.2', '29.12.2026', 'נקרא 30.12.2026: שבע לשוניות. אומצו רגישות לגריעת קרקע, קומות מרתף ובסיס עלויות שלישי'], ['אומדן עלויות בנייה, לשכת שמאי המקרקעין', 'יוני 2026', 'נקרא 30.12.2026: התעריף לרמת גן וגבעתיים, ומה שאינו כלול בו'], ['גיליון התחשיב של היזם', 'ללא תאריך, התקבל 30.12.2026', 'נקרא. גרסה מוקדמת: 47 דירות קיימות, חלופות 155, 174 ו־202, בלי מסחר. האפליקציה אינה נשענת עליו ואינה מציגה אותו']])}
    <h3>יומן הגרסאות</h3>${tb(['גרסה', 'תאריך', 'מה השתנה', 'על מה נשען'], CHANGELOG.map((r, i) => [`${CHANGELOG.length - i}${i ? '' : '<small>הנוכחית</small>'}`, ...r]))}`; }

export const LEGACY = { '': [1, 1], open: [1, 2], gen: [5, 4], site: [2, 1], gates: [7, 1], answer: [8, 1] };
export const total = () => STAGES.reduce((s, x) => s + x.screens.length, 0);

function neighbor(s, k, d) {
  let i = s - 1, j = k - 1 + d;
  if (j < 0) { i--; if (i < 0) return null; j = STAGES[i].screens.length - 1; }
  if (j >= STAGES[i].screens.length) { i++; if (i >= STAGES.length) return null; j = 0; }
  return { s: i + 1, k: j + 1, scr: STAGES[i].screens[j], stage: STAGES[i] };
}

export function renderStages(el, s) {
  el.innerHTML = STAGES.map((st, i) => `<a href="#/${i + 1}" class="${i + 1 === s ? 'on' : i + 1 < s ? 'done' : ''}" title="${st.name}"><i>${i + 1}</i><span>${st.name}</span></a>`).join('');
}

export function renderFoot(el, s, k, legend) {
  const st = STAGES[s - 1], pv = neighbor(s, k, -1), nx = neighbor(s, k, 1);
  el.innerHTML = `${pv ? `<a class="pv" href="#/${pv.s}/${pv.k}">הקודם</a>` : '<span class="pv"></span>'}
    <span class="lg">${legend}</span>
    ${nx ? `<a class="nx" href="#/${nx.s}/${nx.k}">${nx.s !== s ? `הבא, שלב ${nx.s}: ${nx.stage.name}` : 'הבא: ' + nx.scr.name}</a>` : '<span class="nx"></span>'}`;
}

// ---------- שלוש רמות לכל מידע, באותו דף ובגלילה: תמצית, סיכום, פירוט ----------
const DEPTHS = ['', 'תמצית', 'סיכום', 'פירוט'];
const sec = (n, html) => (html ? `<section class="lvs" data-lv="${n}"><h2 class="lvh"><i>${n}</i>${DEPTHS[n]}</h2>${html}</section>` : '');
const withMini = (mini, body) => (mini ? `<div class="withmini"><div class="mcol">${body}</div><div class="miniw"><div class="mini3d"></div><div class="minialts"></div></div></div>` : body);

// השורה השנייה במסגרת הניווט: המסכים של השלב, ובקצה שלושת כפתורי הרמה. הם מגלגלים בתוך הדף.
export function renderSub(el, items, levels) {
  el.innerHTML = `<div class="subi">${items.map((x) => `<a href="${x.href}" class="${x.on ? 'on' : ''}" ${x.color ? `style="--pc:${x.color}"` : ''}>${x.n ? `<i>${x.n}</i>` : ''}${x.label}</a>`).join('')}</div>
    ${levels.length ? `<div class="lvl" aria-label="רמת הפירוט">${levels.map((n, i) => `<button data-lv="${n}" class="${i === 0 ? 'on' : ''}">${DEPTHS[n]}</button>`).join('')}</div>` : ''}`;
}
export const stageItems = (s, k) => STAGES[s - 1].screens.map((x, i) => ({ href: `#/${s}/${i + 1}`, n: `${s}.${i + 1}`, label: x.name, on: i + 1 === k }));
export const neighborItems = (tab) => (K ? [{ href: '#/nb', label: 'כל השלושה', on: tab === 0 }, ...K.neighbors.plans.map((p, i) => ({ href: `#/nb/${i + 1}`, label: p.id, on: tab === i + 1, color: COL[p.id] }))] : []);

// מסך שלב: רשימת המסכים שבו, כל אחד בתמצית שלו. זו הרמה שמעל המסך.
export function renderStage(el, s, ctx) {
  const st = STAGES[s - 1]; el.className = 'page scr'; el.dataset.family = '';
  el.innerHTML = `<header class="sh"><div class="chip"><b>${s}</b><span>שלב</span></div><div><h1>שלב ${s}: <b>${st.name}</b></h1><p class="q">${st.screens.length} מסכים. לכל מסך תמצית, סיכום ופירוט, באותו דף.</p></div></header>
    <div class="stg">${st.screens.map((x, i) => `<a href="#/${s}/${i + 1}"><i>${s}.${i + 1}</i><b>${x.name}</b><span>${K && x.title ? x.title(ctx) : ''}</span></a>`).join('')}</div>`;
}

export function renderScreen(el, s, k, ctx) {
  const st = STAGES[s - 1], x = st.screens[k - 1];
  el.dataset.family = x.family || st.family || ''; el.className = 'page scr';
  if (!K) { el.innerHTML = '<p class="mid">טוען את מודל הידע.</p>'; return null; }
  const more = x.more ? x.more(ctx) : '', mini = (x.mini && x.mini(ctx)) || (s >= 4 ? { focus: 'site', alts: true } : { focus: 'site' }); // המודל תמיד ליד הטקסט
  el.innerHTML = withMini(mini, sec(1, `<p class="goal"><b>המטרה</b> ${APP_GOAL} <i>›</i> <b>שלב ${s}, ${st.name}</b> ${STAGE_GOALS[s - 1][0]}. ${STAGE_GOALS[s - 1][1]} <i>›</i> <b>המסך</b> ${x.q}</p>
      <header class="sh"><div class="chip"><b>${s}.${k}</b><span>${st.name}</span></div><div><h1>${x.title(ctx)}</h1></div></header>`)
    + sec(2, `<div class="lead">${x.lead(ctx)}</div>`) + sec(3, more ? `<div class="more">${more}</div>` : ''))
    + `<p class="srcl">${mk(x.level)}<b>${x.level}.</b> ${x.src}</p>` + docsLine(x.docs || STAGE_META[s - 1].docs, x.upd || STAGE_META[s - 1].upd);
  return mini;
}

// ---------- דף הפרויקטים הסמוכים: נגיש מהסרגל העליון, מחוץ לרצף המסלול ----------
export function renderNeighbors(el, tab) {
  el.className = 'page scr';
  if (!K) { el.innerHTML = '<p class="mid">טוען את מודל הידע.</p>'; return null; }
  const N = K.neighbors, P = N.plans, dn = (p) => p.areaGross.value / 1000, upd = (p) => p.units.value / dn(p), i = Math.min(Math.max(tab, 0), P.length);
  const three = (p) => `<div class="nbn"><div><b>${p.floors.value}</b><i>קומות</i></div><div><b>${n0(p.units.value)}</b><i>יחידות</i></div><div><b>${Math.round(p.publicLandPct.value)}%</b><i>קרקע לציבור</i></div></div>`;
  const head = (t) => `<header class="sh"><div class="chip"><b>${P.length}</b><span>שכנים</span></div><div><h1>${t}</h1><p class="q">דוגמאות מהשכונה: מה קודם בסמוך, ומה אפשר ללמוד ממנו.</p></div></header>`;
  let l1, l2, l3, src;
  if (i === 0) {
    const row = (name, f) => `<tr><th>${name}</th>${P.map((p) => `<td>${f(p)}</td>`).join('')}</tr>`;
    l1 = head('שלושה פרויקטים באותו גוש: <b>מה קיבלו, ומה נתנו בתמורה</b>') + `<div class="nbl">${P.map((p, n) => `<a class="nb" href="#/nb/${n + 1}" style="--pc:${COL[p.id]}"><h3>${p.id}</h3><span>${p.name}. ${p.where}.</span>${three(p)}</a>`).join('')}</div>`;
    l2 = `<div class="nbl">${P.map((p) => `<div class="nb flat" style="--pc:${COL[p.id]}"><h3>${p.id}</h3><p>${p.lesson}</p><p class="small">${mk(p.status.level)}${p.status.value}. ${p.authority}.</p></div>`).join('')}</div>`;
    l3 = `<table class="tb nmat"><thead><tr><th></th>${P.map((p) => `<th style="color:${COL[p.id]}">${p.id}</th>`).join('')}</tr></thead><tbody>
      <tr class="grp"><th colspan="4">מה קיבלו</th></tr>
      ${row('גובה', (p) => `<b>${p.floors.value} קומות</b>, ${p.height.value} מטר`)}${row('יחידות', (p) => `<b>${n0(p.units.value)}</b>, במקום ${p.existingUnits.value}. מכפיל ${(p.units.value / p.existingUnits.value).toFixed(2)}`)}
      ${row('צפיפות', (p) => `${upd(p).toFixed(1)} יחידות לדונם ברוטו`)}${row('שטח מעל הקרקע', (p) => `${n0(p.areaAbove.value)} מ"ר, ${n0(p.areaAbove.value / dn(p))} לדונם`)}
      <tr class="grp"><th colspan="4">מה נתנו</th></tr>
      ${row('קרקע לציבור', (p) => `<b>${Math.round(p.publicLandPct.value)}%</b>. ${p.publicLandPct.note}`)}${row('שטח ציבורי בנוי', (p) => (p.publicFloor ? n0(p.publicFloor) + ' מ"ר' : 'אין'))}${row('דיור בהישג יד', (p) => p.affordable)}
      <tr class="grp"><th colspan="4">שימושים ותנאים</th></tr>
      ${row('מסחר', (p) => n0(p.commerce) + ' מ"ר')}${row('תעסוקה', () => 'אין')}${row('תכסית וחניה', (p) => `${p.coverage}. ${p.parking}`)}${row('תמהיל', (p) => p.smallUnits)}
      </tbody></table>`;
    src = 'תקנוני שלוש התכניות, חוות דעת מהנדסת העיר וחוות הדעת השמאית, שנקראו בדרייב ב־23.12.2026. נספחי הבינוי והתשריטים לא נקראו.';
  } else {
    const p = P[i - 1], s = N.site, sd = s.areaGross / 1000;
    l1 = head(`${p.id}: <b>${p.floors.value} קומות ו־${n0(p.units.value)} יחידות</b>, תמורת ${Math.round(p.publicLandPct.value)}% מהקרקע לציבור`)
      + `<div class="nb flat" style="--pc:${COL[p.id]}"><span>${p.name}. ${p.where}.</span>${three(p)}<p>${p.lesson}</p></div>`;
    l2 = `<div class="lead"><h3>מה קיבלו</h3>${list([`${n0(p.units.value)} יחידות במקום ${p.existingUnits.value}.`, `${p.floors.value} קומות, ${p.height.value} מטר.`, `${upd(p).toFixed(1)} יחידות לדונם ברוטו.`])}
        <h3>מה נתנו</h3>${list([`${Math.round(p.publicLandPct.value)}% מהקרקע לציבור.`, `דיור בהישג יד: ${p.affordable}.`, `מסחר: ${n0(p.commerce)} מ"ר. תעסוקה: אין.`])}
        <h3>מה זה אומר למתחם</h3>${list([`באותה צפיפות: כ־<b>${n0(upd(p) * sd)}</b> יחידות.`, `באותו מכפיל: כ־<b>${n0((p.units.value / p.existingUnits.value) * s.existingUnits)}</b> יחידות.`, `באותה הקצאה לציבור: כ־<b>${n0((p.publicLandPct.value / 100) * s.areaGross)}</b> מ"ר מהמתחם.`])}
        <p class="small">חישובים להמחשה, לא זכויות.</p></div>`;
    l3 = tb(null, [['תכנית', `${p.number}. ${p.authority}.`], ['מעמד', mk(p.status.level) + p.status.value], ['שטח התכנית', `${n0(p.areaGross.value)} מ"ר${p.areaGross.note ? '<small>' + p.areaGross.note + '</small>' : ''}`],
        ['יחידות', `${p.units.note}.`], ['קומות', `${p.floors.note}.`], ['שטח מעל הקרקע', `${n0(p.areaAbove.value)} מ"ר<small>${p.areaAbove.note}</small>`], ['קרקע לציבור', `${p.publicLandPct.note}.`],
        ['תכסית וחניה', `${p.coverage}. ${p.parking}.`], ['תמהיל', p.smallUnits], ['מטלות ותנאים', p.extras.join('. ') + '.']])
      + (p.economics ? `<p class="mark"><b>כלכלה:</b> רווח ${p.economics.profit}% מול רף של ${p.economics.threshold}%. מחיר מכירה ${n0(p.economics.price)} שקלים למ"ר כולל מע"מ, עלות בנייה ${n0(p.economics.buildCost)}, היטל השבחה ${p.economics.levyM} מיליון. תמורה לדיירים: ${p.economics.returnAdd}. ${p.economics.note}</p>` : '');
    src = `תקנון ${p.id} ומסמכיו הנלווים. נספח הבינוי והתשריטים לא נקראו. התלת־ממד הוא תיבה סכמטית במיקום משוער, בגובה שבתקנון.`;
  }
  el.innerHTML = withMini(true, sec(1, l1) + sec(2, l2) + sec(3, `<div class="more">${l3}</div>`)) + `<p class="srcl">${mk('עובדה')}<b>עובדה.</b> ${src}</p>`;
  return { focus: i === 0 ? 'all' : i - 1 };
}
