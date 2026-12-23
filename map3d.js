// מפה תלת־ממדית של המתחם: הסביבה, המצב הקיים והמצב המוצע, על מפת רחובות או על תצלום אוויר.
// ספריית המפה נטענת רק כשנכנסים למסך הזה.
import { compute } from './model.js';
import { PRESETS } from './data.js';

const LIB = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl';
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const AERIAL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const C = { exist: '#8a8582', res: '#6b1d2a', com: '#c98a2b', ctx: '#dcd8d4', site: '#1f5fa8', nb: '#2f4858' };
const esc = (t) => String(t).replace(/</g, '&lt;');

let geo = null, nbs = null, map = null, lib = null, ui = { mode: 'exist', alt: 'now', base: 'map', nb: true }, ctxRef = null, ready = false;

function loadLib() {
  if (lib) return lib;
  lib = new Promise((ok, bad) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = LIB + '.css'; document.head.append(l);
    const s = document.createElement('script'); s.src = LIB + '.js'; s.onload = ok; s.onerror = () => bad(new Error('lib')); document.head.append(s);
  });
  return lib;
}

// מקואורדינטות המגרש (מטרים לאורך הרחוב ולעומק) לקואורדינטות מפה
function toLL(a, d) {
  const f = geo.frame, x = a * f.along[0] + d * f.depth[0], y = a * f.along[1] + d * f.depth[1];
  return [f.origin[0] + x / f.metersPerDegree[0], f.origin[1] + y / f.metersPerDegree[1]];
}
const rect = (a0, a1, d0, d1) => [[toLL(a0, d0), toLL(a1, d0), toLL(a1, d1), toLL(a0, d1), toLL(a0, d0)]];
const feat = (ring, props) => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: ring } });
const fc = (features) => ({ type: 'FeatureCollection', features });

// תיבה סכמטית לפרויקט סמוך: ריבוע בשטח קומת המגדל, סביב מיקום משוער, בכיוון הרחוב
function nbBox(p) {
  const f = geo.frame, h = Math.sqrt(p.towerPlate) / 2, c = p.center;
  const pt = (a, d) => [c[0] + (a * f.along[0] + d * f.depth[0]) / f.metersPerDegree[0], c[1] + (a * f.along[1] + d * f.depth[1]) / f.metersPerDegree[1]];
  return [[pt(-h, -h), pt(h, -h), pt(h, h), pt(-h, h), pt(-h, -h)]];
}

function alternatives() {
  const st = ctxRef.state;
  return [{ id: 'now', name: 'המחולל כרגע', params: st.params },
    ...st.saved.map((s, i) => ({ id: 's' + i, name: `חלופה ${i + 1}`, params: s.params })),
    ...PRESETS.map((p, i) => ({ id: 'p' + i, name: 'ייחוס ' + p.name, params: p.params }))];
}
const current = () => alternatives().find((a) => a.id === ui.alt) || alternatives()[0];

function massFeatures() {
  if (ui.mode === 'exist') {
    return geo.existing.map((b) => feat([b.ring], { h: b.floors * geo.floorHeightAssumed, base: 0, color: C.exist }));
  }
  const p = current().params, { FRONT, DEPTH, BDEPTH } = ctxRef.dims, out = [];
  const d0 = (DEPTH - BDEPTH) / 2, d1 = d0 + BDEPTH;
  ctxRef.layout(p).items.forEach((b) => {
    const top = p.groundHeight + (b.floors - 1) * p.floorHeight;
    out.push(feat(rect(b.x, b.x + b.w, d0, d1), { h: p.groundHeight, base: 0, color: C.com }));
    if (b.floors > 1) out.push(feat(rect(b.x, b.x + b.w, d0, d1), { h: top, base: p.groundHeight, color: C.res }));
  });
  return out;
}

function headline() {
  if (ui.mode === 'exist') return 'המצב הקיים: <b>שלושה בניינים</b> של עד 8 קומות, ליד שכנים מתוכננים של 18 עד 40';
  const a = current(), r = compute(a.params), fl = a.params.buildings.filter((b) => b.floors > 0).map((b) => b.floors);
  return `${esc(a.name)}: <b>${fl.join(' ועוד ')} קומות</b>, ${Math.round(r.totalUnits)} יחידות, מול סביבה של כ־${geo.contextFloorsAssumed} קומות`;
}

function paint(el) {
  el.querySelector('h1').innerHTML = headline();
  el.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === ui.mode));
  el.querySelectorAll('[data-base]').forEach((b) => b.classList.toggle('on', b.dataset.base === ui.base));
  el.querySelector('[data-nb]').classList.toggle('on', ui.nb);
  const sel = el.querySelector('select'), alts = alternatives();
  sel.innerHTML = alts.map((a) => `<option value="${a.id}" ${a.id === ui.alt ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  sel.disabled = ui.mode === 'exist';
  if (!ready) return;
  map.getSource('mass').setData(fc(massFeatures()));
  map.setLayoutProperty('aerial', 'visibility', ui.base === 'air' ? 'visible' : 'none');
  map.setLayoutProperty('nb', 'visibility', ui.nb ? 'visible' : 'none');
  nbs.plans.forEach((p) => (ui.nb ? p._m.addTo(map) : p._m.remove()));
  map.setPaintProperty('ctx', 'fill-extrusion-opacity', ui.base === 'air' ? 0.28 : 0.75); // בתצלום האוויר הסביבה שקופה, כדי שהעצים והחצרות ייראו
}

function build(el) {
  const g = window.maplibregl;
  g.setRTLTextPlugin(new URL('vendor/mapbox-gl-rtl-text.js', location.href).href, true); // לכיתוב עברי תקין, מוגש מהאתר עצמו
  map = new g.Map({ container: el.querySelector('.mapbox'), style: STYLE, center: geo.center, zoom: 16.7, pitch: 62, bearing: -70, maxPitch: 80, attributionControl: { compact: true } });
  map.addControl(new g.NavigationControl({ visualizePitch: true }), 'top-left');
  map.on('load', () => {
    const layers = map.getStyle().layers, firstLabel = (layers.find((l) => l.type === 'symbol') || {}).id;
    layers.filter((l) => /building/.test(l.id)).forEach((l) => map.setLayoutProperty(l.id, 'visibility', 'none'));
    map.addSource('aerial', { type: 'raster', tiles: [AERIAL], tileSize: 256, maxzoom: 19, attribution: 'תצלום אוויר: Esri, Maxar, Earthstar Geographics' });
    map.addLayer({ id: 'aerial', type: 'raster', source: 'aerial', layout: { visibility: 'none' } }, firstLabel);
    const fh = geo.floorHeightAssumed;
    map.addSource('ctx', { type: 'geojson', data: fc(geo.context.map((b) => feat([b.ring], { h: (b.levels || geo.contextFloorsAssumed) * fh }))) });
    map.addLayer({ id: 'ctx', type: 'fill-extrusion', source: 'ctx', paint: { 'fill-extrusion-color': C.ctx, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.75 } });
    const { FRONT, DEPTH } = ctxRef.dims;
    map.addSource('site', { type: 'geojson', data: feat(rect(0, FRONT, 0, DEPTH), {}) });
    map.addLayer({ id: 'site', type: 'line', source: 'site', paint: { 'line-color': C.site, 'line-width': 3, 'line-dasharray': [2, 1.5] } });
    map.addSource('mass', { type: 'geojson', data: fc([]) });
    map.addLayer({ id: 'mass', type: 'fill-extrusion', source: 'mass', paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-opacity': 0.95 } });
    map.addSource('nb', { type: 'geojson', data: fc(nbs.plans.map((p) => feat(nbBox(p), { h: p.height.value }))) });
    map.addLayer({ id: 'nb', type: 'fill-extrusion', source: 'nb', layout: { visibility: ui.nb ? 'visible' : 'none' }, paint: { 'fill-extrusion-color': C.nb, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.8 } });
    nbs.plans.forEach((p) => { const d = document.createElement('div'); d.className = 'nbtag'; d.textContent = `${p.id} · ${p.floors.value} קומות`; p._m = new g.Marker({ element: d, anchor: 'bottom' }).setLngLat(p.center); if (ui.nb) p._m.addTo(map); });
    ready = true; paint(el);
  });
}

export async function renderMap(el, ctx) {
  ctxRef = ctx;
  if (!el.dataset.built) {
    el.dataset.built = '1';
    el.innerHTML = `<header class="sh"><div class="chip"><b>2</b><span>מצב קיים</span></div>
        <div><h1></h1><p class="q">איך המתחם יושב בסביבה שלו, היום ואחרי?</p></div></header>
      <div class="mtools"><span class="seg"><button data-mode="exist">מצב קיים</button><button data-mode="prop">מצב מוצע</button></span>
        <select aria-label="איזו חלופה להציג"></select>
        <span class="seg"><button data-base="map">מפה</button><button data-base="air">תצלום אוויר</button></span>
        <span class="seg"><button data-nb="1">פרויקטים סמוכים</button></span>
        <span class="mleg"><i style="background:${C.exist}"></i>קיים<i style="background:${C.res}"></i>מגורים<i style="background:${C.com}"></i>קומת קרקע<i style="background:${C.nb}"></i>שכנים מתוכננים<i style="background:${C.ctx}"></i>סביבה<i class="ln"></i>קו כחול ראשוני</span>
        <a class="glink" target="_blank" rel="noopener" href="https://earth.google.com/web/@32.0825,34.8189,60a,450d,35y,-70h,62t,0r">פתיחה ב־Google Earth</a>
        <a class="glink" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=32.0825,34.8189">פתיחה בגוגל מפות</a></div>
      <div class="mapbox"><p class="mid mwait">טוען את המפה.</p></div>
      <p class="srcl"><i class="lv estimate"></i><b>הערכה.</b> מיקום הבניינים לפי OpenStreetMap, ולא לפי מדידה. גובה בנייני הסביבה הוא הנחה אחידה של 4 קומות, כי במפה אין נתוני גובה. המסה המוצעת היא העמדה סכמטית של המחולל, לא תכנון. הפרויקטים הסמוכים מוצגים כתיבה במיקום משוער ובגובה שבתקנון: נספחי הבינוי שלהם לא נקראו.</p>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.mode) ui.mode = b.dataset.mode;
      if (b.dataset.base) ui.base = b.dataset.base;
      if (b.dataset.nb) ui.nb = !ui.nb;
      paint(el);
    });
    el.querySelector('select').addEventListener('change', (e) => { ui.alt = e.target.value; paint(el); });
    try {
      [geo, nbs] = await Promise.all([fetch('knowledge/model/geo.json').then((r) => r.json()), fetch('knowledge/model/neighbors.json').then((r) => r.json()), loadLib()]);
      el.querySelector('.mwait').remove(); build(el);
    } catch (err) {
      el.querySelector('.mwait').outerHTML = '<p class="bad mwait">המפה לא נטענה. אפשר לפתוח את המיקום בגוגל, בקישורים שלמעלה.</p>';
    }
  }
  if (geo) paint(el);
  if (map) setTimeout(() => map.resize(), 30);
}
