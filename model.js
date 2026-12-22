// מודל החישוב: ממסה לשטחים, ליחידות, לרח"ק ולכדאיות.
// הנוסחאות הכלכליות מועתקות מגיליון "מודל בדיקה" במודל הביקורתי (שורות 38 עד 66).
// ההבדל היחיד: כאן המסה היא הקלט, ומספר היחידות נגזר ממנה, ולא להפך.

const EPS = 1e-6;

export function massGross(buildings) {
  return buildings.reduce((s, b) => s + b.floors * b.plate, 0);
}

// כמה יחידות נכנסות בברוטו עילי נתון
function unitsFromGross(p, gross) {
  const netAll = gross / p.grossFactor;
  const returnArea = p.existingArea + p.existingUnits * p.addPerUnit;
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

  const stalls = Math.round(totalUnits * p.stallsPerUnit);
  const basement = stalls * p.m2PerStall;
  const basementFloors = basement / (p.lotNet * p.basementCoverage);
  const balconies = totalUnits * p.balcony;

  // הכנסות
  const net = p.price / (1 + p.vat);
  const revResid = saleArea * net * (1 + p.premium) + devUnits * p.balcony * net * p.balconyPrem;
  const revOther = p.commerce * p.commercePrice + p.surplus;
  const revenue = revResid + revOther;

  // עלויות
  const levy = p.levyRate * saleArea;
  const cAbove = gross * p.costAbove;
  const cBalcony = totalUnits * p.balcony * p.costBalcony;
  const cBasement = basement * p.costBasement;
  const cSite = p.demolition + p.lotNet * p.devPerM2;
  const cEvac = p.existingUnits * (p.rent * p.evacMonths + p.moving);
  const cConsult = (cAbove + cBalcony + cBasement) * 0.1;
  const cLegal = revenue * 0.043 + 850000;
  const cFees = (gross + basement) * 340;
  const cInsure = (cAbove + cBasement) * 0.018 + p.existingUnits * p.rent * p.evacMonths * 0.04;
  const cConting = (cAbove + cBalcony + cBasement + cSite) * 0.05;
  const cLevy = levy + p.sub1 + p.reserve;
  const preFinance = cAbove + cBalcony + cBasement + cSite + cEvac + cConsult + cLegal + cFees + cInsure + cConting + cLevy;
  const finance = preFinance * ((p.interest * p.debtShare * p.evacMonths) / 12 + 0.015);
  const cost = preFinance + finance;
  const profit = revenue - cost;
  const margin = cost > 0 ? profit / cost : 0;

  return {
    mass, gross, added, netAll: u.netAll, returnArea: u.returnArea, residNet: u.residNet,
    devUnits, saleArea, totalUnits, spare, deficit,
    multiplier: totalUnits / p.existingUnits,
    density: totalUnits / (p.lotNet / 1000),
    sellable, ratioSell, ratioGross, capGross, capUnits,
    service: gross - u.netAll,
    footprint, coverage, maxFloors, height,
    stalls, basement, basementFloors, balconies,
    revenue, revResid, revOther, levy, cost, finance, profit, margin,
    equity: cost * 0.2,
    costLines: [
      ['בנייה עילית', cAbove], ['מרפסות', cBalcony], ['מרתפים', cBasement],
      ['הריסה ופיתוח', cSite], ['שכירות והובלות', cEvac], ['יועצים וניהול', cConsult],
      ['עורכי דין, שיווק ורישום', cLegal], ['אגרות וחיבורים', cFees], ['ביטוח וערבויות', cInsure],
      ['בלתי צפוי מראש', cConting], ['היטל, תת־חלקה ורזרבה', cLevy], ['מימון ותקורה', finance],
    ],
  };
}
