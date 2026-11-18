/**
 * Peta VSM standar (simbol ala Rother & Shook) — SVG client-side.
 * Process box, inventory triangle, timeline VA/NVA, info flow, return loop.
 */
window.VSM_MAP = (() => {
  const fNum = (n, d = 1) =>
    window.VSM_DATA.formatNum(n, d);

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildInsituMap(scenario, metrics) {
    const CT = scenario.cycleTimeJam;
    const W = scenario.waitingJam;
    const R = scenario.resources;
    const steps = [
      {
        name: "Rakit sangkar",
        ct: CT.rakit,
        op: R.kruBesi,
        note: "Yard",
      },
      {
        name: "Setel + bekisting",
        ct: CT.setelBekisting,
        op: R.kruBekisting + R.crane,
        note: `${R.bekisting} set`,
      },
      {
        name: "Inspeksi",
        ct: CT.inspeksi,
        op: 1,
        note: scenario.corBerkelompok ? "terjadwal" : "ad-hoc",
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

    const inventories = [
      {
        label: "WIP sangkar",
        qty: scenario.pullFabrikasi
          ? scenario.wipSangkarMax || 4
          : "menumpuk",
        wait: scenario.pullFabrikasi ? "≤1 zona" : "push",
      },
      {
        label: "Siap inspeksi",
        qty: "1–2",
        wait: `${fNum(W.inspeksi, 1)} jam`,
      },
      {
        label: "Siap cor",
        qty: "1–3",
        wait: `${fNum(W.beton, 1)} jam`,
      },
      {
        label: "Curing",
        qty: R.bekisting,
        wait: "sebelum bongkar",
      },
    ];

    const processTime = steps.reduce((s, p) => s + p.ct, 0);
    const leadTime =
      metrics?.leadTime ??
      processTime + W.inspeksi + W.beton + W.crane * 0.5;
    const vaRatio = processTime / Math.max(leadTime, processTime);

    return {
      title: scenario.nama || "Current State",
      kind: "insitu",
      supplier: "Yard tulangan &\nready-mix",
      customer: "Zona atas\n(balok–pelat)",
      steps,
      inventories,
      infoFlows: [
        { from: 2, label: "Minta inspeksi", style: "manual" },
        { from: 3, label: "Pesan beton", style: "manual" },
      ],
      returnLoop: {
        from: 4,
        to: 1,
        label: `Return ${R.bekisting} set bekisting`,
      },
      processTime,
      leadTime,
      vaRatio,
      taktNote: "Takt zona ditentukan set bekisting / laju cor",
    };
  }

  function buildPrecastMap(scenario, metrics, tables) {
    const crews = scenario.crews;
    const forms = scenario.forms;
    const act = tables?.activityMin || {
      mixPour: 30,
      initialSet: 50,
      pullForms: 20,
      steamCure: 120,
      unloadTunnel: 15,
      cleanForm: 45,
    };
    const toH = (m) => m / 60;
    const steps = [
      { name: "Mix & pour", ct: toH(act.mixPour), op: crews, note: `${forms} form` },
      { name: "Initial set", ct: toH(act.initialSet), op: 0, note: "3 posisi" },
      { name: "Pull forms", ct: toH(act.pullForms), op: crews, note: "prioritas 2" },
      { name: "Steam cure", ct: toH(act.steamCure), op: 0, note: "tunnel" },
      { name: "Unload + clean", ct: toH(act.unloadTunnel + act.cleanForm), op: crews, note: "crane" },
    ];
    const delays = tables?.formDelays?.[crews]?.[forms] || [0, 0, 0];
    const waitCure = tables?.waitCurePct?.[crews]?.[forms] || 0;
    const inventories = [
      { label: "Avail form", qty: forms, wait: delays[2] ? `delay mix ${delays[2]}%` : "OK" },
      { label: "Wait pull", qty: "—", wait: delays[0] ? `${delays[0]}%` : "0%" },
      { label: "Wait cure", qty: "—", wait: `${waitCure}%` },
      { label: "Clean delay", qty: "—", wait: delays[1] ? `${delays[1]}%` : "0%" },
    ];
    const processTime = steps.reduce((s, p) => s + p.ct, 0);
    const leadTime = metrics?.leadTime ?? processTime + 280 / 60;
    const vaRatio = processTime / Math.max(leadTime, processTime);
    return {
      title: scenario.nama || "Current State",
      kind: "precast",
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
        label: `Return form (${forms} unit)`,
      },
      processTime,
      leadTime,
      vaRatio,
      taktNote: `Produktivitas acuan: ${fNum(metrics?.produktivitasPerJam ?? tables?.productivity?.[crews]?.[forms] ?? 0, 2)} elemen/jam`,
    };
  }

  function renderSvg(model) {
    const n = model.steps.length;
    const boxW = 112;
    const boxH = 88;
    const gap = 78;
    const startX = 130;
    const boxY = 118;
    const width = startX + n * boxW + (n - 1) * gap + 130;
    const height = 340;

    const boxX = (i) => startX + i * (boxW + gap);
    const boxCx = (i) => boxX(i) + boxW / 2;

    let svg = `<svg class="vsm-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Peta value stream ${esc(model.title)}">`;

    // Title
    svg += `<text x="16" y="22" class="vsm-title">${esc(model.title)} · ilustrasi</text>`;
    svg += `<text x="16" y="40" class="vsm-sub">${esc(model.taktNote)}</text>`;

    // Supplier
    svg += factoryIcon(28, 100, model.supplier);
    // Customer
    svg += factoryIcon(width - 100, 100, model.customer);

    // Material arrow supplier → first
    svg += thickArrow(88, boxY + boxH / 2, boxX(0) - 6, boxY + boxH / 2);

    // Process boxes + material arrows + inventory triangles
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

    // To customer
    svg += thickArrow(
      boxX(n - 1) + boxW + 4,
      boxY + boxH / 2,
      width - 108,
      boxY + boxH / 2
    );

    // Information flows (top zigzag / straight)
    model.infoFlows.forEach((flow, idx) => {
      const tx = boxCx(flow.from);
      const y = 58 + idx * 14;
      svg += infoFlow(width - 70, 52, tx, boxY - 2, flow.label, flow.style);
    });

    // Return loop (resources)
    if (model.returnLoop) {
      const x1 = boxCx(model.returnLoop.from);
      const x2 = boxCx(model.returnLoop.to);
      const y = boxY + boxH + 28;
      svg += `<path d="M ${x1} ${boxY + boxH + 2} L ${x1} ${y} L ${x2} ${y} L ${x2} ${boxY + boxH + 2}" class="vsm-return" fill="none"/>`;
      svg += `<polygon points="${x2 - 5},${boxY + boxH + 10} ${x2 + 5},${boxY + boxH + 10} ${x2},${boxY + boxH + 2}" class="vsm-return-head"/>`;
      svg += `<text x="${(x1 + x2) / 2}" y="${y + 14}" text-anchor="middle" class="vsm-return-label">${esc(model.returnLoop.label)}</text>`;
    }

    // Timeline VA / NVA
    const tlY = height - 48;
    const tlX0 = boxX(0);
    const tlX1 = boxX(n - 1) + boxW;
    const tlW = tlX1 - tlX0;
    const vaW = Math.max(24, tlW * model.vaRatio);
    const nvaW = tlW - vaW;
    svg += `<text x="${tlX0}" y="${tlY - 10}" class="vsm-tl-label">Lead time ${fNum(model.leadTime, 1)} jam</text>`;
    svg += `<text x="${tlX1}" y="${tlY - 10}" text-anchor="end" class="vsm-tl-label">VA ${fNum(model.processTime, 1)} jam · rasio ${fNum(model.vaRatio * 100, 1)}%</text>`;
    // NVA jagged wide
    svg += `<path d="${jaggedPath(tlX0, tlY, nvaW)}" class="vsm-nva" fill="none"/>`;
    svg += `<line x1="${tlX0 + nvaW}" y1="${tlY}" x2="${tlX0 + nvaW + vaW}" y2="${tlY}" class="vsm-va"/>`;
    svg += `<text x="${tlX0 + nvaW / 2}" y="${tlY + 18}" text-anchor="middle" class="vsm-tl-caption">NVA / tunggu</text>`;
    svg += `<text x="${tlX0 + nvaW + vaW / 2}" y="${tlY + 18}" text-anchor="middle" class="vsm-tl-caption">VA</text>`;

    svg += `</svg>`;
    return svg;
  }

  function processBox(x, y, w, h, step) {
    return `
      <g class="vsm-process">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>
        <line x1="${x}" y1="${y + 28}" x2="${x + w}" y2="${y + 28}"/>
        <text x="${x + w / 2}" y="${y + 18}" text-anchor="middle" class="vsm-proc-name">${esc(step.name)}</text>
        <text x="${x + 8}" y="${y + 46}" class="vsm-proc-data">CT ${fNum(step.ct, 1)} jam</text>
        <text x="${x + 8}" y="${y + 62}" class="vsm-proc-data">Op ${step.op}</text>
        <text x="${x + 8}" y="${y + 78}" class="vsm-proc-data">${esc(step.note)}</text>
      </g>`;
  }

  function inventoryTriangle(cx, baselineY, inv) {
    const top = baselineY - 36;
    return `
      <g class="vsm-inv">
        <polygon points="${cx},${top} ${cx - 16},${baselineY} ${cx + 16},${baselineY}"/>
        <text x="${cx}" y="${top - 16}" text-anchor="middle" class="vsm-inv-qty">${esc(String(inv.qty))}</text>
        <text x="${cx}" y="${top - 4}" text-anchor="middle" class="vsm-inv-wait">${esc(inv.wait)}</text>
        <text x="${cx}" y="${baselineY + 12}" text-anchor="middle" class="vsm-inv-label">${esc(inv.label)}</text>
      </g>`;
  }

  function thickArrow(x1, y1, x2, y2) {
    return `
      <line x1="${x1}" y1="${y1}" x2="${x2 - 8}" y2="${y2}" class="vsm-material"/>
      <polygon points="${x2},${y2} ${x2 - 10},${y2 - 5} ${x2 - 10},${y2 + 5}" class="vsm-material-head"/>`;
  }

  function infoFlow(xFrom, yFrom, xTo, yTo, label, style) {
    const cls = style === "electronic" ? "vsm-info-e" : "vsm-info-m";
    // simple path from customer/control area down to process
    return `
      <path d="M ${xFrom} ${yFrom} L ${xTo} ${yFrom} L ${xTo} ${yTo}" class="${cls}" fill="none"/>
      <text x="${(xFrom + xTo) / 2}" y="${yFrom - 4}" text-anchor="middle" class="vsm-info-label">${esc(label)}</text>`;
  }

  function factoryIcon(x, y, label) {
    const lines = String(label).split("\n");
    let t = `
      <g class="vsm-factory" transform="translate(${x},${y})">
        <rect x="0" y="20" width="70" height="40" rx="2"/>
        <polygon points="0,20 20,4 40,20"/>
        <rect x="48" y="8" width="14" height="12"/>
        <rect x="10" y="32" width="12" height="16"/>
        <rect x="28" y="32" width="12" height="16"/>`;
    lines.forEach((ln, i) => {
      t += `<text x="35" y="${72 + i * 12}" text-anchor="middle" class="vsm-factory-label">${esc(ln)}</text>`;
    });
    t += `</g>`;
    return t;
  }

  function jaggedPath(x, y, w) {
    const seg = 10;
    const n = Math.max(2, Math.floor(w / seg));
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
        <li><span class="lg-info"></span> Aliran informasi</li>
        <li><span class="lg-ret"></span> Return resource</li>
        <li><span class="lg-tl"></span> Timeline NVA | VA</li>
      </ul>`;
  }

  function mount(container, caseId, scenario, result) {
    if (!container || !scenario) return;
    const tables = window.VSM_DATA.cases.precast.tables;
    const model =
      caseId === "precast"
        ? buildPrecastMap(scenario, result?.metrics, tables)
        : buildInsituMap(scenario, result?.metrics);
    container.innerHTML = `
      <div class="vsm-map-wrap">
        ${renderSvg(model)}
        ${legendHtml()}
      </div>`;
  }

  return { mount, buildInsituMap, buildPrecastMap, renderSvg };
})();
