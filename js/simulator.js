/**
 * Discrete-event simulation (gaya CYCLONE) — deterministik, client-side.
 */
window.VSM_SIM = (() => {
  function formatNum(n, digits = 2) {
    return window.VSM_DATA.formatNum(n, digits);
  }

  /** PRNG sederhana agar run bisa diulang dengan seed tetap */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mean(arr) {
    if (!arr.length) return 0;
    return arr.reduce((s, v) => s + v, 0) / arr.length;
  }

  function identifyInsituBottleneck(cfg, metrics) {
    const waits = cfg.waitingJam;
    const util = metrics.utilisasi;
    const notes = [];
    let bottleneck = "Bekisting";

    if (util.bekisting >= 85) {
      bottleneck = "Bekisting";
      notes.push(
        "Utilisasi bekisting tinggi — set bekisting adalah kendala utama ukuran zona."
      );
    }
    if (waits.inspeksi >= 6) {
      notes.push("Waste: tunggu inspeksi panjang (ad-hoc).");
      if (waits.inspeksi > waits.beton) bottleneck = "Inspeksi";
    }
    if (waits.beton >= 6) {
      notes.push("Waste: tunggu ready-mix / mobilisasi pompa berulang.");
      if (waits.beton >= waits.inspeksi) bottleneck = "Kedatangan beton";
    }
    if (util.crane < 40) {
      notes.push("Crane sering idle karena antrean kerja tidak sinkron dengan takt.");
    }
    if (metrics.vaRatio < 0.25) {
      notes.push(
        `Rasio VA rendah (${formatNum(metrics.vaRatio * 100, 1)}%) — lead time didominasi NVA.`
      );
    }
    if (cfg.corBerkelompok) {
      notes.push("Cor berkelompok mengurangi mobilisasi pompa per kolom.");
    }
    if (cfg.pullFabrikasi) {
      notes.push("Pull fabrikasi membatasi WIP sangkar sesuai takt zona.");
    }

    return { bottleneck, waste: notes };
  }

  function identifyPrecastBottleneck(crews, forms, tables) {
    const prod = tables.productivity[crews][forms];
    const crewIdle = tables.crewAvailPct[crews][forms];
    const craneIdle = tables.craneIdlePct[crews][forms];
    const formDelay = tables.formDelays[crews][forms];
    const waitCure = tables.waitCurePct[crews][forms];
    const notes = [];
    let bottleneck = "Form";

    if (forms <= 2) {
      bottleneck = "Form";
      notes.push(
        "Sistem terkendala form: output tetap ~7,98 elemen/jam berapa pun jumlah kru (Halpin Tabel 14.4)."
      );
    } else if (craneIdle <= 6) {
      bottleneck = "Crane (jaringan curing)";
      notes.push(
        "Crane hampir jenuh — puncak output dibatasi segmen curing (load/unload tunnel)."
      );
    } else if (crewIdle <= 10) {
      bottleneck = "Kru";
      notes.push("Kru hampir selalu sibuk; penambahan form tanpa kru tambahan kurang efektif.");
    } else if (formDelay[2] >= 70) {
      bottleneck = "Posisi set / mix-and-pour";
      notes.push(
        "Delay tinggi di mix-and-pour — posisi set (3) menjadi batasan laju generasi elemen."
      );
    } else if (waitCure >= 60) {
      bottleneck = "Posisi curing";
      notes.push("Antrean menunggu masuk curing tunnel tinggi.");
    }

    if (formDelay[0] > 30) notes.push(`Waste: delay pull form ~${formDelay[0]}%.`);
    if (formDelay[1] > 30) notes.push(`Waste: delay clean form ~${formDelay[1]}%.`);
    if (crewIdle > 50) notes.push(`Waste: idle kru tinggi (~${crewIdle}% tersedia).`);
    if (craneIdle > 50) notes.push(`Waste: crane idle ~${craneIdle}%.`);

    return { bottleneck, waste: notes, prod, crewIdle, craneIdle, formDelay, waitCure };
  }

  /**
   * Simulasi kolom in-situ — DES bertahap (CYCLONE-style).
   * Crane hanya dipesan saat tahap yang membutuhkan crane dimulai.
   */
  function simulateInsitu(scenario, options = {}) {
    const horizonJam = options.horizonJam ?? 160; // 20 hari × 8 jam
    const jamKerja = window.VSM_DATA.cases.insitu.jamKerjaPerHari;
    const zona = window.VSM_DATA.cases.insitu.zona;
    const seed = options.seed ?? 42;
    const rng = mulberry32(seed);

    const R = { ...scenario.resources };
    const CT = window.VSM_DATA.normalizeCycleTime(scenario.cycleTimeJam);
    const W = { ...scenario.waitingJam };
    const nForms = R.bekisting;

    const processTime = window.VSM_DATA.processTimeJam(CT);

    let craneFree = 0;
    let nextColumnId = 1;
    const leadTimes = [];
    const series = {
      time: [],
      throughput: [],
      wip: [],
      utilBekisting: [],
      utilCrane: [],
    };

    let lastSample = 0;
    let wip = 0;
    let formsBusy = 0;
    let wipIntegral = 0;
    let formBusyIntegral = 0;
    let craneBusyIntegral = 0;
    let completedCount = 0;
    let craneBusyUntil = 0;

    const betonWait = scenario.corBerkelompok
      ? W.beton / Math.max(1, zona / 2)
      : W.beton;
    const craneFriction = W.crane * 0.2;

    const wipMax = scenario.pullFabrikasi
      ? scenario.wipSangkarMax || zona
      : Infinity;

    const jobs = new Map(); // colId -> { start, formIdx }

    function sample(now) {
      const dt = now - lastSample;
      if (dt <= 0 && series.time.length) return;
      if (dt > 0) {
        wipIntegral += wip * dt;
        formBusyIntegral += formsBusy * dt;
        if (craneBusyUntil > lastSample) {
          craneBusyIntegral +=
            Math.max(0, Math.min(craneBusyUntil, now) - lastSample);
        }
      }
      series.time.push(Number(now.toFixed(2)));
      series.throughput.push(completedCount);
      series.wip.push(wip);
      series.utilBekisting.push(Math.min(100, (formsBusy / nForms) * 100));
      series.utilCrane.push(craneBusyUntil > now ? 100 : 0);
      lastSample = now;
    }

    const events = [];
    function schedule(time, type, payload) {
      events.push({ time, type, ...payload });
    }

    function acquireCrane(readyAt, craneDur) {
      const start = Math.max(readyAt, craneFree) + craneFriction * rng();
      craneFree = start + craneDur;
      craneBusyUntil = Math.max(craneBusyUntil, craneFree);
      return start;
    }

    for (let i = 0; i < nForms; i++) {
      schedule(0, "formFree", { formIdx: i });
    }

    let guard = 0;
    while (guard++ < 12000) {
      events.sort((a, b) => a.time - b.time || a.type.localeCompare(b.type));
      const ev = events.shift();
      if (!ev || ev.time > horizonJam) break;
      sample(ev.time);

      if (ev.type === "formFree") {
        if (wip >= wipMax) {
          schedule(ev.time + 0.5, "formFree", { formIdx: ev.formIdx });
          continue;
        }
        const colId = nextColumnId++;
        wip += 1;
        formsBusy += 1;
        jobs.set(colId, { start: ev.time, formIdx: ev.formIdx });
        schedule(ev.time + CT.rakit, "readySetel", { colId });
      }

      if (ev.type === "readySetel") {
        // Setel sangkar: butuh crane
        const craneDur = Math.max(0.15, CT.setel * 0.85);
        const start = acquireCrane(ev.time, craneDur);
        schedule(start + CT.setel, "readyBekisting", { colId: ev.colId });
      }

      if (ev.type === "readyBekisting") {
        // Pasang bekisting: kru; crane sedikit untuk bantu
        const craneDur = Math.max(0.1, CT.bekisting * 0.15);
        const start = acquireCrane(ev.time, craneDur);
        schedule(start + CT.bekisting, "readyInspeksi", { colId: ev.colId });
      }

      if (ev.type === "readyInspeksi") {
        schedule(
          ev.time + W.inspeksi + CT.inspeksi,
          "readyCor",
          { colId: ev.colId }
        );
      }

      if (ev.type === "readyCor") {
        schedule(ev.time + betonWait + CT.cor, "readyBongkar", {
          colId: ev.colId,
        });
      }

      if (ev.type === "readyBongkar") {
        const craneDur = CT.bongkar * 0.3;
        const start = acquireCrane(ev.time, craneDur);
        schedule(start + CT.bongkar, "done", { colId: ev.colId });
      }

      if (ev.type === "done") {
        const job = jobs.get(ev.colId);
        if (!job) continue;
        completedCount += 1;
        wip = Math.max(0, wip - 1);
        formsBusy = Math.max(0, formsBusy - 1);
        leadTimes.push(ev.time - job.start);
        jobs.delete(ev.colId);
        schedule(ev.time, "formFree", { formIdx: job.formIdx });
      }
    }

    if (lastSample < horizonJam) sample(horizonJam);

    const hariSim = horizonJam / jamKerja;
    const produktivitas = completedCount / hariSim;
    const leadTime = mean(leadTimes) || processTime + W.inspeksi + W.beton;
    const utilBekisting = Math.min(
      100,
      (formBusyIntegral / (nForms * horizonJam)) * 100
    );
    const utilCrane = Math.min(100, (craneBusyIntegral / horizonJam) * 100);
    const wipRata = wipIntegral / horizonJam;
    const vaRatio = processTime / Math.max(leadTime, processTime);

    const biayaOperasi = scenario.biayaOperasiHarian * hariSim;
    const investasi = scenario.biayaTetapProyek || scenario.investasi || 0;
    const amortHari = 60;
    const biayaTotal = biayaOperasi + investasi * (hariSim / amortHari);
    const unitPrice = completedCount > 0 ? biayaTotal / completedCount : 0;

    const metrics = {
      produktivitas,
      leadTime,
      utilisasi: {
        bekisting: utilBekisting,
        crane: utilCrane,
        utama: utilBekisting,
      },
      wipRata,
      vaRatio,
      processTime,
      biayaOperasi,
      investasi,
      unitPrice,
      completed: completedCount,
      horizonJam,
      hariSim,
    };

    const { bottleneck, waste } = identifyInsituBottleneck(scenario, metrics);

    const utilBekAvg = [];
    const utilCraneAvg = [];
    let accB = 0;
    let accC = 0;
    series.utilBekisting.forEach((v, i) => {
      accB += v;
      accC += series.utilCrane[i];
      utilBekAvg.push(accB / (i + 1));
      utilCraneAvg.push(accC / (i + 1));
    });
    series.utilBekisting = utilBekAvg;
    series.utilCrane = utilCraneAvg;

    return {
      caseId: "insitu",
      scenarioId: scenario.id,
      scenarioNama: scenario.nama,
      label: window.VSM_DATA.LABEL,
      metrics,
      series,
      bottleneck,
      waste,
      detail: {
        processTime,
        waiting: W,
        resources: R,
        zona,
        outputAktual: scenario.outputAktual ?? null,
        sumberData: scenario.sumberData || null,
      },
    };
  }

  /**
   * Simulasi plant precast — memakai tabel respons Halpin + deret waktu sintetis.
   */
  function simulatePrecast(scenario, options = {}) {
    const tables = window.VSM_DATA.cases.precast.tables;
    const jamKerja = window.VSM_DATA.cases.precast.jamKerjaPerHari;
    const crews = scenario.crews;
    const forms = scenario.forms;
    const horizonJam = options.horizonJam ?? 40; // 5 hari × 8 jam
    const seed = options.seed ?? 7;
    const rng = mulberry32(seed);

    const rate = tables.productivity[crews][forms]; // elemen/jam
    const crewIdle = tables.crewAvailPct[crews][forms];
    const craneIdle = tables.craneIdlePct[crews][forms];
    const formDelay = tables.formDelays[crews][forms];
    const waitCure = tables.waitCurePct[crews][forms];
    const act = tables.activityMin;

    // Lead time satu elemen (pipeline) — startup 270–290 menit + siklus form
    const formCycleMin =
      act.mixPour +
      act.initialSet +
      act.pullForms +
      act.loadTunnel +
      act.steamCure +
      act.unloadTunnel +
      act.moveStorage;
    const startupMin = 280;
    const delayFactor =
      1 +
      (formDelay[0] + formDelay[1] + formDelay[2]) / 300 +
      waitCure / 200;
    const leadTimeJam = ((startupMin + formCycleMin) * delayFactor) / 60;

    const utilForm = Math.min(98, 100 - (formDelay[0] + formDelay[1]) / 4);
    const utilCrew = 100 - crewIdle;
    const utilCrane = 100 - craneIdle;

    // Deret waktu: throughput kumulatif dengan jitter kecil
    const series = {
      time: [],
      throughput: [],
      wip: [],
      utilBekisting: [], // form
      utilCrane: [],
    };

    let cum = 0;
    const dt = 0.25; // jam
    let wipIntegral = 0;
    const steadyWip = forms * 0.6 + crews * 0.4 + waitCure / 20;

    for (let t = 0; t <= horizonJam + 1e-9; t += dt) {
      const ramp = t < leadTimeJam ? t / leadTimeJam : 1;
      const instantRate = rate * ramp * (0.92 + rng() * 0.16);
      cum += instantRate * dt;
      const wip =
        steadyWip * (0.7 + 0.3 * Math.sin(t / 3)) * (0.85 + rng() * 0.3);

      series.time.push(Number(t.toFixed(2)));
      series.throughput.push(Number(cum.toFixed(2)));
      series.wip.push(Number(Math.max(0.5, wip).toFixed(2)));
      series.utilBekisting.push(
        Number((utilForm * (0.9 + rng() * 0.1)).toFixed(1))
      );
      series.utilCrane.push(
        Number((utilCrane * (0.9 + rng() * 0.1)).toFixed(1))
      );
      wipIntegral += wip * dt;
    }

    const completedCount = Math.floor(cum);
    const hariSim = horizonJam / jamKerja;
    const produktivitasPerHari = rate * jamKerja;
    const wipRata = wipIntegral / horizonJam;

    const biayaOperasiHarian =
      (scenario.biayaOperasiHarianDasar || 0) +
      crews * (scenario.biayaOperasiHarianPerKru || 0);
    const biayaOperasi = biayaOperasiHarian * hariSim;
    const formInvestBase = 2; // current punya 2 form
    const extraForms = Math.max(0, forms - formInvestBase);
    const investasi =
      scenario.investasi != null
        ? scenario.investasi
        : extraForms * (scenario.biayaPerForm || 25_000_000);
    const amortHari = 120;
    const biayaTotal = biayaOperasi + investasi * (hariSim / amortHari);
    const unitPrice = completedCount > 0 ? biayaTotal / completedCount : 0;

    const processTimeJam = formCycleMin / 60;
    const vaRatio = processTimeJam / Math.max(leadTimeJam, processTimeJam);

    const metrics = {
      produktivitas: produktivitasPerHari,
      produktivitasPerJam: rate,
      leadTime: leadTimeJam,
      utilisasi: {
        form: utilForm,
        kru: utilCrew,
        crane: utilCrane,
        utama: utilForm,
      },
      wipRata,
      vaRatio,
      processTime: processTimeJam,
      biayaOperasi,
      investasi,
      unitPrice,
      completed: completedCount,
      horizonJam,
      hariSim,
      crewIdle,
      craneIdle,
      formDelay,
      waitCure,
    };

    const { bottleneck, waste } = identifyPrecastBottleneck(crews, forms, tables);

    return {
      caseId: "precast",
      scenarioId: scenario.id,
      scenarioNama: scenario.nama,
      label: window.VSM_DATA.LABEL,
      metrics,
      series,
      bottleneck,
      waste,
      detail: {
        crews,
        forms,
        rate,
        activityMin: act,
      },
    };
  }

  function run(caseId, scenario) {
    if (caseId === "insitu") return simulateInsitu(scenario);
    if (caseId === "precast") return simulatePrecast(scenario);
    throw new Error("Kasus tidak dikenal: " + caseId);
  }

  function getScenario(caseId, scenarioId) {
    const c = window.VSM_DATA.cases[caseId];
    if (!c) return null;
    if (scenarioId === "CS" || scenarioId === c.current.id) return c.current;
    return c.scenarios.find((s) => s.id === scenarioId) || null;
  }

  return {
    run,
    getScenario,
    simulateInsitu,
    simulatePrecast,
    mulberry32,
  };
})();
