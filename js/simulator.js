/**
 * Discrete-event simulation (gaya CYCLONE) — deterministik, client-side.
 * In-situ: pool resource (bekisting, crane, kru besi, kru bekisting) + WIP stasiun.
 * Precast: tabel respons Halpin + deret sintetis sistem/resource.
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

  function runningAvg(arr) {
    let acc = 0;
    return arr.map((v, i) => {
      acc += v;
      return acc / (i + 1);
    });
  }

  function identifyInsituBottleneck(cfg, metrics) {
    const waits = cfg.waitingJam;
    const util = metrics.utilisasi;
    const notes = [];

    const utilMap = [
      { nama: "Bekisting", v: util.bekisting || 0 },
      { nama: "Crane", v: util.crane || 0 },
      { nama: "Kru besi", v: util.kruBesi || 0 },
      { nama: "Kru bekisting", v: util.kruBekisting || 0 },
    ];
    utilMap.sort((a, b) => b.v - a.v);
    let bottleneck = utilMap[0].nama;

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
      if (waits.inspeksi > waits.beton) bottleneck = "Inspeksi";
    }
    if (waits.beton >= 6) {
      notes.push("Waste: tunggu ready-mix / mobilisasi pompa berulang.");
      if (waits.beton >= waits.inspeksi) bottleneck = "Kedatangan beton";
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
      notes.push(
        "Kru hampir selalu sibuk; penambahan form tanpa kru tambahan kurang efektif."
      );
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
   * Pool: bekisting, crane, kru besi, kru bekisting. WIP per stasiun.
   */
  function simulateInsitu(scenario, options = {}) {
    const horizonJam = options.horizonJam ?? 160;
    const jamKerja = window.VSM_DATA.cases.insitu.jamKerjaPerHari;
    const zona = window.VSM_DATA.cases.insitu.zona;
    const seed = options.seed ?? 42;
    const rng = mulberry32(seed);

    const R = { ...scenario.resources };
    const CT = window.VSM_DATA.normalizeCycleTime(scenario.cycleTimeJam);
    const W = { ...scenario.waitingJam };
    const nForms = R.bekisting;
    const nCrane = Math.max(1, R.crane || 1);
    const nKruBesi = Math.max(1, R.kruBesi || 1);
    const nKruBekisting = Math.max(1, R.kruBekisting || 1);

    const processTime = window.VSM_DATA.processTimeJam(CT);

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

    const stage = {
      rakit: 0,
      setel: 0,
      bekisting: 0,
      inspeksi: 0,
      cor: 0,
      bongkar: 0,
    };

    const betonWait = scenario.corBerkelompok
      ? W.beton / Math.max(1, zona / 2)
      : W.beton;
    const craneFriction = W.crane * 0.2;

    const wipMax = scenario.pullFabrikasi
      ? scenario.wipSangkarMax || zona
      : Infinity;

    const jobs = new Map();
    const waitKruBesi = [];
    const waitKruBekisting = [];
    const craneFreeAt = Array.from({ length: nCrane }, () => 0);

    function sample(now) {
      const dt = now - lastSample;
      if (dt <= 0 && series.time.length) return;
      if (dt > 0) {
        wipIntegral += wip * dt;
        formBusyIntegral += formsBusy * dt;
        kruBesiBusyIntegral += busyKruBesi * dt;
        kruBekistingBusyIntegral += busyKruBekisting * dt;
        for (const k of Object.keys(stageIntegral)) {
          stageIntegral[k] += stage[k] * dt;
        }
        for (const freeAt of craneFreeAt) {
          const busyEnd = Math.min(freeAt, now);
          if (busyEnd > lastSample) {
            craneBusyIntegral += busyEnd - lastSample;
          }
        }
      }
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
        Math.min(
          100,
          (craneFreeAt.filter((t) => t > now).length / nCrane) * 100
        )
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
      const start =
        Math.max(readyAt, craneFreeAt[bestIdx]) + craneFriction * rng();
      craneFreeAt[bestIdx] = start + craneDur;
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
      const dur = merged
        ? (CT.setel + CT.bekisting) * 0.92
        : CT.bekisting;
      const craneDur = Math.max(0.1, dur * (merged ? 0.3 : 0.15));
      const start = acquireCrane(now, craneDur);
      schedule(start + dur, "endBekisting", { colId });
    }

    function releaseKruBekisting(now) {
      busyKruBekisting = Math.max(0, busyKruBekisting - 1);
      freeKruBekisting += 1;
      stage.bekisting = Math.max(0, stage.bekisting - 1);
      if (waitKruBekisting.length) {
        const next = waitKruBekisting.shift();
        tryStartBekisting(now, next.colId, next.merged);
      }
    }

    for (let i = 0; i < nForms; i++) {
      schedule(0, "formFree", { formIdx: i });
    }

    let guard = 0;
    while (guard++ < 20000) {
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
          // Gabung setel+bekisting: hilangkan handoff terpisah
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
        releaseKruBekisting(now);
        stage.inspeksi += 1;
        schedule(now + W.inspeksi + CT.inspeksi, "endInspeksi", {
          colId: ev.colId,
        });
      }

      if (ev.type === "endInspeksi") {
        stage.inspeksi = Math.max(0, stage.inspeksi - 1);
        stage.cor += 1;
        schedule(now + betonWait + CT.cor, "endCor", { colId: ev.colId });
      }

      if (ev.type === "endCor") {
        stage.cor = Math.max(0, stage.cor - 1);
        stage.bongkar += 1;
        const craneDur = Math.max(0.2, CT.bongkar * 0.35);
        const start = acquireCrane(now, craneDur);
        if (freeKruBekisting > 0) {
          freeKruBekisting -= 1;
          busyKruBekisting += 1;
          schedule(start + CT.bongkar, "done", {
            colId: ev.colId,
            usedKruBongkar: true,
          });
        } else {
          // Bongkar tetap jalan (crane + overtime kru); catat sedikit beban
          schedule(start + CT.bongkar * 1.15, "done", {
            colId: ev.colId,
            usedKruBongkar: false,
          });
        }
      }

      if (ev.type === "done") {
        const job = jobs.get(ev.colId);
        if (!job) continue;
        if (ev.usedKruBongkar) {
          busyKruBekisting = Math.max(0, busyKruBekisting - 1);
          freeKruBekisting += 1;
          if (waitKruBekisting.length) {
            const next = waitKruBekisting.shift();
            tryStartBekisting(now, next.colId);
          }
        }
        stage.bongkar = Math.max(0, stage.bongkar - 1);
        completedCount += 1;
        wip = Math.max(0, wip - 1);
        formsBusy = Math.max(0, formsBusy - 1);
        leadTimes.push(now - job.start);
        jobs.delete(ev.colId);
        schedule(now, "formFree", { formIdx: job.formIdx });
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
    const utilCrane = Math.min(
      100,
      (craneBusyIntegral / (nCrane * horizonJam)) * 100
    );
    const utilKruBesi = Math.min(
      100,
      (kruBesiBusyIntegral / (nKruBesi * horizonJam)) * 100
    );
    const utilKruBekisting = Math.min(
      100,
      (kruBekistingBusyIntegral / (nKruBekisting * horizonJam)) * 100
    );
    const utilUtama = Math.max(
      utilBekisting,
      utilCrane,
      utilKruBesi,
      utilKruBekisting
    );
    const wipRata = wipIntegral / horizonJam;
    const wipStasiun = {
      rakit: stageIntegral.rakit / horizonJam,
      setel: stageIntegral.setel / horizonJam,
      bekisting: stageIntegral.bekisting / horizonJam,
      inspeksi: stageIntegral.inspeksi / horizonJam,
      cor: stageIntegral.cor / horizonJam,
      bongkar: stageIntegral.bongkar / horizonJam,
    };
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
      completed: completedCount,
      horizonJam,
      hariSim,
    };

    const { bottleneck, waste } = identifyInsituBottleneck(scenario, metrics);

    series.utilBekisting = runningAvg(series.utilBekisting);
    series.utilCrane = runningAvg(series.utilCrane);
    series.utilKruBesi = runningAvg(series.utilKruBesi);
    series.utilKruBekisting = runningAvg(series.utilKruBekisting);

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
   * Simulasi plant precast — tabel respons Halpin + deret waktu sintetis.
   */
  function simulatePrecast(scenario, options = {}) {
    const tables = window.VSM_DATA.cases.precast.tables;
    const jamKerja = window.VSM_DATA.cases.precast.jamKerjaPerHari;
    const crews = scenario.crews;
    const forms = scenario.forms;
    const horizonJam = options.horizonJam ?? 40;
    const seed = options.seed ?? 7;
    const rng = mulberry32(seed);

    let rate = tables.productivity[crews][forms];
    const crewIdle = tables.crewAvailPct[crews][forms];
    let craneIdle = tables.craneIdlePct[crews][forms];
    let formDelay = [...tables.formDelays[crews][forms]];
    let waitCure = tables.waitCurePct[crews][forms];
    let act = { ...tables.activityMin };

    // Kebijakan & proses wizard (ilustratif di atas tabel Halpin)
    if (scenario.prioritasPullForm) {
      formDelay[0] = Math.max(5, formDelay[0] * 0.55);
      formDelay[1] = Math.max(5, formDelay[1] * 0.55);
    }
    if (scenario.jadwalCuring) {
      waitCure = Math.max(5, waitCure * 0.55);
      craneIdle = Math.min(90, craneIdle + 4);
    }
    if (scenario.processPreset === "ringkasSiklusForm") {
      Object.keys(act).forEach((k) => {
        act[k] = act[k] * 0.9;
      });
      rate = rate * 1.04;
    }
    if (scenario.processPreset === "gabungCleanReturn") {
      act.cleanForm = act.cleanForm * 0.7;
      act.moveStorage = act.moveStorage * 0.85;
      rate = rate * 1.02;
    }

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
    const utilUtama = Math.max(utilForm, utilCrew, utilCrane);

    // Proporsi WIP stasiun dari delay Halpin (ilustratif)
    const delaySum =
      formDelay[0] + formDelay[1] + formDelay[2] + waitCure + 40;
    const share = {
      pour: (40 + formDelay[2]) / delaySum,
      set: 25 / delaySum,
      pull: (20 + formDelay[0]) / delaySum,
      cure: (30 + waitCure) / delaySum,
      clean: (15 + formDelay[1]) / delaySum,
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

    let cum = 0;
    const dt = 0.25;
    let wipIntegral = 0;
    const steadyWip = forms * 0.6 + crews * 0.4 + waitCure / 20;
    const stageAcc = { pour: 0, set: 0, pull: 0, cure: 0, clean: 0 };

    for (let t = 0; t <= horizonJam + 1e-9; t += dt) {
      const ramp = t < leadTimeJam ? t / leadTimeJam : 1;
      const instantRate = rate * ramp * (0.92 + rng() * 0.16);
      cum += instantRate * dt;
      const wip =
        steadyWip * (0.7 + 0.3 * Math.sin(t / 3)) * (0.85 + rng() * 0.3);
      const wave = 0.85 + 0.15 * Math.sin(t / 2.5 + rng() * 0.2);

      const wPour = wip * share.pour * wave;
      const wSet = wip * share.set * wave;
      const wPull = wip * share.pull * wave;
      const wCure = wip * share.cure * wave;
      const wClean = wip * share.clean * wave;

      series.time.push(Number(t.toFixed(2)));
      series.throughput.push(Number(cum.toFixed(2)));
      series.wip.push(Number(Math.max(0.5, wip).toFixed(2)));
      series.wipPour.push(Number(wPour.toFixed(2)));
      series.wipSet.push(Number(wSet.toFixed(2)));
      series.wipPull.push(Number(wPull.toFixed(2)));
      series.wipCure.push(Number(wCure.toFixed(2)));
      series.wipClean.push(Number(wClean.toFixed(2)));
      series.utilBekisting.push(
        Number((utilForm * (0.9 + rng() * 0.1)).toFixed(1))
      );
      series.utilCrane.push(
        Number((utilCrane * (0.9 + rng() * 0.1)).toFixed(1))
      );
      series.utilKru.push(Number((utilCrew * (0.9 + rng() * 0.1)).toFixed(1)));

      wipIntegral += wip * dt;
      stageAcc.pour += wPour * dt;
      stageAcc.set += wSet * dt;
      stageAcc.pull += wPull * dt;
      stageAcc.cure += wCure * dt;
      stageAcc.clean += wClean * dt;
    }

    const completedCount = Math.floor(cum);
    const hariSim = horizonJam / jamKerja;
    const produktivitasPerHari = rate * jamKerja;
    const wipRata = wipIntegral / horizonJam;
    const wipStasiun = {
      pour: stageAcc.pour / horizonJam,
      set: stageAcc.set / horizonJam,
      pull: stageAcc.pull / horizonJam,
      cure: stageAcc.cure / horizonJam,
      clean: stageAcc.clean / horizonJam,
    };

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
        utama: utilUtama,
      },
      wipRata,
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
    };

    const { bottleneck, waste } = identifyPrecastBottleneck(crews, forms, tables);

    series.utilBekisting = runningAvg(series.utilBekisting);
    series.utilCrane = runningAvg(series.utilCrane);
    series.utilKru = runningAvg(series.utilKru);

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
