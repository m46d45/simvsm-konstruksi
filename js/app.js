/**
 * Navigasi & UI — SimVSM Konstruksi (Bahasa Indonesia)
 */
(() => {
  const SESSION_KEY = "simvsm-session-v1";
  const SESSION_SCHEMA_VERSION = 1;

  const state = {
    caseId: null,
    view: "home", // home | current | future
    runs: {
      insitu: {},
      precast: {},
    },
    built: {
      insitu: {},
      precast: {},
    },
    drafts: {
      insitu: null,
      precast: null,
    },
    selectedByCase: {
      insitu: null,
      precast: null,
    },
    draft: null,
    selectedScenario: null,
    vsmCompareMode: false,
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function caseData() {
    return window.VSM_DATA.cases[state.caseId];
  }

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isSafeStoredValue(value, depth = 0) {
    if (depth > 20) return false;
    if (value === null || typeof value === "string" || typeof value === "boolean") {
      return true;
    }
    if (typeof value === "number") return Number.isFinite(value);
    if (Array.isArray(value)) {
      return value.every((item) => isSafeStoredValue(item, depth + 1));
    }
    if (!isRecord(value)) return false;
    return Object.entries(value).every(
      ([key, item]) =>
        key !== "__proto__" &&
        key !== "constructor" &&
        key !== "prototype" &&
        isSafeStoredValue(item, depth + 1)
    );
  }

  function isKnownScenarioId(caseId, scenarioId) {
    return (
      scenarioId === "CS" ||
      window.VSM_DATA.cases[caseId].scenarios.some((scenario) => scenario.id === scenarioId) ||
      /^F\d+$/.test(scenarioId)
    );
  }

  function isValidRun(result, caseId, scenarioId) {
    if (
      !isRecord(result) ||
      result.caseId !== caseId ||
      result.scenarioId !== scenarioId ||
      typeof result.scenarioNama !== "string" ||
      typeof result.label !== "string" ||
      typeof result.bottleneck !== "string" ||
      !Array.isArray(result.waste) ||
      !result.waste.every((item) => typeof item === "string") ||
      !isRecord(result.metrics) ||
      !isRecord(result.metrics.utilisasi) ||
      !isRecord(result.metrics.wipStasiun) ||
      !isRecord(result.detail) ||
      !isRecord(result.series) ||
      !isSafeStoredValue(result)
    ) {
      return false;
    }

    const requiredMetrics = [
      "produktivitas",
      "leadTime",
      "processTime",
      "wipRata",
      "vaRatio",
      "taktJam",
      "unitPrice",
      "biayaOperasi",
      "investasi",
      "completed",
      "hariSim",
    ];
    return (
      requiredMetrics.every((key) => Number.isFinite(result.metrics[key])) &&
      Number.isFinite(result.metrics.utilisasi.utama) &&
      Object.values(result.metrics.utilisasi).every(Number.isFinite) &&
      Object.values(result.metrics.wipStasiun).every(Number.isFinite)
    );
  }

  function isValidDraft(caseId, draft) {
    if (
      !isRecord(draft) ||
      !Number.isInteger(draft.step) ||
      draft.step < 1 ||
      draft.step > 3 ||
      !Number.isInteger(draft.seq) ||
      draft.seq < 0 ||
      !isRecord(draft.resources) ||
      !isRecord(draft.policies) ||
      !Array.isArray(draft.unlocked)
    ) {
      return false;
    }

    const guide = window.VSM_DATA.FUTURE_GUIDE[caseId];
    const defaults = window.VSM_DATA.defaultFutureDraft(caseId);
    const resourceKeys = guide.resources.map((resource) => resource.key);
    const policyIds = guide.policies.map((policy) => policy.id);
    const presets = guide.processPresets.map((preset) => preset.id);
    return (
      Object.keys(defaults.resources).every((key) => {
        const meta = guide.resources.find((resource) => resource.key === key);
        const value = draft.resources[key];
        return (
          meta &&
          Number.isFinite(value) &&
          window.VSM_DATA.clampResource(meta, value, defaults.resources[key]) === value
        );
      }) &&
      Object.keys(draft.resources).every((key) => resourceKeys.includes(key)) &&
      Object.keys(defaults.policies).every(
        (key) => typeof draft.policies[key] === "boolean"
      ) &&
      Object.keys(draft.policies).every(
        (key) => policyIds.includes(key) && typeof draft.policies[key] === "boolean"
      ) &&
      draft.unlocked.every((key) => resourceKeys.includes(key)) &&
      presets.includes(draft.processPreset) &&
      (draft.focusResource == null || resourceKeys.includes(draft.focusResource)) &&
      (draft.confirmed == null ||
        (isRecord(draft.confirmed) &&
          Object.entries(draft.confirmed).every(
            ([key, value]) => ["1", "2", "3"].includes(key) && typeof value === "boolean"
          ))) &&
      isSafeStoredValue(draft)
    );
  }

  function isValidBuiltScenario(caseId, scenarioId, scenario) {
    if (
      !isRecord(scenario) ||
      scenario.id !== scenarioId ||
      typeof scenario.nama !== "string" ||
      typeof scenario.deskripsi !== "string" ||
      !isSafeStoredValue(scenario)
    ) {
      return false;
    }
    if (caseId === "precast") {
      return Number.isFinite(scenario.crews) && Number.isFinite(scenario.forms);
    }
    return (
      isRecord(scenario.resources) &&
      isRecord(scenario.cycleTimeJam) &&
      isRecord(scenario.waitingJam) &&
      Object.values(scenario.resources).every(Number.isFinite) &&
      Object.values(scenario.cycleTimeJam).every(Number.isFinite) &&
      Object.values(scenario.waitingJam).every(Number.isFinite)
    );
  }

  function discardSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage may be unavailable */
    }
  }

  function saveSession() {
    try {
      const payload = {
        schemaVersion: SESSION_SCHEMA_VERSION,
        runs: state.runs,
        built: state.built,
        drafts: state.drafts,
        selectedByCase: state.selectedByCase,
        vsmCompareMode: state.vsmCompareMode,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch {
      /* abaikan bila storage penuh / mode privat */
    }
  }

  function restoreSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!isRecord(parsed) || parsed.schemaVersion !== SESSION_SCHEMA_VERSION) {
        discardSession();
        return;
      }
      let changed = false;
      ["runs", "built", "drafts", "selectedByCase"].forEach((key) => {
        if (parsed[key] != null && !isRecord(parsed[key])) changed = true;
        if (
          isRecord(parsed[key]) &&
          Object.keys(parsed[key]).some((caseId) => !["insitu", "precast"].includes(caseId))
        ) {
          changed = true;
        }
      });
      ["insitu", "precast"].forEach((cid) => {
        const storedRuns = parsed.runs && parsed.runs[cid];
        if (storedRuns != null) {
          if (!isRecord(storedRuns)) {
            changed = true;
          } else {
            Object.entries(storedRuns).forEach(([scenarioId, result]) => {
              if (
                isKnownScenarioId(cid, scenarioId) &&
                isValidRun(result, cid, scenarioId)
              ) {
                state.runs[cid][scenarioId] = result;
              } else {
                changed = true;
              }
            });
          }
        }
        const storedBuilt = parsed.built && parsed.built[cid];
        if (storedBuilt != null) {
          if (!isRecord(storedBuilt)) {
            changed = true;
          } else {
            Object.entries(storedBuilt).forEach(([scenarioId, scenario]) => {
              if (
                isKnownScenarioId(cid, scenarioId) &&
                scenarioId !== "CS" &&
                isValidBuiltScenario(cid, scenarioId, scenario)
              ) {
                state.built[cid][scenarioId] = scenario;
              } else {
                changed = true;
              }
            });
          }
        }
        const storedDraft = parsed.drafts && parsed.drafts[cid];
        if (storedDraft != null) {
          if (isValidDraft(cid, storedDraft)) {
            state.drafts[cid] = storedDraft;
          } else {
            changed = true;
          }
        }
        const selected = parsed.selectedByCase && parsed.selectedByCase[cid];
        if (selected === null) {
          state.selectedByCase[cid] = null;
        } else if (
          typeof selected === "string" &&
          Object.prototype.hasOwnProperty.call(state.runs[cid], selected)
        ) {
          state.selectedByCase[cid] = selected;
        } else if (selected != null) {
          changed = true;
        }
      });
      if (typeof parsed.vsmCompareMode === "boolean") {
        state.vsmCompareMode = parsed.vsmCompareMode;
      } else if (parsed.vsmCompareMode != null) {
        changed = true;
      }
      if (changed) {
        saveSession();
      }
    } catch {
      discardSession();
    }
  }

  function showToast(message, { actionLabel, onAction, duration = 3600 } = {}) {
    const region = $("#toast-region");
    if (!region) return;
    const toast = document.createElement("div");
    toast.className = "toast";

    const span = document.createElement("span");
    span.textContent = message;
    toast.appendChild(span);

    if (actionLabel && typeof onAction === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-link";
      btn.textContent = actionLabel;
      btn.addEventListener("click", () => {
        onAction();
        dismiss();
      });
      toast.appendChild(btn);
    }

    let removed = false;
    function dismiss() {
      if (removed) return;
      removed = true;
      toast.classList.add("out");
      setTimeout(() => toast.remove(), 220);
    }

    region.appendChild(toast);
    while (region.children.length > 3) {
      region.firstElementChild?.remove();
    }
    setTimeout(dismiss, duration);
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
        renderPresets();
        renderWizard();
        renderCompare();
      }
    }
    refreshGuide();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function guideContext() {
    const runs = state.caseId ? state.runs[state.caseId] : null;
    const hasExportReady = !!(
      runs &&
      (runs.CS || Object.keys(runs).some((k) => k !== "CS"))
    );
    return {
      caseId: state.caseId,
      view: state.view,
      runs: state.runs,
      hasExportReady,
    };
  }

  function refreshGuide() {
    if (!window.VSM_COACH) return;
    const html = window.VSM_COACH.guideHtml(guideContext());
    const slotCurrent = $("#guide-slot-current");
    const slotFuture = $("#guide-slot-future");
    if (slotCurrent) {
      slotCurrent.innerHTML = state.view === "current" ? html : "";
    }
    if (slotFuture) {
      slotFuture.innerHTML = state.view === "future" ? html : "";
    }
  }

  function fillInterpretation(prefix, result) {
    const body = $(`#${prefix}-interpret`);
    const next = $(`#${prefix}-interpret-next`);
    if (!body || !window.VSM_COACH) return;
    const baseline =
      result.scenarioId !== "CS"
        ? state.runs[result.caseId]?.CS || null
        : null;
    const interp = window.VSM_COACH.buildInterpretation(result, { baseline });
    body.innerHTML = interp.html;
    if (next) next.textContent = interp.next;
  }

  function openCase(caseId, phase = "current") {
    state.caseId = caseId;
    if (!state.drafts[caseId]) {
      state.drafts[caseId] = window.VSM_DATA.defaultFutureDraft(caseId);
    }
    state.draft = state.drafts[caseId];
    const savedSelected = state.selectedByCase[caseId];
    if (savedSelected && state.runs[caseId]?.[savedSelected]) {
      state.selectedScenario = savedSelected;
    } else {
      const nonCs = Object.keys(state.runs[caseId] || {}).filter((k) => k !== "CS");
      state.selectedScenario = nonCs.length ? nonCs[nonCs.length - 1] : null;
    }
    setView(phase === "future" ? "future" : "current");
  }

  function ensureDraft() {
    if (!state.caseId) return null;
    if (!state.drafts[state.caseId]) {
      state.drafts[state.caseId] = window.VSM_DATA.defaultFutureDraft(state.caseId);
    }
    state.draft = state.drafts[state.caseId];
    return state.draft;
  }

  function resolveScenario(result) {
    if (!result) return null;
    return (
      state.built[result.caseId]?.[result.scenarioId] ||
      window.VSM_SIM.getScenario(result.caseId, result.scenarioId)
    );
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
        state.caseId === "insitu"
          ? "Baca narasi dan tabel resource, lalu peta VSM. Current state in-situ memakai data lapangan zona contoh; model dikalibrasi ke output 0,8 kolom/hari."
          : "Baca narasi dan tabel resource, lalu peta VSM. Precast memakai tabel literatur Halpin & Riggs Ch.14.3.";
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
      hasRun ? state.runs[state.caseId].CS : null,
      { isFuture: false }
    );

    if (hasRun) {
      showRunResults("current", state.runs[state.caseId].CS);
    } else {
      $("#current-results").classList.add("hidden");
    }
    refreshGuide();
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
        unit: m.satuanWip || (isPrecast ? "elemen" : "kolom"),
      },
      {
        label: "Takt time",
        value: isPrecast ? f((m.taktJam || 0) * 60, 1) : f(m.taktJam, 1),
        unit: isPrecast ? "menit/elemen" : "jam/kolom",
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
      const outLap = result.detail?.outputAktual;
      if (outLap != null && result.scenarioId === "CS") {
        items.push({
          label: "Output aktual lapangan",
          value: f(outLap, 1),
          unit: "kolom/hari · data lapangan",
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
        { label: "WIP pour", value: f(w.pour, 2), unit: "elemen rata" },
        { label: "WIP set", value: f(w.set, 2), unit: "elemen rata" },
        { label: "WIP pull", value: f(w.pull, 2), unit: "elemen rata" },
        { label: "WIP curing", value: f(w.cure, 2), unit: "elemen rata" },
        { label: "WIP clean/return", value: f(w.clean, 2), unit: "elemen rata" }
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

  function syncVsmCompareMode(result) {
    $$("[data-vsm-mode]").forEach((btn) => {
      const wantCompare = btn.dataset.vsmMode === "compare";
      btn.classList.toggle("active", state.vsmCompareMode === wantCompare);
    });

    const csBlock = $("#future-vsm-cs-block");
    const fsBlock = $("#future-vsm-fs-block");
    const fsTag = $("#future-vsm-fs-tag");
    const diffStrip = $("#future-vsm-diff");
    if (!csBlock || !fsBlock || !fsTag || !diffStrip) return;

    const csResult = result ? state.runs[result.caseId]?.CS : null;
    const showCompare = !!(state.vsmCompareMode && result && csResult);

    csBlock.classList.toggle("hidden", !showCompare);
    diffStrip.classList.toggle("hidden", !showCompare);
    fsTag.classList.toggle("hidden", !showCompare);
    fsBlock.classList.toggle("vsm-compare-block", showCompare);
    fsBlock.classList.toggle("is-fs", showCompare);

    if (showCompare) {
      fsTag.textContent = `Future State · ${result.scenarioNama}`;
      const csScenario = window.VSM_SIM.getScenario(result.caseId, "CS");
      window.VSM_MAP.mount(
        $("#future-vsm-map-cs"),
        result.caseId,
        csScenario,
        csResult,
        { isFuture: false }
      );

      const f = window.VSM_DATA.formatNum;
      const isPrecast = result.caseId === "precast";
      const csProd = isPrecast
        ? csResult.metrics.produktivitasPerJam
        : csResult.metrics.produktivitas;
      const fsProd = isPrecast
        ? result.metrics.produktivitasPerJam
        : result.metrics.produktivitas;
      const unit = isPrecast ? "el/jam" : "kolom/hari";
      const csVa = (csResult.metrics.vaRatio || 0) * 100;
      const fsVa = (result.metrics.vaRatio || 0) * 100;
      diffStrip.innerHTML =
        `<span>Throughput: <strong>${f(csProd, 2)} → ${f(fsProd, 2)} ${unit}</strong></span>` +
        `<span>Lead time: <strong>${f(csResult.metrics.leadTime, 1)} → ${f(result.metrics.leadTime, 1)} jam</strong></span>` +
        `<span>Rasio VA: <strong>${f(csVa, 1)}% → ${f(fsVa, 1)}%</strong></span>` +
        `<span>Bottleneck: <strong>${csResult.bottleneck} → ${result.bottleneck}</strong></span>`;
    }
  }

  function showRunResults(prefix, result) {
    const box = $(`#${prefix}-results`);
    box.classList.remove("hidden");
    fillInterpretation(prefix, result);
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
            : `Warm-up ${result.metrics.warmupJam} jam + ukur ${result.metrics.horizonJam - result.metrics.warmupJam} jam · ${result.metrics.completed} kolom selesai · kalibrasi ${window.VSM_DATA.formatNum(result.metrics.kalibrasiJam, 1)} jam`;
      }
      window.VSM_MAP.mount(
        $("#current-vsm-map"),
        result.caseId,
        window.VSM_SIM.getScenario(result.caseId, "CS"),
        result,
        { isFuture: false }
      );
    }
    if (prefix === "future") {
      $("#future-result-title").textContent = `Hasil — ${result.scenarioNama}`;
      const scenario = resolveScenario(result);
      if (scenario) {
        window.VSM_MAP.mountNarrative(
          $("#future-operasi-narasi"),
          result.caseId,
          scenario
        );
        window.VSM_MAP.mount(
          $("#future-vsm-map"),
          result.caseId,
          scenario,
          result,
          { isFuture: true }
        );
      }
      syncVsmCompareMode(result);
    }
    const chartPrefix = prefix === "current" ? "cs" : "fs";
    requestAnimationFrame(() => {
      window.VSM_CHARTS.renderRunCharts(chartPrefix, result);
    });
    refreshGuide();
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
    saveSession();
    window.VSM_STATS?.recordSimulation?.();
    $("#current-status").textContent = "Sudah dijalankan";
    $("#current-status").className = `status-pill done`;
    $("#btn-to-future").disabled = false;
    showRunResults("current", result);
    const interpret = $("#current-interpret");
    if (interpret) {
      interpret.closest(".panel")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }

  function handleExport(kind) {
    if (!state.caseId || !window.VSM_COACH) return;
    const runs = state.runs[state.caseId];
    if (!runs || !Object.keys(runs).length) {
      window.alert("Belum ada hasil simulasi untuk diekspor. Jalankan Current State dulu.");
      return;
    }
    if (kind === "csv") {
      window.VSM_COACH.exportCsv(state.caseId, runs);
      return;
    }
    if (kind === "text") {
      window.VSM_COACH.exportText(state.caseId, runs);
      return;
    }
    if (kind === "png-current") {
      const n = window.VSM_COACH.exportChartPngs(
        ["cs-chart-throughput", "cs-chart-wip", "cs-chart-util"],
        `simvsm-${state.caseId}-cs`
      );
      if (!n.length) {
        window.alert("Grafik belum siap. Jalankan simulasi lalu coba lagi.");
      }
      return;
    }
    if (kind === "png-future") {
      const n = window.VSM_COACH.exportChartPngs(
        ["fs-chart-throughput", "fs-chart-wip", "fs-chart-util"],
        `simvsm-${state.caseId}-fs`
      );
      if (!n.length) {
        window.alert("Grafik future belum siap. Tetapkan skenario dulu.");
      }
      return;
    }
    if (kind === "png-vsm-current") {
      const ok = window.VSM_COACH.exportVsmPng(
        "current-vsm-map",
        `simvsm-${state.caseId}-cs-peta.png`
      );
      if (!ok) window.alert("Peta VSM belum siap.");
      return;
    }
    if (kind === "png-vsm-future") {
      const ok = window.VSM_COACH.exportVsmPng(
        "future-vsm-map",
        `simvsm-${state.caseId}-fs-peta.png`
      );
      if (!ok) window.alert("Peta VSM future belum siap.");
      return;
    }
    if (kind === "png-compare") {
      const n = window.VSM_COACH.exportChartPngs(
        [
          "chart-compare-prod",
          "chart-compare-lead",
          "chart-compare-util",
          "chart-compare-price",
        ],
        `simvsm-${state.caseId}-banding`
      );
      if (!n.length) {
        window.alert(
          "Grafik banding belum siap. Jalankan Current + minimal satu Future State."
        );
      }
    }
  }

  /** Preset Skenario Kelas (A–D / P1–P4 dari data.js) */
  function renderPresets() {
    const host = $("#future-preset-bar");
    const c = caseData();
    if (!host || !c) return;
    const rp = window.VSM_DATA.formatRp;
    const list = c.scenarios || [];
    host.innerHTML = list
      .map((s) => {
        const active = state.selectedScenario === s.id;
        const ran = !!state.runs[state.caseId]?.[s.id];
        const invText = s.investasi > 0 ? rp(s.investasi) : "Investasi Rp 0";
        return `
          <button type="button" class="preset-btn${active ? " active" : ""}" data-preset-id="${s.id}">
            <span class="preset-head">
              <span class="preset-id">Skenario ${s.id}${ran ? " · sudah diuji" : ""}</span>
              <span class="preset-inv">${invText}</span>
            </span>
            <span class="preset-name">${s.nama}</span>
            <span class="preset-desc">${s.deskripsi}</span>
          </button>`;
      })
      .join("");
  }

  async function runPresetScenario(presetId) {
    const c = caseData();
    if (!c) return;
    const preset = (c.scenarios || []).find((s) => s.id === presetId);
    if (!preset) return;

    if (!state.runs[state.caseId].CS) {
      const cs = await withLoading("future-loading", () =>
        window.VSM_SIM.run(state.caseId, c.current)
      );
      state.runs[state.caseId].CS = cs;
    }

    const result = await withLoading("future-loading", () =>
      window.VSM_SIM.run(state.caseId, preset)
    );
    state.built[state.caseId][preset.id] = preset;
    state.runs[state.caseId][preset.id] = result;
    state.selectedScenario = preset.id;
    state.selectedByCase[state.caseId] = preset.id;
    saveSession();
    window.VSM_STATS?.recordSimulation?.();

    renderPresets();
    showRunResults("future", result);
    renderCompare();
    showToast(`Preset ${preset.id} (${preset.nama}) masuk ke tabel banding.`, {
      actionLabel: "Lihat tabel",
      onAction: () =>
        $("#compare-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }),
    });
  }

  let previewTimer = null;

  function renderWizard({ skipResults = false } = {}) {
    const c = caseData();
    const draft = ensureDraft();
    if (!c || !draft) return;
    if (!draft.confirmed) draft.confirmed = {};
    if (!draft.focusResource) draft.focusResource = null;

    const badge = $("#future-case-badge");
    if (badge) badge.textContent = `${caseIdLabel()} · Future State`;
    const title = $("#future-title");
    if (title) title.textContent = `Future State — ${c.nama}`;

    const guide = window.VSM_DATA.FUTURE_GUIDE;
    const caseGuide = guide[state.caseId];
    const stepMeta = guide.steps[draft.step - 1];

    const ind = $("#wizard-step-indicator");
    ind.innerHTML = guide.steps
      .map((s) => {
        const confirmed = !!draft.confirmed[s.id];
        const cls = [
          s.id === draft.step ? "active" : "",
          confirmed ? "done" : "",
        ]
          .filter(Boolean)
          .join(" ");
        return `<li class="${cls}" data-wizard-step="${s.id}">
          <span class="wiz-num">Fase ${s.id}${confirmed ? " · ditetapkan" : ""}</span>${s.title.replace(/^\d+\.\s*/, "")}
        </li>`;
      })
      .join("");

    $("#wizard-step-blurb").textContent = stepMeta.blurb;

    const body = $("#wizard-body");
    if (draft.step === 1) body.innerHTML = renderKapasitasStep(caseGuide, draft);
    else if (draft.step === 2) body.innerHTML = renderKebijakanStep(caseGuide, draft);
    else body.innerHTML = renderProsesStep(caseGuide, draft);

    const nextLabel =
      draft.step >= 3
        ? "Tetapkan & ulang ke kapasitas"
        : "Tetapkan & lanjut fase berikutnya";
    const btnLanjut = $("#btn-tetapkan-lanjut");
    if (btnLanjut) btnLanjut.textContent = nextLabel;

    const note = $("#wizard-confirm-note");
    if (note) {
      note.textContent = draft.confirmed[draft.step]
        ? `Fase ${draft.step} sudah ditetapkan. Anda bisa lanjut, atau ubah lagi lalu tetapkan ulang.`
        : `Geser / pilih opsi → lihat grafik pratinjau → tetapkan bila jumlah/kebijakan sudah dipilih.`;
    }

    if (!skipResults) {
      const lastId = state.selectedScenario;
      if (lastId && state.runs[state.caseId][lastId]) {
        showRunResults("future", state.runs[state.caseId][lastId]);
      } else {
        $("#future-results").classList.add("hidden");
      }
    }

    scheduleWizardPreview();
    refreshGuide();
  }

  function renderKapasitasStep(caseGuide, draft) {
    const maxEdits = caseGuide.maxResourceEdits;
    const unlocked = new Set(draft.unlocked || []);
    const base = caseData().current;
    const rows = caseGuide.resources
      .map((meta) => {
        const baseVal =
          state.caseId === "insitu"
            ? base.resources[meta.key]
            : base[meta.key];
        const val = draft.resources[meta.key] ?? baseVal;
        if (val !== baseVal && !unlocked.has(meta.key)) {
          unlocked.add(meta.key);
          draft.unlocked = [...unlocked];
        }
        const locked = !unlocked.has(meta.key) && unlocked.size >= maxEdits;
        const focused = draft.focusResource === meta.key;
        return `
        <div class="wizard-resource${locked ? " locked" : ""}${
          focused ? " focus" : ""
        }" data-res-key="${meta.key}">
          <label class="lock">
            <input type="checkbox" data-unlock="${meta.key}" ${
              unlocked.has(meta.key) ? "checked" : ""
            } ${locked && !unlocked.has(meta.key) ? "disabled" : ""} />
            ${meta.label}
            <span class="base-tag">CS ${baseVal}</span>
          </label>
          <input type="range" data-res="${meta.key}" min="${meta.min}" max="${meta.max}" step="${meta.step}" value="${val}" ${
            unlocked.has(meta.key) ? "" : "disabled"
          } />
          <span class="val" data-res-val="${meta.key}">${val}</span>
        </div>`;
      })
      .join("");
    draft.unlocked = [...unlocked];
    if (!draft.focusResource && unlocked.size) {
      draft.focusResource = [...unlocked][0];
    }
    return `
      <p class="wizard-hint">Centang maks. <strong>${maxEdits} resource</strong>, geser nilainya. Grafik di bawah menampilkan sensitivitas sepanjang rentang — pilih jumlah yang masuk akal, lalu <strong>tetapkan</strong>.</p>
      <div class="wizard-grid">${rows}</div>`;
  }

  function renderKebijakanStep(caseGuide, draft) {
    const checks = caseGuide.policies
      .map((p) => {
        const on = !!draft.policies[p.id];
        return `
        <label class="wizard-check">
          <input type="checkbox" data-policy="${p.id}" ${on ? "checked" : ""} />
          <span>
            <div class="title">${p.label}</div>
            <div class="desc">${p.desc}</div>
          </span>
        </label>`;
      })
      .join("");
    return `
      <p class="wizard-hint">Kapasitas fase 1 dipakai sebagai baseline. Nyala/matikan kebijakan dan lihat pratinjau, lalu tetapkan.</p>
      <div>${checks}</div>`;
  }

  function renderProsesStep(caseGuide, draft) {
    const radios = caseGuide.processPresets
      .map((p) => {
        const on = (draft.processPreset || "none") === p.id;
        return `
        <label class="wizard-radio">
          <input type="radio" name="process-preset" data-process="${p.id}" ${
            on ? "checked" : ""
          } />
          <span>
            <div class="title">${p.label}</div>
            <div class="desc">${p.desc}</div>
          </span>
        </label>`;
      })
      .join("");
    return `
      <p class="wizard-hint">Pilih satu preset proses. Banding pratinjau antar opsi di grafik, lalu tetapkan. Setelah itu ulang ke kapasitas bila resource bisa dikurangi.</p>
      <div>${radios}</div>
      <div class="wizard-loop-note">
        Setelah proses membaik, <strong>ulang ke fase kapasitas</strong>: resource yang tadi ditambah sering bisa dikurangi lagi.
      </div>`;
  }

  function draftScenarioPeek(overrides = {}) {
    const draft = ensureDraft();
    return window.VSM_DATA.buildFutureScenario(state.caseId, {
      ...draft,
      ...overrides,
      id: "preview",
      resources: { ...draft.resources, ...(overrides.resources || {}) },
      policies: { ...draft.policies, ...(overrides.policies || {}) },
    });
  }

  function previewMetricCards(cs, preview) {
    const f = window.VSM_DATA.formatNum;
    const isPrecast = state.caseId === "precast";
    const csProd = isPrecast
      ? cs.metrics.produktivitasPerJam
      : cs.metrics.produktivitas;
    const pvProd = isPrecast
      ? preview.metrics.produktivitasPerJam
      : preview.metrics.produktivitas;
    const unit = isPrecast ? "el/jam" : "kolom/hari";
    const delta = (a, b, digits = 2) => {
      const d = b - a;
      const sign = d > 0 ? "+" : "";
      return `${sign}${f(d, digits)}`;
    };
    return cardsHtml([
      {
        label: "Throughput CS",
        value: f(csProd, 2),
        unit,
      },
      {
        label: "Throughput pratinjau",
        value: f(pvProd, 2),
        unit: `${unit} (${delta(csProd, pvProd)})`,
        tone: pvProd >= csProd ? undefined : "warn",
      },
      {
        label: "Lead time CS",
        value: f(cs.metrics.leadTime, 1),
        unit: "jam",
      },
      {
        label: "Lead time pratinjau",
        value: f(preview.metrics.leadTime, 1),
        unit: `jam (${delta(cs.metrics.leadTime, preview.metrics.leadTime, 1)})`,
        tone:
          preview.metrics.leadTime <= cs.metrics.leadTime ? undefined : "warn",
      },
    ]);
  }

  function resourceSweepValues(meta) {
    if (meta.allowed) return [...meta.allowed];
    const out = [];
    for (let v = meta.min; v <= meta.max + 1e-9; v += meta.step) {
      out.push(Number(v.toFixed(4)));
    }
    return out;
  }

  function scheduleWizardPreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => refreshWizardPreview(), 120);
  }

  function refreshWizardPreview() {
    const draft = ensureDraft();
    if (!draft || state.view !== "future") return;
    const panel = $("#wizard-preview");
    if (!panel) return;

    if (!state.runs[state.caseId].CS) {
      state.runs[state.caseId].CS = window.VSM_SIM.run(
        state.caseId,
        caseData().current
      );
      saveSession();
    }
    const cs = state.runs[state.caseId].CS;
    const caseGuide = window.VSM_DATA.FUTURE_GUIDE[state.caseId];
    const isPrecast = state.caseId === "precast";

    panel.classList.remove("hidden");
    const sensCard = panel.querySelector(".wizard-sens-card");

    // —— Pratinjau titik terpilih ——
    const peek = draftScenarioPeek();
    const preview = window.VSM_SIM.run(state.caseId, peek);
    $("#wizard-preview-metrics").innerHTML = previewMetricCards(cs, preview);

    // —— Grafik sensitivitas ——
    if (draft.step === 1) {
      const unlocked = draft.unlocked || [];
      const focusKey =
        draft.focusResource && unlocked.includes(draft.focusResource)
          ? draft.focusResource
          : unlocked[0];
      if (!focusKey) {
        sensCard?.classList.add("hidden");
        window.VSM_CHARTS.destroy("sens-wizard-sens-chart");
        return;
      }
      sensCard?.classList.remove("hidden");
      const meta = caseGuide.resources.find((r) => r.key === focusKey);
      const values = resourceSweepValues(meta);
      const labels = values.map(String);
      const prod = [];
      const lead = [];
      values.forEach((v) => {
        const sc = draftScenarioPeek({
          resources: { ...draft.resources, [focusKey]: v },
        });
        const r = window.VSM_SIM.run(state.caseId, sc);
        prod.push(
          isPrecast ? r.metrics.produktivitasPerJam : r.metrics.produktivitas
        );
        lead.push(r.metrics.leadTime);
      });
      const selected = draft.resources[focusKey];
      const selectedIndex = values.findIndex((v) => v === selected);
      $("#wizard-sens-title").textContent = `Sensitivitas: ${meta.label}`;
      const flat =
        prod.length > 1 && Math.max(...prod) - Math.min(...prod) < 0.03;
      $("#wizard-sens-note").textContent = flat
        ? `Geser nilai ${meta.label}. Throughput hampir datar karena pembatas laju saat ini ada di resource lain (biasanya bekisting/form). Biaya tetap berubah bila jumlah resource dikurangi atau ditambah.`
        : `Geser nilai ${meta.label}. Batang teal + outline amber = pilihan saat ini (${selected}). Throughput naik idealnya diikuti lead time yang terkendali.`;
      window.VSM_CHARTS.renderSensitivityChart("wizard-sens-chart", {
        labels,
        prod,
        lead,
        selectedIndex,
        xTitle: meta.label,
        prodTitle: isPrecast ? "Throughput (el/jam)" : "Throughput (kolom/hari)",
        leadTitle: "Lead time (jam)",
      });
    } else if (draft.step === 2) {
      sensCard?.classList.remove("hidden");
      const labels = ["Tanpa kebijakan"];
      const prod = [];
      const lead = [];
      const noneSc = draftScenarioPeek({
        policies: Object.fromEntries(
          caseGuide.policies.map((p) => [p.id, false])
        ),
      });
      const noneR = window.VSM_SIM.run(state.caseId, noneSc);
      prod.push(
        isPrecast ? noneR.metrics.produktivitasPerJam : noneR.metrics.produktivitas
      );
      lead.push(noneR.metrics.leadTime);

      caseGuide.policies.forEach((p) => {
        labels.push(p.label);
        const pol = Object.fromEntries(
          caseGuide.policies.map((x) => [x.id, x.id === p.id])
        );
        const sc = draftScenarioPeek({ policies: pol });
        const r = window.VSM_SIM.run(state.caseId, sc);
        prod.push(
          isPrecast ? r.metrics.produktivitasPerJam : r.metrics.produktivitas
        );
        lead.push(r.metrics.leadTime);
      });

      const cur = window.VSM_SIM.run(state.caseId, draftScenarioPeek());
      labels.push("Kombinasi saat ini");
      prod.push(
        isPrecast ? cur.metrics.produktivitasPerJam : cur.metrics.produktivitas
      );
      lead.push(cur.metrics.leadTime);

      $("#wizard-sens-title").textContent = "Sensitivitas kebijakan";
      $("#wizard-sens-note").textContent =
        "Bandingkan tiap pengungkit kebijakan (sendiri-sendiri) vs kombinasi yang Anda centang sekarang.";
      window.VSM_CHARTS.renderSensitivityChart("wizard-sens-chart", {
        labels,
        prod,
        lead,
        selectedIndex: labels.length - 1,
        xTitle: "Opsi kebijakan",
        prodTitle: isPrecast ? "Throughput (el/jam)" : "Throughput (kolom/hari)",
        leadTitle: "Lead time (jam)",
      });
    } else {
      sensCard?.classList.remove("hidden");
      const labels = [];
      const prod = [];
      const lead = [];
      let selectedIndex = 0;
      caseGuide.processPresets.forEach((p, i) => {
        labels.push(p.label);
        const sc = draftScenarioPeek({ processPreset: p.id });
        const r = window.VSM_SIM.run(state.caseId, sc);
        prod.push(
          isPrecast ? r.metrics.produktivitasPerJam : r.metrics.produktivitas
        );
        lead.push(r.metrics.leadTime);
        if ((draft.processPreset || "none") === p.id) selectedIndex = i;
      });
      $("#wizard-sens-title").textContent = "Sensitivitas struktur proses";
      $("#wizard-sens-note").textContent =
        "Pilih preset yang menaikkan throughput / menurunkan lead time tanpa menambah resource.";
      window.VSM_CHARTS.renderSensitivityChart("wizard-sens-chart", {
        labels,
        prod,
        lead,
        selectedIndex,
        xTitle: "Preset proses",
        prodTitle: isPrecast ? "Throughput (el/jam)" : "Throughput (kolom/hari)",
        leadTitle: "Lead time (jam)",
      });
    }
  }

  async function tetapkanFase({ advance }) {
    const draft = ensureDraft();
    if (!draft) return;
    if (!state.runs[state.caseId].CS) {
      const cs = await withLoading("future-loading", () =>
        window.VSM_SIM.run(state.caseId, caseData().current)
      );
      state.runs[state.caseId].CS = cs;
    }

    draft.seq = (draft.seq || 0) + 1;
    const id = `F${draft.seq}`;
    const scenario = window.VSM_DATA.buildFutureScenario(state.caseId, {
      ...draft,
      id,
      resources: { ...draft.resources },
      policies: { ...draft.policies },
    });
    scenario.id = id;
    scenario.nama = `Fase ${draft.step} · ${scenario.nama.replace(/^FS · /, "")}`;

    const result = await withLoading("future-loading", () =>
      window.VSM_SIM.run(state.caseId, scenario)
    );
    state.built[state.caseId][id] = scenario;
    state.runs[state.caseId][id] = result;
    state.selectedScenario = id;
    state.selectedByCase[state.caseId] = id;
    if (!draft.confirmed) draft.confirmed = {};
    draft.confirmed[draft.step] = true;

    if (advance) {
      if (draft.step >= 3) draft.step = 1;
      else draft.step += 1;
    }

    saveSession();
    window.VSM_STATS?.recordSimulation?.();

    renderPresets();
    showRunResults("future", result);
    renderCompare();
    renderWizard({ skipResults: true });

    showToast(`Skenario ${id} (${scenario.nama}) masuk ke tabel banding.`, {
      actionLabel: "Lihat tabel",
      onAction: () =>
        $("#compare-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }),
    });
  }

  function wizardResetDraft() {
    if (!state.caseId) return;
    state.drafts[state.caseId] = window.VSM_DATA.defaultFutureDraft(state.caseId);
    state.draft = state.drafts[state.caseId];
    saveSession();
    window.VSM_CHARTS.destroy("sens-wizard-sens-chart");
    renderWizard({ skipResults: true });
  }

  function deltaSpan(text, tone) {
    const cls = tone ? `cell-delta ${tone}` : "cell-delta";
    return `<span class="${cls}">${text}</span>`;
  }

  function formatPctDelta(baseVal, curVal, higherIsBetter) {
    if (!baseVal || Math.abs(baseVal) < 1e-9) return "";
    const diff = curVal - baseVal;
    if (Math.abs(diff) < 1e-6) return deltaSpan("0%", "");
    const pct = (diff / baseVal) * 100;
    const sign = pct > 0 ? "+" : "";
    const good = higherIsBetter ? diff > 0 : diff < 0;
    return deltaSpan(`${sign}${window.VSM_DATA.formatNum(pct, 1)}%`, good ? "pos" : "neg");
  }

  function formatLeadDelta(baseLt, curLt) {
    const diff = curLt - baseLt;
    if (Math.abs(diff) < 0.05) return deltaSpan("0,0 jam", "");
    const sign = diff > 0 ? "+" : "";
    const pct = baseLt > 0 ? (diff / baseLt) * 100 : 0;
    const pctSign = pct > 0 ? "+" : "";
    const tone = diff < 0 ? "pos" : "neg";
    return deltaSpan(
      `${sign}${window.VSM_DATA.formatNum(diff, 1)} jam (${pctSign}${window.VSM_DATA.formatNum(pct, 0)}%)`,
      tone
    );
  }

  function formatVaDelta(baseVaPct, curVaPct) {
    const diff = curVaPct - baseVaPct;
    if (Math.abs(diff) < 0.05) return deltaSpan("0,0 pp", "");
    const sign = diff > 0 ? "+" : "";
    return deltaSpan(`${sign}${window.VSM_DATA.formatNum(diff, 1)} pp`, diff > 0 ? "pos" : "neg");
  }

  function formatWipDelta(baseWip, curWip) {
    const diff = curWip - baseWip;
    if (Math.abs(diff) < 0.01) return deltaSpan("0,00", "");
    const sign = diff > 0 ? "+" : "";
    return deltaSpan(`${sign}${window.VSM_DATA.formatNum(diff, 2)}`, diff < 0 ? "pos" : "");
  }

  function renderCompare() {
    const runs = state.runs[state.caseId];
    if (!runs) return;
    const ordered = window.VSM_COACH
      ? window.VSM_COACH.orderedRuns(runs)
      : Object.values(runs);

    if (ordered.length < 1) {
      $("#compare-empty").classList.remove("hidden");
      $("#compare-content").classList.add("hidden");
      return;
    }

    $("#compare-content").classList.remove("hidden");
    if (ordered.length === 1 && !Object.keys(runs).some((k) => k !== "CS")) {
      $("#compare-empty").classList.remove("hidden");
      $("#compare-empty").textContent =
        "Current State sudah ada. Jalankan minimal satu skenario Future State atau Preset untuk membandingkan.";
    } else {
      $("#compare-empty").classList.add("hidden");
    }

    const isPrecast = state.caseId === "precast";
    const f = window.VSM_DATA.formatNum;
    const rp = window.VSM_DATA.formatRp;
    const cs = runs.CS || null;

    const headers = [
      "Skenario",
      isPrecast ? "Prod. (el/jam)" : "Prod. (kolom/hari)",
      "Lead time (jam)",
      "Rasio VA (%)",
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
    const vaKey = (r) => (r.metrics.vaRatio || 0) * 100;

    const prods = ordered.map(prodKey);
    const leads = ordered.map((r) => r.metrics.leadTime);
    const vas = ordered.map(vaKey);
    const prices = ordered.map((r) => r.metrics.unitPrice);

    const multi = ordered.length >= 2;
    const bestProd = Math.max(...prods);
    const worstProd = Math.min(...prods);
    const bestLead = Math.min(...leads);
    const worstLead = Math.max(...leads);
    const bestVa = Math.max(...vas);
    const worstVa = Math.min(...vas);
    const positivePrices = prices.filter((p) => p > 0);
    const bestPrice = positivePrices.length ? Math.min(...positivePrices) : 0;
    const worstPrice = positivePrices.length ? Math.max(...positivePrices) : 0;

    const csProd = cs ? prodKey(cs) : null;
    const csLead = cs ? cs.metrics.leadTime : null;
    const csVa = cs ? vaKey(cs) : null;
    const csWip = cs ? cs.metrics.wipRata : null;
    const csPrice = cs ? cs.metrics.unitPrice : null;

    const tbody = $("#compare-table tbody");
    tbody.innerHTML = ordered
      .map((r) => {
        const isCsRow = r.scenarioId === "CS";
        const p = prodKey(r);
        const va = vaKey(r);
        const pCls =
          multi && bestProd !== worstProd
            ? p === bestProd
              ? "best"
              : p === worstProd
                ? "worst"
                : ""
            : "";
        const lCls =
          multi && bestLead !== worstLead
            ? r.metrics.leadTime === bestLead
              ? "best"
              : r.metrics.leadTime === worstLead
                ? "worst"
                : ""
            : "";
        const vCls =
          multi && bestVa !== worstVa
            ? va === bestVa
              ? "best"
              : va === worstVa
                ? "worst"
                : ""
            : "";
        const prCls =
          multi && bestPrice > 0 && bestPrice !== worstPrice
            ? r.metrics.unitPrice === bestPrice
              ? "best"
              : r.metrics.unitPrice === worstPrice
                ? "worst"
                : ""
            : "";

        const showDelta = !isCsRow && cs;
        return `<tr>
          <td>
            <span class="cell-main">${r.scenarioNama}</span>
            ${isCsRow ? deltaSpan("baseline", "") : ""}
          </td>
          <td class="${pCls}">
            <span class="cell-main">${f(p, 2)}</span>
            ${showDelta ? formatPctDelta(csProd, p, true) : ""}
          </td>
          <td class="${lCls}">
            <span class="cell-main">${f(r.metrics.leadTime, 1)}</span>
            ${showDelta ? formatLeadDelta(csLead, r.metrics.leadTime) : ""}
          </td>
          <td class="${vCls}">
            <span class="cell-main">${f(va, 1)}%</span>
            ${showDelta ? formatVaDelta(csVa, va) : ""}
          </td>
          <td>${f(r.metrics.utilisasi.utama, 1)}</td>
          <td>
            <span class="cell-main">${f(r.metrics.wipRata, 2)}</span>
            ${showDelta ? formatWipDelta(csWip, r.metrics.wipRata) : ""}
          </td>
          <td>${rp(r.metrics.biayaOperasi)}</td>
          <td>${rp(r.metrics.investasi)}</td>
          <td class="${prCls}">
            <span class="cell-main">${rp(r.metrics.unitPrice)}</span>
            ${showDelta ? formatPctDelta(csPrice, r.metrics.unitPrice, false) : ""}
          </td>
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
    state.built[state.caseId] = {};
    state.drafts[state.caseId] = window.VSM_DATA.defaultFutureDraft(state.caseId);
    state.draft = state.drafts[state.caseId];
    state.selectedScenario = null;
    state.selectedByCase[state.caseId] = null;
    saveSession();
    $("#future-results").classList.add("hidden");
    $("#current-results").classList.add("hidden");
    if (state.view === "current") renderCurrentSetup();
    if (state.view === "future") {
      renderPresets();
      renderWizard();
      renderCompare();
    }
    refreshGuide();
    showToast("Hasil simulasi operasi ini telah direset.");
  }

  // Events — delegation agar tetap hidup meski DOM diganti / init terlambat
  function bindUi() {
    restoreSession();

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

      const presetBtn = e.target.closest("[data-preset-id]");
      if (presetBtn) {
        runPresetScenario(presetBtn.dataset.presetId);
        return;
      }

      const vsmModeBtn = e.target.closest("[data-vsm-mode]");
      if (vsmModeBtn) {
        state.vsmCompareMode = vsmModeBtn.dataset.vsmMode === "compare";
        saveSession();
        const curRes =
          state.caseId && state.selectedScenario
            ? state.runs[state.caseId]?.[state.selectedScenario]
            : null;
        syncVsmCompareMode(curRes);
        return;
      }

      const wizStep = e.target.closest("[data-wizard-step]");
      if (wizStep) {
        const draft = ensureDraft();
        if (!draft) return;
        draft.step = Number(wizStep.dataset.wizardStep);
        saveSession();
        renderWizard({ skipResults: true });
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
      if (e.target.closest("#btn-tetapkan-lanjut")) {
        tetapkanFase({ advance: true });
        return;
      }
      if (e.target.closest("#btn-tetapkan-saja")) {
        tetapkanFase({ advance: false });
        return;
      }
      if (e.target.closest("#btn-wizard-reset")) {
        wizardResetDraft();
        return;
      }
      if (e.target.closest("#btn-reset-runs")) {
        resetRuns();
        return;
      }

      const guideToggle = e.target.closest("[data-guide-toggle]");
      if (guideToggle) {
        const next = !window.VSM_COACH.isGuideCollapsed();
        window.VSM_COACH.setGuideCollapsed(next);
        refreshGuide();
        return;
      }

      if (e.target.closest("[data-guide-open]")) {
        window.VSM_COACH.setGuideCollapsed(false);
        if (state.view === "home") {
          const homeGuide = document.querySelector(".guide-home");
          homeGuide?.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          refreshGuide();
          const panel = document.querySelector("#guide-panel");
          panel?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }

      const exportBtn = e.target.closest("[data-export]");
      if (exportBtn) {
        handleExport(exportBtn.dataset.export);
      }
    });

    document.body.addEventListener("change", (e) => {
      const draft = state.draft;
      if (!draft || !state.caseId) return;

      const unlock = e.target.closest("[data-unlock]");
      if (unlock) {
        const key = unlock.dataset.unlock;
        const guide = window.VSM_DATA.FUTURE_GUIDE[state.caseId];
        const maxEdits = guide.maxResourceEdits;
        const set = new Set(draft.unlocked || []);
        if (unlock.checked) {
          if (set.size >= maxEdits && !set.has(key)) {
            unlock.checked = false;
            return;
          }
          set.add(key);
          draft.focusResource = key;
        } else {
          set.delete(key);
          const base = caseData().current;
          draft.resources[key] =
            state.caseId === "insitu" ? base.resources[key] : base[key];
          if (draft.focusResource === key) {
            draft.focusResource = [...set][0] || null;
          }
        }
        draft.unlocked = [...set];
        draft.confirmed = draft.confirmed || {};
        draft.confirmed[1] = false;
        saveSession();
        renderWizard({ skipResults: true });
        return;
      }

      const res = e.target.closest("[data-res]");
      if (res) {
        const key = res.dataset.res;
        const meta = window.VSM_DATA.FUTURE_GUIDE[state.caseId].resources.find(
          (r) => r.key === key
        );
        const v = window.VSM_DATA.clampResource(
          meta,
          res.value,
          draft.resources[key]
        );
        draft.resources[key] = v;
        draft.focusResource = key;
        draft.confirmed = draft.confirmed || {};
        draft.confirmed[1] = false;
        const label = document.querySelector(`[data-res-val="${key}"]`);
        if (label) label.textContent = String(v);
        if (meta.allowed && Number(res.value) !== v) res.value = String(v);
        saveSession();
        scheduleWizardPreview();
        return;
      }

      const policy = e.target.closest("[data-policy]");
      if (policy) {
        draft.policies[policy.dataset.policy] = policy.checked;
        draft.confirmed = draft.confirmed || {};
        draft.confirmed[2] = false;
        saveSession();
        scheduleWizardPreview();
        return;
      }

      const proc = e.target.closest("[data-process]");
      if (proc) {
        draft.processPreset = proc.dataset.process;
        draft.confirmed = draft.confirmed || {};
        draft.confirmed[3] = false;
        saveSession();
        scheduleWizardPreview();
      }
    });

    document.body.addEventListener("input", (e) => {
      const res = e.target.closest("[data-res]");
      if (!res || !state.draft) return;
      const key = res.dataset.res;
      state.draft.focusResource = key;
      const label = document.querySelector(`[data-res-val="${key}"]`);
      if (label) label.textContent = res.value;
      const meta = window.VSM_DATA.FUTURE_GUIDE[state.caseId].resources.find(
        (r) => r.key === key
      );
      if (meta) {
        state.draft.resources[key] = window.VSM_DATA.clampResource(
          meta,
          res.value,
          state.draft.resources[key]
        );
      }
      scheduleWizardPreview();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUi);
  } else {
    bindUi();
  }
})();
