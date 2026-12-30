// YA Urban Renewal: מנוע החישוב. אינו מכיר פרויקט מסוים, כל הנתונים מגיעים מקובץ הפרויקט.
function createYAEngine(J) {
  const RATES = J.rates;
  const G0 = J.base;
  const SCEN = J.scenarios;
  const ALTS = J.alts;
  const L = J.levyRef;

  const clip = (u) => Math.min(1, Math.max(0, u));
  const scen = (s) => ({ ...(SCEN[s] ? SCEN[s].over : {}) });

  function npvQ(f, d) {
    const q = Math.pow(1 + d, 0.25);
    return f.reduce((s, v, i) => s + v / Math.pow(q, i + 1), 0);
  }

  function irrQ(f) {
    let ch = 0, ls = 0;
    for (const v of f) {
      const s = Math.abs(v) < 1 ? 0 : Math.sign(v);
      if (s && ls && s !== ls) ch++;
      if (s) ls = s;
    }
    if (ch !== 1) return null;
    const g = (m) => f.reduce((s, v, j) => s + v / Math.pow(1 + m, j + 1), 0);
    if (g(0) < 0) return -1;
    let lo = 0, hi = 1;
    if (g(hi) > 0) return null;
    for (let i = 0; i < 200; i++) {
      const m = (lo + hi) / 2;
      if (g(m) > 0) lo = m; else hi = m;
    }
    return Math.pow(1 + lo, 4) - 1;
  }

  function flow(x) {
    const p = x.p, c = x.c;
    const B = p.tPlan + p.tPerm;
    const C = B + p.tEvac;
    const H = B + p.months;
    const E = H + p.tail;
    const NQ = Math.ceil(E / 3 - 1e-9);
    const lin = (t, a, d) => clip((t - a) / d);
    const st = (t, a) => (t >= a - 1e-9 ? 1 : 0);
    const S = (t) => {
      const u = lin(t, C, H - C);
      return u * u * (3 - 2 * u);
    };

    const plan = p.units * p.plan;
    const rent = p.exist * p.rent * p.months + p.superv * p.months;
    const atB = c.levy + c.ptax + c.fees + p.exist * (p.lawyer + p.appr + p.moving / 2) + p.sub1 + c.tenTax;
    const atH = p.exist * (p.moving / 2 + p.maint * p.maintPct * p.maintM);
    const bld = c.direct + c.index + c.bzm + c.excl + c.extra + c.vat + (c.soft - plan);
    const own = x.ret * p.price / (1 + p.vat);

    const cum = (t) => {
      const sold = lin(t, C, E - C);
      return {
        early: -(c.init * lin(t, 0, p.tPlan) + plan * (0.6 * lin(t, 0, B) + 0.4 * lin(t, C, H - C))),
        permit: -atB * st(t, B),
        evac: -(rent * lin(t, B, p.months) + atH * st(t, H)),
        build: -bld * S(t),
        sell: -c.sell * sold,
        sales: x.revR * (st(t, H) ? sold : sold * p.front),
        com: x.revC * st(t, Math.min(H + 6, E)),
      };
    };

    const q = [];
    const eT = p.eqPct * x.pre;
    let prev = cum(0), debt = 0, cash = 0, eq = 0, peakD = 0, peakU = 0, cu = 0, intSum = 0, gSum = 0;
    const eqF = [], un = [];

    for (let i = 1; i <= NQ; i++) {
      const t = 3 * i;
      const k = cum(t);
      const f = {};
      let u = 0;
      for (const z in k) { f[z] = k[z] - prev[z]; u += f[z]; }
      prev = k;
      cu += u;
      peakU = Math.min(peakU, cu);

      const interest = debt * p.intr / 4;
      const g = (t > C && t - 3 < H)
        ? (x.revR * lin(t, C, E - C) * p.front * (t < H ? 1 : 0) + own) * p.gfee / 4
        : 0;
      intSum += interest;
      gSum += g;

      const need = -(u - interest - g) - cash;
      let dr = 0, di = 0;
      cash = 0;
      if (need > 0) {
        dr = t > C ? Math.min(need, Math.max(0, eT - eq)) : need;
        eq += dr;
        debt += need - dr;
      } else {
        let s = -need;
        const pay = Math.min(s, debt);
        debt -= pay;
        s -= pay;
        if (t >= H - 1e-9 && debt < 1) di = s; else cash = s;
      }
      if (i === NQ) {
        if (debt > 0) { dr += debt; eq += debt; debt = 0; }
        if (cash > 0) { di += cash; cash = 0; }
      }
      peakD = Math.max(peakD, debt);
      un.push(u);
      eqF.push(di - dr);
      q.push({ t, ...f, u, cu, interest, g, dr, di, debt, cash, cumEq: eq });
    }

    const finCF = intSum + gSum;
    const balPreTax = x.rev - x.pre - finCF;
    const corpTaxRate = p.corpTaxRate != null ? p.corpTaxRate : 0.23;
    const corpTax = Math.max(0, balPreTax) * corpTaxRate;
    const sumDi = q.reduce((s, row) => s + row.di, 0);
    const eqFAfterTax = q.map((row) => {
      const taxShare = (corpTax > 0 && sumDi > 0 && row.di > 0) ? corpTax * (row.di / sumDi) : 0;
      return (row.di - taxShare) - row.dr;
    });

    return {
      q, B, C, H, E, NQ, un, eqF, eqFAfterTax,
      peakU: -peakU, peakD, equity: eq,
      preB: -q.filter((z) => z.t < B - 0.01).reduce((s, z) => s + z.u, 0),
      intSum, gSum, finCF,
      corpTaxRate, corpTax,
      balAfterTax: balPreTax - corpTax,
      npv: npvQ(un, p.disc),
      npvE: npvQ(eqF, p.disc),
      npvEAfterTax: npvQ(eqFAfterTax, p.disc),
      irr: irrQ(un),
      irrE: irrQ(eqF),
      irrEAfterTax: irrQ(eqFAfterTax),
      eT,
    };
  }

  function calc(a, rk, o) {
    const p = { ...G0, ...a, ...(o || {}) };
    const r = { ...RATES[rk] };
    ["res", "base", "balc", "com", "pub", "devl", "demo"].forEach((k) => { r[k] *= p.rateF; });

    const dev = p.units - p.exist;
    const ret = (p.existArea / J.existRefUnits) * p.exist + p.add * p.exist;
    const sale = dev * p.avgDev;
    const pub = p.pub;
    const com = p.com;
    const gross = p.grossF * (ret + sale + com + pub);

    const stR = p.stallR ? p.stallR * p.units : p.stalls;
    const stalls = p.stallR ? stR + com / J.comStall : p.stalls;
    const basement = stalls * p.m2stall;
    const noPark = Math.max(0, p.units - stR);

    const gC = com * p.grossF;
    const gP = pub * p.grossF;
    const gR = gross - gC - gP;
    const aff = 1 - p.affPct * p.affDisc;

    const revR = (sale * aff * p.price - noPark * p.parkDed) / (1 + p.vat);
    const revC = com * p.comPrice;
    const rev = revR + revC;

    // פיצול שקוף: 3 סעיפי לשכת השמאים בפועל מול 5 סעיפים שאינם במחירון השמאים
    const directRes = gR * r.res;
    const directBase = basement * r.base;
    const directBalc = p.units * p.balcony * r.balc;
    const directChamber3 = directRes + directBase + directBalc;

    const directCom = gC * r.com;
    const directPub = gP * r.pub;
    const directDevl = p.landNet * r.devl;
    const directDemo = p.demoArea * r.demo;
    const directTrafo = p.trafo;
    const directNonChamber5 = directCom + directPub + directDevl + directDemo + directTrafo;

    const c = {};
    c.direct = directChamber3 + directNonChamber5;
    c.index = c.direct * p.index;
    c.evac = p.exist * (p.lawyer + p.appr + p.moving + p.rent * p.months + p.maint * p.maintPct * p.maintM)
      + p.superv * p.months + p.sub1;

    const levyM2 = p.levyM2 || p.levyA || (L.v0 + (L.v1 - L.v0) * (Math.min(Math.max(p.units, 140), 230) - L.u0) / (L.u1 - L.u0));
    const levyArea = p.levyIncludeCom ? (sale + com) : sale;
    c.levy = levyM2 * levyArea * p.levyPct / 0.5;

    c.ptax = p.ptax * (ret * p.grossF * r.res + c.evac - p.sub1);
    const vPub = p.vat * gP * r.pub;
    const vTen = p.vat * (ret * p.grossF * r.res + p.exist * p.balcony * r.balc);
    c.vat = p.vatMode === "zero" ? 0 : (p.vatMode === "pub" ? vPub : vPub + vTen);

    c.init = p.init;
    c.fees = (gross + p.units * p.balcony) * p.fee + basement * p.feeB + p.units * p.elec + p.cable;
    c.soft = p.units * p.plan + c.direct * (p.over + p.mgmt + p.insPct) + p.ins + p.tests;
    c.sell = rev * (p.legal + p.mkt);
    c.bzm = c.direct * p.bzm;
    c.excl = c.direct * p.excl;
    c.tenTax = p.tenTax;
    c.extra = p.extra;

    const pre = Object.values(c).reduce((acc, v) => acc + v, 0);
    const x = {
      a, rk, o, p, r, dev, ret, sale, gross, gR, gC, gP,
      stR, stalls, basement, noPark,
      rev, revR, revC, c, pre,
      directBreakdown: {
        res: directRes, base: directBase, balc: directBalc, chamber3: directChamber3,
        com: directCom, pub: directPub, devl: directDevl, demo: directDemo, trafo: directTrafo, nonChamber5: directNonChamber5,
      },
      mult: p.units / p.exist,
      farN: gross / p.landNet,
      farG: gross / p.landGross,
      densG: p.units / p.landGross * 1000,
      densN: p.units / p.landNet * 1000,
      vPub, vTen, levyM2, levyArea,
    };

    const f = flow(x);
    x.f = f;
    c.fin = f.finCF;
    x.cost = pre + c.fin;
    x.bal = rev - x.cost;
    x.onCost = x.bal / x.cost;
    x.onRev = x.bal / rev;
    x.room = rev / (1 + p.target) - x.cost;
    x.balAfterTax = f.balAfterTax;
    x.onCostAfterTax = f.balAfterTax / x.cost;
    return x;
  }

  function solve(x, key, t) {
    const m = 1 + t;
    const g = (y) => y.rev - m * y.cost;
    const w = (v) => calc(x.a, x.rk, { ...x.o, [key]: v });
    const v0 = x.p[key];
    let d;
    if (key === "price") {
      const k = x.sale * (1 - x.p.affPct * x.p.affDisc) / (1 + x.p.vat);
      d = k * (1 - m * (x.p.legal + x.p.mkt));
    } else {
      const c = x.c.direct - x.p.trafo;
      d = -m * (c * (1 + x.p.index + x.p.bzm + x.p.excl + x.p.over + x.p.mgmt + x.p.insPct)
        + x.c.vat + x.p.ptax * x.ret * x.p.grossF * x.r.res) / x.p.rateF;
    }
    const g0 = g(x);
    const v1 = v0 - g0 / d;
    const g1 = g(w(v1));
    const v2 = Math.abs(g1 - g0) < 1 ? v1 : v1 - g1 * (v1 - v0) / (g1 - g0);
    const y = w(v2);
    return { v: v2, v1, on: y.onCost, y };
  }

  // מסלול ב׳: קידום עצמי עד tDeal ואז הכנסת יזם מממן.
  // funds: "pro" כל צד מממן לפי חלקו. "all" היזם המממן מביא את כל ההון ומקבל אותו עם ריבית לפני חלוקה. "exit" מכירת מלוא הזכויות.
  function strat(x, k) {
    const p = x.p, f = x.f, s = k.funds === "exit" ? 1 : k.share;
    const n = Math.ceil(k.tDeal / 3 - 1e-9), t0 = 3 * n;
    const pre = x.c.init * clip(t0 / p.tPlan) + 0.6 * p.units * p.plan * clip(t0 / f.B);
    const vU = k.perUnit * x.dev, vP = k.profitPct * Math.max(0, x.bal);
    const V = k.pay ? Math.min(vU, vP) : 0, inn = s * (V + pre);
    let bal = 0, cu = 0, mn = 0;
    const fl = f.eqF.map((v, i) => {
      let u;
      if (i < n) u = v;
      else if (k.funds !== "all") u = (1 - s) * v;
      else {
        bal *= 1 + p.intr / 4;
        if (v < 0) { bal -= v; u = 0; }
        else { const r = Math.min(v, bal); bal -= r; u = (1 - s) * (v - r); }
      }
      if (i === n - 1) u += inn;
      cu += u; mn = Math.min(mn, cu);
      return u;
    });
    return { vU, vP, V, inn, pre, fl, net: cu, peak: -mn, npv: npvQ(fl, p.disc), unpaid: bal };
  }

  // מנוף מוגדר כנתונים בקובץ הפרויקט: set קובע ערך, mul מכפיל, add מוסיף, max קובע מינימום.
  function leverOver(lv, p) {
    const o = { ...(lv.set || {}) };
    for (const k in lv.mul || {}) o[k] = +(p[k] * lv.mul[k]).toFixed(6);
    for (const k in lv.add || {}) o[k] = p[k] + lv.add[k];
    for (const k in lv.max || {}) o[k] = Math.max(p[k], lv.max[k]);
    return o;
  }

  return { RATES, G0, SCEN, ALTS, scen, calc, flow, solve, strat, leverOver, npvQ, irrQ };
}
if (typeof module !== "undefined") module.exports = { createYAEngine };
