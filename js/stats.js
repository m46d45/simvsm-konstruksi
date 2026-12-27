/**
 * Statistik pengunjung & simulasi ringan tanpa database (abacus.jasoncameron.dev).
 * Timeout 5 detik, fallback senyap "—", dan tidak memanggil jaringan di luar browser.
 */
window.VSM_STATS = (() => {
  const BASE = "https://abacus.jasoncameron.dev";
  const NAMESPACE = "simvsm-konstruksi-m46d45";
  const SESSION_KEY = "simvsm-visit-counted";
  const TIMEOUT_MS = 5000;

  function isBrowserEnv() {
    return (
      typeof window !== "undefined" &&
      typeof document !== "undefined" &&
      typeof fetch === "function" &&
      typeof AbortController === "function" &&
      typeof document.addEventListener === "function"
    );
  }

  function formatCount(val) {
    if (typeof val !== "number" || !Number.isFinite(val) || val < 0) return "—";
    return Math.round(val).toLocaleString("id-ID");
  }

  function setDomValue(id, val) {
    if (typeof document === "undefined") return;
    const el = document.getElementById(id);
    if (el) el.textContent = formatCount(val);
  }

  async function requestCount(action, key, { treat404AsZero = false } = {}) {
    if (!isBrowserEnv()) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(`${BASE}/${action}/${NAMESPACE}/${key}`, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.status === 404 && treat404AsZero) return 0;
      if (!res.ok) return null;
      const data = await res.json();
      const value = Number(data?.value);
      return Number.isFinite(value) ? value : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function hasCountedVisit() {
    try {
      return sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      return false;
    }
  }

  function markVisitCounted() {
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  async function init() {
    if (!isBrowserEnv()) return;
    const alreadyCounted = hasCountedVisit();
    let visitPromise;
    if (alreadyCounted) {
      visitPromise = requestCount("get", "visits", { treat404AsZero: true });
    } else {
      markVisitCounted();
      visitPromise = requestCount("hit", "visits");
    }
    const simPromise = requestCount("get", "simulations", {
      treat404AsZero: true,
    });

    const [visits, simulations] = await Promise.all([visitPromise, simPromise]);
    setDomValue("stat-visits", visits);
    setDomValue("stat-simulations", simulations);
  }

  async function recordSimulation() {
    if (!isBrowserEnv()) return null;
    const val = await requestCount("hit", "simulations");
    if (val != null) setDomValue("stat-simulations", val);
    return val;
  }

  if (isBrowserEnv()) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }

  return {
    NAMESPACE,
    BASE,
    TIMEOUT_MS,
    formatCount,
    init,
    recordSimulation,
    isBrowserEnv,
  };
})();
