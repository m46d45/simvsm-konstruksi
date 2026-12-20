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

  const fNum = (n, d = 1) => window.VSM_DATA.formatNum(n, d);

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
          (process box, segitiga WIP, timeline VA/NVA).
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
          Peta VSM di bawah menampilkan stasiun, WIP, dan return form.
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

  function buildInsituMap(scenario, metrics) {
    const CT = window.VSM_DATA.normalizeCycleTime(scenario.cycleTimeJam);
    const W = scenario.waitingJam;
    const R = scenario.resources;
    const merge = !!scenario.mergeSetelBekisting;
    const w = metrics?.wipStasiun || {};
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
    const inventories = merge
      ? [
          {
            label: "WIP sangkar",
            qty: wipLabel(w.rakit),
            wait: scenario.pullFabrikasi ? `cap ${scenario.wipSangkarMax || R.bekisting}` : "rakit",
          },
          { label: "Siap inspeksi", qty: wipLabel(w.inspeksi), wait: `${fNum(W.inspeksi, 1)} jam` },
          { label: "Siap cor", qty: wipLabel(w.cor), wait: `${fNum(W.beton, 1)} jam` },
          { label: "Siap bongkar", qty: wipLabel(w.bongkar), wait: "set tertahan" },
        ]
      : [
          {
            label: "WIP sangkar",
            qty: wipLabel(w.rakit),
            wait: scenario.pullFabrikasi ? `cap ${scenario.wipSangkarMax || R.bekisting}` : "rakit",
          },
          { label: "Siap bekisting", qty: wipLabel((w.setel || 0) + (w.bekisting || 0)), wait: "setel/pasang" },
          { label: "Siap inspeksi", qty: wipLabel(w.inspeksi), wait: `${fNum(W.inspeksi, 1)} jam` },
          { label: "Siap cor", qty: wipLabel(w.cor), wait: `${fNum(W.beton, 1)} jam` },
          { label: "Siap bongkar", qty: wipLabel(w.bongkar), wait: "set tertahan" },
        ];
    const processTime =
      metrics?.processTime ??
      (merge
        ? CT.rakit + (CT.setel + CT.bekisting) * 0.92 + CT.inspeksi + CT.cor + CT.bongkar
        : window.VSM_DATA.processTimeJam(CT));
    const leadTime =
      metrics?.leadTime ?? processTime + W.inspeksi + W.beton + W.crane * 0.5;
    const isCs = scenario.sumberData === "lapangan" || scenario.id === "CS";
    const outAktual = isCs
      ? scenario.outputAktual ??
        window.VSM_DATA.cases.insitu.outputAktualLapangan
      : null;
    const sumber = isCs ? "data lapangan" : "asumsi skenario";
    const taktJam = metrics?.taktJam ?? window.VSM_DATA.cases.insitu.taktJam;
    const lastIdx = steps.length - 1;
    const installIdx = merge ? 1 : 2;
    return {
      title: scenario.nama || "Current State",
      supplier: "Yard tulangan &\nready-mix",
      customer: "Zona atas\n(balok–pelat)",
      steps,
      inventories,
      infoFlows: [
        { from: merge ? 2 : 3, label: "Minta inspeksi", style: "manual" },
        { from: merge ? 3 : 4, label: "Pesan beton", style: "manual" },
      ],
      returnLoop: {
        from: lastIdx,
        to: installIdx,
        label: `Return ${R.bekisting} set bekisting`,
      },
      processTime,
      leadTime,
      vaRatio:
        metrics?.vaRatio ?? processTime / Math.max(leadTime, processTime),
      timeline: steps.map((s, i) => ({
        name: s.name,
        va: s.ct,
        nva:
          i === 0
            ? 0
            : inventories[i - 1]
              ? parseWaitHours(inventories[i - 1].wait)
              : 0,
      })),
      taktNote:
        outAktual != null
          ? `Sumber: ${sumber} · output aktual ≈ ${fNum(outAktual, 1)} kolom/hari · takt ${fNum(taktJam, 1)} jam/kolom`
          : `Sumber: ${sumber} · takt ${fNum(taktJam, 1)} jam/kolom · tanpa kartu output lapangan`,
    };
  }

  function parseWaitHours(wait) {
    const m = String(wait || "").match(/([0-9]+(?:[.,][0-9]+)?)/);
    if (!m) return 0;
    return Number(m[1].replace(",", "."));
  }

  function buildPrecastMap(scenario, metrics, tables, detail) {
    const crews = scenario.crews;
    const forms = scenario.forms;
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
    const delays =
      detail?.formDelay || tables?.formDelays?.[crews]?.[forms] || [0, 0, 0];
    const waitCure =
      detail?.waitCure ?? tables?.waitCurePct?.[crews]?.[forms] ?? 0;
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
    const taktJam = metrics?.taktJam ?? 1 / (tables?.productivity?.[crews]?.[forms] || 7.98);
    return {
      title: scenario.nama || "Current State",
      supplier: "Batch plant\n& bahan",
      customer: "Storage /\nproyek",
      steps,
      inventories,
      infoFlows: [
        { from: 0, label: "Batch permit", style: "electronic" },
        { from: 3, label: "Jadwal curing", style: "electronic" },
      ],
      returnLoop: {
        from: 4,
        to: 0,
        label: `Return + clean form (${forms} unit)`,
      },
      processTime,
      leadTime,
      vaRatio:
        metrics?.vaRatio ?? processTime / Math.max(leadTime, processTime),
      timeline: steps.map((s) => ({ name: s.name, va: s.ct, nva: 0 })),
      taktNote: `Literatur Halpin · ${fNum(metrics?.produktivitasPerJam ?? tables?.productivity?.[crews]?.[forms] ?? 0, 2)} elemen/jam · takt ${fNum(taktJam * 60, 1)} menit/elemen`,
    };
  }

  function renderSvg(model) {
    const n = model.steps.length;
    const boxW = model.steps.length >= 6 ? 100 : 118;
    const boxH = 92;
    const gap = model.steps.length >= 6 ? 64 : 78;
    const startX = 130;
    const boxY = 168;
    const width = startX + n * boxW + (n - 1) * gap + 130;
    const height = 430;
    const boxX = (i) => startX + i * (boxW + gap);
    const boxCx = (i) => boxX(i) + boxW / 2;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" class="vsm-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Peta value stream ${esc(model.title)}">`;
    svg += `<rect x="0" y="0" width="${width}" height="${height}" fill="#fffef9"/>`;
    svg += `<text x="16" y="22" font-family="Georgia, serif" font-size="14" font-weight="700" fill="${INK}">${esc(model.title)}</text>`;
    svg += `<text x="16" y="40" font-family="sans-serif" font-size="10" fill="${MUTED}">${esc(model.taktNote)}</text>`;

    svg += factoryIcon(28, boxY - 18, model.supplier);
    svg += factoryIcon(width - 100, boxY - 18, model.customer);
    svg += thickArrow(88, boxY + boxH / 2, boxX(0) - 6, boxY + boxH / 2);

    model.steps.forEach((step, i) => {
      const x = boxX(i);
      svg += processBox(x, boxY, boxW, boxH, step);
      if (i < n - 1) {
        const x1 = x + boxW + 4;
        const x2 = boxX(i + 1) - 4;
        const mid = (x1 + x2) / 2;
        svg += thickArrow(x1, boxY + boxH / 2, x2, boxY + boxH / 2);
        const inv = model.inventories[i];
        if (inv) svg += inventoryTriangle(mid, boxY - 8, inv);
      }
    });

    svg += thickArrow(
      boxX(n - 1) + boxW + 4,
      boxY + boxH / 2,
      width - 108,
      boxY + boxH / 2
    );

    model.infoFlows.forEach((flow, idx) => {
      const tx = boxCx(flow.from);
      const y = 62 + idx * 16;
      svg += infoFlow(width - 78, y, tx, boxY - 52, flow.label, flow.style, y);
    });

    if (model.returnLoop) {
      const x1 = boxCx(model.returnLoop.from);
      const x2 = boxCx(model.returnLoop.to);
      const y = boxY + boxH + 28;
      svg += `<path d="M ${x1} ${boxY + boxH + 2} L ${x1} ${y} L ${x2} ${y} L ${x2} ${boxY + boxH + 2}" fill="none" stroke="${CLAY}" stroke-width="1.3" stroke-dasharray="5 3"/>`;
      svg += `<polygon points="${x2 - 5},${boxY + boxH + 10} ${x2 + 5},${boxY + boxH + 10} ${x2},${boxY + boxH + 2}" fill="${CLAY}"/>`;
      svg += `<text x="${(x1 + x2) / 2}" y="${y + 14}" text-anchor="middle" font-size="9" fill="${CLAY}">${esc(model.returnLoop.label)}</text>`;
    }

    const tlY = height - 52;
    const tlX0 = boxX(0);
    const tlX1 = boxX(n - 1) + boxW;
    const tlW = tlX1 - tlX0;
    svg += `<text x="${tlX0}" y="${tlY - 12}" font-size="10" font-weight="600" fill="${INK}">Lead time ${fNum(model.leadTime, 1)} jam</text>`;
    svg += `<text x="${tlX1}" y="${tlY - 12}" text-anchor="end" font-size="10" font-weight="600" fill="${INK}">VA ${fNum(model.processTime, 1)} jam · rasio ${fNum(model.vaRatio * 100, 1)}%</text>`;
    svg += staircaseTimeline(model, tlX0, tlY, tlW);
    svg += `</svg>`;
    return svg;
  }

  function staircaseTimeline(model, x0, y, width) {
    const steps = model.steps || [];
    const nvaTotal = Math.max(0, model.leadTime - model.processTime);
    const weights = steps.map((s, i) => {
      const wait = model.inventories[i - 1]
        ? parseWaitHours(model.inventories[i - 1].wait)
        : 0;
      return { va: Math.max(0.05, s.ct), nva: i === 0 ? 0 : Math.max(wait, nvaTotal / Math.max(steps.length, 1)) };
    });
    const total = weights.reduce((s, w) => s + w.va + w.nva, 0) || 1;
    let x = x0;
    let out = "";
    weights.forEach((w) => {
      const nvaW = (w.nva / total) * width;
      const vaW = (w.va / total) * width;
      if (nvaW > 1) {
        out += `<path d="${jaggedPath(x, y, nvaW)}" fill="none" stroke="${INK}" stroke-width="1.4"/>`;
        x += nvaW;
      }
      if (vaW > 1) {
        out += `<line x1="${x}" y1="${y}" x2="${x + vaW}" y2="${y}" stroke="${INK}" stroke-width="3"/>`;
        x += vaW;
      }
    });
    out += `<text x="${x0}" y="${y + 16}" font-size="9" fill="${MUTED}">Tangga VA/NVA per proses (Rother &amp; Shook)</text>`;
    return out;
  }

  function processBox(x, y, w, h, step) {
    // Atribut fill/stroke inline — jangan andalkan CSS (bisa jadi hitam solid)
    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>
        <line x1="${x}" y1="${y + 28}" x2="${x + w}" y2="${y + 28}" stroke="${INK}" stroke-width="1"/>
        <text x="${x + w / 2}" y="${y + 18}" text-anchor="middle" font-size="10" font-weight="700" fill="${INK}">${esc(step.name)}</text>
        <text x="${x + 8}" y="${y + 46}" font-size="9" fill="${MUTED}">CT ${fNum(step.ct, 1)} jam</text>
        <text x="${x + 8}" y="${y + 62}" font-size="9" fill="${MUTED}">Op ${step.op}</text>
        <text x="${x + 8}" y="${y + 78}" font-size="9" fill="${MUTED}">${esc(step.note)}</text>
      </g>`;
  }

  function inventoryTriangle(cx, baselineY, inv) {
    const top = baselineY - 36;
    return `
      <g>
        <polygon points="${cx},${top} ${cx - 16},${baselineY} ${cx + 16},${baselineY}" fill="${PAPER}" stroke="${INK}" stroke-width="1.5"/>
        <text x="${cx}" y="${top - 16}" text-anchor="middle" font-size="10" font-weight="700" fill="${INK}">${esc(String(inv.qty))}</text>
        <text x="${cx}" y="${top - 4}" text-anchor="middle" font-size="8" fill="${MUTED}">${esc(inv.wait)}</text>
        <text x="${cx}" y="${baselineY + 12}" text-anchor="middle" font-size="8" fill="${MUTED}">${esc(inv.label)}</text>
      </g>`;
  }

  function thickArrow(x1, y1, x2, y2) {
    return `
      <line x1="${x1}" y1="${y1}" x2="${x2 - 8}" y2="${y2}" stroke="${INK}" stroke-width="3.5"/>
      <polygon points="${x2},${y2} ${x2 - 10},${y2 - 5} ${x2 - 10},${y2 + 5}" fill="${INK}"/>`;
  }

  function infoFlow(xFrom, yFrom, xTo, yTo, label, style, labelY) {
    const stroke = style === "electronic" ? TEAL : STEEL;
    const y = labelY ?? yFrom;
    let path;
    if (style === "electronic") {
      path = `<path d="M ${xFrom} ${yFrom} L ${xTo} ${yFrom} L ${xTo} ${yTo}" fill="none" stroke="${stroke}" stroke-width="1.2"/>`;
    } else {
      const midX = (xFrom + xTo) / 2;
      path = `<path d="M ${xFrom} ${yFrom} L ${midX} ${yFrom - 6} L ${midX} ${yFrom + 6} L ${xTo} ${yFrom} L ${xTo} ${yTo}" fill="none" stroke="${stroke}" stroke-width="1.2"/>`;
    }
    return `
      ${path}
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

  function jaggedPath(x, y, w) {
    const n = Math.max(2, Math.floor(w / 10));
    const sw = w / n;
    let d = `M ${x} ${y}`;
    for (let i = 0; i < n; i++) {
      const mx = x + i * sw + sw / 2;
      const ex = x + (i + 1) * sw;
      const up = i % 2 === 0 ? y - 7 : y + 7;
      d += ` L ${mx} ${up} L ${ex} ${y}`;
    }
    return d;
  }

  function legendHtml() {
    return `
      <ul class="vsm-legend">
        <li><span class="lg-box"></span> Process box (CT, operator)</li>
        <li><span class="lg-tri"></span> Inventory / WIP</li>
        <li><span class="lg-mat"></span> Aliran material</li>
        <li><span class="lg-info"></span> Informasi manual (zigzag)</li>
        <li><span class="lg-info-e"></span> Informasi elektronik (lurus)</li>
        <li><span class="lg-ret"></span> Return resource</li>
        <li><span class="lg-tl"></span> Timeline NVA | VA</li>
      </ul>`;
  }

  function mountNarrative(container, caseId, scenario) {
    if (!container || !scenario) return;
    container.innerHTML = narrativeHtml(caseId, scenario);
  }

  function mount(container, caseId, scenario, result) {
    if (!container || !scenario) return;
    const tables = window.VSM_DATA.cases.precast.tables;
    const model =
      caseId === "precast"
        ? buildPrecastMap(scenario, result?.metrics, tables, result?.detail)
        : buildInsituMap(scenario, result?.metrics);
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
