/* Расчётное ядро: чистые функции, без DOM и сети. */
(function (root) {
  "use strict";
  var DATA = (typeof module !== "undefined" && module.exports) ? require("./data.js") : root.DATA;
  var NBSP = "\u00a0";

  function parseNum(s) {
    if (typeof s === "number") return isFinite(s) ? s : NaN;
    if (s == null) return NaN;
    var t = String(s).replace(/[\s\u00a0\u202f]/g, "").replace(/,/g, ".").replace(/\u2212/g, "-");
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
    return parseFloat(t);
  }
  function z(x) { return isFinite(x) ? x : 0; }          // пустое поле процента = 0
  function r2(n) { return isFinite(n) ? Math.round((n + (n < 0 ? -1e-9 : 1e-9)) * 100) / 100 : NaN; }
  function rN(n, d) { var k = Math.pow(10, d); return isFinite(n) ? Math.round((n + (n < 0 ? -1e-9 : 1e-9)) * k) / k : NaN; }

  function group(intPart) { return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP); }
  function fmt(n, digits) {
    if (typeof n !== "number" || !isFinite(n)) return "—";
    if (digits == null) digits = 2;
    var neg = n < 0, p = Math.abs(rN(n, digits)).toFixed(digits).split(".");
    if (neg && Number(p.join(".")) === 0) neg = false;
    return (neg ? "\u2212" : "") + group(p[0]) + (p[1] ? "," + p[1] : "");
  }
  // количество: до digits знаков, без хвостовых нулей
  function fmtq(n, digits) {
    if (typeof n !== "number" || !isFinite(n)) return "—";
    if (digits == null) digits = 3;
    var neg = n < 0, s = Math.abs(rN(n, digits)).toFixed(digits);
    if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
    var p = s.split(".");
    if (neg && Number(s) === 0) neg = false;
    return (neg ? "\u2212" : "") + group(p[0]) + (p[1] ? "," + p[1] : "");
  }

  // ---------- сметчику ----------
  function smetaTotal(o) {
    var pz = o.pz, fot = z(o.fot);
    if (!isFinite(pz) || pz < 0 || fot < 0) {
      return { nr: NaN, sp: NaN, smr: NaN, vrem: NaN, zim: NaN, nepred: NaN, bezNds: NaN, nds: NaN, total: NaN };
    }
    var nr = r2(fot * z(o.nrPct) / 100);
    var sp = r2(fot * z(o.spPct) / 100);
    var smr = r2(pz + nr + sp);
    var vrem = r2(smr * z(o.vremPct) / 100);
    var zim = r2((smr + vrem) * z(o.zimPct) / 100);
    var nepred = r2((smr + vrem + zim) * z(o.nepredPct) / 100);
    var bezNds = r2(smr + vrem + zim + nepred);
    var nds = r2(bezNds * z(o.ndsPct) / 100);
    return { nr: nr, sp: sp, smr: smr, vrem: vrem, zim: zim, nepred: nepred, bezNds: bezNds, nds: nds, total: r2(bezNds + nds) };
  }

  function indexCalc(o) {
    return { current: (isFinite(o.base) && isFinite(o.index)) ? r2(o.base * o.index) : NaN };
  }
  function contractK(o) {
    if (!isFinite(o.smeta) || !isFinite(o.contract) || o.smeta <= 0) return { k: NaN, dropPct: NaN };
    var k = o.contract / o.smeta;
    return { k: k, dropPct: (1 - k) * 100 };
  }
  function ndsSplit(o) {
    var pct = z(o.pct);
    if (!isFinite(o.sum)) return { net: NaN, nds: NaN, total: NaN };
    if (o.mode === "extract") {
      var nds = r2(o.sum * pct / (100 + pct));
      return { net: r2(o.sum - nds), nds: nds, total: r2(o.sum) };
    }
    var add = r2(o.sum * pct / 100);
    return { net: r2(o.sum), nds: add, total: r2(o.sum + add) };
  }
  function ks3(o) {
    var contract = o.contract, period = o.donePeriod;
    if (!isFinite(period)) period = NaN;
    var before = z(o.doneBefore);
    var doneTotal = isFinite(period) ? r2(before + period) : (before > 0 ? r2(before) : NaN);
    var remain = isFinite(contract) && isFinite(doneTotal) ? r2(contract - doneTotal) : NaN;
    var pctDone = isFinite(contract) && contract > 0 && isFinite(doneTotal) ? doneTotal / contract * 100 : NaN;
    var advLeftBefore = Math.max(z(o.advancePaid) - z(o.advanceOffsetBefore), 0);
    var offset = isFinite(period) ? r2(Math.min(period * z(o.advanceOffsetPct) / 100, advLeftBefore)) : NaN;
    var retention = isFinite(period) ? r2(period * z(o.retentionPct) / 100) : NaN;
    var toPay = isFinite(period) ? r2(period - offset - retention) : NaN;
    return {
      doneTotal: doneTotal, remain: remain, pctDone: pctDone, offset: offset, retention: retention, toPay: toPay,
      advanceLeft: isFinite(offset) ? r2(advLeftBefore - offset) : r2(advLeftBefore),
      overrun: isFinite(remain) && remain < -0.004
    };
  }
  function ndsCheck(o) {
    if (!isFinite(o.net) || !isFinite(o.nds)) return { expected: NaN, diff: NaN };
    var expected = r2(o.net * z(o.pct) / 100);
    return { expected: expected, diff: r2(o.nds - expected) };
  }

  // ---------- металл ----------
  var K_ROUND = Math.PI / 4 * 7850 / 1e6;   // кг/м на мм²: d²·0,0061654
  var K_PIPE = Math.PI * 7850 / 1e6;        // (D − s)·s·0,0246615
  function lookup(list, name) {
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i].kgm;
    return NaN;
  }
  function pos(x) { return isFinite(x) && x > 0; }
  // кг на 1 м; для листа — кг на 1 лист
  function metalUnitMass(o) {
    switch (o.kind) {
      case "rebar":
        for (var i = 0; i < DATA.rebar.length; i++) if (DATA.rebar[i].d === o.d) return DATA.rebar[i].kgm;
        return pos(o.d) ? rN(o.d * o.d * K_ROUND, 3) : NaN;
      case "round": return pos(o.d) ? o.d * o.d * K_ROUND : NaN;
      case "square": return pos(o.a) ? o.a * o.a * 0.00785 : NaN;
      case "strip": return pos(o.b) && pos(o.t) ? o.b * o.t * 0.00785 : NaN;
      case "sheet": return pos(o.t) && pos(o.a) && pos(o.b) ? o.t * o.a * o.b * 7.85 : NaN;
      case "pipe": return pos(o.D) && pos(o.s) && o.s * 2 < o.D ? (o.D - o.s) * o.s * K_PIPE : NaN;
      case "angle": return lookup(DATA.angle, o.name);
      case "channel": return lookup(DATA.channel, o.name);
      case "ibeam": return lookup(DATA.ibeam, o.name);
      case "tubeSq": return lookup(DATA.tubeSq, o.name);
      case "tubeRect": return lookup(DATA.tubeRect, o.name);
    }
    return NaN;
  }
  function specTotal(items, reservePct) {
    var rows = [], sum = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i], m = it.unit * it.length * it.qty;
      m = isFinite(m) && m > 0 ? m : 0;
      rows.push(m); sum += m;
    }
    return { rows: rows, sum: sum, sumReserve: sum * (1 + z(reservePct) / 100) };
  }

  // ---------- бетон ----------
  function concreteVolume(o) {
    var v;
    switch (o.kind) {
      case "slab": v = o.a * o.b * o.h; break;
      case "strip": v = o.length * o.b * o.h; break;
      case "colRect": v = o.n * o.a * o.b * o.h; break;
      case "colRound": v = o.n * Math.PI * o.d * o.d / 4 * o.h; break;
      case "custom": v = o.v; break;
      default: v = NaN;
    }
    return isFinite(v) && v > 0 ? v : NaN;
  }
  function mixers(volume, reservePct, mixerVol) {
    if (!pos(volume)) return { withReserve: NaN, count: NaN };
    var w = volume * (1 + z(reservePct) / 100);
    return { withReserve: w, count: pos(mixerVol) ? Math.ceil(w / mixerVol - 1e-9) : NaN };
  }

  // ---------- кирпич ----------
  function isModular(l, w, jointV) { return Math.abs(l - (2 * w + jointV)) <= 2; }
  function wallThicknessMm(wythes, l, w, jointV) {
    var full = Math.floor(wythes / 2), half = wythes % 2;
    return full * l + half * w + (full + half - 1) * jointV;
  }
  function brick(o) {
    var bad = { area: NaN, thicknessMm: NaN, volume: NaN, perM2: NaN, count: NaN, countReserve: NaN, mortar: NaN };
    var area = o.length * o.height - z(o.openings);
    if (!pos(area) || !pos(o.l) || !pos(o.w) || !pos(o.h) || !(o.wythes >= 1)) return bad;
    var jv = z(o.jointV), jh = z(o.jointH);
    var perM2 = o.wythes / ((o.l + jv) / 1000 * (o.h + jh) / 1000);
    var exact = area * perM2;
    var th = wallThicknessMm(o.wythes, o.l, o.w, jv);
    var volume = area * th / 1000;
    var mortar = volume - exact * o.l * o.w * o.h / 1e9;
    return {
      area: area, thicknessMm: th, volume: volume, perM2: perM2,
      count: Math.ceil(exact - 1e-9),
      countReserve: Math.ceil(exact * (1 + z(o.reservePct) / 100) - 1e-9),
      mortar: mortar > 0 ? mortar : 0
    };
  }

  // ---------- электрика ----------
  function current(o) {
    if (!pos(o.pKw) || !pos(o.u) || !pos(o.cos) || o.cos > 1) return NaN;
    return o.pKw * 1000 / ((o.phases === 3 ? Math.sqrt(3) : 1) * o.u * o.cos);
  }
  function cableTable(material, laying, cores) {
    for (var i = 0; i < DATA.cable.length; i++) {
      var t = DATA.cable[i];
      if (t.material === material && t.laying === laying && t.cores === cores) return t.rows;
    }
    return null;
  }
  function pickSection(o) {
    var rows = cableTable(o.material, o.laying, o.cores);
    if (!rows || !pos(o.i)) return null;
    for (var i = 0; i < rows.length; i++) if (rows[i].a >= o.i) return { s: rows[i].s, a: rows[i].a };
    return null;
  }
  function voltageDrop(o) {
    var rho = pos(o.rho) ? o.rho : DATA.rho[o.material];
    if (!pos(o.i) || !pos(o.lengthM) || !pos(o.s) || !pos(o.u) || !pos(rho)) return { dv: NaN, pct: NaN };
    var cos = pos(o.cos) && o.cos <= 1 ? o.cos : 1;
    var dv = (o.phases === 3 ? Math.sqrt(3) : 2) * o.i * o.lengthM * rho / o.s * cos;
    return { dv: dv, pct: dv / o.u * 100 };
  }
  function cableSpec(items) {
    var map = {}, order = [], total = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i], mark = String(it.mark || "").trim().replace(/\s+/g, " ");
      var m = it.length * (pos(it.lines) ? it.lines : 1) * (1 + z(it.reservePct) / 100);
      if (!mark || !pos(m)) continue;
      var key = mark.toLowerCase();
      if (!(key in map)) { map[key] = { mark: mark, meters: 0 }; order.push(key); }
      map[key].meters += m; total += m;
    }
    return { byMark: order.map(function (k) { return map[k]; }), total: total };
  }

  var CALC = {
    parseNum: parseNum, r2: r2, rN: rN, fmt: fmt, fmtq: fmtq,
    smetaTotal: smetaTotal, indexCalc: indexCalc, contractK: contractK, ndsSplit: ndsSplit, ks3: ks3, ndsCheck: ndsCheck,
    metalUnitMass: metalUnitMass, specTotal: specTotal,
    concreteVolume: concreteVolume, mixers: mixers,
    brick: brick, wallThicknessMm: wallThicknessMm, isModular: isModular,
    current: current, cableTable: cableTable, pickSection: pickSection, voltageDrop: voltageDrop, cableSpec: cableSpec
  };
  if (typeof module !== "undefined" && module.exports) module.exports = CALC;
  else root.CALC = CALC;
})(typeof window !== "undefined" ? window : globalThis);
