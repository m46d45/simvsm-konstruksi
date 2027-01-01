const { loadApp } = require("./load-app");

const W = loadApp();
const D = W.VSM_DATA;
const S = W.VSM_SIM;
const M = W.VSM_MAP;
const C = W.VSM_COACH;

let passed = 0;
let failed = 0;
const failures = [];

function assert(cond, msg) {
  if (cond) {
    passed += 1;
    return;
  }
  failed += 1;
  failures.push(msg);
  console.error("GAGAL:", msg);
}

function almost(a, b, tol, msg) {
  assert(Math.abs(a - b) <= tol, `${msg} (dapat ${a}, harap ${b} ±${tol})`);
}

function sumWip(st) {
  return Object.values(st).reduce((s, v) => s + v, 0);
}

// --- Halpin tables stay exact ---
const prod = D.cases.precast.tables.productivity;
assert(prod[2][2] === 7.98, "Halpin 2/2 = 7.98");
assert(prod[2][4] === 12.01, "Halpin 2/4 = 12.01");
assert(prod[3][6] === 17.02, "Halpin 3/6 = 17.02");
assert(prod[4][8] === 18.56, "Halpin 4/8 = 18.56");
assert(prod[5][8] === 18.01, "Halpin 5/8 = 18.01");
assert(prod[4][2] === 7.98 && prod[5][2] === 7.98, "2 form tetap 7.98");
assert(D.cases.precast.tables.activityMin.mixPour === 30, "Tabel 14.3 mixPour");
assert(D.cases.precast.tables.activityMin.steamCure === 120, "Tabel 14.3 cure");
assert(D.cases.precast.tables.formDelays[2][2][0] === 0, "CS delay pull 0");
assert(D.cases.precast.tables.waitCurePct[4][8] === 65, "wait cure 4/8");
assert(D.cases.precast.tables.craneIdlePct[4][8] === 6, "crane idle 4/8");
assert(D.cases.precast.tables.crewAvailPct[2][4] === 3, "crew avail 2/4");

// --- K1 Little + station sum, all 16 combos, deterministic ---
const crews = [2, 3, 4, 5];
const forms = [2, 4, 6, 8];
for (const c of crews) {
  for (const f of forms) {
    const r1 = S.simulatePrecast({
      ...D.cases.precast.current,
      crews: c,
      forms: f,
    });
    const r2 = S.simulatePrecast(
      { ...D.cases.precast.current, crews: c, forms: f },
      { seed: 99 }
    );
    almost(r1.metrics.produktivitasPerJam, prod[c][f], 1e-9, `TH Halpin ${c}/${f}`);
    almost(
      r1.metrics.wipRata,
      r1.metrics.produktivitasPerJam * r1.metrics.leadTime,
      1e-6,
      `Little ${c}/${f}`
    );
    almost(sumWip(r1.metrics.wipStasiun), r1.metrics.wipRata, 1e-6, `stasiun=total ${c}/${f}`);
    almost(r1.metrics.unitPrice, r2.metrics.unitPrice, 1e-6, `unit price seed ${c}/${f}`);
    almost(r1.metrics.wipRata, r2.metrics.wipRata, 1e-9, `WIP seed ${c}/${f}`);
  }
}

const pCs = S.run("precast", D.cases.precast.current);
const pHor = S.simulatePrecast(D.cases.precast.current, { horizonJam: 80 });
almost(pCs.metrics.unitPrice, pHor.metrics.unitPrice, 1e-6, "P6 unit price horizon");
assert(pCs.metrics.satuanWip === "elemen", "satuan WIP precast = elemen");

// --- K5 no rate multipliers; pull does not raise CS LT ---
const ring = S.simulatePrecast({
  ...D.cases.precast.current,
  processPreset: "ringkasSiklusForm",
});
almost(ring.metrics.produktivitasPerJam, 7.98, 1e-9, "K5 ringkas tidak menaikkan TH");
assert(ring.metrics.processTime < pCs.metrics.processTime, "K5 ringkas menurunkan PT");
const gabung = S.simulatePrecast({
  ...D.cases.precast.current,
  processPreset: "gabungCleanReturn",
});
almost(gabung.metrics.produktivitasPerJam, 7.98, 1e-9, "K5 gabung tidak menaikkan TH");
const peak = S.simulatePrecast({
  ...D.cases.precast.current,
  crews: 4,
  forms: 8,
  processPreset: "ringkasSiklusForm",
});
assert(peak.metrics.produktivitasPerJam <= 18.56 + 1e-9, "K5 puncak tidak melewati 18,56");
const pull = S.simulatePrecast({
  ...D.cases.precast.current,
  prioritasPullForm: true,
});
assert(pull.metrics.leadTime <= pCs.metrics.leadTime + 1e-9, "K5 prioritas pull tidak menaikkan LT CS");
assert(pull.metrics.formDelay[0] === 0 && pull.metrics.formDelay[1] === 0, "K5 delay 0 tetap 0");

// --- K2 calibration, horizon stability, Little in-situ ---
const cs = S.run("insitu", D.cases.insitu.current);
almost(cs.metrics.produktivitas, 0.8, 0.03, "K2 TH CS selaras 0,8");
assert(cs.detail.outputAktual === 0.8, "K2 output lapangan tercatat di CS");
assert(cs.metrics.warmupJam === 80, "K2 warm-up 80 jam");
const h1 = S.simulateInsitu(D.cases.insitu.current, { horizonJam: 800 });
const h2 = S.simulateInsitu(D.cases.insitu.current, { horizonJam: 1200 });
almost(h1.metrics.produktivitas, h2.metrics.produktivitas, 0.03, "K2 stabil horizon");
almost(
  cs.metrics.wipRata,
  cs.metrics.littleRhs,
  0.25,
  "Little in-situ CS"
);
const csAgain = S.run("insitu", D.cases.insitu.current);
almost(cs.metrics.leadTime, csAgain.metrics.leadTime, 1e-9, "seed 42 deterministik");
const csSeed = S.simulateInsitu(D.cases.insitu.current, { seed: 7 });
assert(typeof csSeed.metrics.leadTime === "number", "seed lain tetap jalan");

// --- K3 pull proportional, no silent crane wait cut ---
const bek6 = D.buildFutureScenario("insitu", {
  resources: { ...D.cases.insitu.current.resources, bekisting: 6 },
  policies: {},
  processPreset: "none",
});
const bek6pull = D.buildFutureScenario("insitu", {
  resources: { ...D.cases.insitu.current.resources, bekisting: 6 },
  policies: { pullFabrikasi: true },
  processPreset: "none",
});
assert(bek6pull.wipSangkarMax === 6, "K3 wip cap = jumlah set");
assert(bek6pull.waitingJam.crane === D.cases.insitu.current.waitingJam.crane, "K3 tidak memotong W.crane");
const r6 = S.run("insitu", bek6);
const r6p = S.run("insitu", bek6pull);
assert(r6.metrics.produktivitas > cs.metrics.produktivitas + 0.05, "K3 bekisting 6 menaikkan TH");
almost(r6p.metrics.produktivitas, r6.metrics.produktivitas, 0.05, "K3 pull tidak menghapus manfaat bekisting");
assert(r6p.metrics.unitPrice <= r6.metrics.unitPrice * 1.02, "K3 pull tidak menaikkan harga satuan secara semu");

// --- P1 crane util: waiting before start is not busy ---
assert(cs.metrics.utilisasi.crane < 30, "P1 utilisasi crane CS tidak lagi ~35%");
assert(cs.metrics.utilisasi.crane > 5, "P1 crane tetap tercatat bekerja");

// --- P2 no strip without crew ---
assert(cs.metrics.bongkarTanpaKru === 0, "P2 CS bongkar selalu dengan kru");
const tight = D.buildFutureScenario("insitu", {
  resources: { ...D.cases.insitu.current.resources, bekisting: 6, kruBekisting: 2 },
  policies: {},
  processPreset: "none",
});
const rTight = S.run("insitu", tight);
assert(rTight.metrics.bongkarTanpaKru === 0, "P2 bekisting 6 + kru 2 tanpa bongkar liar");

// --- P3 bottleneck labels ---
assert(cs.bottleneck === "Bekisting", "P3 in-situ CS bottleneck bekisting");
assert(S.run("precast", { ...D.cases.precast.current, crews: 3, forms: 4 }).bottleneck === "Kru", "P3 precast 3/4 kru");
assert(S.run("precast", { ...D.cases.precast.current, crews: 4, forms: 8 }).bottleneck.indexOf("Crane") === 0, "P3 precast 4/8 crane");
assert(pCs.bottleneck === "Form", "P3 precast CS form");

// --- P4 cost down when crew reduced ---
const kru2 = D.buildFutureScenario("insitu", {
  resources: { ...D.cases.insitu.current.resources, kruBekisting: 2 },
  policies: {},
  processPreset: "none",
});
assert(kru2.biayaOperasiHarian < D.cases.insitu.current.biayaOperasiHarian, "P4 biaya turun saat kru dikurangi");

// --- P5 no double count cor kelompok ---
const scenB = D.cases.insitu.scenarios.find((s) => s.id === "B");
const runB = S.run("insitu", scenB);
almost(runB.detail.waiting.beton, 1.8, 1e-9, "P5 W.beton B tetap 1,8 (tidak dibagi 2)");

// --- P6 amortisasi seragam ---
assert(S.AMORT_HARI === 60, "P6 amortisasi 60 hari");
assert(D.AMORT_HARI === 60, "P6 data amortisasi 60 hari");

// --- K4 / P7 map matches cards ---
function checkMap(caseId, scenario, result) {
  const model =
    caseId === "precast"
      ? M.buildPrecastMap(scenario, result.metrics, D.cases.precast.tables, result.detail)
      : M.buildInsituMap(scenario, result.metrics);
  almost(model.processTime, result.metrics.processTime, 1e-6, `K4 PT peta ${result.scenarioId}`);
  almost(model.leadTime, result.metrics.leadTime, 1e-6, `K4 LT peta ${result.scenarioId}`);
  almost(model.vaRatio, result.metrics.vaRatio, 1e-6, `K4 VA peta ${result.scenarioId}`);
  model.inventories.forEach((inv) => {
    assert(inv.qty !== "—" && inv.qty !== "menumpuk" && inv.qty !== "1–2" && inv.qty !== "1–3", `P7 inventori ${inv.label}`);
  });
  const svg = M.renderSvg(model);
  assert(svg.includes(`VA ${D.formatNum(result.metrics.processTime, 1)} jam`), `K4 SVG VA ${result.scenarioId}`);
  assert(svg.includes(`rasio ${D.formatNum(result.metrics.vaRatio * 100, 1)}%`), `K4 SVG rasio ${result.scenarioId}`);
}

checkMap("insitu", D.cases.insitu.current, cs);
checkMap("precast", D.cases.precast.current, pCs);

const fsPrecast = D.buildFutureScenario("precast", {
  resources: { crews: 4, forms: 8 },
  policies: { prioritasPullForm: true, jadwalCuring: true },
  processPreset: "ringkasSiklusForm",
});
const rFsP = S.run("precast", fsPrecast);
checkMap("precast", fsPrecast, rFsP);
assert(
  rFsP.detail.activityMin.mixPour < D.cases.precast.tables.activityMin.mixPour,
  "K4 preset mengubah CT aktivitas"
);
assert(rFsP.metrics.formDelay[0] < D.cases.precast.tables.formDelays[4][8][0], "K4 delay peta ikut kebijakan");

const gabungFs = D.buildFutureScenario("insitu", {
  resources: { ...D.cases.insitu.current.resources },
  policies: {},
  processPreset: "gabungSetelBekisting",
});
const rGab = S.run("insitu", gabungFs);
checkMap("insitu", gabungFs, rGab);

// --- P8 takt ---
assert(cs.metrics.taktJam === 4, "P8 takt in-situ 4 jam/kolom");
assert(pCs.metrics.taktJam > 0, "P8 takt precast terhitung");
const mapCs = M.buildInsituMap(D.cases.insitu.current, cs.metrics);
assert(mapCs.taktNote.includes("takt"), "P8 takt tampil di peta");

// --- P10 / P11 labels and future field output ---
assert(String(cs.label).includes("lapangan"), "P10 label CS lapangan");
const fsIns = D.buildFutureScenario("insitu", {
  resources: { ...D.cases.insitu.current.resources, bekisting: 5 },
  policies: {},
  processPreset: "none",
});
const rFsI = S.run("insitu", fsIns);
assert(rFsI.detail.outputAktual == null, "P11 future tidak membawa output lapangan");
const narFs = M.narrativeHtml("insitu", fsIns);
assert(!narFs.includes("0,8") && !narFs.includes("0.8"), "P11 narasi future tanpa 0,8");

// --- export txt/csv same numbers ---
const runs = { CS: cs, F1: rFsI };
const csv = C.buildCompareCsv(C.orderedRuns(runs));
const txt = C.buildTextReport("insitu", runs);
assert(csv.includes(D.formatNum(cs.metrics.leadTime, 3).replace(/\./g, ",")) || csv.includes(D.formatNum(cs.metrics.leadTime, 3)), "CSV memuat LT CS");
assert(txt.includes(D.formatNum(cs.metrics.leadTime, 1)), "TXT memuat LT CS");
assert(txt.includes(D.formatNum(cs.metrics.wipRata, 2)), "TXT memuat WIP CS");
assert(txt.includes("kolom"), "TXT memakai satuan kolom");
assert(!txt.includes("ad-hoc).."), "tidak ada titik ganda");
assert(!txt.includes("tuas") && !JSON.stringify(D.FUTURE_GUIDE).includes("tuas"), "istilah pengungkit");

// --- P9 note exists in source strings via report ---
assert(txt.includes("Batas VSM"), "P9 batas VSM di ekspor");

// --- VSM map anatomy: 2-level Lead-Time Ladder, calibration, bottleneck, Kaizen, Pull ---
const csMapModel = M.buildInsituMap(D.cases.insitu.current, cs.metrics, {
  bottleneck: cs.bottleneck,
  isFuture: false,
});
const csNvaSum = csMapModel.entryNva + csMapModel.gapNva.reduce((s, v) => s + v, 0);
almost(csNvaSum + csMapModel.processTime, cs.metrics.leadTime, 1e-6, "Ladder NVA+VA = LT in-situ CS");
assert(csMapModel.kalibrasiJam > 10, "Kalibrasi jam terekam di model peta CS");
const csSvg = M.renderSvg(csMapModel);
assert(csSvg.includes("kalib."), "Tunggu kalibrasi tampil transparan di peta CS");
assert(csSvg.includes("BOTTLENECK"), "Tanda bottleneck tampil di peta CS");
assert(!csSvg.includes("vsm-kaizen"), "Current State tidak menampilkan Kaizen burst");
assert(!csSvg.includes("PULL "), "Current State in-situ memakai aliran push");

const scenC = D.cases.insitu.scenarios.find((s) => s.id === "C");
const runC = S.run("insitu", scenC);
const cMapModel = M.buildInsituMap(scenC, runC.metrics, {
  bottleneck: runC.bottleneck,
  isFuture: true,
});
const cNvaSum = cMapModel.entryNva + cMapModel.gapNva.reduce((s, v) => s + v, 0);
almost(cNvaSum + cMapModel.processTime, runC.metrics.leadTime, 1e-6, "Ladder NVA+VA = LT in-situ C");
const cSvg = M.renderSvg(cMapModel);
assert(cSvg.includes("vsm-kaizen"), "Future State C menampilkan Kaizen burst");
assert(cSvg.includes("PULL ≤5"), "Future State C menampilkan panah Pull/CONWIP");

const pCsMapModel = M.buildPrecastMap(
  D.cases.precast.current,
  pCs.metrics,
  D.cases.precast.tables,
  pCs.detail,
  { bottleneck: pCs.bottleneck, isFuture: false }
);
const pCsNvaSum = pCsMapModel.entryNva + pCsMapModel.gapNva.reduce((s, v) => s + v, 0);
almost(pCsNvaSum + pCsMapModel.processTime, pCs.metrics.leadTime, 1e-6, "Ladder NVA+VA = LT precast CS");
assert(M.renderSvg(pCsMapModel).includes("BOTTLENECK"), "Peta precast CS menandai bottleneck");

const pFsMapModel = M.buildPrecastMap(
  fsPrecast,
  rFsP.metrics,
  D.cases.precast.tables,
  rFsP.detail,
  { bottleneck: rFsP.bottleneck, isFuture: true }
);
const pFsSvg = M.renderSvg(pFsMapModel);
assert(pFsSvg.includes("vsm-kaizen"), "Peta precast Future menampilkan Kaizen burst");
assert(pFsSvg.includes("PULL FORM"), "Peta precast prioritas pull menampilkan panah Pull");

// --- Displayed Lead-Time Ladder totals match every preset, after rounding ---
function displayedNumber(value) {
  return Number(value.replace(/\./g, "").replace(",", "."));
}

function checkDisplayedLadder(svg, label) {
  const leadMatch = svg.match(/Lead time ([\d.,]+) jam · NVA ([\d.,]+) jam/);
  const vaMatch = svg.match(/>VA ([\d.,]+) jam · rasio/);
  const nvaSegments = Array.from(
    svg.matchAll(/data-ladder-segment="nva"[^>]*>([\d.,]+) j<\/text>/g),
    (match) => displayedNumber(match[1])
  );
  const vaSegments = Array.from(
    svg.matchAll(/data-ladder-segment="va"[^>]*>([\d.,]+) j<\/text>/g),
    (match) => displayedNumber(match[1])
  );
  assert(leadMatch && vaMatch, `${label}: header ladder ditemukan`);
  assert(nvaSegments.length > 0 && vaSegments.length > 0, `${label}: segmen ladder ditemukan`);
  const nvaTotal = displayedNumber(leadMatch[2]);
  const vaTotal = displayedNumber(vaMatch[1]);
  const leadTotal = displayedNumber(leadMatch[1]);
  almost(nvaSegments.reduce((sum, value) => sum + value, 0), nvaTotal, 1e-9, `${label}: total segmen NVA tampil`);
  almost(vaSegments.reduce((sum, value) => sum + value, 0), vaTotal, 1e-9, `${label}: total segmen VA tampil`);
  almost(nvaTotal + vaTotal, leadTotal, 1e-9, `${label}: NVA + VA tampil = lead time`);
}

function linearChannel(value) {
  const channel = parseInt(value, 16) / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function contrastRatio(hexA, hexB) {
  function luminance(hex) {
    const channels = hex.match(/[0-9a-f]{2}/gi).map(linearChannel);
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }
  const [lighter, darker] = [luminance(hexA), luminance(hexB)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

assert(contrastRatio("#ffffff", "#8a5208") >= 4.5, "Badge bottleneck lolos kontras 4,5:1");
assert(csSvg.includes('fill="#8a5208"'), "Badge bottleneck memakai warna kontras");

D.cases.insitu.scenarios.forEach((scenario) => {
  const result = S.run("insitu", scenario);
  const model = M.buildInsituMap(scenario, result.metrics, {
    bottleneck: result.bottleneck,
    isFuture: true,
  });
  checkDisplayedLadder(M.renderSvg(model), `In-situ ${scenario.id}`);
});

D.cases.precast.scenarios.forEach((scenario) => {
  const result = S.run("precast", scenario);
  const model = M.buildPrecastMap(
    scenario,
    result.metrics,
    D.cases.precast.tables,
    result.detail,
    { bottleneck: result.bottleneck, isFuture: true }
  );
  checkDisplayedLadder(M.renderSvg(model), `Precast ${scenario.id}`);
});

// --- Corrupt and unknown localStorage sessions are discarded safely ---
const SESSION_KEY = "simvsm-session-v1";
const corruptSession = loadApp("{");
assert(corruptSession.localStorage.getItem(SESSION_KEY) === null, "Session JSON rusak dibuang");

const unknownVersion = loadApp({ schemaVersion: 999 });
assert(unknownVersion.localStorage.getItem(SESSION_KEY) === null, "Versi skema tak dikenal dibuang");

const malformedSession = loadApp({
  schemaVersion: 1,
  runs: { insitu: { CS: {} }, precast: "rusak" },
  built: { insitu: { F1: [] } },
  drafts: { insitu: { step: "salah" }, precast: [] },
  selectedByCase: { insitu: "CS" },
  vsmCompareMode: "ya",
});
const cleanedSession = JSON.parse(malformedSession.localStorage.getItem(SESSION_KEY));
assert(Object.keys(cleanedSession.runs.insitu).length === 0, "Run berbentuk salah diabaikan");
assert(Object.keys(cleanedSession.runs.precast).length === 0, "Bucket run rusak diabaikan");
assert(Object.keys(cleanedSession.built.insitu).length === 0, "Skenario tersimpan rusak diabaikan");
assert(cleanedSession.drafts.insitu === null, "Draft rusak diabaikan");
assert(cleanedSession.selectedByCase.insitu === null, "Pilihan tanpa run valid diabaikan");

// --- Reset clears persisted runs only for the active operation ---
const resetWindow = loadApp({
  schemaVersion: 1,
  runs: { insitu: { CS: cs }, precast: { CS: pCs } },
  built: { insitu: {}, precast: {} },
  drafts: {
    insitu: D.defaultFutureDraft("insitu"),
    precast: D.defaultFutureDraft("precast"),
  },
  selectedByCase: { insitu: null, precast: null },
  vsmCompareMode: false,
});
const clickHandler = resetWindow.document.body.listeners.click;
clickHandler({
  target: {
    closest(selector) {
      return selector === "[data-open-case]"
        ? { dataset: { openCase: "insitu" } }
        : null;
    },
  },
});
clickHandler({
  target: {
    closest(selector) {
      return selector === "#btn-reset-runs" ? {} : null;
    },
  },
});
const afterReset = JSON.parse(resetWindow.localStorage.getItem(SESSION_KEY));
assert(Object.keys(afterReset.runs.insitu).length === 0, "Reset menghapus run operasi aktif");
assert(afterReset.runs.precast.CS.caseId === "precast", "Reset mempertahankan operasi lain");

// --- Stats module: Node-safe (tanpa network call) & konfigurasi tepat ---
const ST = W.VSM_STATS;
assert(ST && ST.NAMESPACE === "simvsm-konstruksi-m46d45", "Stats namespace tepat");
assert(ST.TIMEOUT_MS === 5000, "Stats timeout 5 detik");
assert(ST.isBrowserEnv() === false, "Stats tidak memanggil jaringan di Node");
assert(ST.formatCount(null) === "—" && ST.formatCount(0) === "0", "Stats format & fallback senyap");

// --- Charts guard bila Chart.js CDN tidak termuat ---
const CH = W.VSM_CHARTS;
let chartsThrew = false;
try {
  CH.renderRunCharts("cs", cs);
  CH.renderComparisonChart([cs, rFsI]);
  CH.renderSensitivityChart("wizard-sens-chart", {
    labels: ["4", "5"],
    prod: [0.8, 1.0],
    lead: [40.3, 40.3],
    selectedIndex: 0,
  });
} catch {
  chartsThrew = true;
}
assert(!chartsThrew, "VSM_CHARTS aman saat Chart.js CDN tidak termuat");

console.log(`LULUS ${passed}  GAGAL ${failed}`);
if (failed) {
  process.exitCode = 1;
}
