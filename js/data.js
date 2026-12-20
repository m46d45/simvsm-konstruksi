/**
 * Parameter skenario & tabel respons.
 * In-situ current state: data lapangan zona contoh (CT/tunggu/resource/biaya).
 * Precast: Halpin & Riggs Ch.14.3 (Tabel 14.4–14.8) — masih acuan literatur.
 */
window.VSM_DATA = (() => {
  const LABEL = "lihat sumber per kasus";
  const AMORT_HARI = 60;
  const HARGA_SET_BEKISTING = 15_000_000;

  /** CT lapangan: setel & bekisting terpisah; setelBekisting = jumlah keduanya */
  const ctLapangan = {
    rakit: 3.0,
    setel: 0.7,
    bekisting: 3.5,
    inspeksi: 0.4,
    cor: 1.0,
    bongkar: 1.5,
  };
  ctLapangan.setelBekisting = ctLapangan.setel + ctLapangan.bekisting;

  const waitLapangan = { inspeksi: 8, beton: 6, crane: 2 };
  const resLapangan = {
    bekisting: 4,
    crane: 1,
    kruBesi: 4,
    kruBekisting: 3,
    pompa: 1,
  };

  const inSitu = {
    id: "insitu",
    nama: "Kolom Beton In-Situ",
    deskripsi:
      "Operasi pengecoran kolom bertulang pada zona/grid seragam. Produk diam; kru, bekisting, crane, dan pompa yang berpindah. Parameter current state dari data lapangan zona contoh.",
    unit: "kolom",
    zona: 4,
    jamKerjaPerHari: 8,
    hargaSetBekisting: HARGA_SET_BEKISTING,
    outputAktualLapangan: 0.8,
    permintaanZonaKolom: 4,
    hariTaktZona: 2,
    taktJam: 4,
    current: {
      id: "CS",
      nama: "Current State",
      deskripsi:
        "Data lapangan: 4 set bekisting, 4 kru besi, 3 kru bekisting; inspeksi ad-hoc; cor per kolom. Output aktual zona ≈ 0,8 kolom/hari.",
      sumberData: "lapangan",
      investasi: 0,
      resources: { ...resLapangan },
      cycleTimeJam: { ...ctLapangan },
      waitingJam: { ...waitLapangan },
      biayaOperasiHarian: 3_000_000,
      biayaTetapProyek: 0,
      outputAktual: 0.8,
    },
    scenarios: [
      {
        id: "A",
        nama: "Tambah 1 Set Bekisting",
        deskripsi: `Bekisting 5 (investasi 1 set @ ${HARGA_SET_BEKISTING.toLocaleString("id-ID")}). CT & tunggu sama baseline lapangan.`,
        investasi: HARGA_SET_BEKISTING,
        sumberData: "lapangan+skenario",
        resources: { ...resLapangan, bekisting: 5 },
        cycleTimeJam: { ...ctLapangan },
        waitingJam: { inspeksi: 8, beton: 6, crane: 1.6 },
        biayaOperasiHarian: 3_150_000,
        biayaTetapProyek: HARGA_SET_BEKISTING,
      },
      {
        id: "B",
        nama: "Inspeksi Terjadwal + Cor Berkelompok",
        deskripsi:
          "Tunggu inspeksi & beton turun ~70% dari baseline lapangan (8→2,4 jam; 6→1,8 jam). Tanpa investasi alat.",
        investasi: 0,
        sumberData: "lapangan+skenario",
        resources: { ...resLapangan },
        cycleTimeJam: { ...ctLapangan },
        waitingJam: { inspeksi: 2.4, beton: 1.8, crane: 1.5 },
        biayaOperasiHarian: 2_900_000,
        biayaTetapProyek: 0,
        corBerkelompok: true,
      },
      {
        id: "C",
        nama: "Kombinasi A + Pull Fabrikasi",
        deskripsi:
          "Bekisting 5 + tunggu turun + WIP sangkar maks 1 zona. Future state gabungan.",
        investasi: HARGA_SET_BEKISTING,
        sumberData: "lapangan+skenario",
        resources: { ...resLapangan, bekisting: 5 },
        cycleTimeJam: { ...ctLapangan, setel: 0.6, bekisting: 3.2, setelBekisting: 3.8 },
        waitingJam: { inspeksi: 2.0, beton: 1.5, crane: 1.2 },
        biayaOperasiHarian: 3_050_000,
        biayaTetapProyek: HARGA_SET_BEKISTING,
        pullFabrikasi: true,
        wipSangkarMax: 5,
        corBerkelompok: true,
      },
      {
        id: "D",
        nama: "Truck Mixer + Pompa",
        deskripsi:
          "Cor lebih stabil; tunggu beton turun vs baseline. Investasi operasional kecil.",
        investasi: 3_000_000,
        sumberData: "lapangan+skenario",
        resources: { ...resLapangan },
        cycleTimeJam: { ...ctLapangan, cor: 0.8, setelBekisting: ctLapangan.setelBekisting },
        waitingJam: { inspeksi: 6, beton: 2.5, crane: 1.8 },
        biayaOperasiHarian: 3_400_000,
        biayaTetapProyek: 3_000_000,
        corBerkelompok: true,
      },
    ],
  };

  /** Tabel 14.4 — elemen per jam */
  const precastProductivity = {
    2: { 2: 7.98, 4: 12.01, 6: 12.16, 8: 12.15 },
    3: { 2: 7.98, 4: 15.07, 6: 17.02, 8: 17.06 },
    4: { 2: 7.98, 4: 15.5, 6: 18.02, 8: 18.56 },
    5: { 2: 7.98, 4: 15.5, 6: 17.88, 8: 18.01 },
  };

  /** Tabel 14.5 — % waktu kru tersedia (idle) */
  const precastCrewAvailPct = {
    2: { 2: 54, 4: 3, 6: 2, 8: 2 },
    3: { 2: 100, 4: 14, 6: 9, 8: 5 },
    4: { 2: 100, 4: 100, 6: 51, 8: 48 },
    5: { 2: 100, 4: 100, 6: 78, 8: 80 },
  };

  /** Tabel 14.8 — % waktu crane idle */
  const precastCraneIdlePct = {
    2: { 2: 62, 4: 38, 6: 37, 8: 37 },
    3: { 2: 62, 4: 22, 6: 11, 8: 15 },
    4: { 2: 62, 4: 21, 6: 5, 8: 6 },
    5: { 2: 62, 4: 21, 6: 5, 8: 5 },
  };

  /** Tabel 14.6 — delay form: [pull%, clean%, mixPour%] */
  const precastFormDelays = {
    2: {
      2: [0, 0, 0],
      4: [36, 34, 24],
      6: [52, 97, 36],
      8: [69, 97, 39],
    },
    3: {
      2: [0, 0, 0],
      4: [5, 4, 11],
      6: [40, 43, 50],
      8: [62, 45, 86],
    },
    4: {
      2: [0, 0, 0],
      4: [0, 0, 9],
      6: [2, 4, 72],
      8: [10, 13, 100],
    },
    5: {
      2: [0, 0, 0],
      4: [0, 0, 0],
      6: [0, 0, 75],
      8: [1, 2, 100],
    },
  };

  /** Tabel 14.7 — wait cure % */
  const precastWaitCurePct = {
    2: { 2: 6, 4: 5, 6: 8, 8: 9 },
    3: { 2: 6, 4: 16, 6: 22, 8: 26 },
    4: { 2: 6, 4: 19, 6: 75, 8: 65 },
    5: { 2: 6, 4: 19, 6: 83, 8: 87 },
  };

  /** Durasi aktivitas (menit) — Tabel 14.3, mean deterministik */
  const precastActivityMin = {
    mixPour: 30,
    initialSet: 50,
    pullForms: 20,
    loadTunnel: 15,
    steamCure: 120,
    unloadTunnel: 15,
    moveStorage: 25,
    cleanForm: 45,
    batch: 18,
  };

  const precast = {
    id: "precast",
    nama: "Plant Precast Panel",
    deskripsi:
      "Produksi elemen panel di pabrik (Halpin Ch.14.3). Elemen bergerak melalui stasiun; form dan kru adalah variabel kendali.",
    unit: "elemen",
    jamKerjaPerHari: 8,
    kuantitasPerForm: 10,
    current: {
      id: "CS",
      nama: "Current State (2 kru + 2 form)",
      deskripsi:
        "Sistem terkendala form. Output ~7,98 elemen/jam berapa pun jumlah kru tambahan.",
      crews: 2,
      forms: 2,
      investasi: 0,
      biayaOperasiHarianPerKru: 1_200_000,
      biayaOperasiHarianDasar: 3_500_000,
      biayaPerForm: 25_000_000,
    },
    scenarios: [
      {
        id: "P1",
        nama: "Tambah Form → 4 Form",
        deskripsi: "2 kru, 4 form. Produktivitas naik ke ~12 elemen/jam; kru hampir jenuh.",
        crews: 2,
        forms: 4,
        investasi: 50_000_000,
        biayaOperasiHarianPerKru: 1_200_000,
        biayaOperasiHarianDasar: 3_500_000,
        biayaPerForm: 25_000_000,
      },
      {
        id: "P2",
        nama: "3 Kru + 6 Form",
        deskripsi: "Keseimbangan baik: ~17 elemen/jam; utilisasi kru tinggi, crane mulai ketat.",
        crews: 3,
        forms: 6,
        investasi: 100_000_000,
        biayaOperasiHarianPerKru: 1_200_000,
        biayaOperasiHarianDasar: 3_800_000,
        biayaPerForm: 25_000_000,
      },
      {
        id: "P3",
        nama: "4 Kru + 8 Form (puncak)",
        deskripsi: "Puncak tabel Halpin: 18,56 elemen/jam. Crane hampir jenuh (~6% idle).",
        crews: 4,
        forms: 8,
        investasi: 150_000_000,
        biayaOperasiHarianPerKru: 1_200_000,
        biayaOperasiHarianDasar: 4_000_000,
        biayaPerForm: 25_000_000,
      },
      {
        id: "P4",
        nama: "5 Kru + 8 Form",
        deskripsi:
          "Output sedikit turun (18,01) vs 4 kru — interferensi / kendala batch & crane.",
        crews: 5,
        forms: 8,
        investasi: 150_000_000,
        biayaOperasiHarianPerKru: 1_200_000,
        biayaOperasiHarianDasar: 4_200_000,
        biayaPerForm: 25_000_000,
      },
    ],
    tables: {
      productivity: precastProductivity,
      crewAvailPct: precastCrewAvailPct,
      craneIdlePct: precastCraneIdlePct,
      formDelays: precastFormDelays,
      waitCurePct: precastWaitCurePct,
      activityMin: precastActivityMin,
    },
  };

  /** Normalisasi CT: dukung setel+bekisting terpisah atau gabungan */
  function normalizeCycleTime(ct) {
    const c = { ...ct };
    const setel = c.setel != null ? c.setel : 0;
    const bekisting = c.bekisting != null ? c.bekisting : 0;
    if (c.setelBekisting == null) c.setelBekisting = setel + bekisting;
    if (c.setel == null && c.bekisting == null && c.setelBekisting != null) {
      c.setel = c.setelBekisting * 0.2;
      c.bekisting = c.setelBekisting * 0.8;
    }
    return c;
  }

  function processTimeJam(ct) {
    const c = normalizeCycleTime(ct);
    return c.rakit + c.setel + c.bekisting + c.inspeksi + c.cor + c.bongkar;
  }

  /**
   * Panduan ajar Future State — 3 fase berurutan, lalu siklus ulang.
   * Di lapangan urutan lean sering terbalik; di sini tangga belajar dulu.
   */
  const FUTURE_GUIDE = {
    principle:
      "Urutan belajar: Kapasitas → Kebijakan → Proses, lalu ulang (resource sering bisa dikurangi). Di lapangan, lean sering mengutamakan buang waste dulu.",
    steps: [
      {
        id: 1,
        key: "kapasitas",
        title: "1. Kapasitas resource",
        blurb:
          "Geser maksimal 2 resource dalam rentang terbatas sampai utilisasi tidak semuanya jenuh tanpa arah.",
      },
      {
        id: 2,
        key: "kebijakan",
        title: "2. Kebijakan aliran",
        blurb:
          "Kunci resource, lalu uji pengungkit kebijakan (jadwal, batch, pull/WIP). Sering lebih murah daripada tambah alat.",
      },
      {
        id: 3,
        key: "proses",
        title: "3. Struktur proses",
        blurb:
          "Sederhanakan aliran: gabung langkah, hilangkan tunggu ad-hoc, ringkas handoff. Setelah itu balik ke kapasitas.",
      },
    ],
    insitu: {
      maxResourceEdits: 2,
      resources: [
        { key: "bekisting", label: "Set bekisting", min: 3, max: 6, step: 1 },
        { key: "crane", label: "Crane", min: 1, max: 2, step: 1 },
        { key: "kruBesi", label: "Kru besi", min: 2, max: 6, step: 1 },
        {
          key: "kruBekisting",
          label: "Kru bekisting",
          min: 2,
          max: 5,
          step: 1,
        },
      ],
      policies: [
        {
          id: "inspeksiTerjadwal",
          label: "Inspeksi terjadwal",
          desc: "Tunggu inspeksi turun tajam (ad-hoc → jadwal zona).",
        },
        {
          id: "corBerkelompok",
          label: "Cor berkelompok",
          desc: "Satu mobilisasi beton untuk beberapa kolom zona.",
        },
        {
          id: "pullFabrikasi",
          label: "Pull fabrikasi (WIP cap)",
          desc: "Batasi WIP sangkar pada jumlah set bekisting terpilih (CONWIP), tanpa memotong tunggu crane.",
        },
      ],
      processPresets: [
        {
          id: "none",
          label: "Tanpa ubah struktur proses",
          desc: "Urutan stasiun sama seperti current state.",
        },
        {
          id: "gabungSetelBekisting",
          label: "Gabung setel + pasang bekisting",
          desc: "Hilangkan handoff; satu langkah terpadu (~8% lebih cepat).",
        },
        {
          id: "hilangkanTungguAdhoc",
          label: "Hilangkan tunggu inspeksi ad-hoc",
          desc: "Inspeksi menempel takt; tunggu NVA inspeksi hampir nol.",
        },
        {
          id: "ringkasHandoff",
          label: "Ringkas handoff antar stasiun",
          desc: "CT tiap stasiun dipangkas ~10% (standarisasi gerak).",
        },
      ],
    },
    precast: {
      maxResourceEdits: 2,
      resources: [
        { key: "crews", label: "Jumlah kru", min: 2, max: 5, step: 1 },
        {
          key: "forms",
          label: "Jumlah form",
          min: 2,
          max: 8,
          step: 2,
          allowed: [2, 4, 6, 8],
        },
      ],
      policies: [
        {
          id: "prioritasPullForm",
          label: "Prioritas pull & clean form",
          desc: "Kurangi delay pull/clean ×0,55. Jika delay dasar 0%, tetap 0% (tidak menciptakan delay baru).",
        },
        {
          id: "jadwalCuring",
          label: "Jadwal masuk curing",
          desc: "Turunkan antrean tunggu tunnel (koordinasi crane).",
        },
      ],
      processPresets: [
        {
          id: "none",
          label: "Tanpa ubah struktur proses",
          desc: "Aktivitas Halpin tetap.",
        },
        {
          id: "ringkasSiklusForm",
          label: "Ringkas siklus form",
          desc: "CT aktivitas form ×0,90 (asumsi proses). Laju elemen/jam tetap tabel Halpin.",
        },
        {
          id: "gabungCleanReturn",
          label: "Gabung clean + return form",
          desc: "CT clean/return dipendekkan (asumsi proses). Laju tetap tabel Halpin.",
        },
      ],
    },
  };

  function clampResource(meta, value, fallback) {
    let v = Number(value);
    if (Number.isNaN(v)) v = fallback;
    if (meta.allowed) {
      const allowed = meta.allowed;
      let best = allowed[0];
      let bestDist = Math.abs(v - best);
      allowed.forEach((a) => {
        const d = Math.abs(v - a);
        if (d < bestDist) {
          best = a;
          bestDist = d;
        }
      });
      return best;
    }
    v = Math.round(v / (meta.step || 1)) * (meta.step || 1);
    return Math.min(meta.max, Math.max(meta.min, v));
  }

  const caseMap = { insitu: inSitu, precast };

  /** Bangun skenario future dari draft wizard (3 fase). */
  function buildFutureScenario(caseId, draft) {
    const guide = FUTURE_GUIDE[caseId];
    const base = caseMap[caseId]?.current;
    if (!guide || !base) throw new Error("Kasus tidak dikenal");

    if (caseId === "insitu") {
      const R = { ...base.resources };
      guide.resources.forEach((meta) => {
        R[meta.key] = clampResource(meta, draft.resources?.[meta.key], R[meta.key]);
      });

      let CT = normalizeCycleTime({ ...base.cycleTimeJam });
      let W = { ...base.waitingJam };
      const policies = draft.policies || {};
      const preset = draft.processPreset || "none";

      if (policies.inspeksiTerjadwal) W.inspeksi = Math.min(W.inspeksi, 2.4);
      if (policies.corBerkelompok) W.beton = Math.min(W.beton, 1.8);

      let mergeSetelBekisting = false;
      if (preset === "gabungSetelBekisting") {
        mergeSetelBekisting = true;
        CT = normalizeCycleTime({
          ...CT,
          setel: CT.setel,
          bekisting: CT.bekisting,
          setelBekisting: (CT.setel + CT.bekisting) * 0.92,
        });
      }
      if (preset === "hilangkanTungguAdhoc") {
        W.inspeksi = Math.min(W.inspeksi, 0.3);
      }
      if (preset === "ringkasHandoff") {
        CT = normalizeCycleTime({
          rakit: CT.rakit * 0.9,
          setel: CT.setel * 0.9,
          bekisting: CT.bekisting * 0.9,
          inspeksi: CT.inspeksi * 0.9,
          cor: CT.cor * 0.9,
          bongkar: CT.bongkar * 0.9,
        });
      }

      const extraForms = Math.max(0, R.bekisting - base.resources.bekisting);
      const investasi = extraForms * HARGA_SET_BEKISTING;
      const biayaOperasiHarian =
        base.biayaOperasiHarian +
        (R.bekisting - base.resources.bekisting) * 150_000 +
        (R.kruBesi - base.resources.kruBesi) * 80_000 +
        (R.kruBekisting - base.resources.kruBekisting) * 80_000 +
        (R.crane - base.resources.crane) * 200_000;

      const parts = [];
      guide.resources.forEach((meta) => {
        if (R[meta.key] !== base.resources[meta.key]) {
          parts.push(`${meta.label}=${R[meta.key]}`);
        }
      });
      if (policies.inspeksiTerjadwal) parts.push("inspeksi jadwal");
      if (policies.corBerkelompok) parts.push("cor kelompok");
      if (policies.pullFabrikasi) parts.push("pull WIP");
      if (preset !== "none") {
        const p = guide.processPresets.find((x) => x.id === preset);
        parts.push(p ? p.label : preset);
      }

      return {
        id: draft.id || "FS",
        nama: parts.length ? `FS · ${parts.join(" · ")}` : "FS · sama current",
        deskripsi:
          "Skenario future dari wizard ajar (kapasitas → kebijakan → proses).",
        sumberData: "lapangan+wizard",
        investasi,
        resources: R,
        cycleTimeJam: CT,
        waitingJam: W,
        biayaOperasiHarian,
        biayaTetapProyek: investasi,
        corBerkelompok: !!policies.corBerkelompok,
        pullFabrikasi: !!policies.pullFabrikasi,
        wipSangkarMax: policies.pullFabrikasi ? R.bekisting : undefined,
        mergeSetelBekisting,
        processPreset: preset,
        wizardStep: draft.step || 1,
      };
    }

    // precast
    const crewsMeta = guide.resources.find((r) => r.key === "crews");
    const formsMeta = guide.resources.find((r) => r.key === "forms");
    const crews = clampResource(crewsMeta, draft.resources?.crews, base.crews);
    const forms = clampResource(formsMeta, draft.resources?.forms, base.forms);
    const policies = draft.policies || {};
    const preset = draft.processPreset || "none";

    const extraForms = Math.max(0, forms - base.forms);
    const investasi = extraForms * (base.biayaPerForm || 25_000_000);

    const parts = [];
    if (crews !== base.crews) parts.push(`kru=${crews}`);
    if (forms !== base.forms) parts.push(`form=${forms}`);
    if (policies.prioritasPullForm) parts.push("prioritas pull");
    if (policies.jadwalCuring) parts.push("jadwal curing");
    if (preset !== "none") {
      const p = guide.processPresets.find((x) => x.id === preset);
      parts.push(p ? p.label : preset);
    }

    return {
      id: draft.id || "FS",
      nama: parts.length ? `FS · ${parts.join(" · ")}` : "FS · sama current",
      deskripsi:
        "Skenario future wizard (Halpin capacity + kebijakan/proses ilustratif).",
      crews,
      forms,
      investasi,
      biayaOperasiHarianPerKru: base.biayaOperasiHarianPerKru,
      biayaOperasiHarianDasar: base.biayaOperasiHarianDasar,
      biayaPerForm: base.biayaPerForm,
      prioritasPullForm: !!policies.prioritasPullForm,
      jadwalCuring: !!policies.jadwalCuring,
      processPreset: preset,
      wizardStep: draft.step || 1,
    };
  }

  function defaultFutureDraft(caseId) {
    const base = caseMap[caseId].current;
    if (caseId === "insitu") {
      return {
        step: 1,
        resources: { ...base.resources },
        unlocked: [],
        policies: {
          inspeksiTerjadwal: false,
          corBerkelompok: false,
          pullFabrikasi: false,
        },
        processPreset: "none",
        seq: 0,
      };
    }
    return {
      step: 1,
      resources: { crews: base.crews, forms: base.forms },
      unlocked: [],
      policies: { prioritasPullForm: false, jadwalCuring: false },
      processPreset: "none",
      seq: 0,
    };
  }

  return {
    LABEL,
    AMORT_HARI,
    HARGA_SET_BEKISTING,
    FUTURE_GUIDE,
    cases: caseMap,
    normalizeCycleTime,
    processTimeJam,
    buildFutureScenario,
    defaultFutureDraft,
    clampResource,
    formatRp(n) {
      return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(n || 0);
    },
    formatNum(n, digits = 2) {
      if (n == null || Number.isNaN(n)) return "—";
      return Number(n).toLocaleString("id-ID", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
    },
  };
})();
