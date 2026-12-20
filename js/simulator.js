/**
 * Discrete-event simulation (gaya CYCLONE) — client-side.
 * In-situ: pool resource + warm-up + kalibrasi output lapangan.
 * Precast: tabel Halpin 14.4–14.8 + WIP dari Hukum Little (deterministik).
 */
window.VSM_SIM = (() => {
  function formatNum(n, digits = 2) {
    return window.VSM_DATA.formatNum(n, digits);
  }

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

  function runningAvg(arr) {
    let acc = 0;
    return arr.map((v, i) => {
      acc += v;
      return acc / (i + 1);
    });
  }

  const INSITU_SEED = 42;
  const PRECAST_SEED = 7;
  const INSITU_WARMUP_JAM = 80;
  const INSITU_HORIZON_JAM = 800;
  const PRECAST_HORIZON_JAM = 40;
  const AMORT_HARI = 60;

  let cachedKalibrasiJam = null;

  function identifyInsituBottleneck(cfg, metrics) {
    const waits = cfg.waitingJam || {};
    const util = metrics.utilisasi;
    const notes = [];

    const utilMap = [
      { nama: "Bekisting", key: "bekisting", v: util.bekisting || 0 },
      { nama: "Crane", key: "crane", v: util.crane || 0 },
      { nama: "Kru besi", key: "kruBesi", v: util.kruBesi || 0 },
      { nama: "Kru bekisting", key: "kruBekisting", v: util.kruBekisting || 0 },
    ];
    utilMap.sort((a, b) => b.v - a.v);

    // Bottleneck = pembatas laju (resource), bukan waste tunggu.
    let bottleneck = utilMap[0].nama;
    if ((util.bekisting || 0) >= 95) bottleneck = "Bekisting";
    else if ((util.kruBekisting || 0) >= 90 && (util.kruBekisting || 0) >= (util.bekisting || 0) - 2) {
      bottleneck = "Kru bekisting";
    } else if ((util.kruBesi || 0) >= 90) bottleneck = "Kru besi";
    else if ((util.crane || 0) >= 90) bottleneck = "Crane";

    if (util.bekisting >= 85) {
      notes.push(
        "Utilisasi bekisting tinggi — set bekisting adalah kendala utama ukuran zona."
      );
    }
    if ((util.kruBekisting || 0) >= 85) {
      notes.push("Utilisasi kru bekisting tinggi — antrean pasang/bongkar form.");
    }
    if ((util.kruBesi || 0) >= 85) {
      notes.push("Utilisasi kru besi tinggi — fabrikasi sangkar menahan laju.");
    }
    if ((util.crane || 0) >= 85) {
      notes.push("Utilisasi crane tinggi — setel/bongkar saling antre.");
    }
    if (waits.inspeksi >= 6) {
      notes.push("Waste: tunggu inspeksi panjang (ad-hoc).");
    }
    if (waits.beton >= 6) {
      notes.push("Waste: tunggu ready-mix / mobilisasi pompa berulang.");
    }
    if ((util.crane || 0) < 40) {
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
      notes.push(
        `Pull fabrikasi membatasi WIP sangkar pada ${cfg.wipSangkarMax || cfg.resources?.bekisting || "jumlah set"} kolom (mengikuti jumlah set bekisting).`
      );
    }
    if (metrics.taktJam) {
      notes.push(
        `Takt ajar ${formatNum(metrics.taktJam, 1)} jam/kolom (16 jam bersih / 4 kolom zona).`
      );
    }

    return { bottleneck, waste: notes };
  }

  function identifyPrecastBottleneck(crews, forms, tables, delays, waitCure, craneIdle, crewIdle) {
    const formDelay = delays;
    const notes = [];
    let bottleneck = "Form";

    if (forms <= 2) {
      bottleneck = "Form";
      notes.push(
        "Sistem terkendala form: output tetap ~7,98 elemen/jam berapa pun jumlah kru (Halpin Tabel 14.4)."
      );
    } else if (crews === 3 && forms >= 4 && crewIdle <= 20) {
      bottleneck = "Kru";
      notes.push(
        "Halpin hlm. 258: sistem 3 kru mulai dibatasi kru pada ≥ 4 form."
      );
    } else if (crewIdle <= 10) {
      bottleneck = "Kru";
      notes.push(
        "Kru hampir selalu sibuk; penambahan form tanpa kru tambahan kurang efektif."
      );
    } else if (craneIdle <= 6) {
      bottleneck = "Crane (jaringan curing)";
      notes.push(
        "Crane hampir jenuh — puncak output dibatasi segmen curing (load/unload tunnel)."
      );
    } else if (formDelay[2] >= 70) {
      bottleneck = "Posisi set / mix-and-pour";
      notes.push(
        "Delay tinggi di mix-and-pour — posisi set (3) menjadi batasan laju generasi elemen."
      );
    } else if (waitCure >= 60) {
      bottleneck = "Posisi curing";
      notes.push("Antrean menunggu masuk curing tunnel tinggi.");
    } else if (forms >= 4 && crews <= 2) {
      bottleneck = "Kru";
      notes.push("Dengan 2 kru dan ≥ 4 form, kru menjadi pembatas laju.");
    }

    if (formDelay[0] > 30) notes.push(`Waste: delay pull form ~${formDelay[0]}%.`);
    if (formDelay[1] > 30) notes.push(`Waste: delay clean form ~${formDelay[1]}%.`);
    if (crewIdle > 50) notes.push(`Waste: idle kru tinggi (~${crewIdle}% tersedia).`);
    if (craneIdle > 50) notes.push(`Waste: crane idle ~${craneIdle}%.`);

    return { bottleneck, waste: notes };
  }

  /**
   * Simulasi kolom in-situ — DES bertahap (CYCLONE-style).
   */
  function simulateInsitu(scenario, options = {}) {
    const horizonJam = options.horizonJam ?? INSITU_HORIZON_JAM;
    const warmupJam = options.warmupJam ?? INSITU_WARMUP_JAM;
    const jamKerja = window.VSM_DATA.cases.insitu.jamKerjaPerHari;
    const zona = window.VSM_DATA.cases.insitu.zona;
    const seed = options.seed ?? INSITU_SEED;
    const rng = mulberry32(seed);
    const applyKalibrasi = options.kalibrasi !== false;
    const kalibrasiJam =
      options.kalibrasiJam != null
        ? options.kalibrasiJam
        : applyKalibrasi
          ? getKalibrasiJam()
          : 0;

    const R = { ...scenario.resources };
    const CT = window.VSM_DATA.normalizeCycleTime(scenario.cycleTimeJam);
    const W = { ...scenario.waitingJam };
    const nForms = R.bekisting;
    const nCrane = Math.max(1, R.crane || 1);
    const nKruBesi = Math.max(1, R.kruBesi || 1);
    const nKruBekisting = Math.max(1, R.kruBekisting || 1);

    const processTime = scenario.mergeSetelBekisting
      ? CT.rakit +
        (CT.setel + CT.bekisting) * 0.92 +
        CT.inspeksi +
        CT.cor +
        CT.bongkar
      : window.VSM_DATA.processTimeJam(CT);

    let nextColumnId = 1;
    const leadTimes = [];
    const series = {
      time: [],
      throughput: [],
      wip: [],
      wipRakit: [],
      wipSetel: [],
      wipBekisting: [],
      wipInspeksi: [],
      wipCor: [],
      wipBongkar: [],
      utilBekisting: [],
      utilCrane: [],
      utilKruBesi: [],
      utilKruBekisting: [],
    };

    let lastSample = 0;
    let measureFrom = warmupJam;
    let wip = 0;
    let formsBusy = 0;
    let busyKruBesi = 0;
    let busyKruBekisting = 0;
    let freeKruBesi = nKruBesi;
    let freeKruBekisting = nKruBekisting;
    let wipIntegral = 0;
    let formBusyIntegral = 0;
    let craneBusyIntegral = 0;
    let kruBesiBusyIntegral = 0;
    let kruBekistingBusyIntegral = 0;
    const stageIntegral = {
      rakit: 0,
      setel: 0,
      bekisting: 0,
      inspeksi: 0,
      cor: 0,
      bongkar: 0,
    };
    let completedCount = 0;
    let completedAfterWarmup = 0;
    let bongkarTanpaKru = 0;
    const craneJobs = [];

    const stage = {
      rakit: 0,
      setel: 0,
      bekisting: 0,
      inspeksi: 0,
      cor: 0,
      bongkar: 0,
    };

    // Cor berkelompok: W.beton sudah nilai efektif (tidak dibagi lagi).
    const betonWait = W.beton;
    const craneFriction = (W.crane || 0) * 0.2;

    const wipMax = scenario.pullFabrikasi
      ? scenario.wipSangkarMax || nForms
      : Infinity;

    const jobs = new Map();
    const waitKruBesi = [];
    const waitKruBekisting = [];
    const waitBongkar = [];
    const craneFreeAt = Array.from({ length: nCrane }, () => 0);

    function integrateUntil(now) {
      const from = Math.max(lastSample, measureFrom);
      const dt = now - from;
      if (dt <= 0) return;
      wipIntegral += wip * dt;
      formBusyIntegral += formsBusy * dt;
      kruBesiBusyIntegral += busyKruBesi * dt;
      kruBekistingBusyIntegral += busyKruBekisting * dt;
      for (const k of Object.keys(stageIntegral)) {
        stageIntegral[k] += stage[k] * dt;
      }
      for (const job of craneJobs) {
        const a = Math.max(job.start, from);
        const b = Math.min(job.end, now);
        if (b > a) craneBusyIntegral += b - a;
      }
    }

    function sample(now) {
      if (now > lastSample) integrateUntil(now);
      series.time.push(Number(now.toFixed(2)));
      series.throughput.push(completedCount);
      series.wip.push(wip);
      series.wipRakit.push(stage.rakit);
      series.wipSetel.push(stage.setel);
      series.wipBekisting.push(stage.bekisting);
      series.wipInspeksi.push(stage.inspeksi);
      series.wipCor.push(stage.cor);
      series.wipBongkar.push(stage.bongkar);
      series.utilBekisting.push(Math.min(100, (formsBusy / nForms) * 100));
      series.utilCrane.push(
        Math.min(100, (craneFreeAt.filter((t) => t > now).length / nCrane) * 100)
      );
      series.utilKruBesi.push(Math.min(100, (busyKruBesi / nKruBesi) * 100));
      series.utilKruBekisting.push(
        Math.min(100, (busyKruBekisting / nKruBekisting) * 100)
      );
      lastSample = now;
    }

    const events = [];
    function schedule(time, type, payload) {
      events.push({ time, type, ...payload });
    }

    function acquireCrane(readyAt, craneDur) {
      let bestIdx = 0;
      for (let i = 1; i < craneFreeAt.length; i++) {
        if (craneFreeAt[i] < craneFreeAt[bestIdx]) bestIdx = i;
      }
      const start = Math.max(readyAt, craneFreeAt[bestIdx]) + craneFriction * rng();
      const end = start + craneDur;
      craneFreeAt[bestIdx] = end;
      craneJobs.push({ start, end });
      return start;
    }

    function tryStartRakit(now, colId) {
      if (freeKruBesi <= 0) {
        waitKruBesi.push({ colId });
        return;
      }
      freeKruBesi -= 1;
      busyKruBesi += 1;
      stage.rakit += 1;
      schedule(now + CT.rakit, "endRakit", { colId });
    }

    function tryStartBongkar(now, colId) {
      if (freeKruBekisting <= 0) {
        waitBongkar.push({ colId });
        return;
      }
      freeKruBekisting -= 1;
      busyKruBekisting += 1;
      const craneDur = Math.max(0.2, CT.bongkar * 0.35);
      const start = acquireCrane(now, craneDur);
      schedule(start + CT.bongkar, "done", { colId, usedKruBongkar: true });
    }

    function releaseKruBesi(now) {
      busyKruBesi = Math.max(0, busyKruBesi - 1);
      freeKruBesi += 1;
      stage.rakit = Math.max(0, stage.rakit - 1);
      if (waitKruBesi.length) {
        const next = waitKruBesi.shift();
        tryStartRakit(now, next.colId);
      }
    }

    function tryStartBekisting(now, colId, merged) {
      if (freeKruBekisting <= 0) {
        waitKruBekisting.push({ colId, merged: !!merged });
        return;
      }
      freeKruBekisting -= 1;
      busyKruBekisting += 1;
      stage.bekisting += 1;
      const dur = merged ? (CT.setel + CT.bekisting) * 0.92 : CT.bekisting;
      const craneDur = Math.max(0.1, dur * (merged ? 0.3 : 0.15));
      const start = acquireCrane(now, craneDur);
      schedule(start + dur, "endBekisting", { colId });
    }

    function dispatchKruBekisting(now) {
      if (waitBongkar.length) {
        const next = waitBongkar.shift();
        tryStartBongkar(now, next.colId);
        return;
      }
      if (waitKruBekisting.length) {
        const next = waitKruBekisting.shift();
        tryStartBekisting(now, next.colId, next.merged);
      }
    }

    function releaseKruBekisting(now) {
      busyKruBekisting = Math.max(0, busyKruBekisting - 1);
      freeKruBekisting += 1;
      dispatchKruBekisting(now);
    }

    for (let i = 0; i < nForms; i++) {
      schedule(0, "formFree", { formIdx: i });
    }

    let guard = 0;
    while (guard++ < 80000) {
      events.sort((a, b) => a.time - b.time || a.type.localeCompare(b.type));
      const ev = events.shift();
      if (!ev || ev.time > horizonJam) break;
      sample(ev.time);
      const now = ev.time;

      if (ev.type === "formFree") {
        if (wip >= wipMax) {
          schedule(now + 0.5, "formFree", { formIdx: ev.formIdx });
          continue;
        }
        const colId = nextColumnId++;
        wip += 1;
        formsBusy += 1;
        jobs.set(colId, { start: now, formIdx: ev.formIdx });
        tryStartRakit(now, colId);
      }

      if (ev.type === "endRakit") {
        releaseKruBesi(now);
        if (scenario.mergeSetelBekisting) {
          tryStartBekisting(now, ev.colId, true);
        } else {
          stage.setel += 1;
          const craneDur = Math.max(0.15, CT.setel * 0.85);
          const start = acquireCrane(now, craneDur);
          schedule(start + CT.setel, "endSetel", { colId: ev.colId });
        }
      }

      if (ev.type === "endSetel") {
        stage.setel = Math.max(0, stage.setel - 1);
        tryStartBekisting(now, ev.colId, false);
      }

      if (ev.type === "endBekisting") {
        busyKruBekisting = Math.max(0, busyKruBekisting - 1);
        freeKruBekisting += 1;
        stage.bekisting = Math.max(0, stage.bekisting - 1);
        stage.inspeksi += 1;
        schedule(now + W.inspeksi + CT.inspeksi, "endInspeksi", {
          colId: ev.colId,
        });
        dispatchKruBekisting(now);
      }

      if (ev.type === "endInspeksi") {
        stage.inspeksi = Math.max(0, stage.inspeksi - 1);
        stage.cor += 1;
        schedule(now + betonWait + CT.cor, "endCor", { colId: ev.colId });
      }

      if (ev.type === "endCor") {
        stage.cor = Math.max(0, stage.cor - 1);
        if (kalibrasiJam > 0) {
          schedule(now + kalibrasiJam, "afterKalibrasi", { colId: ev.colId });
        } else {
          stage.bongkar += 1;
          tryStartBongkar(now, ev.colId);
        }
      }

      if (ev.type === "afterKalibrasi") {
        stage.bongkar += 1;
        tryStartBongkar(now, ev.colId);
      }

      if (ev.type === "done") {
        const job = jobs.get(ev.colId);
        if (!job) continue;
        if (ev.usedKruBongkar) {
          releaseKruBekisting(now);
        } else {
          bongkarTanpaKru += 1;
        }
        stage.bongkar = Math.max(0, stage.bongkar - 1);
        completedCount += 1;
        if (now >= warmupJam) {
          completedAfterWarmup += 1;
          leadTimes.push(now - job.start);
        }
        wip = Math.max(0, wip - 1);
        formsBusy = Math.max(0, formsBusy - 1);
        jobs.delete(ev.colId);
        schedule(now, "formFree", { formIdx: job.formIdx });
      }
    }

    if (lastSample < horizonJam) sample(horizonJam);

    const measureJam = Math.max(1e-6, horizonJam - warmupJam);
    const hariUkur = measureJam / jamKerja;
    const produktivitas = completedAfterWarmup / hariUkur;
    const leadTime = mean(leadTimes) || processTime + W.inspeksi + W.beton;
    const utilBekisting = Math.min(
      100,
      (formBusyIntegral / (nForms * measureJam)) * 100
    );
    const utilCrane = Math.min(
      100,
      (craneBusyIntegral / (nCrane * measureJam)) * 100
    );
    const utilKruBesi = Math.min(
      100,
      (kruBesiBusyIntegral / (nKruBesi * measureJam)) * 100
    );
    const utilKruBekisting = Math.min(
      100,
      (kruBekistingBusyIntegral / (nKruBekisting * measureJam)) * 100
    );
    const utilUtama = Math.max(
      utilBekisting,
      utilCrane,
      utilKruBesi,
      utilKruBekisting
    );
    const wipRata = wipIntegral / measureJam;
    const wipStasiun = {
      rakit: stageIntegral.rakit / measureJam,
      setel: stageIntegral.setel / measureJam,
      bekisting: stageIntegral.bekisting / measureJam,
      inspeksi: stageIntegral.inspeksi / measureJam,
      cor: stageIntegral.cor / measureJam,
      bongkar: stageIntegral.bongkar / measureJam,
    };
    const vaRatio = processTime / Math.max(leadTime, processTime);
    const taktJam = window.VSM_DATA.cases.insitu.taktJam;

    const hariSim = horizonJam / jamKerja;
    const biayaOperasi = scenario.biayaOperasiHarian * hariUkur;
    const investasi = scenario.biayaTetapProyek || scenario.investasi || 0;
    const biayaTotal = biayaOperasi + investasi * (hariUkur / AMORT_HARI);
    const unitPrice =
      completedAfterWarmup > 0 ? biayaTotal / completedAfterWarmup : 0;

    const metrics = {
      produktivitas,
      leadTime,
      utilisasi: {
        bekisting: utilBekisting,
        crane: utilCrane,
        kruBesi: utilKruBesi,
        kruBekisting: utilKruBekisting,
        utama: utilUtama,
      },
      wipRata,
      wipStasiun,
      vaRatio,
      processTime,
      biayaOperasi,
      investasi,
      unitPrice,
      completed: completedAfterWarmup,
      completedTotal: completedCount,
      horizonJam,
      warmupJam,
      hariSim: hariUkur,
      taktJam,
      kalibrasiJam,
      bongkarTanpaKru,
      satuanWip: "kolom",
      littleLhs: wipRata,
      littleRhs: (produktivitas / jamKerja) * leadTime,
    };

    const { bottleneck, waste } = identifyInsituBottleneck(scenario, metrics);

    series.utilBekisting = runningAvg(series.utilBekisting);
    series.utilCrane = runningAvg(series.utilCrane);
    series.utilKruBesi = runningAvg(series.utilKruBesi);
    series.utilKruBekisting = runningAvg(series.utilKruBekisting);

    const isCs = scenario.id === "CS" || scenario.sumberData === "lapangan";

    return {
      caseId: "insitu",
      scenarioId: scenario.id,
      scenarioNama: scenario.nama,
      label: isCs
        ? "data lapangan zona contoh + kalibrasi model"
        : "asumsi skenario di atas baseline lapangan",
      metrics,
      series,
      bottleneck,
      waste,
      detail: {
        processTime,
        waiting: { ...W, kalibrasi: kalibrasiJam },
        resources: R,
        zona,
        outputAktual: isCs
          ? scenario.outputAktual ??
            window.VSM_DATA.cases.insitu.outputAktualLapangan
          : null,
        sumberData: scenario.sumberData || null,
        seed,
        warmupJam,
        horizonJam,
        catatanKalibrasi:
          "Model DES dikalibrasi dengan tunggu residual agar throughput current state selaras output aktual 0,8 kolom/hari. Metrik dihitung setelah warm-up.",
      },
    };
  }

  function getKalibrasiJam() {
    if (cachedKalibrasiJam != null) return cachedKalibrasiJam;
    const cs = window.VSM_DATA.cases.insitu.current;
    const target = window.VSM_DATA.cases.insitu.outputAktualLapangan;
    let lo = 0;
    let hi = 40;
    let best = 0;
    let bestErr = Infinity;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      const r = simulateInsitu(cs, {
        kalibrasi: false,
        kalibrasiJam: mid,
        horizonJam: INSITU_HORIZON_JAM,
        warmupJam: INSITU_WARMUP_JAM,
        seed: INSITU_SEED,
      });
      const err = Math.abs(r.metrics.produktivitas - target);
      if (err < bestErr) {
        bestErr = err;
        best = mid;
      }
      if (r.metrics.produktivitas > target) lo = mid;
      else hi = mid;
    }
    cachedKalibrasiJam = Number(best.toFixed(3));
    return cachedKalibrasiJam;
  }

  function precastProcessTimeJam(act) {
    return (
      (act.mixPour +
        act.initialSet +
        act.pullForms +
        act.loadTunnel +
        act.steamCure +
        act.unloadTunnel +
        act.moveStorage) /
      60
    );
  }

  /**
   * Precast: laju & delay dari tabel Halpin; WIP = TH × LT; stasiun menjumlah ke total.
   */
  function simulatePrecast(scenario, options = {}) {
    const tables = window.VSM_DATA.cases.precast.tables;
    const jamKerja = window.VSM_DATA.cases.precast.jamKerjaPerHari;
    const crews = scenario.crews;
    const forms = scenario.forms;
    const horizonJam = options.horizonJam ?? PRECAST_HORIZON_JAM;
    const seed = options.seed ?? PRECAST_SEED;

    const rate = tables.productivity[crews][forms];
    const crewIdle = tables.crewAvailPct[crews][forms];
    let craneIdle = tables.craneIdlePct[crews][forms];
    let formDelay = [...tables.formDelays[crews][forms]];
    let waitCure = tables.waitCurePct[crews][forms];
    let act = { ...tables.activityMin };
    const asumsiNonHalpin = [];

    if (scenario.prioritasPullForm) {
      formDelay[0] = formDelay[0] * 0.55;
      formDelay[1] = formDelay[1] * 0.55;
      asumsiNonHalpin.push(
        "Prioritas pull & clean: delay pull/clean ×0,55 (asumsi kebijakan; tidak menciptakan delay baru)."
      );
    }
    if (scenario.jadwalCuring) {
      waitCure = waitCure * 0.55;
      asumsiNonHalpin.push(
        "Jadwal curing: wait cure ×0,55 (asumsi koordinasi; laju tetap tabel Halpin)."
      );
    }
    if (scenario.processPreset === "ringkasSiklusForm") {
      Object.keys(act).forEach((k) => {
        act[k] = act[k] * 0.9;
      });
      asumsiNonHalpin.push(
        "Ringkas siklus form: CT aktivitas ×0,90 (asumsi proses). Laju elemen/jam tetap tabel Halpin, tidak dikali 1,04."
      );
    }
    if (scenario.processPreset === "gabungCleanReturn") {
      act.cleanForm = act.cleanForm * 0.7;
      act.moveStorage = act.moveStorage * 0.85;
      asumsiNonHalpin.push(
        "Gabung clean + return: CT clean/return dipendekkan (asumsi proses). Laju tetap tabel Halpin."
      );
    }

    const processTimeJam = precastProcessTimeJam(act);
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

    const utilForm = Math.min(
      98,
      100 - (formDelay[0] + formDelay[1]) / 4
    );
    const utilCrew = 100 - crewIdle;
    const utilCrane = 100 - craneIdle;
    const utilUtama = Math.max(utilForm, utilCrew, utilCrane);

    const th = rate; // elemen/jam
    const wipTotal = th * leadTimeJam; // Hukum Little, satuan elemen

    const tPour = act.mixPour / 60 + (formDelay[2] / 100) * 0.4;
    const tSet = act.initialSet / 60;
    const tPull = act.pullForms / 60 + (formDelay[0] / 100) * 0.5;
    const tCure =
      (act.loadTunnel + act.steamCure + act.unloadTunnel) / 60 +
      (waitCure / 100) * 0.8;
    const tClean =
      (act.moveStorage + act.cleanForm) / 60 + (formDelay[1] / 100) * 0.5;
    const tSum = tPour + tSet + tPull + tCure + tClean;
    const scale = leadTimeJam / tSum;
    const wipStasiun = {
      pour: th * tPour * scale,
      set: th * tSet * scale,
      pull: th * tPull * scale,
      cure: th * tCure * scale,
      clean: th * tClean * scale,
    };

    const series = {
      time: [],
      throughput: [],
      wip: [],
      wipPour: [],
      wipSet: [],
      wipPull: [],
      wipCure: [],
      wipClean: [],
      utilBekisting: [],
      utilCrane: [],
      utilKru: [],
    };

    const dt = 1;
    for (let t = 0; t <= horizonJam + 1e-9; t += dt) {
      const ramp = t < leadTimeJam ? t / leadTimeJam : 1;
      const wip = wipTotal * ramp;
      series.time.push(Number(t.toFixed(2)));
      series.throughput.push(Number((rate * t * ramp).toFixed(2)));
      series.wip.push(Number(wip.toFixed(2)));
      series.wipPour.push(Number((wipStasiun.pour * ramp).toFixed(2)));
      series.wipSet.push(Number((wipStasiun.set * ramp).toFixed(2)));
      series.wipPull.push(Number((wipStasiun.pull * ramp).toFixed(2)));
      series.wipCure.push(Number((wipStasiun.cure * ramp).toFixed(2)));
      series.wipClean.push(Number((wipStasiun.clean * ramp).toFixed(2)));
      series.utilBekisting.push(Number(utilForm.toFixed(1)));
      series.utilCrane.push(Number(utilCrane.toFixed(1)));
      series.utilKru.push(Number(utilCrew.toFixed(1)));
    }

    const completedCount = rate * horizonJam;
    const hariSim = horizonJam / jamKerja;
    const produktivitasPerHari = rate * jamKerja;

    const biayaOperasiHarian =
      (scenario.biayaOperasiHarianDasar || 0) +
      crews * (scenario.biayaOperasiHarianPerKru || 0);
    const biayaOperasi = biayaOperasiHarian * hariSim;
    const formInvestBase = 2;
    const extraForms = Math.max(0, forms - formInvestBase);
    const investasi =
      scenario.investasi != null
        ? scenario.investasi
        : extraForms * (scenario.biayaPerForm || 25_000_000);
    const biayaTotal = biayaOperasi + investasi * (hariSim / AMORT_HARI);
    const unitPrice = completedCount > 0 ? biayaTotal / completedCount : 0;

    const vaRatio = processTimeJam / Math.max(leadTimeJam, processTimeJam);
    const taktJam = 1 / Math.max(rate, 1e-6);

    const metrics = {
      produktivitas: produktivitasPerHari,
      produktivitasPerJam: rate,
      leadTime: leadTimeJam,
      utilisasi: {
        form: utilForm,
        kru: utilCrew,
        crane: utilCrane,
        utama: utilUtama,
      },
      wipRata: wipTotal,
      wipStasiun,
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
      taktJam,
      satuanWip: "elemen",
      littleLhs: wipTotal,
      littleRhs: th * leadTimeJam,
      utilFormCatatan:
        "Utilisasi form = 100 − (delay pull + delay clean)/4, dibatasi 98. Rumus ringkas dari Tabel 14.6, bukan hasil DES form.",
    };

    const { bottleneck, waste } = identifyPrecastBottleneck(
      crews,
      forms,
      tables,
      formDelay,
      waitCure,
      craneIdle,
      crewIdle
    );
    waste.push(metrics.utilFormCatatan);
    asumsiNonHalpin.forEach((a) => waste.push(a));

    series.utilBekisting = runningAvg(series.utilBekisting);
    series.utilCrane = runningAvg(series.utilCrane);
    series.utilKru = runningAvg(series.utilKru);

    return {
      caseId: "precast",
      scenarioId: scenario.id,
      scenarioNama: scenario.nama,
      label: "literatur Halpin & Riggs Ch.14.3",
      metrics,
      series,
      bottleneck,
      waste,
      detail: {
        crews,
        forms,
        rate,
        activityMin: act,
        formDelay,
        waitCure,
        craneIdle,
        crewIdle,
        seed,
        asumsiNonHalpin,
      },
    };
  }

  function run(caseId, scenario, options) {
    if (caseId === "insitu") return simulateInsitu(scenario, options);
    if (caseId === "precast") return simulatePrecast(scenario, options);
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
    getKalibrasiJam,
    INSITU_SEED,
    PRECAST_SEED,
    INSITU_WARMUP_JAM,
    INSITU_HORIZON_JAM,
    PRECAST_HORIZON_JAM,
    AMORT_HARI,
  };
})();
