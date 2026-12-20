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
    built: {
      insitu: {},
      precast: {},
    },
    draft: null,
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
    const switching = state.caseId !== caseId;
    state.caseId = caseId;
    if (switching || !state.draft) {
      state.draft = window.VSM_DATA.defaultFutureDraft(caseId);
    }
    state.selectedScenario = null;
    setView(phase === "future" ? "future" : "current");
  }

  function ensureDraft() {
    if (!state.caseId) return null;
    if (!state.draft) {
      state.draft = window.VSM_DATA.defaultFutureDraft(state.caseId);
    }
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
      hasRun ? state.runs[state.caseId].CS : null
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
          result
        );
      }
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
    $("#current-status").textContent = "Sudah dijalankan";
    $("#current-status").className = "status-pill done";
    $("#btn-to-future").disabled = false;
    showRunResults("current", result);
    // Setelah run: arahkan perhatian ke interpretasi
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

  let previewTimer = null;

  function renderWizard() {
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

    const lastId = state.selectedScenario;
    if (lastId && state.runs[state.caseId][lastId]) {
      showRunResults("future", state.runs[state.caseId][lastId]);
    } else {
      $("#future-results").classList.add("hidden");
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

      // selected = current policy combo as last synthetic? Mark "kombinasi saat ini"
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
    if (!draft.confirmed) draft.confirmed = {};
    draft.confirmed[draft.step] = true;

    showRunResults("future", result);
    renderCompare();

    if (advance) {
      if (draft.step >= 3) draft.step = 1;
      else draft.step += 1;
    }
    renderWizard();
  }

  function wizardResetDraft() {
    if (!state.caseId) return;
    state.draft = window.VSM_DATA.defaultFutureDraft(state.caseId);
    window.VSM_CHARTS.destroy("sens-wizard-sens-chart");
    renderWizard();
  }

  function renderCompare() {
    const runs = state.runs[state.caseId];
    if (!runs) return;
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
    state.built[state.caseId] = {};
    state.selectedScenario = null;
    $("#future-results").classList.add("hidden");
    $("#current-results").classList.add("hidden");
    if (state.view === "current") renderCurrentSetup();
    if (state.view === "future") {
      renderWizard();
      renderCompare();
    }
    refreshGuide();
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

      const wizStep = e.target.closest("[data-wizard-step]");
      if (wizStep) {
        const draft = ensureDraft();
        if (!draft) return;
        draft.step = Number(wizStep.dataset.wizardStep);
        renderWizard();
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
        renderWizard();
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
        scheduleWizardPreview();
        return;
      }

      const policy = e.target.closest("[data-policy]");
      if (policy) {
        draft.policies[policy.dataset.policy] = policy.checked;
        draft.confirmed = draft.confirmed || {};
        draft.confirmed[2] = false;
        scheduleWizardPreview();
        return;
      }

      const proc = e.target.closest("[data-process]");
      if (proc) {
        draft.processPreset = proc.dataset.process;
        draft.confirmed = draft.confirmed || {};
        draft.confirmed[3] = false;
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
