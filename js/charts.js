/**
 * Chart.js wrappers — line & grouped bar untuk simulasi VSM.
 */
window.VSM_CHARTS = (() => {
  const palette = {
    teal: "#0f6b5c",
    amber: "#c47a12",
    steel: "#3d5a73",
    clay: "#8b4513",
    slate: "#5c6b73",
    soft: "#d9e4e0",
  };

  const registry = new Map();

  function hasChartJs() {
    return typeof window !== "undefined" && typeof window.Chart === "function";
  }

  function showChartFallback(canvasId) {
    if (typeof document === "undefined") return;
    const canvas = document.getElementById(canvasId);
    if (!canvas || !canvas.parentElement) return;
    canvas.classList.add("hidden");
    let fb = canvas.parentElement.querySelector(".chart-fallback");
    if (!fb) {
      fb = document.createElement("div");
      fb.className = "chart-fallback";
      fb.textContent =
        "Grafik tidak tersedia (Chart.js CDN tidak termuat). Angka simulasi, peta VSM, dan ekspor CSV/TXT tetap berfungsi normal.";
      canvas.parentElement.appendChild(fb);
    }
  }

  function clearChartFallback(canvasId) {
    if (typeof document === "undefined") return;
    const canvas = document.getElementById(canvasId);
    if (!canvas || !canvas.parentElement) return;
    canvas.classList.remove("hidden");
    const fb = canvas.parentElement.querySelector(".chart-fallback");
    if (fb) fb.remove();
  }

  function destroy(key) {
    const ch = registry.get(key);
    if (ch) {
      ch.destroy();
      registry.delete(key);
    }
  }

  function destroyAll() {
    for (const key of [...registry.keys()]) destroy(key);
  }

  function baseOptions(yTitle) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          labels: {
            font: { family: "'Source Sans 3', sans-serif", size: 12 },
            color: "#2a3330",
          },
        },
        tooltip: {
          callbacks: {
            label(ctx) {
              const v = ctx.parsed.y;
              return `${ctx.dataset.label}: ${Number(v).toLocaleString("id-ID", {
                maximumFractionDigits: 2,
              })}`;
            },
          },
        },
      },
      scales: {
        x: {
          title: {
            display: true,
            text: "Waktu simulasi (jam)",
            font: { family: "'Source Sans 3', sans-serif" },
          },
          ticks: { maxTicksLimit: 10, color: "#5c6b73" },
          grid: { color: "rgba(60,80,70,0.08)" },
        },
        y: {
          title: {
            display: true,
            text: yTitle,
            font: { family: "'Source Sans 3', sans-serif" },
          },
          ticks: { color: "#5c6b73" },
          grid: { color: "rgba(60,80,70,0.08)" },
          beginAtZero: true,
        },
      },
    };
  }

  function downsample(arr, maxPoints = 80) {
    if (arr.length <= maxPoints) return arr;
    const step = Math.ceil(arr.length / maxPoints);
    const out = [];
    for (let i = 0; i < arr.length; i += step) out.push(arr[i]);
    if (out[out.length - 1] !== arr[arr.length - 1]) out.push(arr[arr.length - 1]);
    return out;
  }

  function lineDs(label, data, color, opts = {}) {
    return {
      label,
      data,
      borderColor: color,
      backgroundColor: opts.fill || "transparent",
      fill: Boolean(opts.fill),
      tension: 0.25,
      pointRadius: 0,
      borderWidth: opts.width || 2,
      borderDash: opts.dash || [],
    };
  }

  function renderRunCharts(prefix, result) {
    const ids = [
      `${prefix}-chart-throughput`,
      `${prefix}-chart-wip`,
      `${prefix}-chart-util`,
    ];
    if (!hasChartJs()) {
      ids.forEach(showChartFallback);
      return;
    }
    ids.forEach(clearChartFallback);

    const s = result.series;
    const rawTimes = s.time || [];
    const horizon = rawTimes.length ? rawTimes[rawTimes.length - 1] : 0;
    const step = horizon > 0 ? Math.max(1, Math.round(horizon / 16)) : 1;
    const times = [];
    for (let t = 0; t <= horizon + 1e-9; t += step) times.push(Number(t.toFixed(0)));
    if (times[times.length - 1] !== Number(horizon.toFixed(0))) {
      times.push(Number(horizon.toFixed(0)));
    }
    const pick = (arr) => {
      if (!arr || !arr.length) return times.map(() => 0);
      return times.map((t) => {
        let best = 0;
        let bestD = Infinity;
        rawTimes.forEach((rt, i) => {
          const d = Math.abs(rt - t);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        });
        return arr[best];
      });
    };
    const isPrecast = result.caseId === "precast";

    // —— Sistem: throughput ——
    destroy(`${prefix}-throughput`);
    const ctxT = document.getElementById(`${prefix}-chart-throughput`);
    if (ctxT) {
      registry.set(
        `${prefix}-throughput`,
        new Chart(ctxT, {
          type: "line",
          data: {
            labels: times,
            datasets: [
              lineDs("Throughput kumulatif (sistem)", pick(s.throughput), palette.teal, {
                fill: "rgba(15,107,92,0.12)",
              }),
            ],
          },
          options: baseOptions("Unit selesai"),
        })
      );
    }

    // —— Sistem + stasiun: WIP ——
    destroy(`${prefix}-wip`);
    const ctxW = document.getElementById(`${prefix}-chart-wip`);
    if (ctxW) {
      const wipSets = [
        lineDs("WIP total (sistem)", pick(s.wip), palette.amber, {
          fill: "rgba(196,122,18,0.10)",
          width: 2.5,
        }),
      ];
      if (isPrecast) {
        wipSets.push(
          lineDs("Pour / set", pick(s.wipPour), "#3d5a73"),
          lineDs("Pull form", pick(s.wipPull), "#0f6b5c", { dash: [4, 3] }),
          lineDs("Curing", pick(s.wipCure), "#8b4513", { dash: [2, 2] }),
          lineDs("Clean / return", pick(s.wipClean), "#5c6b73", { dash: [6, 3] })
        );
      } else {
        wipSets.push(
          lineDs("Rakit", pick(s.wipRakit), "#3d5a73"),
          lineDs("Setel", pick(s.wipSetel), "#5c6b73", { dash: [3, 2] }),
          lineDs("Bekisting", pick(s.wipBekisting), "#0f6b5c"),
          lineDs("Inspeksi", pick(s.wipInspeksi), "#c47a12", { dash: [4, 3] }),
          lineDs("Cor", pick(s.wipCor), "#8b4513", { dash: [2, 2] }),
          lineDs("Bongkar", pick(s.wipBongkar), "#6b4f3a", { dash: [6, 3] })
        );
      }
      registry.set(
        `${prefix}-wip`,
        new Chart(ctxW, {
          type: "line",
          data: { labels: times, datasets: wipSets },
          options: baseOptions("WIP (unit)"),
        })
      );
    }

    // —— Resource: utilisasi semua ——
    destroy(`${prefix}-util`);
    const ctxU = document.getElementById(`${prefix}-chart-util`);
    if (ctxU) {
      const utilSets = isPrecast
        ? [
            lineDs("Form", pick(s.utilBekisting), palette.steel),
            lineDs("Kru", pick(s.utilKru), palette.teal),
            lineDs("Crane", pick(s.utilCrane), palette.clay, { dash: [4, 3] }),
          ]
        : [
            lineDs("Bekisting", pick(s.utilBekisting), palette.steel),
            lineDs("Crane", pick(s.utilCrane), palette.clay, { dash: [4, 3] }),
            lineDs("Kru besi", pick(s.utilKruBesi), palette.teal),
            lineDs("Kru bekisting", pick(s.utilKruBekisting), palette.amber, {
              dash: [2, 2],
            }),
          ];
      registry.set(
        `${prefix}-util`,
        new Chart(ctxU, {
          type: "line",
          data: { labels: times, datasets: utilSets },
          options: {
            ...baseOptions("Utilisasi (%)"),
            scales: {
              ...baseOptions("Utilisasi (%)").scales,
              y: {
                ...baseOptions("Utilisasi (%)").scales.y,
                max: 100,
              },
            },
          },
        })
      );
    }
  }

  // Current = satu warna; Future = warna lain; min = arsir; maks = outline tegas
  const COLOR_CS = "#3d5a73"; // steel — current state
  const COLOR_FS = "#0f6b5c"; // teal — future state
  const OUTLINE_MAX = "#c47a12"; // amber outline — nilai maksimum
  const OUTLINE_MIN = "#5c2e0a"; // gelap untuk kontras arsir min

  const patternCache = new Map();

  function hatchPattern(baseColor, stripeColor) {
    const key = `${baseColor}|${stripeColor}`;
    if (patternCache.has(key)) return patternCache.get(key);
    const c = document.createElement("canvas");
    c.width = 8;
    c.height = 8;
    const g = c.getContext("2d");
    g.fillStyle = baseColor;
    g.fillRect(0, 0, 8, 8);
    g.strokeStyle = stripeColor;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, 8);
    g.lineTo(8, 0);
    g.moveTo(-2, 2);
    g.lineTo(2, -2);
    g.moveTo(6, 10);
    g.lineTo(10, 6);
    g.stroke();
    const pat = g.createPattern(c, "repeat");
    patternCache.set(key, pat);
    return pat;
  }

  function formatBarLabel(v, kind) {
    if (v == null || Number.isNaN(v)) return "—";
    if (kind === "price") {
      if (Math.abs(v) >= 1_000_000) {
        return (
          (v / 1_000_000).toLocaleString("id-ID", {
            maximumFractionDigits: 2,
          }) + " jt"
        );
      }
      return Math.round(v).toLocaleString("id-ID");
    }
    if (kind === "util") {
      return Number(v).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "%";
    }
    return Number(v).toLocaleString("id-ID", {
      minimumFractionDigits: kind === "prod" ? 2 : 1,
      maximumFractionDigits: kind === "prod" ? 2 : 1,
    });
  }

  /**
   * Fill & border per bar:
   * - CS solid steel, FS solid teal
   * - nilai min → arsir diagonal
   * - nilai maks → outline amber tebal
   */
  function styleBars(data, isCurrentFlags) {
    const min = Math.min(...data);
    const max = Math.max(...data);
    const tie = min === max || data.length < 2;
    const bg = [];
    const border = [];
    const width = [];

    data.forEach((v, i) => {
      const base = isCurrentFlags[i] ? COLOR_CS : COLOR_FS;
      const isMin = !tie && v === min;
      const isMax = !tie && v === max;

      if (isMin) {
        bg.push(hatchPattern(base, "rgba(255,255,255,0.85)"));
        border.push(OUTLINE_MIN);
        width.push(2);
      } else if (isMax) {
        bg.push(base);
        border.push(OUTLINE_MAX);
        width.push(3);
      } else {
        bg.push(base);
        border.push(base);
        width.push(0);
      }
    });

    return { bg, border, width, min, max, tie };
  }

  /** Plugin: angka di atas bar + tag min/maks */
  const valueLabelPlugin = {
    id: "vsmValueLabels",
    afterDatasetsDraw(chart) {
      const meta = chart.getDatasetMeta(0);
      if (!meta || meta.hidden) return;
      const { ctx } = chart;
      const kind = chart.options.plugins?.vsmValueLabels?.kind || "num";
      const data = chart.data.datasets[0].data;
      const min = Math.min(...data);
      const max = Math.max(...data);
      const tie = min === max || data.length < 2;

      meta.data.forEach((bar, i) => {
        const v = data[i];
        if (v == null) return;
        const text = formatBarLabel(v, kind);
        let tag = "";
        let tagColor = "#1c2421";
        if (!tie) {
          if (v === max) {
            tag = "maks";
            tagColor = OUTLINE_MAX;
          } else if (v === min) {
            tag = "min";
            tagColor = OUTLINE_MIN;
          }
        }
        const x = bar.x;
        const y = bar.y - 6;
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.font = "600 11px 'Source Sans 3', sans-serif";
        ctx.fillStyle = "#1c2421";
        ctx.fillText(text, x, y);
        if (tag) {
          ctx.font = "700 9px 'Source Sans 3', sans-serif";
          ctx.fillStyle = tagColor;
          ctx.fillText(tag, x, y - 12);
        }
        ctx.restore();
      });
    },
  };

  function compareBarOptions(yTitle, yMax, kind) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 28 } },
      plugins: {
        legend: { display: false },
        vsmValueLabels: { kind },
        tooltip: {
          callbacks: {
            label(ctx) {
              const v = ctx.parsed.y;
              const flags = ctx.chart.options.plugins?.vsmValueLabels?.flags || [];
              const role = flags[ctx.dataIndex] ? "Current State" : "Future State";
              return `${role}: ${formatBarLabel(v, kind)}`;
            },
          },
        },
      },
      scales: {
        x: {
          ticks: {
            font: { family: "'Source Sans 3', sans-serif", size: 10 },
            maxRotation: 30,
            minRotation: 0,
            color: "#5c6b73",
          },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          max: yMax,
          title: {
            display: true,
            text: yTitle,
            font: { family: "'Source Sans 3', sans-serif", size: 11 },
          },
          ticks: {
            color: "#5c6b73",
            callback(value) {
              if (kind === "price") {
                if (value >= 1_000_000) {
                  return (
                    (value / 1_000_000).toLocaleString("id-ID", {
                      maximumFractionDigits: 1,
                    }) + " jt"
                  );
                }
                return Number(value).toLocaleString("id-ID");
              }
              return Number(value).toLocaleString("id-ID", {
                maximumFractionDigits: 1,
              });
            },
          },
          grid: { color: "rgba(60,80,70,0.08)" },
        },
      },
    };
  }

  function makeCompareBar(key, canvasId, labels, data, yTitle, yMax, kind, isCurrentFlags) {
    destroy(key);
    if (!hasChartJs()) {
      showChartFallback(canvasId);
      return;
    }
    clearChartFallback(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const { bg, border, width } = styleBars(data, isCurrentFlags);
    const opts = compareBarOptions(yTitle, yMax, kind);
    opts.plugins.vsmValueLabels.flags = isCurrentFlags;

    registry.set(
      key,
      new Chart(canvas, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: yTitle,
              data,
              backgroundColor: bg,
              borderColor: border,
              borderWidth: width,
              borderRadius: 4,
              maxBarThickness: 48,
            },
          ],
        },
        options: opts,
        plugins: [valueLabelPlugin],
      })
    );
  }

  /** Empat grafik: CS vs Future (warna), min arsir, maks outline */
  function renderComparisonChart(results) {
    ["compare-prod", "compare-lead", "compare-util", "compare-price"].forEach(
      destroy
    );
    patternCache.clear();
    if (!results.length) return;

    const labels = results.map((r) => r.scenarioNama);
    const isCurrentFlags = results.map(
      (r) => r.scenarioId === "CS" || r.scenarioId === "current"
    );
    const isPrecast = results[0]?.caseId === "precast";
    const prod = results.map((r) =>
      isPrecast ? r.metrics.produktivitasPerJam : r.metrics.produktivitas
    );
    const lead = results.map((r) => r.metrics.leadTime);
    const util = results.map((r) => r.metrics.utilisasi.utama);
    const unitPrice = results.map((r) => r.metrics.unitPrice);

    const prodTitle = document.getElementById("compare-prod-title");
    if (prodTitle) {
      prodTitle.textContent = isPrecast
        ? "Produktivitas (elemen/jam)"
        : "Produktivitas (kolom/hari)";
    }

    const padMax = (arr, floor, extra = 1.28) => {
      const m = Math.max(...arr, 0);
      return m <= 0 ? floor : m * extra;
    };

    makeCompareBar(
      "compare-prod",
      "chart-compare-prod",
      labels,
      prod,
      isPrecast ? "elemen/jam" : "kolom/hari",
      padMax(prod, 1),
      "prod",
      isCurrentFlags
    );
    makeCompareBar(
      "compare-lead",
      "chart-compare-lead",
      labels,
      lead,
      "jam",
      padMax(lead, 1),
      "lead",
      isCurrentFlags
    );
    makeCompareBar(
      "compare-util",
      "chart-compare-util",
      labels,
      util,
      "%",
      112,
      "util",
      isCurrentFlags
    );
    makeCompareBar(
      "compare-price",
      "chart-compare-price",
      labels,
      unitPrice,
      "Rp / unit",
      padMax(unitPrice, 1),
      "price",
      isCurrentFlags
    );
  }

  /**
   * Grafik sensitivitas kapasitas: sumbu X = jumlah resource,
   * bar = throughput, garis = lead time; nilai terpilih ditandai.
   */
  function renderSensitivityChart(canvasId, payload) {
    const key = `sens-${canvasId}`;
    destroy(key);
    if (!hasChartJs()) {
      showChartFallback(canvasId);
      return;
    }
    clearChartFallback(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas || !payload?.labels?.length) return;

    const {
      labels,
      prod,
      lead,
      selectedIndex = -1,
      prodTitle = "Throughput",
      leadTitle = "Lead time (jam)",
    } = payload;

    const barColors = labels.map((_, i) =>
      i === selectedIndex ? palette.teal : "rgba(61,90,115,0.45)"
    );
    const borderColors = labels.map((_, i) =>
      i === selectedIndex ? "#c47a12" : palette.steel
    );
    const borderWidths = labels.map((_, i) => (i === selectedIndex ? 3 : 0));

    registry.set(
      key,
      new Chart(canvas, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              type: "bar",
              label: prodTitle,
              data: prod,
              backgroundColor: barColors,
              borderColor: borderColors,
              borderWidth: borderWidths,
              borderRadius: 4,
              yAxisID: "y",
              order: 2,
              maxBarThickness: 42,
            },
            {
              type: "line",
              label: leadTitle,
              data: lead,
              borderColor: palette.amber,
              backgroundColor: "transparent",
              borderWidth: 2,
              pointRadius: labels.map((_, i) => (i === selectedIndex ? 5 : 3)),
              pointBackgroundColor: labels.map((_, i) =>
                i === selectedIndex ? palette.amber : "#fff"
              ),
              pointBorderColor: palette.amber,
              tension: 0.25,
              yAxisID: "y1",
              order: 1,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: {
              labels: {
                font: { family: "'Source Sans 3', sans-serif", size: 12 },
              },
            },
            tooltip: {
              callbacks: {
                afterBody(items) {
                  const i = items[0]?.dataIndex;
                  if (i === selectedIndex) return ["← nilai yang dipilih"];
                  return [];
                },
              },
            },
          },
          scales: {
            x: {
              title: {
                display: true,
                text: payload.xTitle || "Jumlah resource",
                font: { family: "'Source Sans 3', sans-serif" },
              },
              ticks: { color: "#5c6b73" },
              grid: { display: false },
            },
            y: {
              beginAtZero: true,
              position: "left",
              title: {
                display: true,
                text: prodTitle,
                font: { family: "'Source Sans 3', sans-serif" },
              },
              ticks: { color: "#5c6b73" },
              grid: { color: "rgba(60,80,70,0.08)" },
            },
            y1: {
              beginAtZero: true,
              position: "right",
              title: {
                display: true,
                text: leadTitle,
                font: { family: "'Source Sans 3', sans-serif" },
              },
              ticks: { color: "#5c6b73" },
              grid: { drawOnChartArea: false },
            },
          },
        },
      })
    );
  }

  return {
    renderRunCharts,
    renderComparisonChart,
    renderSensitivityChart,
    destroyAll,
    destroy,
    palette,
  };
})();
