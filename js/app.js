/**
 * Navigasi & UI — SimVSM Konstruksi (Bahasa Indonesia)
 */
(() => {
  const state = {
    caseId: null,
    view: "home", // home | current | future
    runs: {
      insitu: {},
      precast: {},
    },
    selectedScenario: null,
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function caseData() {
    return window.VSM_DATA.cases[state.caseId];
  }

  /** Sync highlight: Beranda vs operasi (In-Situ/Precast) + tab Current/Future */
  function syncNavChrome() {
    $$(".nav-tabs [data-nav]").forEach((btn) => {
      btn.classList.toggle("active", state.view === "home" && btn.dataset.nav === "home");
    });
    $$(".nav-tabs [data-nav-case]").forEach((btn) => {
      const onOp =
        state.view !== "home" && btn.dataset.navCase === state.caseId;
      btn.classList.toggle("active", onOp);
    });
    $$("[data-phase]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.phase === state.view);
    });
  }

  function setView(view) {
    state.view = view;
    $$(".view").forEach((el) =>
      el.classList.toggle("active", el.id === `view-${view}`)
    );
    syncNavChrome();
    if (view !== "home" && state.caseId) {
      if (view === "current") renderCurrentSetup();
      if (view === "future") {
        renderScenarioList();
        renderCompare();
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openCase(caseId, phase = "current") {
    state.caseId = caseId;
    state.selectedScenario = caseData().scenarios[0]?.id || null;
    setView(phase === "future" ? "future" : "current");
  }

  function renderCurrentSetup() {
    const c = caseData();
    if (!c) return;
    $("#current-title").textContent = `Current State — ${c.nama}`;
    $("#current-desc").textContent = c.deskripsi;
    $("#current-case-badge").textContent =
      caseIdLabel() + " · Current State";

    const note = $("#current-process-note");
    if (note) {
      note.textContent =
        "Baca narasi dan tabel resource di bawah, lalu lihat peta VSM. Semua angka bersifat ilustrasi.";
    }

    const hasRun = !!state.runs[state.caseId].CS;
    $("#current-status").textContent = hasRun ? "Sudah dijalankan" : "Belum dijalankan";
    $("#current-status").className = `status-pill ${hasRun ? "done" : "pending"}`;
    const toFuture = $("#btn-to-future");
    if (toFuture) toFuture.disabled = !hasRun;

    window.VSM_MAP.mountNarrative(
      $("#current-operasi-narasi"),
      state.caseId,
      c.current
    );
    window.VSM_MAP.mount(
      $("#current-vsm-map"),
      state.caseId,
      c.current,
      hasRun ? state.runs[state.caseId].CS : null
    );

    if (hasRun) {
      showRunResults("current", state.runs[state.caseId].CS);
    } else {
      $("#current-results").classList.add("hidden");
    }
  }

  function caseIdLabel() {
    return state.caseId === "insitu" ? "In-Situ" : "Precast";
  }

  function cardsHtml(items) {
    return items
      .map(
        (it) => `
      <div class="metric${it.tone ? ` tone-${it.tone}` : ""}">
        <span class="label">${it.label}</span>
        <div class="value">${it.value}</div>
        <span class="unit">${it.unit}</span>
      </div>`
      )
      .join("");
  }

  /** Indikator level sistem (aliran) */
  function metricCardsSystem(result) {
    const m = result.metrics;
    const f = window.VSM_DATA.formatNum;
    const rp = window.VSM_DATA.formatRp;
    const isPrecast = result.caseId === "precast";

    const items = [
      {
        label: isPrecast ? "Throughput" : "Throughput (simulasi)",
        value: isPrecast ? f(m.produktivitasPerJam, 2) : f(m.produktivitas, 2),
        unit: isPrecast ? "elemen/jam" : "kolom/hari",
      },
      {
        label: "Lead time rata-rata",
        value: f(m.leadTime, 1),
        unit: "jam",
      },
      {
        label: "WIP total rata-rata",
        value: f(m.wipRata, 2),
        unit: "unit",
      },
      {
        label: "Utilisasi bottleneck",
        value: f(m.utilisasi.utama, 1),
        unit: "% · resource paling jenuh",
        tone: "warn",
      },
      {
        label: "Rasio VA",
        value: f(m.vaRatio * 100, 1),
        unit: "%",
      },
      {
        label: "Unit price estimasi",
        value: rp(m.unitPrice),
        unit: "/unit",
      },
      {
        label: "Biaya operasi (horizon)",
        value: rp(m.biayaOperasi),
        unit: "",
      },
      {
        label: "Investasi",
        value: rp(m.investasi),
        unit: "",
      },
    ];

    if (!isPrecast) {
      const outLap =
        result.detail?.outputAktual ??
        window.VSM_DATA.cases.insitu.outputAktualLapangan;
      if (outLap != null) {
        items.push({
          label: "Output aktual lapangan",
          value: f(outLap, 1),
          unit: "kolom/hari",
        });
      }
      items.push({
        label: "Unit selesai",
        value: String(m.completed),
        unit: `dalam ${f(m.hariSim, 1)} hari sim`,
      });
    }

    return cardsHtml(items);
  }

  /** Indikator per resource + WIP stasiun */
  function metricCardsResource(result) {
    const m = result.metrics;
    const f = window.VSM_DATA.formatNum;
    const u = m.utilisasi || {};
    const w = m.wipStasiun || {};
    const isPrecast = result.caseId === "precast";
    const items = [];

    if (isPrecast) {
      items.push(
        { label: "Utilisasi form", value: f(u.form, 1), unit: "%" },
        { label: "Utilisasi kru", value: f(u.kru, 1), unit: "%" },
        { label: "Utilisasi crane", value: f(u.crane, 1), unit: "%" },
        { label: "WIP pour/set", value: f(w.pour, 2), unit: "unit rata" },
        { label: "WIP pull", value: f(w.pull, 2), unit: "unit rata" },
        { label: "WIP curing", value: f(w.cure, 2), unit: "unit rata" },
        { label: "WIP clean/return", value: f(w.clean, 2), unit: "unit rata" }
      );
    } else {
      items.push(
        { label: "Utilisasi bekisting", value: f(u.bekisting, 1), unit: "%" },
        { label: "Utilisasi crane", value: f(u.crane, 1), unit: "%" },
        { label: "Utilisasi kru besi", value: f(u.kruBesi, 1), unit: "%" },
        {
          label: "Utilisasi kru bekisting",
          value: f(u.kruBekisting, 1),
          unit: "%",
        },
        { label: "WIP rakit", value: f(w.rakit, 2), unit: "unit rata" },
        { label: "WIP setel", value: f(w.setel, 2), unit: "unit rata" },
        { label: "WIP bekisting", value: f(w.bekisting, 2), unit: "unit rata" },
        { label: "WIP inspeksi", value: f(w.inspeksi, 2), unit: "unit rata" },
        { label: "WIP cor", value: f(w.cor, 2), unit: "unit rata" },
        { label: "WIP bongkar", value: f(w.bongkar, 2), unit: "unit rata" }
      );
    }

    return cardsHtml(items);
  }

  /** @deprecated alias — diganti system + resource */
  function metricCards(result) {
    return metricCardsSystem(result);
  }

  function showRunResults(prefix, result) {
    const box = $(`#${prefix}-results`);
    box.classList.remove("hidden");
    $(`#${prefix}-metrics`).innerHTML = metricCardsSystem(result);
    const resEl = $(`#${prefix}-metrics-resource`);
    if (resEl) resEl.innerHTML = metricCardsResource(result);
    $(`#${prefix}-bottleneck`).textContent = result.bottleneck;
    const wasteEl = $(`#${prefix}-waste`);
    wasteEl.innerHTML = result.waste.map((w) => `<li>${w}</li>`).join("");
    if (prefix === "current") {
      const note = $("#current-bottleneck-note");
      if (note) {
        note.textContent =
          result.caseId === "precast"
            ? `Kombinasi ${result.detail.crews} kru / ${result.detail.forms} form · output ${window.VSM_DATA.formatNum(result.metrics.produktivitasPerJam, 2)} elemen/jam`
            : `Horizon ${result.metrics.horizonJam} jam simulasi · ${result.metrics.completed} kolom selesai`;
      }
    }
    if (prefix === "future") {
      $("#future-result-title").textContent = `Hasil — ${result.scenarioNama}`;
      const scenario = window.VSM_SIM.getScenario(
        result.caseId,
        result.scenarioId
      );
      window.VSM_MAP.mountNarrative(
        $("#future-operasi-narasi"),
        result.caseId,
        scenario
      );
      window.VSM_MAP.mount(
        $("#future-vsm-map"),
        result.caseId,
        scenario,
        result
      );
    }
    if (prefix === "current") {
      window.VSM_MAP.mount(
        $("#current-vsm-map"),
        result.caseId,
        window.VSM_SIM.getScenario(result.caseId, "CS"),
        result
      );
    }
    const chartPrefix = prefix === "current" ? "cs" : "fs";
    requestAnimationFrame(() => {
      window.VSM_CHARTS.renderRunCharts(chartPrefix, result);
    });
  }

  function withLoading(barId, fn) {
    const bar = $(`#${barId}`);
    bar.classList.add("active");
    bar.setAttribute("aria-hidden", "false");
    return new Promise((resolve) => {
      setTimeout(() => {
        try {
          const result = fn();
          resolve(result);
        } finally {
          setTimeout(() => {
            bar.classList.remove("active");
            bar.setAttribute("aria-hidden", "true");
          }, 200);
        }
      }, 350);
    });
  }

  async function runCurrent() {
    const scenario = caseData().current;
    const result = await withLoading("current-loading", () =>
      window.VSM_SIM.run(state.caseId, scenario)
    );
    state.runs[state.caseId].CS = result;
    $("#current-status").textContent = "Sudah dijalankan";
    $("#current-status").className = "status-pill done";
    $("#btn-to-future").disabled = false;
    showRunResults("current", result);
  }

  function renderScenarioList() {
    const c = caseData();
    if (!c) return;
    const badge = $("#future-case-badge");
    if (badge) badge.textContent = `${caseIdLabel()} · Future State`;
    const title = $("#future-title");
    if (title) title.textContent = `Future State — ${c.nama}`;

    const list = $("#scenario-list");
    list.innerHTML = "";
    if (!state.selectedScenario) {
      state.selectedScenario = c.scenarios[0]?.id;
    }
    c.scenarios.forEach((s) => {
      const label = document.createElement("label");
      label.className = "scenario-option";
      const checked = state.selectedScenario === s.id ? "checked" : "";
      const invest =
        s.investasi != null
          ? window.VSM_DATA.formatRp(s.investasi)
          : "—";
      label.innerHTML = `
        <input type="radio" name="scenario" value="${s.id}" ${checked} />
        <div>
          <div class="title">${s.id}. ${s.nama}</div>
          <div class="desc">${s.deskripsi}</div>
        </div>
        <div class="invest">${invest}</div>
      `;
      label.querySelector("input").addEventListener("change", () => {
        state.selectedScenario = s.id;
      });
      list.appendChild(label);
    });

    const lastId = state.selectedScenario;
    if (state.runs[state.caseId][lastId]) {
      showRunResults("future", state.runs[state.caseId][lastId]);
    } else {
      $("#future-results").classList.add("hidden");
    }
  }

  async function runSelectedScenario() {
    const id = state.selectedScenario;
    const scenario = window.VSM_SIM.getScenario(state.caseId, id);
    if (!scenario) return;
    const result = await withLoading("future-loading", () =>
      window.VSM_SIM.run(state.caseId, scenario)
    );
    state.runs[state.caseId][id] = result;
    showRunResults("future", result);
    renderCompare();
  }

  /** Jalankan semua alternatif agar banding CS + seluruh skenario terisi */
  async function runAllScenarios() {
    const c = caseData();
    if (!c) return;
    if (!state.runs[state.caseId].CS) {
      const cs = await withLoading("future-loading", () =>
        window.VSM_SIM.run(state.caseId, c.current)
      );
      state.runs[state.caseId].CS = cs;
    }
    const results = await withLoading("future-loading", () => {
      const out = [];
      c.scenarios.forEach((s) => {
        const r = window.VSM_SIM.run(state.caseId, s);
        state.runs[state.caseId][s.id] = r;
        out.push(r);
      });
      return out;
    });
    const last = results[results.length - 1];
    if (last) {
      state.selectedScenario = last.scenarioId;
      showRunResults("future", last);
    }
    renderScenarioList();
    renderCompare();
  }

  function renderCompare() {
    const runs = state.runs[state.caseId];
    const ordered = [];
    if (runs.CS) ordered.push(runs.CS);
    const c = caseData();
    c.scenarios.forEach((s) => {
      if (runs[s.id]) ordered.push(runs[s.id]);
    });

    if (ordered.length < 1) {
      $("#compare-empty").classList.remove("hidden");
      $("#compare-content").classList.add("hidden");
      return;
    }

    $("#compare-empty").classList.toggle("hidden", ordered.length >= 1);
    $("#compare-content").classList.remove("hidden");
    if (ordered.length === 1 && !Object.keys(runs).some((k) => k !== "CS")) {
      $("#compare-empty").classList.remove("hidden");
      $("#compare-empty").textContent =
        "Current State sudah ada. Jalankan minimal satu skenario Future State untuk membandingkan.";
    } else {
      $("#compare-empty").classList.add("hidden");
    }

    const isPrecast = state.caseId === "precast";
    const f = window.VSM_DATA.formatNum;
    const rp = window.VSM_DATA.formatRp;

    const headers = [
      "Skenario",
      isPrecast ? "Prod. (el/jam)" : "Prod. (kolom/hari)",
      "Lead time (jam)",
      "Utilisasi utama (%)",
      "WIP rata-rata",
      "Biaya operasi",
      "Investasi",
      "Unit price",
      "Bottleneck",
    ];

    const thead = $("#compare-table thead");
    thead.innerHTML = `<tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>`;

    const prodKey = (r) =>
      isPrecast ? r.metrics.produktivitasPerJam : r.metrics.produktivitas;
    const prods = ordered.map(prodKey);
    const leads = ordered.map((r) => r.metrics.leadTime);
    const utils = ordered.map((r) => r.metrics.utilisasi.utama);
    const prices = ordered.map((r) => r.metrics.unitPrice);

    const bestProd = Math.max(...prods);
    const bestLead = Math.min(...leads);
    const positivePrices = prices.filter((p) => p > 0);
    const bestPrice = positivePrices.length ? Math.min(...positivePrices) : 0;

    const tbody = $("#compare-table tbody");
    tbody.innerHTML = ordered
      .map((r) => {
        const p = prodKey(r);
        const pCls = p === bestProd ? "best" : p === Math.min(...prods) ? "worst" : "";
        const lCls =
          r.metrics.leadTime === bestLead
            ? "best"
            : r.metrics.leadTime === Math.max(...leads)
              ? "worst"
              : "";
        // Utilisasi tidak di-highlight: 100% sering berarti bottleneck, bukan "terbaik".
        const prCls =
          bestPrice > 0 && r.metrics.unitPrice === bestPrice
            ? "best"
            : r.metrics.unitPrice === Math.max(...prices)
              ? "worst"
              : "";

        return `<tr>
          <td>${r.scenarioNama}</td>
          <td class="${pCls}">${f(p, 2)}</td>
          <td class="${lCls}">${f(r.metrics.leadTime, 1)}</td>
          <td>${f(r.metrics.utilisasi.utama, 1)}</td>
          <td>${f(r.metrics.wipRata, 2)}</td>
          <td>${rp(r.metrics.biayaOperasi)}</td>
          <td>${rp(r.metrics.investasi)}</td>
          <td class="${prCls}">${rp(r.metrics.unitPrice)}</td>
          <td style="text-align:left">${r.bottleneck}</td>
        </tr>`;
      })
      .join("");

    requestAnimationFrame(() => {
      window.VSM_CHARTS.renderComparisonChart(ordered);
    });
  }

  function resetRuns() {
    if (!state.caseId) return;
    state.runs[state.caseId] = {};
    $("#future-results").classList.add("hidden");
    $("#current-results").classList.add("hidden");
    if (state.view === "current") renderCurrentSetup();
    if (state.view === "future") {
      renderScenarioList();
      renderCompare();
    }
  }

  // Events — delegation agar tetap hidup meski DOM diganti / init terlambat
  function bindUi() {
    document.body.addEventListener("click", (e) => {
      const openBtn = e.target.closest("[data-open-case]");
      if (openBtn) {
        openCase(openBtn.dataset.openCase, "current");
        return;
      }

      const homeNav = e.target.closest("[data-nav='home']");
      if (homeNav) {
        e.preventDefault();
        setView("home");
        return;
      }

      const caseNav = e.target.closest("[data-nav-case]");
      if (caseNav) {
        e.preventDefault();
        const caseId = caseNav.dataset.navCase;
        const keepPhase =
          state.view === "future" || state.view === "current"
            ? state.view
            : "current";
        openCase(caseId, keepPhase);
        return;
      }

      const phaseBtn = e.target.closest("[data-phase]");
      if (phaseBtn) {
        if (!state.caseId) return;
        setView(phaseBtn.dataset.phase);
        return;
      }

      if (e.target.closest("#btn-run-current")) {
        runCurrent();
        return;
      }
      if (e.target.closest("#btn-to-future")) {
        setView("future");
        return;
      }
      if (e.target.closest("#btn-run-scenario")) {
        runSelectedScenario();
        return;
      }
      if (e.target.closest("#btn-run-all-scenarios")) {
        runAllScenarios();
        return;
      }
      if (e.target.closest("#btn-reset-runs")) {
        resetRuns();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUi);
  } else {
    bindUi();
  }
})();
