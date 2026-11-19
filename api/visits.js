/**
 * Penghitung kunjungan gratis, pola yang sama dengan ia-crc (/api/visits).
 * Penyimpanan: Abacus (https://abacus.jasoncameron.dev), tanpa DATABASE_URL
 * dan tanpa Vercel Web Analytics. Kunci terpisah agar tidak menyatu dengan
 * penghitung ia-crc.net/people.
 *
 * POST { visit: true } menambah kunjungan (sekali per sesi browser).
 * POST { visitor: true } menambah pengunjung unik (sekali per browser).
 * GET hanya membaca angka.
 */
const ABACUS = "https://abacus.jasoncameron.dev";

function namespace() {
  const raw = process.env.ABACUS_NAMESPACE || "simvsm-konstruksi";
  const clean = String(raw).replace(/[^a-zA-Z0-9._-]/g, "");
  return clean || "simvsm-konstruksi";
}

async function counter(mode, key) {
  const res = await fetch(`${ABACUS}/${mode}/${namespace()}/${key}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return 0;
  const data = await res.json();
  const n = Number(data.value ?? 0);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

async function visitStats(flags = {}) {
  const [visits, visitors] = await Promise.all([
    counter(flags.visit === true ? "hit" : "get", "visits"),
    counter(flags.visitor === true ? "hit" : "get", "visitors"),
  ]);
  return { visits, visitors };
}

function flagsFromBody(body) {
  let data = body;
  if (Buffer.isBuffer(data)) data = data.toString("utf8");
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      data = {};
    }
  }
  if (!data || typeof data !== "object") data = {};
  return {
    visit: data.visit === true,
    visitor: data.visitor === true,
  };
}

function sendJson(res, status, body, extraHeaders) {
  const json = JSON.stringify(body);
  res.statusCode = status;
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      res.setHeader(key, value);
    }
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(json);
}

async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    sendJson(res, 405, { visits: 0, visitors: 0 }, { Allow: "GET, POST" });
    return;
  }
  try {
    const flags = req.method === "POST" ? flagsFromBody(req.body) : {};
    sendJson(res, 200, await visitStats(flags));
  } catch (err) {
    console.error("visit counter failed", err instanceof Error ? err.message : err);
    sendJson(res, 200, { visits: 0, visitors: 0 });
  }
}

module.exports = handler;
module.exports.visitStats = visitStats;
