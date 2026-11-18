/**
 * Parameter skenario & tabel respons.
 * In-situ current state: data lapangan zona contoh (CT/tunggu/resource/biaya).
 * Precast: Halpin & Riggs Ch.14.3 (Tabel 14.4–14.8) — masih acuan literatur.
 */
window.VSM_DATA = (() => {
  const LABEL = "data lapangan / literatur";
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
        wipSangkarMax: 4,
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
      // legacy: satu angka gabungan
      c.setel = c.setelBekisting * 0.2;
      c.bekisting = c.setelBekisting * 0.8;
    }
    return c;
  }

  function processTimeJam(ct) {
    const c = normalizeCycleTime(ct);
    return c.rakit + c.setel + c.bekisting + c.inspeksi + c.cor + c.bongkar;
  }

  return {
    LABEL,
    HARGA_SET_BEKISTING,
    cases: { insitu: inSitu, precast },
    normalizeCycleTime,
    processTimeJam,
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
