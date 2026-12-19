const test = require("node:test");
const assert = require("node:assert/strict");
const DATA = require("../src/data.js");
const C = require("../src/calc.js");

const near = (a, b, eps = 0.005) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const NB = "\u00a0";

test("data: таблицы заполнены и согласованы", () => {
  const kg = (d) => DATA.rebar.find((r) => r.d === d).kgm;
  assert.equal(kg(12), 0.888);
  assert.equal(kg(16), 1.578);
  assert.equal(kg(25), 3.853);
  for (const k of ["rebar", "angle", "channel", "ibeam", "tubeSq", "tubeRect", "brick", "wallThickness", "cable"]) {
    assert.ok(DATA[k].length > 0, k);
  }
  for (const k of ["angle", "channel", "ibeam", "tubeSq", "tubeRect"]) {
    for (const r of DATA[k]) assert.ok(r.name && r.kgm > 0, `${k} ${r.name}`);
    assert.equal(new Set(DATA[k].map((r) => r.name)).size, DATA[k].length, `${k}: повторы`);
  }
  for (const t of DATA.cable) {
    for (let i = 1; i < t.rows.length; i++) {
      assert.ok(t.rows[i].a > t.rows[i - 1].a && t.rows[i].s > t.rows[i - 1].s, `${t.material} ${t.laying} ${t.cores}`);
    }
  }
  assert.ok(DATA.vatRates.includes(DATA.vatDefault));
  assert.equal(DATA.vatDefault, 22);
});

test("parseNum и fmt", () => {
  assert.equal(C.parseNum("1 250 000,50"), 1250000.5);
  assert.equal(C.parseNum("1\u00a0250\u00a0000,50"), 1250000.5);
  assert.equal(C.parseNum("12,5"), 12.5);
  assert.equal(C.parseNum("12.5"), 12.5);
  assert.equal(C.parseNum(" 7 "), 7);
  assert.ok(Number.isNaN(C.parseNum("")));
  assert.ok(Number.isNaN(C.parseNum("abc")));
  assert.ok(Number.isNaN(C.parseNum("1,2,3")));
  assert.equal(C.fmt(1250000.5), `1${NB}250${NB}000,50`);
  assert.equal(C.fmt(NaN), "—");
  assert.equal(C.fmt(Infinity), "—");
  assert.equal(C.fmt(-0.001), "0,00");
  assert.equal(C.fmtq(24.48), "24,48");
  assert.equal(C.fmtq(3), "3");
  assert.equal(C.fmtq(2797.2028, 1), `2${NB}797,2`);
  assert.equal(C.fmtq(NaN), "—");
});

test("итог сметы", () => {
  const r = C.smetaTotal({ pz: 1e6, fot: 2e5, nrPct: 100, spPct: 50, vremPct: 1.8, zimPct: 2.2, nepredPct: 2, ndsPct: 22 });
  assert.deepEqual(r, {
    nr: 200000, sp: 100000, smr: 1300000, vrem: 23400, zim: 29114.8, nepred: 27050.3,
    bezNds: 1379565.1, nds: 303504.32, total: 1683069.42,
  });
  const empty = C.smetaTotal({ pz: NaN, fot: NaN });
  assert.ok(Number.isNaN(empty.total));
  const only = C.smetaTotal({ pz: 1000, fot: NaN, nrPct: NaN, ndsPct: 22 });
  assert.equal(only.total, 1220);
});

test("индексы, договор, НДС", () => {
  assert.equal(C.indexCalc({ base: 1000, index: 8.52 }).current, 8520);
  const k = C.contractK({ smeta: 12.5e6, contract: 11e6 });
  near(k.k, 0.88, 1e-9); near(k.dropPct, 12, 1e-9);
  assert.ok(Number.isNaN(C.contractK({ smeta: 0, contract: 1 }).k));
  assert.deepEqual(C.ndsSplit({ sum: 122000, pct: 22, mode: "extract" }), { net: 100000, nds: 22000, total: 122000 });
  assert.deepEqual(C.ndsSplit({ sum: 100000, pct: 22, mode: "add" }), { net: 100000, nds: 22000, total: 122000 });
  assert.deepEqual(C.ndsCheck({ net: 100000, nds: 20000, pct: 22 }), { expected: 22000, diff: -2000 });
});

test("КС-3", () => {
  const r = C.ks3({ contract: 1e7, doneBefore: 3e6, donePeriod: 2e6, advancePaid: 3e6, advanceOffsetBefore: 9e5, advanceOffsetPct: 30, retentionPct: 5 });
  assert.equal(r.doneTotal, 5e6); assert.equal(r.remain, 5e6); near(r.pctDone, 50, 1e-9);
  assert.equal(r.offset, 6e5); assert.equal(r.retention, 1e5); assert.equal(r.toPay, 1.3e6);
  assert.equal(r.advanceLeft, 1.5e6); assert.equal(r.overrun, false);
  const cap = C.ks3({ contract: 1e7, doneBefore: 0, donePeriod: 2e6, advancePaid: 1e5, advanceOffsetBefore: 0, advanceOffsetPct: 30, retentionPct: 0 });
  assert.equal(cap.offset, 1e5); assert.equal(cap.toPay, 1.9e6);
  assert.equal(C.ks3({ contract: 1e6, doneBefore: 9e5, donePeriod: 2e5 }).overrun, true);
  assert.ok(Number.isNaN(C.ks3({}).toPay));
});

test("металл", () => {
  assert.equal(C.metalUnitMass({ kind: "rebar", d: 12 }), 0.888);
  near(C.metalUnitMass({ kind: "sheet", t: 10, a: 1.5, b: 6 }), 706.5, 1e-9);
  near(C.metalUnitMass({ kind: "pipe", D: 57, s: 3.5 }), 4.62);
  near(C.metalUnitMass({ kind: "round", d: 20 }), 2.466, 0.001);
  near(C.metalUnitMass({ kind: "square", a: 10 }), 0.785, 1e-9);
  near(C.metalUnitMass({ kind: "strip", b: 40, t: 4 }), 1.256, 1e-9);
  assert.equal(C.metalUnitMass({ kind: "angle", name: "50×5" }), 3.77);
  assert.equal(C.metalUnitMass({ kind: "channel", name: "16" }), 14.2);
  assert.equal(C.metalUnitMass({ kind: "ibeam", name: "20" }), 21);
  assert.equal(C.metalUnitMass({ kind: "tubeSq", name: "100×100×4" }), 11.73);
  assert.ok(Number.isNaN(C.metalUnitMass({ kind: "pipe", D: 10, s: 6 })));
  assert.ok(Number.isNaN(C.metalUnitMass({ kind: "angle", name: "нет" })));
  const s = C.specTotal([{ unit: 0.888, length: 11.7, qty: 100 }, { unit: 706.5, length: 1, qty: 2 }, { unit: NaN, length: 1, qty: 1 }], 3);
  near(s.rows[0], 1038.96); near(s.rows[1], 1413); assert.equal(s.rows[2], 0);
  near(s.sum, 2451.96); near(s.sumReserve, 2525.52);
});

test("бетон", () => {
  near(C.concreteVolume({ kind: "slab", a: 10, b: 8, h: 0.3 }), 24, 1e-9);
  near(C.concreteVolume({ kind: "strip", length: 40, b: 0.4, h: 0.6 }), 9.6, 1e-9);
  near(C.concreteVolume({ kind: "colRect", n: 4, a: 0.4, b: 0.4, h: 3 }), 1.92, 1e-9);
  near(C.concreteVolume({ kind: "colRound", n: 2, d: 0.5, h: 3 }), 1.178, 0.001);
  assert.ok(Number.isNaN(C.concreteVolume({ kind: "slab", a: 10, b: NaN, h: 0.3 })));
  const m = C.mixers(24, 2, 9);
  near(m.withReserve, 24.48, 1e-9); assert.equal(m.count, 3);
  assert.equal(C.mixers(18, 0, 9).count, 2);
});

test("кирпич", () => {
  assert.equal(C.wallThicknessMm(1, 250, 120, 10), 120);
  assert.equal(C.wallThicknessMm(2, 250, 120, 10), 250);
  assert.equal(C.wallThicknessMm(3, 250, 120, 10), 380);
  assert.equal(C.wallThicknessMm(4, 250, 120, 10), 510);
  assert.equal(C.wallThicknessMm(5, 250, 120, 10), 640);
  assert.equal(C.isModular(250, 120, 10), true);
  assert.equal(C.isModular(250, 85, 10), false);
  const r = C.brick({ length: 10, height: 3, wythes: 2, openings: 2, l: 250, w: 120, h: 65, jointV: 10, jointH: 12, reservePct: 5 });
  near(r.area, 28, 1e-9); assert.equal(r.thicknessMm, 250); near(r.volume, 7, 1e-9);
  assert.equal(r.count, 2798); assert.equal(r.countReserve, 2938); near(r.mortar, 1.545, 0.001);
  // швы 10/10, полкирпича: известные 51,3 шт на 1 м²
  near(C.brick({ length: 1, height: 1, wythes: 1, l: 250, w: 120, h: 65, jointV: 10, jointH: 10 }).perM2, 51.28, 0.01);
  assert.ok(Number.isNaN(C.brick({ length: 2, height: 1, wythes: 2, openings: 5, l: 250, w: 120, h: 65 }).count));
});

test("электрика", () => {
  near(C.current({ pKw: 10, u: 380, cos: 0.9, phases: 3 }), 16.88);
  near(C.current({ pKw: 3.5, u: 220, cos: 1, phases: 1 }), 15.91);
  assert.ok(Number.isNaN(C.current({ pKw: 10, u: 380, cos: 1.2, phases: 3 })));
  assert.deepEqual(C.pickSection({ i: 16.88, material: "cu", laying: "air", cores: 3 }), { s: 1.5, a: 19 });
  assert.deepEqual(C.pickSection({ i: 60, material: "cu", laying: "air", cores: 3 }), { s: 16, a: 75 });
  assert.deepEqual(C.pickSection({ i: 60, material: "al", laying: "ground", cores: 3 }), { s: 10, a: 70 });
  assert.equal(C.pickSection({ i: 5000, material: "cu", laying: "air", cores: 3 }), null);
  assert.equal(C.pickSection({ i: 10, material: "cu", laying: "ground", cores: 1 }), null);
  const d = C.voltageDrop({ i: 16.88, lengthM: 50, s: 2.5, material: "cu", phases: 3, cos: 0.9, u: 380 });
  near(d.dv, 9.21); near(d.pct, 2.42);
  const d1 = C.voltageDrop({ i: 16, lengthM: 30, s: 2.5, material: "cu", phases: 1, cos: 1, u: 230 });
  near(d1.dv, 6.72); near(d1.pct, 2.92);
  assert.ok(Number.isNaN(C.voltageDrop({ i: 16, lengthM: 30, s: 0, material: "cu", phases: 1, u: 230 }).dv));
  const sp = C.cableSpec([
    { mark: "ВВГнг(А)-LS 3×2,5", length: 120, lines: 2, reservePct: 5 },
    { mark: "ввгнг(а)-ls 3×2,5 ", length: 48, lines: 1, reservePct: 0 },
    { mark: "ВВГнг(А)-LS 5×10", length: 35, lines: 1, reservePct: 10 },
    { mark: "", length: 10, lines: 1 },
  ]);
  assert.equal(sp.byMark.length, 2);
  near(sp.byMark[0].meters, 300, 1e-9); near(sp.byMark[1].meters, 38.5, 1e-9); near(sp.total, 338.5, 1e-9);
});
