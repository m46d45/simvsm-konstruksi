/**
 * Panduan belajar, interpretasi hasil, dan ekspor laporan (client-side).
 */
window.VSM_COACH = (() => {
  const GUIDE_KEY = "simvsm-guide-collapsed";

  const STEPS = [
    {
      id: "baca",
      label: "Baca narasi & resource",
      tip: "Pahami urutan kerja dan jumlah resource sebelum memandang angka.",
    },
    {
      id: "peta",
      label: "Lihat peta VSM",
      tip: "Process box, inventory, dan timeline VA/NVA memberi gambaran aliran.",
    },
    {
      id: "jalankan",
      label: "Jalankan Current State",
      tip: "Simulasi memberi throughput, WIP, lead time, dan utilisasi.",
    },
    {
      id: "baca-hasil",
      label: "Baca interpretasi & bottleneck",
      tip: "Fokus ke kendala utama dan waste, bukan hanya angka hijau/merah.",
    },
    {
      id: "future",
      label: "Uji Future State (3 fase)",
      tip: "Kapasitas → kebijakan → proses, lalu bandingkan ke Current State.",
    },
    {
      id: "ekspor",
      label: "Ekspor untuk laporan",
      tip: "Unduh CSV / teks / PNG grafik untuk tugas atau diskusi kelas.",
    },
  ];

  function formatNum(n, d) {
    return window.VSM_DATA.formatNum(n, d);
  }
  function formatRp(n) {
    return window.VSM_DATA.formatRp(n);
  }

  function isGuideCollapsed() {
    try {
      return localStorage.getItem(GUIDE_KEY) === "1";
    } catch {
      return false;
    }
  }

  function setGuideCollapsed(collapsed) {
    try {
      localStorage.setItem(GUIDE_KEY, collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  function progressFlags(ctx) {
    const { caseId, view, runs, hasExportReady } = ctx;
    const cs = caseId && runs?.[caseId]?.CS;
    return {
      baca: !!caseId,
      peta: !!caseId,
      jalankan: !!cs,
      "baca-hasil": !!cs,
      future:
        !!cs &&
        Object.keys(runs[caseId] || {}).some((k) => k !== "CS"),
      ekspor: !!hasExportReady || !!cs,
      onFuture: view === "future",
      onCurrent: view === "current",
    };
  }

  function guideHtml(ctx) {
    const flags = progressFlags(ctx);
    const collapsed = isGuideCollapsed();
    const doneCount = STEPS.filter((s) => flags[s.id]).length;
    const items = STEPS.map((s, i) => {
      const done = !!flags[s.id];
      const current =
        (!done &&
          STEPS.slice(0, i).every((p) => flags[p.id]) &&
          !collapsed) ||
        false;
      return `<li class="${done ? "done" : ""}${current ? " current" : ""}" data-guide-step="${s.id}">
        <span class="guide-check" aria-hidden="true">${done ? "✓" : i + 1}</span>
        <div>
          <strong>${s.label}</strong>
          <span class="guide-tip">${s.tip}</span>
        </div>
      </li>`;
    }).join("");

    return `
      <aside class="guide-panel${collapsed ? " collapsed" : ""}" id="guide-panel" aria-label="Panduan langkah belajar">
        <div class="guide-head">
          <div>
            <h3>Panduan langkah pertama</h3>
            <p class="muted">Urutan belajar singkat · ${doneCount}/${STEPS.length} selesai</p>
          </div>
          <div class="guide-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-guide-toggle>
              ${collapsed ? "Tampilkan" : "Sembunyikan"}
            </button>
          </div>
        </div>
        <ol class="guide-steps${collapsed ? " is-collapsed" : ""}">${items}</ol>
        <p class="guide-foot muted${collapsed ? " is-collapsed" : ""}">
          Mulai dari <strong>Beranda → pilih operasi</strong>, baca narasi, jalankan Current State,
          lalu lanjut ke Future State. In-situ current state memakai data lapangan; precast memakai literatur Halpin; future state memakai asumsi skenario.
        </p>
      </aside>`;
  }

  function topUtilResource(result) {
    const u = result.metrics?.utilisasi || {};
    if (result.caseId === "precast") {
      const pairs = [
        ["form", u.form],
        ["kru", u.kru],
        ["crane", u.crane],
      ];
      pairs.sort((a, b) => (b[1] || 0) - (a[1] || 0));
      return { name: pairs[0][0], value: pairs[0][1] || 0 };
    }
    const pairs = [
      ["bekisting", u.bekisting],
      ["crane", u.crane],
      ["kru besi", u.kruBesi],
      ["kru bekisting", u.kruBekisting],
    ];
    pairs.sort((a, b) => (b[1] || 0) - (a[1] || 0));
    return { name: pairs[0][0], value: pairs[0][1] || 0 };
  }

  function topWipStation(result) {
    const w = result.metrics?.wipStasiun || {};
    const entries = Object.entries(w).filter(([, v]) => typeof v === "number");
    if (!entries.length) return null;
    entries.sort((a, b) => b[1] - a[1]);
    return { name: entries[0][0], value: entries[0][1] };
  }

  function throughputOf(result) {
    if (result.caseId === "precast") {
      return {
        value: result.metrics.produktivitasPerJam,
        unit: "elemen/jam",
      };
    }
    return {
      value: result.metrics.produktivitas,
      unit: "kolom/hari",
    };
  }

  /**
   * 2–4 kalimat interpretasi + saran langkah berikutnya.
   */
  function buildInterpretation(result, opts = {}) {
    const baseline = opts.baseline || null;
    const m = result.metrics;
    const f = formatNum;
    const thr = throughputOf(result);
    const utilTop = topUtilResource(result);
    const wipTop = topWipStation(result);
    const vaPct = (m.vaRatio || 0) * 100;
    const paragraphs = [];

    paragraphs.push(
      `Bottleneck utama: <strong>${escapeHtml(result.bottleneck)}</strong>. ` +
        `Throughput ≈ <strong>${f(thr.value, 2)} ${thr.unit}</strong>, ` +
        `lead time rata-rata <strong>${f(m.leadTime, 1)} jam</strong>, ` +
        `WIP total ≈ <strong>${f(m.wipRata, 2)} ${m.satuanWip || "unit"}</strong>, ` +
        `rasio VA <strong>${f(vaPct, 1)}%</strong>.`
    );

    if (vaPct < 25) {
      paragraphs.push(
        `Lead time masih didominasi non-value-added (tunggu/idle). Perbaikan kebijakan atau pengurangan tunggu biasanya lebih berdampak daripada menambah resource secara membabi buta.`
      );
    } else if (utilTop.value >= 85) {
      paragraphs.push(
        `Resource paling jenuh: <strong>${escapeHtml(utilTop.name)}</strong> (~${f(
          utilTop.value,
          1
        )}%). Utilisasi tinggi menandai kapasitas ketat — kandidat Fase 1 (kapasitas) atau Fase 2 (kebijakan) di Future State.`
      );
    } else if (wipTop && wipTop.value >= 1) {
      paragraphs.push(
        `WIP tertinggi di stasiun <strong>${escapeHtml(wipTop.name)}</strong> (~${f(
          wipTop.value,
          2
        )} unit). Antrean di situ sering menunjukkan ketidakseimbangan takt antar proses.`
      );
    } else {
      paragraphs.push(
        `Utilisasi tertinggi ada di <strong>${escapeHtml(utilTop.name)}</strong> (~${f(
          utilTop.value,
          1
        )}%). Periksa apakah waste (tunggu, idle, overproduction) masih bisa dikurangi sebelum menambah aset.`
      );
    }

    if (baseline && baseline.scenarioId !== result.scenarioId) {
      const bThr = throughputOf(baseline);
      const dThr = thr.value - bThr.value;
      const dLead = m.leadTime - baseline.metrics.leadTime;
      const dWip = m.wipRata - baseline.metrics.wipRata;
      const thrTxt =
        dThr === 0
          ? "throughput relatif sama"
          : dThr > 0
            ? `throughput naik ${f(dThr, 2)} ${thr.unit}`
            : `throughput turun ${f(Math.abs(dThr), 2)} ${thr.unit}`;
      const leadTxt =
        dLead === 0
          ? "lead time relatif sama"
          : dLead < 0
            ? `lead time turun ${f(Math.abs(dLead), 1)} jam`
            : `lead time naik ${f(dLead, 1)} jam`;
      const wipTxt =
        dWip === 0
          ? "WIP relatif sama"
          : dWip < 0
            ? `WIP turun ${f(Math.abs(dWip), 2)}`
            : `WIP naik ${f(dWip, 2)}`;
      paragraphs.push(
        `Dibanding Current State: ${thrTxt}; ${leadTxt}; ${wipTxt}. Bottleneck sekarang: <strong>${escapeHtml(
          result.bottleneck
        )}</strong>${
          result.bottleneck !== baseline.bottleneck
            ? ` (sebelumnya ${escapeHtml(baseline.bottleneck)})`
            : ""
        }.`
      );
    }

    let next = "";
    if (!baseline || result.scenarioId === "CS") {
      next =
        "Langkah berikutnya: buka Future State → Fase 1 (kapasitas, maks. 2 resource), tetapkan pilihan terbaik, lalu kebijakan dan proses.";
    } else {
      next =
        "Lanjut siklus: jika aliran sudah lebih baik, coba kurangi resource di Fase 1; atau uji kebijakan/proses lain dan bandingkan di tabel bawah.";
    }

    if (Array.isArray(result.waste) && result.waste.length) {
      paragraphs.push(
        `Catatan waste/simulasi: ${result.waste
          .slice(0, 2)
          .map((w) => escapeHtml(w).replace(/\.+$/, ""))
          .join(" · ")}.`
      );
    }

    return {
      html: paragraphs.map((p) => `<p>${p}</p>`).join(""),
      next,
      plain: paragraphs
        .map((p) => p.replace(/<[^>]+>/g, ""))
        .concat([next])
        .join("\n\n"),
    };
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function orderedRuns(runs) {
    if (!runs) return [];
    const ordered = [];
    if (runs.CS) ordered.push(runs.CS);
    Object.keys(runs)
      .filter((k) => k !== "CS")
      .sort((a, b) => {
        const na = parseInt(String(a).replace(/\D/g, ""), 10) || 0;
        const nb = parseInt(String(b).replace(/\D/g, ""), 10) || 0;
        return na - nb || String(a).localeCompare(String(b));
      })
      .forEach((k) => ordered.push(runs[k]));
    return ordered;
  }

  function csvEscape(v) {
    const s = String(v ?? "");
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function buildCompareCsv(ordered) {
    if (!ordered.length) return "";
    const isPrecast = ordered[0].caseId === "precast";
    const headers = [
      "skenario_id",
      "skenario",
      "kasus",
      isPrecast ? "throughput_elemen_per_jam" : "throughput_kolom_per_hari",
      "lead_time_jam",
      "wip_rata",
      "utilisasi_utama_pct",
      "rasio_va_pct",
      "unit_price_rp",
      "biaya_operasi_rp",
      "investasi_rp",
      "bottleneck",
    ];
    const rows = ordered.map((r) => {
      const thr =
        r.caseId === "precast"
          ? r.metrics.produktivitasPerJam
          : r.metrics.produktivitas;
      return [
        r.scenarioId,
        r.scenarioNama,
        r.caseId,
        formatNum(thr, 4),
        formatNum(r.metrics.leadTime, 3),
        formatNum(r.metrics.wipRata, 3),
        formatNum(r.metrics.utilisasi.utama, 2),
        formatNum((r.metrics.vaRatio || 0) * 100, 2),
        Math.round(r.metrics.unitPrice || 0),
        Math.round(r.metrics.biayaOperasi || 0),
        Math.round(r.metrics.investasi || 0),
        r.bottleneck,
      ];
    });
    return [headers, ...rows]
      .map((row) => row.map(csvEscape).join(","))
      .join("\n");
  }

  function buildTextReport(caseId, runs) {
    const ordered = orderedRuns(runs);
    const caseMeta = window.VSM_DATA.cases[caseId];
    const lines = [];
    const now = new Date();
    const stamp = now.toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "medium",
      timeStyle: "short",
    });

    lines.push("SimVSM Konstruksi — Ringkasan laporan");
    lines.push(`Waktu (Asia/Jakarta): ${stamp}`);
    lines.push(`Kasus: ${caseMeta?.nama || caseId}`);
    lines.push(
      "Catatan: in-situ current state = data lapangan zona contoh + kalibrasi model (seed 42, warm-up 80 jam); future state = asumsi skenario. Precast = literatur Halpin Ch.14.3 (seed 7). WIP precast = TH × LT (elemen)."
    );
    lines.push(
      "Batas VSM: paling efektif pada operasi berulang, variasi terkendali, WIP teramati, dan takt jelas. Model in-situ memakai durasi tetap; satu-satunya unsur acak adalah gesekan crane."
    );
    lines.push("");

    if (!ordered.length) {
      lines.push("Belum ada hasil simulasi.");
      return lines.join("\n");
    }

    const cs = ordered.find((r) => r.scenarioId === "CS") || null;
    ordered.forEach((r, idx) => {
      lines.push(`--- ${idx + 1}. ${r.scenarioNama} (${r.scenarioId}) ---`);
      const interp = buildInterpretation(r, {
        baseline: r.scenarioId === "CS" ? null : cs,
      });
      lines.push(interp.plain);
      lines.push("");
    });

    lines.push("--- Tabel ringkas ---");
    lines.push(
      [
        "Skenario",
        "Throughput",
        "Lead(jam)",
        "WIP",
        "Util%",
        "UnitPrice",
        "Bottleneck",
      ].join("\t")
    );
    ordered.forEach((r) => {
      const thr = throughputOf(r);
      lines.push(
        [
          r.scenarioNama,
          `${formatNum(thr.value, 2)} ${thr.unit}`,
          formatNum(r.metrics.leadTime, 1),
          formatNum(r.metrics.wipRata, 2),
          formatNum(r.metrics.utilisasi.utama, 1),
          formatRp(r.metrics.unitPrice),
          r.bottleneck,
        ].join("\t")
      );
    });

    return lines.join("\n");
  }

  function downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function stampSlug() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(
      d.getHours()
    )}${pad(d.getMinutes())}`;
  }

  function exportCsv(caseId, runs) {
    const ordered = orderedRuns(runs);
    if (!ordered.length) return false;
    const csv = "\uFEFF" + buildCompareCsv(ordered);
    downloadText(
      `simvsm-${caseId}-banding-${stampSlug()}.csv`,
      csv,
      "text/csv;charset=utf-8"
    );
    return true;
  }

  function exportText(caseId, runs) {
    const text = buildTextReport(caseId, runs);
    downloadText(
      `simvsm-${caseId}-ringkasan-${stampSlug()}.txt`,
      text,
      "text/plain;charset=utf-8"
    );
    return true;
  }

  /** Unduh PNG dari canvas Chart.js yang sudah ter-render. */
  function exportChartPngs(canvasIds, filePrefix) {
    const saved = [];
    canvasIds.forEach((id, i) => {
      const canvas = document.getElementById(id);
      if (!canvas || !canvas.getContext) return;
      try {
        const url = canvasToWhitePng(canvas);
        if (!url || url === "data:,") return;
        const a = document.createElement("a");
        a.href = url;
        a.download = `${filePrefix}-${id || i}-${stampSlug()}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        saved.push(id);
      } catch {
        /* ignore tainted/empty */
      }
    });
    return saved;
  }

  function canvasToWhitePng(canvas) {
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const g = out.getContext("2d");
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, out.width, out.height);
    g.drawImage(canvas, 0, 0);
    return out.toDataURL("image/png");
  }

  function exportVsmPng(hostId, filename) {
    const host = document.getElementById(hostId);
    const svg = host && host.querySelector("svg");
    if (!svg) return false;
    const xml = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1200, img.width || 1200);
      canvas.height = Math.max(480, img.height || 480);
      const g = canvas.getContext("2d");
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    };
    img.src = url;
    return true;
  }

  return {
    STEPS,
    guideHtml,
    isGuideCollapsed,
    setGuideCollapsed,
    progressFlags,
    buildInterpretation,
    orderedRuns,
    exportCsv,
    exportText,
    exportChartPngs,
    exportVsmPng,
    buildTextReport,
    buildCompareCsv,
  };
})();
