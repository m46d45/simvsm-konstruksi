/**
 * Menampilkan "N pengunjung · M kunjungan" (gaya label SiklOps).
 * Hitungan disimpan lewat /api/visits. Tidak menyentuh simulasi.
 */
(() => {
  const COUNTED_KEY = "simvsm-visitor-counted";
  const SESSION_KEY = "simvsm-visit-session";

  function flag(storage, key) {
    try {
      return !storage.getItem(key);
    } catch {
      return false;
    }
  }

  function mark(storage, key) {
    try {
      storage.setItem(key, "1");
    } catch {
      /* penyimpanan browser bisa ditolak */
    }
  }

  function show(stats) {
    const el = document.getElementById("visit-count");
    if (!el) return;
    const visitors = Number(stats.visitors) || 0;
    const visits = Number(stats.visits) || 0;
    if (visitors <= 0 && visits <= 0) return;
    const fmt = (n) => n.toLocaleString("id-ID");
    el.textContent = `${fmt(visitors)} pengunjung · ${fmt(visits)} kunjungan`;
    el.hidden = false;
  }

  async function load() {
    const recordVisitor = flag(localStorage, COUNTED_KEY);
    const recordVisit = flag(sessionStorage, SESSION_KEY);
    const res = await fetch("/api/visits", {
      method: "POST",
      headers: { "content-type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ visitor: recordVisitor, visit: recordVisit }),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (recordVisitor && Number(data.visitors) > 0) mark(localStorage, COUNTED_KEY);
    if (recordVisit && Number(data.visits) > 0) mark(sessionStorage, SESSION_KEY);
    show(data);
  }

  function start() {
    load().catch(() => undefined);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
