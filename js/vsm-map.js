/**
 * Peta VSM standar (simbol ala Rother & Shook) — SVG client-side.
 * Fill/stroke memakai atribut inline agar tidak gelap di browser tertentu.
 */
window.VSM_MAP = (() => {
  const INK = "#1c2421";
  const PAPER = "#ffffff";
  const MUTED = "#5c6b73";
  const STEEL = "#3d5a73";
  const CLAY = "#8b4513";
  const TEAL = "#0f6b5c";
  const AMBER = "#c47a12";
  const AMBER_DARK = "#9a5b10";
  const AMBER_SOFT = "#fef3c7";
  const KAIZEN_FILL = "#fff7ed";
  const TEAL_SOFT = "#d5ebe5";

  const fNum = (n, d = 1) => window.VSM_DATA.formatNum(n, d);

  function displayedTenths(value) {
    const formatted = fNum(value, 1).replace(/\./g, "").replace(",", ".");
    return Math.round(Number(formatted) * 10);
  }

  function displayedLadderTotals(model) {
    const leadTime = displayedTenths(model.leadTime);
    const processTime = displayedTenths(model.processTime);
    return {
      leadTime,
      processTime,
      nvaTotal: leadTime - processTime,
    };
  }

  function roundedSegments(values, targetTenths) {
    const segments = values.map(displayedTenths);
    if (!segments.length) return [];

    let last = targetTenths - segments.slice(0, -1).reduce((sum, value) => sum + value, 0);
    if (last < 0) {
      let excess = -last;
      for (let i = segments.length - 2; i >= 0 && excess > 0; i -= 1) {
        const adjustment = Math.min(segments[i], excess);
        segments[i] -= adjustment;
        excess -= adjustment;
      }
      last = targetTenths - segments.slice(0, -1).reduce((sum, value) => sum + value, 0);
    }
    segments[segments.length - 1] = last;
    return segments.map((value) => value / 10);
  }

  function ladderCaption(leadTime, processTime, note = "") {
    const totals = displayedLadderTotals({ leadTime, processTime });
    return `Tangga NVA/VA (Rother & Shook): NVA ${fNum(totals.nvaTotal / 10, 1)} jam${note} + VA ${fNum(totals.processTime / 10, 1)} jam = LT ${fNum(totals.leadTime / 10, 1)} jam`;
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /** Narasi operasi + tabel resource — ditampilkan SEBELUM peta */
  function narrativeHtml(caseId, scenario) {
    if (caseId === "insitu") return narrativeInsitu(scenario);
    return narrativePrecast(scenario);
  }

  function narrativeInsitu(scenario) {
    const R = scenario.resources;
    const CT = window.VSM_DATA.normalizeCycleTime(scenario.cycleTimeJam);
    const W = scenario.waitingJam;
    const zona = window.VSM_DATA.cases.insitu.zona;
    const isCs = scenario.sumberData === "lapangan" || scenario.id === "CS";
    const outAktual = isCs
      ? scenario.outputAktual ??
        window.VSM_DATA.cases.insitu.outputAktualLapangan
      : null;
    const sumber = isCs
      ? "data lapangan zona contoh"
      : scenario.sumberData === "lapangan+skenario"
        ? "baseline lapangan + asumsi skenario"
        : "asumsi skenario wizard";
    const steps = [
      `Fabrikasi sangkar di yard (CT ${CT.rakit} jam)`,
      `Angkut & setel sangkar (CT ${CT.setel} jam; butuh crane)`,
      `Pasang bekisting (CT ${CT.bekisting} jam)`,
      `Inspeksi / izin cor (CT ${CT.inspeksi} jam; tunggu tipikal ${W.inspeksi} jam)`,
      `Pengecoran (CT ${CT.cor} jam; tunggu beton tipikal ${W.beton} jam)`,
      `Bongkar bekisting & pindah set (CT ${CT.bongkar} jam; tunggu crane tipikal ${W.crane} jam)`,
    ];
    const resources = [
      { nama: "Set bekisting", jumlah: R.bekisting, peran: "Kendala utama ukuran zona; berputar antar kolom" },
      { nama: "Crane", jumlah: R.crane, peran: "Setel sangkar & bongkar (resource bersama)" },
      { nama: "Kru besi", jumlah: R.kruBesi, peran: "Rakit sangkar di yard" },
      { nama: "Kru bekisting", jumlah: R.kruBekisting, peran: "Pasang & bongkar bekisting" },
      { nama: "Pompa / truk mixer", jumlah: R.pompa, peran: "Pengecoran; sering jadi sumber tunggu" },
    ];
    const biaya = scenario.biayaOperasiHarian
      ? window.VSM_DATA.formatRp(scenario.biayaOperasiHarian)
      : "—";
    return `
      <div class="narasi-blok">
        <p class="narasi-lead">
          <strong>Unit aliran:</strong> satu kolom beton bertulang.
          <strong>Zona contoh:</strong> ${zona} kolom.
          Produk diam di lokasi; kru, bekisting, crane, dan pompa yang berpindah.
          Sumber angka: <strong>${esc(sumber)}</strong>${
            outAktual != null
              ? `; output aktual zona ≈ <strong>${fNum(outAktual, 1)} kolom/hari</strong> (data lapangan)`
              : "; angka future state adalah hasil simulasi skenario, bukan output lapangan"
          }.
          Biaya operasi harian zona: <strong>${biaya}</strong>.
        </p>
        <h4>Urutan proses (narasi)</h4>
        <ol class="narasi-steps">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        <h4>Kebutuhan sumber daya</h4>
        ${resourceTable(resources)}
        <p class="muted narasi-foot">
          Setelah urutan dan resource jelas, aliran dipetakan pada VSM di bawah
          (process box, segitiga WIP, tanda bottleneck, dan tangga Lead-Time NVA/VA).
        </p>
      </div>`;
  }

  function narrativePrecast(scenario) {
    const crews = scenario.crews;
    const forms = scenario.forms;
    const steps = [
      "Batch & mix-and-pour ke dalam form (butuh kru, form, posisi set, batch)",
      "Initial set pada posisi set (form masih terisi)",
      "Pull forms — kru melepas form dari elemen",
      "Load ke curing tunnel (crane + posisi cure), steam cure",
      "Unload dari tunnel (crane + truk), pindah ke storage; form dibersihkan dan kembali ke antrean",
    ];
    const resources = [
      { nama: "Kru (crew)", jumlah: crews, peran: "Mix/pour, pull forms, clean form (prioritas berurutan)" },
      { nama: "Form", jumlah: forms, peran: "Cetakan elemen; sering menjadi bottleneck jika sedikit" },
      { nama: "Posisi set", jumlah: 3, peran: "Tempat initial set (tetap di model Halpin)" },
      { nama: "Posisi curing", jumlah: 8, peran: "Kapasitas tunnel curing" },
      { nama: "Crane", jumlah: 1, peran: "Load/unload tunnel (resource bersama)" },
      { nama: "Truk", jumlah: 4, peran: "Pindah elemen ke storage" },
    ];
    return `
      <div class="narasi-blok">
        <p class="narasi-lead">
          <strong>Unit aliran:</strong> elemen panel precast (kuantitas per form ≈ 10 elemen).
          Operasi di pabrik mendekati manufaktur: elemen bergerak melalui stasiun tetap.
          Variabel yang dikontrol manajer: <strong>${crews} kru</strong> dan <strong>${forms} form</strong>
          (Halpin Ch.14.3, literatur). Sumber daya lain dianggap tetap.
        </p>
        <h4>Urutan proses (narasi)</h4>
        <ol class="narasi-steps">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        <h4>Kebutuhan sumber daya (literatur Halpin)</h4>
        ${resourceTable(resources)}
        <p class="muted narasi-foot">
          Dengan 2 form, output tetap ~7,98 elemen/jam berapa pun jumlah kru — sistem terkendala form.
          Peta VSM di bawah menampilkan stasiun, WIP, tanda bottleneck, return form, dan tangga NVA/VA.
        </p>
      </div>`;
  }

  function resourceTable(rows) {
    return `
      <div class="table-wrap">
        <table class="resource-table">
          <thead>
            <tr><th>Sumber daya</th><th>Jumlah</th><th>Peran dalam aliran</th></tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `<tr>
                <td>${esc(r.nama)}</td>
                <td class="num">${esc(String(r.jumlah))}</td>
                <td>${esc(r.peran)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
  }

  function wipLabel(n) {
    if (n == null || Number.isNaN(n)) return "—";
    return fNum(n, 2);
  }

  function inferInsituBottleneck(metrics, explicit) {
    if (explicit) return explicit;
    const u = metrics?.utilisasi;
    if (!u) return null;
    if ((u.bekisting || 0) >= 95) return "Bekisting";
    if ((u.kruBekisting || 0) >= 90 && (u.kruBekisting || 0) >= (u.bekisting || 0) - 2) {
      return "Kru bekisting";
    }
    if ((u.kruBesi || 0) >= 90) return "Kru besi";
    if ((u.crane || 0) >= 90) return "Crane";
    const list = [
      ["Bekisting", u.bekisting || 0],
      ["Kru bekisting", u.kruBekisting || 0],
      ["Kru besi", u.kruBesi || 0],
      ["Crane", u.crane || 0],
    ];
    list.sort((a, b) => b[1] - a[1]);
    return list[0][1] > 0 ? list[0][0] : null;
  }

  function insituBottleneckIndex(bn, merge) {
    if (!bn) return -1;
    const low = String(bn).toLowerCase();
    if (low.includes("kru besi")) return 0;
    if (low.includes("crane")) return 1;
    if (low.includes("bekisting")) return merge ? 1 : 2;
    return merge ? 1 : 2;
  }

  function precastBottleneckIndex(bn) {
    if (!bn) return -1;
    const low = String(bn).toLowerCase();
    if (low.includes("crane") || low.includes("curing")) return 3;
    if (low.includes("kru")) return 2;
    return 0; // Form / mix-and-pour
  }

  function buildInsituKaizenBursts(scenario, merge) {
    const base = window.VSM_DATA.cases.insitu.current;
    const R = scenario.resources;
    const W = scenario.waitingJam;
    const bursts = [];
    const installIdx = merge ? 1 : 2;
    const inspectIdx = merge ? 2 : 3;
    const corIdx = merge ? 3 : 4;
    const bongkarIdx = merge ? 4 : 5;

    if (scenario.pullFabrikasi) {
      bursts.push({
        stepIndex: 0,
        label: `Pull CONWIP ≤${scenario.wipSangkarMax || R.bekisting}`,
      });
    } else if (R.kruBesi !== base.resources.kruBesi) {
      bursts.push({
        stepIndex: 0,
        label: `Kru besi ${R.kruBesi}`,
      });
    }

    if (scenario.mergeSetelBekisting) {
      bursts.push({
        stepIndex: installIdx,
        label: "Gabung setel+form",
      });
    } else if (R.bekisting !== base.resources.bekisting) {
      bursts.push({
        stepIndex: installIdx,
        label: `Bekisting ${R.bekisting} set`,
      });
    } else if (R.crane !== base.resources.crane) {
      bursts.push({
        stepIndex: 1,
        label: `Crane ${R.crane} unit`,
      });
    }

    if (W.inspeksi < base.waitingJam.inspeksi - 0.1) {
      bursts.push({
        stepIndex: inspectIdx,
        label: W.inspeksi <= 0.5 ? "Tunggu ad-hoc ≈0" : "Inspeksi jadwal",
      });
    }

    if (scenario.corBerkelompok || W.beton < base.waitingJam.beton - 0.1) {
      bursts.push({
        stepIndex: corIdx,
        label: scenario.corBerkelompok ? "Cor berkelompok" : "Stabilkan beton",
      });
    }

    if (
      scenario.processPreset === "ringkasHandoff" &&
      !bursts.some((b) => b.stepIndex === bongkarIdx)
    ) {
      bursts.push({
        stepIndex: bongkarIdx,
        label: "Ringkas handoff",
      });
    } else if (
      R.kruBekisting !== base.resources.kruBekisting &&
      !bursts.some((b) => b.stepIndex === bongkarIdx)
    ) {
      bursts.push({
        stepIndex: bongkarIdx,
        label: `Kru form ${R.kruBekisting}`,
      });
    }

    return bursts;
  }

  function buildPrecastKaizenBursts(scenario) {
    const base = window.VSM_DATA.cases.precast.current;
    const bursts = [];

    if (scenario.processPreset === "ringkasSiklusForm") {
      bursts.push({ stepIndex: 0, label: "Siklus form -10%" });
    } else if (scenario.forms !== base.forms) {
      bursts.push({ stepIndex: 0, label: `${scenario.forms} form` });
    }

    if (scenario.prioritasPullForm) {
      bursts.push({ stepIndex: 2, label: "Prioritas pull" });
    } else if (scenario.crews !== base.crews) {
      bursts.push({ stepIndex: 2, label: `${scenario.crews} kru` });
    }

    if (scenario.jadwalCuring) {
      bursts.push({ stepIndex: 3, label: "Jadwal curing" });
    }

    if (scenario.processPreset === "gabungCleanReturn") {
      bursts.push({ stepIndex: 4, label: "Gabung clean+ret" });
    }

    return bursts;
  }

  function buildInsituMap(scenario, metrics, opts = {}) {
    const CT = window.VSM_DATA.normalizeCycleTime(scenario.cycleTimeJam);
    const W = scenario.waitingJam;
    const R = scenario.resources;
    const merge = !!scenario.mergeSetelBekisting;
    const w = metrics?.wipStasiun || {};
    const isCs = scenario.sumberData === "lapangan" || scenario.id === "CS";
    const isFuture = opts.isFuture != null ? opts.isFuture : !isCs;
    const bottleneck = inferInsituBottleneck(metrics, opts.bottleneck);
    const bnIdx = insituBottleneckIndex(bottleneck, merge);

    const steps = merge
      ? [
          { name: "Rakit sangkar", ct: CT.rakit, op: R.kruBesi, note: "Yard" },
          {
            name: "Setel + bekisting",
            ct: (CT.setel + CT.bekisting) * 0.92,
            op: R.kruBekisting,
            note: `${R.bekisting} set · gabung`,
          },
          {
            name: "Inspeksi",
            ct: CT.inspeksi,
            op: 1,
            note: W.inspeksi <= 3 ? "terjadwal" : "ad-hoc",
          },
          {
            name: "Cor",
            ct: CT.cor,
            op: R.pompa,
            note: scenario.corBerkelompok ? "zona" : "per kolom",
          },
          {
            name: "Bongkar / pindah",
            ct: CT.bongkar,
            op: R.kruBekisting,
            note: "loop set",
          },
        ]
      : [
          { name: "Rakit sangkar", ct: CT.rakit, op: R.kruBesi, note: "Yard" },
          { name: "Setel sangkar", ct: CT.setel, op: R.crane, note: "crane" },
          {
            name: "Bekisting",
            ct: CT.bekisting,
            op: R.kruBekisting,
            note: `${R.bekisting} set`,
          },
          {
            name: "Inspeksi",
            ct: CT.inspeksi,
            op: 1,
            note: W.inspeksi <= 3 ? "terjadwal" : "ad-hoc",
          },
          {
            name: "Cor",
            ct: CT.cor,
            op: R.pompa,
            note: scenario.corBerkelompok ? "zona" : "per kolom",
          },
          {
            name: "Bongkar / pindah",
            ct: CT.bongkar,
            op: R.kruBekisting,
            note: "loop set",
          },
        ];

    steps.forEach((s, i) => {
      s.isBottleneck = i === bnIdx;
    });

    const processTime =
      metrics?.processTime ??
      (merge
        ? CT.rakit + (CT.setel + CT.bekisting) * 0.92 + CT.inspeksi + CT.cor + CT.bongkar
        : window.VSM_DATA.processTimeJam(CT));
    const leadTime =
      metrics?.leadTime ?? processTime + W.inspeksi + W.beton + W.crane * 0.5;
    const kalibJam = metrics?.kalibrasiJam ?? 0;
    const nvaTotal = Math.max(0, leadTime - processTime);

    // Hitung segmen NVA antar proses agar penjumlahan cocok dengan total Lead Time
    let gapNva;
    let gapTags;
    if (merge) {
      const known = [0, W.inspeksi, W.beton, kalibJam];
      const knownSum = W.inspeksi + W.beton + kalibJam;
      const rem = nvaTotal - knownSum;
      if (rem >= 0) {
        gapNva = [rem, W.inspeksi, W.beton, kalibJam];
      } else {
        const s = knownSum > 0 ? nvaTotal / knownSum : 0;
        gapNva = known.map((v) => v * s);
      }
      gapTags = [
        gapNva[0] >= 0.1 ? "antrean" : "",
        "inspeksi",
        "beton",
        kalibJam > 0 ? "kalib./cure" : "",
      ];
    } else {
      const known = [0, 0, W.inspeksi, W.beton, kalibJam];
      const knownSum = W.inspeksi + W.beton + kalibJam;
      const rem = nvaTotal - knownSum;
      if (rem >= 0) {
        gapNva = [rem * 0.4, rem * 0.6, W.inspeksi, W.beton, kalibJam];
      } else {
        const s = knownSum > 0 ? nvaTotal / knownSum : 0;
        gapNva = known.map((v) => v * s);
      }
      gapTags = [
        gapNva[0] >= 0.1 ? "antre crane" : "",
        gapNva[1] >= 0.1 ? "antre kru" : "",
        "inspeksi",
        "beton",
        kalibJam > 0 ? "kalib./cure" : "",
      ];
    }

    const bongkarWaitLabel =
      kalibJam > 0 ? `kalib. ${fNum(kalibJam, 1)} jam` : "set tertahan";
    const inventories = merge
      ? [
          {
            label: "WIP sangkar",
            qty: wipLabel(w.rakit),
            wait: scenario.pullFabrikasi ? `CONWIP ≤${scenario.wipSangkarMax || R.bekisting}` : "rakit",
          },
          { label: "Siap inspeksi", qty: wipLabel(w.inspeksi), wait: `${fNum(W.inspeksi, 1)} jam` },
          { label: "Siap cor", qty: wipLabel(w.cor), wait: `${fNum(W.beton, 1)} jam` },
          { label: "Siap bongkar", qty: wipLabel(w.bongkar), wait: bongkarWaitLabel },
        ]
      : [
          {
            label: "WIP sangkar",
            qty: wipLabel(w.rakit),
            wait: scenario.pullFabrikasi ? `CONWIP ≤${scenario.wipSangkarMax || R.bekisting}` : "rakit",
          },
          { label: "Siap bekisting", qty: wipLabel((w.setel || 0) + (w.bekisting || 0)), wait: "setel/pasang" },
          { label: "Siap inspeksi", qty: wipLabel(w.inspeksi), wait: `${fNum(W.inspeksi, 1)} jam` },
          { label: "Siap cor", qty: wipLabel(w.cor), wait: `${fNum(W.beton, 1)} jam` },
          { label: "Siap bongkar", qty: wipLabel(w.bongkar), wait: bongkarWaitLabel },
        ];

    const flowModes = steps.slice(0, -1).map((_, i) =>
      i === 0 && scenario.pullFabrikasi
        ? { type: "pull", label: `PULL ≤${scenario.wipSangkarMax || R.bekisting}` }
        : { type: "push" }
    );

    const outAktual = isCs
      ? scenario.outputAktual ??
        window.VSM_DATA.cases.insitu.outputAktualLapangan
      : null;
    const sumber = isCs ? "data lapangan" : "asumsi skenario";
    const taktJam = metrics?.taktJam ?? window.VSM_DATA.cases.insitu.taktJam;
    const lastIdx = steps.length - 1;
    const installIdx = merge ? 1 : 2;
    const kaizenBursts = isFuture ? buildInsituKaizenBursts(scenario, merge) : [];

    return {
      title: scenario.nama || "Current State",
      isFuture,
      bottleneck,
      supplier: "Yard tulangan &\nready-mix",
      customer: "Zona atas\n(balok–pelat)",
      steps,
      inventories,
      flowModes,
      kaizenBursts,
      infoFlows: [
        { from: merge ? 2 : 3, label: "Minta inspeksi", style: "manual" },
        { from: merge ? 3 : 4, label: "Pesan beton", style: "manual" },
      ],
      returnLoop: {
        from: lastIdx,
        to: installIdx,
        label: `Return ${R.bekisting} set bekisting`,
        isPull: !!scenario.pullFabrikasi,
      },
      processTime,
      leadTime,
      nvaTotal,
      kalibrasiJam: kalibJam,
      entryNva: 0,
      entryNvaTag: "",
      gapNva,
      gapTags,
      vaRatio:
        metrics?.vaRatio ?? processTime / Math.max(leadTime, processTime),
      timeline: steps.map((s, i) => ({
        name: s.name,
        va: s.ct,
        nva: i === 0 ? 0 : gapNva[i - 1] || 0,
      })),
      timelineCaption: ladderCaption(
        leadTime,
        processTime,
        kalibJam > 0
          ? ` (termasuk tunggu kalibrasi/curing ${fNum(kalibJam, 1)} jam)`
          : ""
      ),
      taktNote:
        outAktual != null
          ? `Sumber: ${sumber} · output aktual ≈ ${fNum(outAktual, 1)} kolom/hari · takt ${fNum(taktJam, 1)} jam/kolom`
          : `Sumber: ${sumber} · takt ${fNum(taktJam, 1)} jam/kolom · tanpa kartu output lapangan`,
    };
  }

  function buildPrecastMap(scenario, metrics, tables, detail, opts = {}) {
    const crews = scenario.crews;
    const forms = scenario.forms;
    const isCs = scenario.id === "CS";
    const isFuture = opts.isFuture != null ? opts.isFuture : !isCs;
    const act = detail?.activityMin || tables?.activityMin || {
      mixPour: 30,
      initialSet: 50,
      pullForms: 20,
      loadTunnel: 15,
      steamCure: 120,
      unloadTunnel: 15,
      moveStorage: 25,
      cleanForm: 45,
    };
    const toH = (m) => m / 60;
    const delays =
      detail?.formDelay || tables?.formDelays?.[crews]?.[forms] || [0, 0, 0];
    const waitCure =
      detail?.waitCure ?? tables?.waitCurePct?.[crews]?.[forms] ?? 0;

    let bottleneck = opts.bottleneck || null;
    if (!bottleneck && metrics) {
      if (forms <= 2) bottleneck = "Form";
      else if ((metrics.crewIdle ?? 100) <= 20) bottleneck = "Kru";
      else if ((metrics.craneIdle ?? 100) <= 6) bottleneck = "Crane (jaringan curing)";
      else bottleneck = "Form";
    }
    const bnIdx = precastBottleneckIndex(bottleneck);

    const steps = [
      { name: "Mix & pour", ct: toH(act.mixPour), op: crews, note: `${forms} form` },
      { name: "Initial set", ct: toH(act.initialSet), op: 0, note: "3 posisi" },
      { name: "Pull forms", ct: toH(act.pullForms), op: crews, note: "prioritas 2" },
      {
        name: "Load + cure",
        ct: toH((act.loadTunnel || 15) + act.steamCure),
        op: 0,
        note: "tunnel",
      },
      {
        name: "Unload + pindah",
        ct: toH(act.unloadTunnel + (act.moveStorage || 25)),
        op: crews,
        note: "crane",
      },
    ];
    steps.forEach((s, i) => {
      s.isBottleneck = i === bnIdx;
    });

    const w = metrics?.wipStasiun || {};
    const inventories = [
      {
        label: "WIP pour/set",
        qty: wipLabel((w.pour || 0) + (w.set || 0)),
        wait: delays[2] ? `delay mix ${fNum(delays[2], 1)}%` : "OK",
      },
      {
        label: "WIP pull",
        qty: wipLabel(w.pull),
        wait: `${fNum(delays[0] || 0, 1)}%`,
      },
      {
        label: "WIP cure",
        qty: wipLabel(w.cure),
        wait: `${fNum(waitCure || 0, 1)}%`,
      },
      {
        label: "WIP clean",
        qty: wipLabel(w.clean),
        wait: `${fNum(delays[1] || 0, 1)}%`,
      },
    ];

    const processTime =
      metrics?.processTime ??
      toH(
        act.mixPour +
          act.initialSet +
          act.pullForms +
          (act.loadTunnel || 15) +
          act.steamCure +
          act.unloadTunnel +
          (act.moveStorage || 25)
      );
    const leadTime = metrics?.leadTime ?? processTime + 280 / 60;
    const nvaTotal = Math.max(0, leadTime - processTime);

    // Distribusikan NVA precast secara proporsional dari komponen startup + delay Halpin
    const rawEntry = 280 / 60 + ((delays[2] || 0) / 100) * 0.4;
    const rawGaps = [
      0,
      ((delays[0] || 0) / 100) * 0.5,
      ((waitCure || 0) / 100) * 0.8,
      ((delays[1] || 0) / 100) * 0.5,
    ];
    const rawSum = rawEntry + rawGaps.reduce((s, v) => s + v, 0);
    const scale = rawSum > 0 ? nvaTotal / rawSum : 0;
    const entryNva = rawEntry * scale;
    const gapNva = rawGaps.map((v) => v * scale);
    const gapTags = [
      "",
      gapNva[1] >= 0.05 ? "delay pull" : "",
      gapNva[2] >= 0.05 ? "tunggu cure" : "",
      gapNva[3] >= 0.05 ? "clean/ret" : "",
    ];

    const flowModes = steps.slice(0, -1).map((_, i) =>
      i === 1 && scenario.prioritasPullForm
        ? { type: "pull", label: "PULL FORM" }
        : { type: "push" }
    );

    const taktJam = metrics?.taktJam ?? 1 / (tables?.productivity?.[crews]?.[forms] || 7.98);
    const kaizenBursts = isFuture ? buildPrecastKaizenBursts(scenario) : [];

    return {
      title: scenario.nama || "Current State",
      isFuture,
      bottleneck,
      supplier: "Batch plant\n& bahan",
      customer: "Storage /\nproyek",
      steps,
      inventories,
      flowModes,
      kaizenBursts,
      infoFlows: [
        { from: 0, label: "Batch permit", style: "electronic" },
        { from: 3, label: "Jadwal curing", style: "electronic" },
      ],
      returnLoop: {
        from: 4,
        to: 0,
        label: `Return + clean form (${forms} unit)`,
        isPull: !!scenario.prioritasPullForm,
      },
      processTime,
      leadTime,
      nvaTotal,
      kalibrasiJam: 0,
      entryNva,
      entryNvaTag: "startup/mix",
      gapNva,
      gapTags,
      vaRatio:
        metrics?.vaRatio ?? processTime / Math.max(leadTime, processTime),
      timeline: steps.map((s, i) => ({
        name: s.name,
        va: s.ct,
        nva: i === 0 ? entryNva : gapNva[i - 1] || 0,
      })),
      timelineCaption: ladderCaption(
        leadTime,
        processTime,
        " (startup & delay antrean)"
      ),
      taktNote: `Literatur Halpin · ${fNum(metrics?.produktivitasPerJam ?? tables?.productivity?.[crews]?.[forms] ?? 0, 2)} elemen/jam · takt ${fNum(taktJam * 60, 1)} menit/elemen`,
    };
  }

  function renderSvg(model) {
    const n = model.steps.length;
    const boxW = n >= 6 ? 104 : 120;
    const boxH = 96;
    const gap = n >= 6 ? 68 : 82;
    const startX = 128;
    const boxY = 178;
    const width = startX + n * boxW + (n - 1) * gap + 128;
    const height = 478;
    const boxX = (i) => startX + i * (boxW + gap);
    const boxCx = (i) => boxX(i) + boxW / 2;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" class="vsm-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Peta value stream ${esc(model.title)}">`;
    svg += `<rect x="0" y="0" width="${width}" height="${height}" fill="#fffef9"/>`;
    svg += `<text x="16" y="22" font-family="Georgia, serif" font-size="14" font-weight="700" fill="${INK}">${esc(model.title)}</text>`;
    svg += `<text x="16" y="39" font-family="sans-serif" font-size="10" fill="${MUTED}">${esc(model.taktNote)}</text>`;

    svg += factoryIcon(24, boxY - 16, model.supplier);
    svg += factoryIcon(width - 96, boxY - 16, model.customer);
    svg += pushArrow(96, boxY + boxH / 2, boxX(0) - 5, boxY + boxH / 2);

    // Info flows (digambar sebelum Kaizen burst agar tidak menimpa teks burst)
    model.infoFlows.forEach((flow, idx) => {
      const tx = boxCx(flow.from);
      const y = 60 + idx * 16;
      svg += infoFlow(width - 78, y, tx, boxY - 4, flow.label, flow.style, y);
    });

    model.steps.forEach((step, i) => {
      const x = boxX(i);
      svg += processBox(x, boxY, boxW, boxH, step);
      if (i < n - 1) {
        const x1 = x + boxW + 4;
        const x2 = boxX(i + 1) - 4;
        const mid = (x1 + x2) / 2;
        const mode = model.flowModes?.[i];
        if (mode && mode.type === "pull") {
          svg += pullArrow(x1, boxY + boxH / 2, x2, boxY + boxH / 2, mode.label);
        } else {
          svg += pushArrow(x1, boxY + boxH / 2, x2, boxY + boxH / 2);
        }
        const inv = model.inventories[i];
        if (inv) svg += inventoryTriangle(mid, boxY - 8, inv, mode?.type === "pull");
      }
    });

    svg += pushArrow(
      boxX(n - 1) + boxW + 4,
      boxY + boxH / 2,
      width - 102,
      boxY + boxH / 2
    );

    // Kaizen bursts (khusus Future State)
    (model.kaizenBursts || []).forEach((b) => {
      if (b.stepIndex >= 0 && b.stepIndex < n) {
        svg += kaizenBurst(boxCx(b.stepIndex), 132, b.label);
      }
    });

    if (model.returnLoop) {
      const x1 = boxCx(model.returnLoop.from);
      const x2 = boxCx(model.returnLoop.to);
      const y = boxY + boxH + 26;
      const stroke = model.returnLoop.isPull ? TEAL : CLAY;
      svg += `<path d="M ${x1} ${boxY + boxH + 2} L ${x1} ${y} L ${x2} ${y} L ${x2} ${boxY + boxH + 2}" fill="none" stroke="${stroke}" stroke-width="1.4" stroke-dasharray="5 3"/>`;
      svg += `<polygon points="${x2 - 5},${boxY + boxH + 10} ${x2 + 5},${boxY + boxH + 10} ${x2},${boxY + boxH + 2}" fill="${stroke}"/>`;
      svg += `<text x="${(x1 + x2) / 2}" y="${y + 14}" text-anchor="middle" font-size="9" font-weight="600" fill="${stroke}">${esc(model.returnLoop.label)}</text>`;
    }

    // Tangga Lead-Time dua level (NVA atas, VA bawah)
    const tlHeaderY = 352;
    const tlX0 = boxX(0);
    const tlX1 = boxX(n - 1) + boxW;
    const totals = displayedLadderTotals(model);
    svg += `<text x="${tlX0}" y="${tlHeaderY}" font-size="10" font-weight="700" fill="${INK}">Lead time ${fNum(totals.leadTime / 10, 1)} jam · NVA ${fNum(totals.nvaTotal / 10, 1)} jam</text>`;
    svg += `<text x="${tlX1}" y="${tlHeaderY}" text-anchor="end" font-size="10" font-weight="700" fill="${TEAL}">VA ${fNum(totals.processTime / 10, 1)} jam · rasio ${fNum(model.vaRatio * 100, 1)}%</text>`;
    svg += staircaseTimeline(model, { boxX, boxW, yTop: 386, yBot: 418 });
    svg += `</svg>`;
    return svg;
  }

  /**
   * Tangga Lead-Time dua level ala Rother & Shook:
   * - Elevasi atas (yTop) = NVA / tunggu (amber) dengan angka durasi
   * - Elevasi bawah (yBot) = VA / cycle time (teal) sejajar process box
   */
  function staircaseTimeline(model, geomOrX0, yArg, widthArg) {
    const steps = model.steps || [];
    const n = steps.length;
    if (!n) return "";

    let boxX;
    let boxW;
    let yTop;
    let yBot;
    if (typeof geomOrX0 === "object" && geomOrX0 !== null) {
      boxX = geomOrX0.boxX;
      boxW = geomOrX0.boxW;
      yTop = geomOrX0.yTop ?? 386;
      yBot = geomOrX0.yBot ?? 418;
    } else {
      const x0 = geomOrX0 || 128;
      const w = widthArg || 800;
      const slot = w / n;
      boxW = slot * 0.62;
      boxX = (i) => x0 + i * slot;
      yTop = (yArg || 400) - 18;
      yBot = (yArg || 400) + 14;
    }

    const gapNva = model.gapNva || steps.slice(0, -1).map(() => 0);
    const gapTags = model.gapTags || [];
    const entryNva = model.entryNva || 0;
    const entryTag = model.entryNvaTag || "";
    const totals = displayedLadderTotals(model);
    const displayedNva = roundedSegments(
      [entryNva, ...gapNva],
      totals.nvaTotal
    );
    const displayedVa = roundedSegments(
      steps.map((step) => step.ct),
      totals.processTime
    );
    const displayedEntryNva = displayedNva[0] || 0;
    const firstX = boxX(0);
    const entryW = displayedEntryNva > 0 ? 62 : 0;
    const axisLabelX = firstX - entryW - 8;

    let out = "";
    // Label elevasi kiri
    out += `<text x="${axisLabelX}" y="${yTop + 3}" text-anchor="end" font-size="8.5" font-weight="700" fill="${AMBER_DARK}">NVA</text>`;
    out += `<text x="${axisLabelX}" y="${yBot + 3}" text-anchor="end" font-size="8.5" font-weight="700" fill="${TEAL}">VA</text>`;

    // Opsional: segmen NVA masuk (startup/batch pada precast)
    if (entryW > 0) {
      const ex0 = firstX - entryW;
      out += `<line x1="${ex0}" y1="${yTop}" x2="${firstX}" y2="${yTop}" stroke="${AMBER}" stroke-width="2.4"/>`;
      out += `<line x1="${firstX}" y1="${yTop}" x2="${firstX}" y2="${yBot}" stroke="${INK}" stroke-width="1.2"/>`;
      out += `<text data-ladder-segment="nva" x="${(ex0 + firstX) / 2}" y="${yTop - 13}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${AMBER_DARK}">${fNum(displayedEntryNva, 1)} j</text>`;
      if (entryTag) {
        out += `<text x="${(ex0 + firstX) / 2}" y="${yTop - 3}" text-anchor="middle" font-size="7.5" fill="${MUTED}">${esc(entryTag)}</text>`;
      }
    }

    steps.forEach((step, i) => {
      const x0 = boxX(i);
      const x1 = x0 + boxW;
      const cx = (x0 + x1) / 2;

      // Segmen VA (elevasi bawah, sejajar process box)
      out += `<line x1="${x0}" y1="${yBot}" x2="${x1}" y2="${yBot}" stroke="${TEAL}" stroke-width="3.2"/>`;
      out += `<text data-ladder-segment="va" x="${cx}" y="${yBot + 14}" text-anchor="middle" font-size="9" font-weight="700" fill="${TEAL}">${fNum(displayedVa[i], 1)} j</text>`;

      if (i < n - 1) {
        const nextX0 = boxX(i + 1);
        const gCx = (x1 + nextX0) / 2;
        const nva = displayedNva[i + 1] || 0;
        const tag = gapTags[i] || "";

        // Risers vertikal + plateau NVA atas
        out += `<line x1="${x1}" y1="${yBot}" x2="${x1}" y2="${yTop}" stroke="${INK}" stroke-width="1.2"/>`;
        if (nva >= 0.05) {
          out += `<line x1="${x1}" y1="${yTop}" x2="${nextX0}" y2="${yTop}" stroke="${AMBER}" stroke-width="2.6"/>`;
          out += `<text data-ladder-segment="nva" x="${gCx}" y="${yTop - (tag ? 13 : 6)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${AMBER_DARK}">${fNum(nva, 1)} j</text>`;
          if (tag) {
            out += `<text x="${gCx}" y="${yTop - 3}" text-anchor="middle" font-size="7.5" fill="${MUTED}">${esc(tag)}</text>`;
          }
        } else {
          out += `<line x1="${x1}" y1="${yTop}" x2="${nextX0}" y2="${yTop}" stroke="${MUTED}" stroke-width="1.1" stroke-dasharray="3 2"/>`;
          out += `<text data-ladder-segment="nva" x="${gCx}" y="${yTop - 5}" text-anchor="middle" font-size="8" fill="${MUTED}">${fNum(nva, 1)} j</text>`;
        }
        out += `<line x1="${nextX0}" y1="${yTop}" x2="${nextX0}" y2="${yBot}" stroke="${INK}" stroke-width="1.2"/>`;
      }
    });

    const caption =
      model.timelineCaption ||
      "Tangga Lead-Time dua level (NVA atas · VA bawah)";
    out += `<text x="${firstX}" y="${yBot + 34}" font-size="9" fill="${MUTED}">${esc(caption)}</text>`;
    return out;
  }

  function processBox(x, y, w, h, step) {
    const isBn = !!step.isBottleneck;
    const stroke = isBn ? AMBER : INK;
    const strokeW = isBn ? "2.4" : "1.6";
    const headFill = isBn ? AMBER_SOFT : "#f7f4ec";
    const headText = isBn ? AMBER_DARK : INK;
    let badge = "";
    if (isBn) {
      const bw = 66;
      const bx = x + w - bw - 4;
      const by = y + h - 15;
      badge = `
        <rect x="${bx}" y="${by}" width="${bw}" height="12" rx="6" fill="#8a5208"/>
        <text x="${bx + bw / 2}" y="${by + 9}" text-anchor="middle" font-size="7" font-weight="700" letter-spacing="0.4" fill="#ffffff">BOTTLENECK</text>`;
    }
    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${PAPER}" stroke="${stroke}" stroke-width="${strokeW}"/>
        <rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="26" fill="${headFill}"/>
        <line x1="${x}" y1="${y + 27}" x2="${x + w}" y2="${y + 27}" stroke="${stroke}" stroke-width="1"/>
        <text x="${x + w / 2}" y="${y + 18}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${headText}">${esc(step.name)}</text>
        <text x="${x + 8}" y="${y + 44}" font-size="9" fill="${MUTED}">CT ${fNum(step.ct, 1)} jam</text>
        <text x="${x + 8}" y="${y + 59}" font-size="9" fill="${MUTED}">Op ${step.op}</text>
        <text x="${x + 8}" y="${y + 74}" font-size="8.5" fill="${MUTED}">${esc(step.note)}</text>
        ${badge}
      </g>`;
  }

  function inventoryTriangle(cx, baselineY, inv, isConwip = false) {
    const top = baselineY - 34;
    const stroke = isConwip ? TEAL : INK;
    const fill = isConwip ? TEAL_SOFT : PAPER;
    return `
      <g>
        <polygon points="${cx},${top} ${cx - 16},${baselineY} ${cx + 16},${baselineY}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>
        <text x="${cx}" y="${baselineY - 8}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${stroke}">${isConwip ? "W" : "I"}</text>
        <text x="${cx}" y="${top - 16}" text-anchor="middle" font-size="10" font-weight="700" fill="${INK}">${esc(String(inv.qty))}</text>
        <text x="${cx}" y="${top - 4}" text-anchor="middle" font-size="8" fill="${MUTED}">${esc(inv.wait)}</text>
        <text x="${cx}" y="${baselineY + 12}" text-anchor="middle" font-size="8" fill="${MUTED}">${esc(inv.label)}</text>
      </g>`;
  }

  /** Panah Push standar VSM (garis bersegmen hitam-putih) */
  function pushArrow(x1, y1, x2, y2) {
    const shaftEnd = x2 - 9;
    const h = 6;
    const yTop = y1 - h / 2;
    const len = Math.max(8, shaftEnd - x1);
    let stripes = "";
    const step = 8;
    for (let sx = x1 + 4; sx < shaftEnd - 3; sx += step) {
      const sw = Math.min(4, shaftEnd - sx);
      stripes += `<rect x="${sx}" y="${yTop + 1}" width="${sw}" height="${h - 2}" fill="${PAPER}"/>`;
    }
    return `
      <g>
        <rect x="${x1}" y="${yTop}" width="${len}" height="${h}" fill="${INK}" stroke="${INK}" stroke-width="1"/>
        ${stripes}
        <polygon points="${x2},${y2} ${shaftEnd},${y2 - 5.5} ${shaftEnd},${y2 + 5.5}" fill="${INK}"/>
      </g>`;
  }

  /** Panah Pull / CONWIP (teal melengkung + lencana) */
  function pullArrow(x1, y1, x2, y2, label) {
    const mid = (x1 + x2) / 2;
    const arcY = y1 - 10;
    const txt = label || "PULL";
    return `
      <g>
        <path d="M ${x1 + 2} ${y1 + 4} Q ${mid} ${arcY} ${x2 - 8} ${y2 + 4}" fill="none" stroke="${TEAL}" stroke-width="2.6"/>
        <polygon points="${x2},${y2 + 4} ${x2 - 9},${y2 - 1} ${x2 - 9},${y2 + 9}" fill="${TEAL}"/>
        <rect x="${mid - 26}" y="${y1 + 11}" width="52" height="13" rx="6" fill="${TEAL_SOFT}" stroke="${TEAL}" stroke-width="1"/>
        <text x="${mid}" y="${y1 + 20.5}" text-anchor="middle" font-size="7.5" font-weight="700" fill="${TEAL}">${esc(txt)}</text>
      </g>`;
  }

  /** Simbol Kaizen Burst standar Rother & Shook */
  function kaizenBurst(cx, cy, label) {
    const spikes = 12;
    const rxOut = 44;
    const ryOut = 19;
    const rxIn = 34;
    const ryIn = 13;
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (Math.PI * i) / spikes;
      const rx = i % 2 === 0 ? rxOut : rxIn;
      const ry = i % 2 === 0 ? ryOut : ryIn;
      pts.push(`${(cx + Math.cos(ang) * rx).toFixed(1)},${(cy + Math.sin(ang) * ry).toFixed(1)}`);
    }
    return `
      <g class="vsm-kaizen">
        <polygon points="${pts.join(" ")}" fill="${KAIZEN_FILL}" stroke="${AMBER}" stroke-width="1.4" stroke-linejoin="round"/>
        <text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="7.8" font-weight="700" fill="${AMBER_DARK}">${esc(label)}</text>
      </g>`;
  }

  function infoFlow(xFrom, yFrom, xTo, yTo, label, style, labelY) {
    const stroke = style === "electronic" ? TEAL : STEEL;
    const y = labelY ?? yFrom;
    let path;
    if (style === "electronic") {
      path = `<path d="M ${xFrom} ${yFrom} L ${xTo} ${yFrom} L ${xTo} ${yTo}" fill="none" stroke="${stroke}" stroke-width="1.2"/>`;
    } else {
      const midX = (xFrom + xTo) / 2;
      path = `<path d="M ${xFrom} ${yFrom} L ${midX - 6} ${yFrom} L ${midX - 2} ${yFrom - 5} L ${midX + 2} ${yFrom + 5} L ${midX + 6} ${yFrom} L ${xTo} ${yFrom} L ${xTo} ${yTo}" fill="none" stroke="${stroke}" stroke-width="1.2"/>`;
    }
    return `
      ${path}
      <polygon points="${xTo},${yTo + 2} ${xTo - 3.5},${yTo - 4} ${xTo + 3.5},${yTo - 4}" fill="${stroke}"/>
      <text x="${xFrom - 6}" y="${y - 4}" text-anchor="end" font-size="8" fill="${stroke}">${esc(label)}</text>`;
  }

  function factoryIcon(x, y, label) {
    const lines = String(label).split("\n");
    let t = `
      <g transform="translate(${x},${y})">
        <rect x="0" y="20" width="70" height="40" rx="2" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>
        <polygon points="0,20 20,4 40,20" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>
        <rect x="48" y="8" width="14" height="12" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>
        <rect x="10" y="32" width="12" height="16" fill="${PAPER}" stroke="${INK}" stroke-width="1"/>
        <rect x="28" y="32" width="12" height="16" fill="${PAPER}" stroke="${INK}" stroke-width="1"/>`;
    lines.forEach((ln, i) => {
      t += `<text x="35" y="${72 + i * 12}" text-anchor="middle" font-size="9" fill="${MUTED}">${esc(ln)}</text>`;
    });
    return t + `</g>`;
  }

  function legendHtml() {
    return `
      <ul class="vsm-legend">
        <li><span class="lg-box"></span> Process box</li>
        <li><span class="lg-bn"></span> Bottleneck</li>
        <li><span class="lg-tri-svg" aria-hidden="true"><svg width="16" height="13" viewBox="0 0 16 13"><polygon points="8,1.2 1.4,11.8 14.6,11.8" fill="#ffffff" stroke="#1c2421" stroke-width="1.4" stroke-linejoin="round"/><text x="8" y="10.4" text-anchor="middle" font-size="6.5" font-weight="700" fill="#1c2421">I</text></svg></span> Inventory / WIP</li>
        <li><span class="lg-push"></span> Aliran Push</li>
        <li><span class="lg-pull"></span> Aliran Pull / CONWIP</li>
        <li><span class="lg-info-svg" aria-hidden="true"><svg width="22" height="10" viewBox="0 0 22 10"><path d="M1 5 H7 L10 1.5 L13 8.5 L16 5 H21" fill="none" stroke="#3d5a73" stroke-width="1.4"/></svg></span> Info manual (zigzag)</li>
        <li><span class="lg-info-e"></span> Info elektronik</li>
        <li><span class="lg-ret"></span> Return resource</li>
        <li><span class="lg-kaizen"></span> Kaizen burst</li>
        <li><span class="lg-tl-svg" aria-hidden="true"><svg width="24" height="12" viewBox="0 0 24 12"><path d="M1 10 H7 V3 H17 V10 H23" fill="none" stroke="#1c2421" stroke-width="1.3"/><line x1="1" y1="10" x2="7" y2="10" stroke="#0f6b5c" stroke-width="2.2"/><line x1="17" y1="10" x2="23" y2="10" stroke="#0f6b5c" stroke-width="2.2"/><line x1="7.5" y1="3" x2="16.5" y2="3" stroke="#c47a12" stroke-width="2"/></svg></span> Tangga NVA / VA</li>
      </ul>`;
  }

  function mountNarrative(container, caseId, scenario) {
    if (!container || !scenario) return;
    container.innerHTML = narrativeHtml(caseId, scenario);
  }

  function mount(container, caseId, scenario, result, opts = {}) {
    if (!container || !scenario) return;
    const tables = window.VSM_DATA.cases.precast.tables;
    const mapOpts = {
      bottleneck: result?.bottleneck || opts.bottleneck,
      isFuture: opts.isFuture,
    };
    const model =
      caseId === "precast"
        ? buildPrecastMap(scenario, result?.metrics, tables, result?.detail, mapOpts)
        : buildInsituMap(scenario, result?.metrics, mapOpts);
    container.innerHTML = `
      <div class="vsm-map-wrap">
        ${renderSvg(model)}
        ${legendHtml()}
      </div>`;
  }

  return {
    mount,
    mountNarrative,
    narrativeHtml,
    buildInsituMap,
    buildPrecastMap,
    renderSvg,
    staircaseTimeline,
  };
})();
