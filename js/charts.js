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

  function renderComparisonChart(results) {
    destroy("compare");
    const canvas = document.getElementById("chart-compare");
    if (!canvas || !results.length) return;

    const labels = results.map((r) => r.scenarioNama);
    const prod = results.map((r) =>
      r.caseId === "precast"
        ? r.metrics.produktivitasPerJam
        : r.metrics.produktivitas
    );
    const lead = results.map((r) => r.metrics.leadTime);
    const util = results.map((r) => r.metrics.utilisasi.utama);
    const unitPrice = results.map((r) => r.metrics.unitPrice / 1_000_000);

    const isPrecast = results[0]?.caseId === "precast";

    registry.set(
      "compare",
      new Chart(canvas, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: isPrecast ? "Produktivitas (elemen/jam)" : "Produktivitas (kolom/hari)",
              data: prod,
              backgroundColor: palette.teal,
            },
            {
              label: "Lead time (jam)",
              data: lead,
              backgroundColor: palette.amber,
            },
            {
              label: "Utilisasi utama (%)",
              data: util,
              backgroundColor: palette.steel,
            },
            {
              label: "Unit price (juta Rp)",
              data: unitPrice,
              backgroundColor: palette.clay,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "bottom",
              labels: { font: { family: "'Source Sans 3', sans-serif" } },
            },
          },
          scales: {
            x: {
              ticks: {
                font: { family: "'Source Sans 3', sans-serif", size: 11 },
                maxRotation: 25,
              },
              grid: { display: false },
            },
            y: {
              beginAtZero: true,
              grid: { color: "rgba(60,80,70,0.08)" },
            },
          },
        },
      })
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
