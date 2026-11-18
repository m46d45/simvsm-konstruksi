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

  function renderRunCharts(prefix, result) {
    const s = result.series;
    const times = downsample(s.time);
    const pick = (arr) => {
      const idx = times.map((t) => s.time.indexOf(t));
      return idx.map((i) => arr[i]);
    };

    // Throughput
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
              {
                label: "Throughput kumulatif",
                data: pick(s.throughput),
                borderColor: palette.teal,
                backgroundColor: "rgba(15,107,92,0.12)",
                fill: true,
                tension: 0.25,
                pointRadius: 0,
                borderWidth: 2,
              },
            ],
          },
          options: baseOptions("Unit selesai"),
        })
      );
    }

    // WIP
    destroy(`${prefix}-wip`);
    const ctxW = document.getElementById(`${prefix}-chart-wip`);
    if (ctxW) {
      registry.set(
        `${prefix}-wip`,
        new Chart(ctxW, {
          type: "line",
          data: {
            labels: times,
            datasets: [
              {
                label: "WIP",
                data: pick(s.wip),
                borderColor: palette.amber,
                backgroundColor: "rgba(196,122,18,0.12)",
                fill: true,
                tension: 0.3,
                pointRadius: 0,
                borderWidth: 2,
              },
            ],
          },
          options: baseOptions("WIP (unit)"),
        })
      );
    }

    // Utilisasi
    destroy(`${prefix}-util`);
    const ctxU = document.getElementById(`${prefix}-chart-util`);
    if (ctxU) {
      const isPrecast = result.caseId === "precast";
      registry.set(
        `${prefix}-util`,
        new Chart(ctxU, {
          type: "line",
          data: {
            labels: times,
            datasets: [
              {
                label: isPrecast ? "Utilisasi form (%)" : "Utilisasi bekisting (%)",
                data: pick(s.utilBekisting),
                borderColor: palette.steel,
                tension: 0.25,
                pointRadius: 0,
                borderWidth: 2,
              },
              {
                label: "Utilisasi crane (%)",
                data: pick(s.utilCrane),
                borderColor: palette.clay,
                tension: 0.25,
                pointRadius: 0,
                borderWidth: 2,
                borderDash: [4, 3],
              },
            ],
          },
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

  return {
    renderRunCharts,
    renderComparisonChart,
    destroyAll,
    destroy,
    palette,
  };
})();
