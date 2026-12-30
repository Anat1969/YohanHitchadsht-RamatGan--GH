// מודל החישוב: ממסה לשטחים, ליחידות, לרח"ק ולכדאיות.
// המסה היא הקלט, ומספר היחידות נגזר ממנה. הכלכלה מחושבת במנוע בגרסה 3.2 (ya.js), לפי תרחיש ובסיס עלויות.
import { yaFromMass, COST_LINES, YA, priceFor } from './ya.js';

const EPS = 1e-6;

export function massGross(buildings) {
  return buildings.reduce((s, b) => s + b.floors * b.plate, 0);
}

// כמה יחידות נכנסות בברוטו עילי נתון
function unitsFromGross(p, gross) {
  const netAll = gross / p.grossFactor;
  // שטח הדירות הרשום מתייחס ל־47 דירות. דירה נוספת מקבלת את הממוצע.
  const returnArea = (p.existingArea / YA.existRefUnits) * p.existingUnits + p.existingUnits * p.addPerUnit;
  const residNet = netAll - p.commerce - p.publicArea;
  const devAvail = residNet - returnArea;
  const devUnits = Math.max(0, Math.floor(devAvail / p.avgDev + EPS));
  return { netAll, returnArea, residNet, devAvail, devUnits };
}

export function compute(p) {
  const mass = massGross(p.buildings);
  const added = p.commerceMode === 'add' ? p.commerce * p.grossFactor : 0;
  const gross = mass + added;

  const u = unitsFromGross(p, gross);
  const devUnits = u.devUnits;
  const saleArea = devUnits * p.avgDev;
  const totalUnits = p.existingUnits + devUnits;
  const spare = Math.max(0, u.devAvail - saleArea);
  const deficit = u.devAvail < 0 ? -u.devAvail : 0;

  const sellable = u.returnArea + saleArea + p.commerce;
  const ratioSell = sellable / p.lotNet;
  const ratioGross = gross / p.lotNet;

  // קיבולת אם התקרה חלה על הברוטו העילי כולו
  const capGross = p.farCap * p.lotNet;
  const capUnits = p.existingUnits + unitsFromGross(p, capGross).devUnits;

  const footprint = p.buildings.reduce((s, b) => s + (b.floors > 0 ? b.plate : 0), 0);
  const coverage = footprint / p.lotNet;
  const maxFloors = Math.max(0, ...p.buildings.map((b) => b.floors));
  const height = maxFloors > 0 ? p.groundHeight + (maxFloors - 1) * p.floorHeight : 0;

  // הכלכלה: המנוע המעודכן, על מספר היחידות שהמסה מחזיקה
  const x = yaFromMass(p, totalUnits);
  const stalls = Math.round(x.stalls);
  const basement = x.basement;
  const basementFloors = basement / (p.lotNet * p.basementCoverage);
  const balconies = totalUnits * p.balcony;
  const revenue = x.rev, cost = x.cost, profit = x.bal, margin = x.onCost;

  return {
    mass, gross, added, netAll: u.netAll, returnArea: u.returnArea, residNet: u.residNet,
    devUnits, saleArea, totalUnits, spare, deficit,
    multiplier: totalUnits / p.existingUnits,
    density: totalUnits / (p.lotNet / 1000),
    sellable, ratioSell, ratioGross, capGross, capUnits,
    service: gross - u.netAll,
    footprint, coverage, maxFloors, height,
    stalls, basement, basementFloors, balconies,
    revenue, revResid: x.revR, revOther: x.revC, levy: x.c.levy, cost, finance: x.c.fin, profit, margin,
    equity: x.f.equity, irr: x.f.irrE, irrAfterTax: x.f.irrEAfterTax, npv: x.f.npvE, profitAfterTax: x.balAfterTax,
    priceTh: priceFor(x, p.target),
    farLandGross: gross / YA.base.landGross, densityLandGross: totalUnits / (YA.base.landGross / 1000),
    costLines: COST_LINES.map(([k, n]) => [n, x.c[k]]).filter((l) => Math.abs(l[1]) > 0.5),
  };
}

// תמהיל דירות היזם: מספר יחידות וגודל לכל סוג. הגדלים מותאמים כך שהממוצע שווה לדירת היזם הממוצעת.
export function mixBreak(p, devUnits, types) {
  const raw = types.map(([k]) => Math.max(0, (p.mix && p.mix[k]) || 0));
  const tot = raw.reduce((a, b) => a + b, 0) || 1;
  const sh = raw.map((v) => v / tot);
  const scale = p.avgDev / types.reduce((s, t, i) => s + sh[i] * t[2], 0);
  const exact = sh.map((s) => s * devUnits);
  const counts = exact.map(Math.floor);
  let left = devUnits - counts.reduce((a, b) => a + b, 0);
  exact.map((v, i) => [v - counts[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { counts[i]++; left--; } });
  return types.map(([key, name, base], i) => ({ key, name, share: sh[i], count: counts[i], size: base * scale }));
}

// מטריצת המסחר: שלושה היקפים, מחליף מגורים או נוסף למעטפת
export function commerceMatrix(p, sizes = [900, 1500, 2000]) {
  return ['replace', 'add'].map((mode) => sizes.map((c) => {
    const r = compute({ ...p, commerce: c, commerceMode: mode });
    return { mode, commerce: c, units: r.totalUnits, gross: r.gross, ratioSell: r.ratioSell, ratioGross: r.ratioGross, margin: r.margin, stalls: r.stalls };
  }));
}
