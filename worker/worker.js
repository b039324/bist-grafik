/**
 * BIST Terminal - Cloudflare Worker (online surum, Paket 1)
 * ---------------------------------------------------------
 * Yerel server.py ile ayni JSON bicimini verir:
 *   GET  /api/health                  Worker ayakta mi (sifresiz)
 *   GET  /api/bars?symbol&interval&range[&adjust=1]
 *   GET  /api/quotes?symbols=A,B,C    (en cok 40 sembol)
 *   GET  /api/state                   cihazlar arasi ayar/portfoy/alarm senkronu (KV)
 *   PUT  /api/state                   { baseRev, data }  -> cakisma varsa 409
 *   /api/ratings                      bu surumde yok: bos yanit
 *   /api/heatmap, /api/scan           Paket 2 (simdilik 501)
 *
 * Gerekli ayarlar (Cloudflare > Worker > Settings):
 *   - Secret   AUTH_PASSWORD   : tek parola (istemci X-Pass basligi ile gonderir)
 *   - KV bind  GRAFIK_KV       : bist-grafik-data adli KV
 *   - (istege bagli) ALLOWED_ORIGIN : ornek https://KULLANICI.github.io  (bos = herkes)
 *
 * Not: Cloudflare ucretsiz planda istek basina 10 ms CPU ve 50 alt istek siniri vardir.
 */

const IST_OFFSET = 3 * 3600;
const OUNCE_GRAM = 31.1034768;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// [temel Yahoo araligi, saniye, gruplama]
const INTERVALS = {
  "1m": ["1m", 60, 1],
  "2m": ["2m", 120, 1],
  "5m": ["5m", 300, 1],
  "10m": ["5m", 300, 2],
  "15m": ["15m", 900, 1],
  "30m": ["30m", 1800, 1],
  "1h": ["60m", 3600, 1],
  "2h": ["60m", 3600, 2],
  "4h": ["60m", 3600, 4],
  "1d": ["1d", 86400, 1],
  "1wk": ["1wk", 604800, 1],
  "1mo": ["1mo", 2592000, 1],
};
const MAX_DAYS = { "1m": 7, "2m": 30, "5m": 30, "15m": 30, "30m": 30, "60m": 730, "1d": null, "1wk": null, "1mo": null };
// Gun ici: Yahoo'nun izin verdigi en genis aralik. Gunluk ve ustu: istenen araliga gore (asagida).
const FETCH_RANGE = { "1m": "7d", "2m": "1mo", "5m": "1mo", "15m": "1mo", "30m": "1mo", "60m": "2y" };
const RANGES = { "1d": 1, "5d": 5, "1mo": 30, "3mo": 91, "6mo": 183, "1y": 365, "5y": 1826, max: null };
const INTRADAY = new Set(["1m", "2m", "5m", "10m", "15m", "30m", "1h", "2h", "4h"]);
const WARMUP_BARS = 500;
const SYNTHETIC_PREFIX = "SYN:";
// Onbellek omru (ms): server.py ile ayni
const TTL_INTRADAY = 15000;
const TTL_DAILY = 25000;
const QUOTE_TTL = 25000;
const SUBREQUEST_LIMIT = 45; // ucretsiz plan siniri 50

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

// ---------------------------------------------------------------------------
// Yardimcilar
// ---------------------------------------------------------------------------
const nowTs = () => Math.floor(Date.now() / 1000);
const round = (x, n) => {
  const f = Math.pow(10, n);
  return Math.round(x * f) / f;
};
const isNum = (v) => typeof v === "number" && isFinite(v);

class HttpError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status || 502;
  }
}

function localDayKey(t) {
  return new Date((t + IST_OFFSET) * 1000).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Yahoo
// ---------------------------------------------------------------------------
function yahooUrl(host, symbol, interval, spec) {
  const sym = encodeURIComponent(symbol).replace(/%3D/g, "=").replace(/%5E/g, "^");
  const q = spec.period1 !== undefined
    ? "period1=" + spec.period1 + "&period2=" + (nowTs() + 86400) + "&interval=" + interval
    : "range=" + spec.range + "&interval=" + interval;
  return "https://" + host + ".finance.yahoo.com/v8/finance/chart/" + sym + "?" + q + "&includePrePost=false&events=div%2Csplit";
}

// ---------------------------------------------------------------------------
// Yahoo hazir fiyat sorgusu (v7/quote): onceki kapanisi Yahoo kendisi verir.
// Cerez + crumb ister; alinamazsa sessizce atlanir ve chart yolu kullanilir.
// ctx.env yoksa (testler) hic calismaz.
// ---------------------------------------------------------------------------
const AUTH_TTL = 6 * 3600 * 1000;
const AUTH_FAIL_BACKOFF = 3 * 60 * 1000;
const V7_TTL = 20000;
const YAUTH = { cookie: null, crumb: null, at: 0, failAt: 0 };
const V7_HEADERS = { "User-Agent": UA, Accept: "application/json,text/plain,*/*", "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" };

function spend(ctx) {
  if (ctx.subrequests >= SUBREQUEST_LIMIT) return false;
  ctx.subrequests++;
  return true;
}

async function yahooAuth(ctx, force) {
  const now = Date.now();
  if (!force && YAUTH.crumb && now - YAUTH.at < AUTH_TTL) return YAUTH;
  if (now - YAUTH.failAt < AUTH_FAIL_BACKOFF) return null;
  try {
    if (!spend(ctx)) return null;
    const r1 = await fetch("https://fc.yahoo.com/", { headers: V7_HEADERS, redirect: "manual" });
    const sc = r1.headers && r1.headers.get ? r1.headers.get("set-cookie") : null;
    const cookie = sc ? sc.split(";")[0] : null;
    if (!cookie) throw new Error("cerez yok");
    if (!spend(ctx)) return null;
    const r2 = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { ...V7_HEADERS, Cookie: cookie } });
    if (!r2.ok) throw new Error("crumb " + r2.status);
    const crumb = (await r2.text()).trim();
    if (!crumb || crumb.length > 40 || /[<\s]/.test(crumb)) throw new Error("crumb gecersiz");
    YAUTH.cookie = cookie; YAUTH.crumb = crumb; YAUTH.at = now; YAUTH.failAt = 0;
    return YAUTH;
  } catch (e) {
    YAUTH.failAt = now;
    return null;
  }
}

// symbols -> { SEMBOL: { prev, price } }; hata/eksik = bos nesne
async function yahooV7(ctx, symbols) {
  const out = {};
  if (!ctx.env || !symbols.length) return out;
  for (let attempt = 0; attempt < 2; attempt++) {
    const auth = await yahooAuth(ctx, attempt > 0);
    if (!auth) return out;
    try {
      if (!spend(ctx)) return out;
      const url = "https://query1.finance.yahoo.com/v7/finance/quote?symbols=" +
        symbols.map((x) => encodeURIComponent(x)).join(",") + "&crumb=" + encodeURIComponent(auth.crumb);
      const res = await fetch(url, { headers: { ...V7_HEADERS, Cookie: auth.cookie } });
      if (res.status === 401 || res.status === 403 || res.status === 429) { YAUTH.at = 0; continue; }
      if (!res.ok) return out;
      const d = await res.json();
      const rows = (d && d.quoteResponse && d.quoteResponse.result) || [];
      rows.forEach((q) => {
        const prev = q && q.regularMarketPreviousClose;
        if (q && q.symbol && isNum(prev) && prev > 0) {
          out[String(q.symbol).toUpperCase()] = { prev: prev, price: isNum(q.regularMarketPrice) ? q.regularMarketPrice : null };
        }
      });
      return out;
    } catch (e) {
      return out;
    }
  }
  return out;
}

// Gecerli onceki kapanis: pozitif ve fiyattan en fazla %60 uzak
function v7Prev(map, symbol, price) {
  const r = map && map[String(symbol).toUpperCase()];
  if (!r || !isNum(r.prev) || r.prev <= 0) return null;
  if (isNum(price) && price > 0 && Math.abs(r.prev - price) / price > 0.6) return null;
  return r.prev;
}

async function yahooChart(ctx, symbol, interval, spec) {
  let last = null;
  for (const host of ["query1", "query2"]) {
    if (ctx.subrequests >= SUBREQUEST_LIMIT) throw new HttpError("Alt istek siniri doldu.", 429);
    ctx.subrequests++;
    let res;
    try {
      res = await fetch(yahooUrl(host, symbol, interval, spec), {
        headers: { "User-Agent": UA, Accept: "application/json,text/plain,*/*", "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" },
      });
    } catch (e) {
      last = new HttpError("Yahoo'ya ulasilamadi: " + (e && e.message ? e.message : e), 502);
      continue;
    }
    if (res.status === 404 || res.status === 400 || res.status === 422) {
      // sembol yok / gecersiz istek: diger sunucuyu denemeye gerek yok
      let desc = "";
      try {
        const j = await res.json();
        desc = (j && j.chart && j.chart.error && j.chart.error.description) || "";
      } catch (e) { /* yoksay */ }
      throw new HttpError(desc || "Veri kaynagi hatasi (" + res.status + ")", 404);
    }
    if (!res.ok) {
      last = new HttpError("Veri kaynagi hatasi (" + res.status + ")", res.status === 429 ? 429 : 502);
      continue;
    }
    const d = await res.json();
    const chart = (d && d.chart) || {};
    if (chart.error) throw new HttpError(chart.error.description || "Yahoo hatasi", 404);
    const results = chart.result || [];
    if (!results.length) throw new HttpError("Veri bulunamadi", 404);
    return results[0];
  }
  throw last || new HttpError("Yahoo'ya ulasilamadi.", 502);
}

// Yahoo sonucunu [t, o, h, l, c, v] listesine cevir (server.py parse_bars ile ayni)
function parseBars(result, adjust) {
  const ts = (result && result.timestamp) || [];
  if (!ts.length) return { bars: [], meta: {} };
  const ind = result.indicators || {};
  const q = (ind.quote && ind.quote[0]) || {};
  const o = q.open || [], h = q.high || [], l = q.low || [], c = q.close || [], v = q.volume || [];
  let adj = null;
  if (adjust) {
    const rows = ind.adjclose || [];
    if (rows.length && rows[0] && typeof rows[0] === "object") adj = rows[0].adjclose || null;
  }
  const at = (arr, i) => (arr && i < arr.length ? arr[i] : null);
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    let cc = at(c, i);
    if (cc === null || cc === undefined) continue;
    let oo = at(o, i), hh = at(h, i), ll = at(l, i);
    if (oo === null || oo === undefined) oo = cc;
    if (hh === null || hh === undefined) hh = Math.max(oo, cc);
    if (ll === null || ll === undefined) ll = Math.min(oo, cc);
    const vv = at(v, i);
    if (adj !== null) {
      const ac = at(adj, i);
      if (ac !== null && ac !== undefined && cc) {
        const f = ac / cc;
        if (f > 0.0001 && f < 100) {
          oo *= f; hh *= f; ll *= f; cc = ac;
        }
      }
    }
    out.push([Math.trunc(ts[i]), +oo, +hh, +ll, +cc, vv === null || vv === undefined ? null : +vv]);
  }
  return { bars: out, meta: result.meta || {} };
}

// Mumlari factor katina grupla (10dk = 5dk x2, 4s = 1s x4)
function aggregate(bars, seconds, factor) {
  if (factor <= 1) return bars.map((b) => b.slice());
  const buckets = new Map();
  const order = [];
  const span = seconds * factor;
  let anchor = null;
  if (seconds >= 3600) {
    const first = new Map();
    for (const b of bars) {
      const day = Math.floor((b[0] + IST_OFFSET) / 86400);
      const tod = (b[0] + IST_OFFSET) - day * 86400;
      if (!first.has(day)) first.set(day, tod);
    }
    if (first.size) {
      const counts = new Map();
      for (const tod of first.values()) counts.set(tod, (counts.get(tod) || 0) + 1);
      let best = null, bestN = -1;
      for (const [tod, n] of counts) {
        // en sik gorulen; esitlikte en kucuk saat
        if (n > bestN || (n === bestN && tod < best)) { best = tod; bestN = n; }
      }
      anchor = best;
    }
  }
  for (const [t, o, h, l, c, v] of bars) {
    let key;
    if (anchor === null) {
      key = t - (t % span);
    } else {
      const start = Math.floor((t + IST_OFFSET) / 86400) * 86400 + anchor;
      key = start + Math.floor((t + IST_OFFSET - start) / span) * span - IST_OFFSET;
    }
    const b = buckets.get(key);
    if (!b) {
      buckets.set(key, [o, h, l, c, v]);
      order.push(key);
    } else {
      b[1] = Math.max(b[1], h);
      b[2] = Math.min(b[2], l);
      b[3] = c;
      if (v !== null) b[4] = (b[4] || 0) + v;
    }
  }
  return order.map((k) => {
    const b = buckets.get(k);
    return [k, b[0], b[1], b[2], b[3], b[4]];
  });
}

// Gram altin = ons altin (USD) * USDTRY / 31.1034768
async function buildSynthetic(ctx, symbol, baseInterval, spec) {
  const name = symbol.slice(SYNTHETIC_PREFIX.length).toUpperCase();
  if (name !== "GRALTIN") throw new HttpError("Bilinmeyen sentetik sembol: " + symbol, 404);
  const [gold, fx] = await Promise.all([
    yahooChart(ctx, "GC=F", baseInterval, spec),
    yahooChart(ctx, "USDTRY=X", baseInterval, spec),
  ]);
  const barsG = parseBars(gold).bars;
  const barsF = parseBars(fx).bars;
  if (!barsG.length || !barsF.length) throw new HttpError("Sentetik veri icin kaynak bos", 502);
  const rate = new Map();
  for (const b of barsF) rate.set(b[0], b[4]);
  const times = barsF.map((b) => b[0]).sort((a, b) => a - b);
  const tol = baseInterval === "1d" || baseInterval === "1wk" || baseInterval === "1mo" ? 6 * 3600 : 7200;
  const nearest = (t) => {
    if (rate.has(t)) return rate.get(t);
    // ikili arama: en yakin; esitlikte once gelen
    let lo = 0, hi = times.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] < t) lo = mid + 1; else hi = mid;
    }
    let best = null, bestD = tol;
    for (const i of [lo - 1, lo]) {
      if (i < 0 || i >= times.length) continue;
      const dd = Math.abs(times[i] - t);
      if (dd < bestD) { bestD = dd; best = rate.get(times[i]); }
    }
    return best;
  };
  const out = [];
  for (const [t, o, h, l, c] of barsG) {
    const r = nearest(t);
    if (r === null || r === undefined) continue;
    out.push([t, (o * r) / OUNCE_GRAM, (h * r) / OUNCE_GRAM, (l * r) / OUNCE_GRAM, (c * r) / OUNCE_GRAM, null]);
  }
  return {
    bars: out,
    meta: { currency: "TRY", instrumentType: "COMMODITY", regularMarketPrice: out.length ? out[out.length - 1][4] : null, synthetic: true },
  };
}

async function downloadSeries(ctx, symbol, baseInterval, adjust, spec) {
  if (symbol.toUpperCase().startsWith(SYNTHETIC_PREFIX)) return buildSynthetic(ctx, symbol, baseInterval, spec);
  return parseBars(await yahooChart(ctx, symbol, baseInterval, spec), adjust);
}

// Istenen aralik icin indirilecek Yahoo kapsami (gosterge isinmasi icin ekstra gecmis dahil)
function fetchSpec(interval, rangeId) {
  const [base] = INTERVALS[interval];
  if (FETCH_RANGE[base]) return { range: FETCH_RANGE[base] };
  const want = RANGES[rangeId];
  if (want === null || want === undefined) return { period1: 0 };
  const extra = base === "1d" ? 900 : base === "1wk" ? WARMUP_BARS * 7 + 60 : WARMUP_BARS * 31 + 120;
  return { period1: Math.max(0, nowTs() - (want + extra) * 86400) };
}

// ---------------------------------------------------------------------------
// Dilimleme / bicimleme / fiyat (server.py ile ayni mantik)
// ---------------------------------------------------------------------------
function sliceRange(bars, interval, rng) {
  if (!bars.length) return { out: bars, info: { clamped: false, availableFrom: null } };
  const [base] = INTERVALS[interval];
  const maxDays = MAX_DAYS[base];
  let wantDays = RANGES[rng];
  if (wantDays === null || wantDays === undefined) wantDays = 1e6;
  let limitDays = maxDays === null || maxDays === undefined ? wantDays : Math.min(wantDays, maxDays);
  if (interval === "1mo" || interval === "1wk") limitDays = wantDays;

  let out;
  if (INTRADAY.has(interval) && (rng === "1d" || rng === "5d")) {
    const days = [...new Set(bars.map((b) => localDayKey(b[0])))].sort();
    const firstDay = days.slice(-wantDays)[0];
    out = bars.filter((b) => localDayKey(b[0]) >= firstDay);
  } else {
    const cutoff = nowTs() - limitDays * 86400;
    out = bars.filter((b) => b[0] >= cutoff);
  }
  if (!out.length) out = bars.slice(-1);
  const clamped = maxDays !== null && maxDays !== undefined && wantDays > maxDays;
  return {
    out,
    info: {
      clamped,
      trimmed: !!(out.length && bars.length && out[0][0] > bars[0][0]),
      availableFrom: out.length ? out[0][0] : null,
      requestedDays: wantDays >= 1e6 ? null : wantDays,
      servedDays: limitDays < 1e6 ? limitDays : null,
      maxDaysForInterval: maxDays === undefined ? null : maxDays,
      totalBars: bars.length,
    },
  };
}

function warmupBars(bars, shown) {
  const start = bars.length - shown.length;
  return bars.slice(Math.max(0, start - WARMUP_BARS), start);
}

function formatBars(bars, interval) {
  const intraday = INTRADAY.has(interval);
  return bars.map(([t, o, h, l, c, v]) => {
    const local = t + IST_OFFSET;
    const tv = intraday ? Math.trunc(t) + IST_OFFSET : new Date(local * 1000).toISOString().slice(0, 10);
    return [tv, round(o, 6), round(h, 6), round(l, 6), round(c, 6), v === null || v === undefined ? null : round(v, 2)];
  });
}

function dailyPrevClose(dailyBars, lastDayKey) {
  if (!dailyBars || !dailyBars.length) return null;
  for (let i = dailyBars.length - 1; i >= 0; i--) {
    if (localDayKey(dailyBars[i][0]) < lastDayKey) return dailyBars[i][4];
  }
  return null;
}

function prevDayClose(bars, interval) {
  const n = bars.length;
  if (n < 2) return null;
  if (!INTRADAY.has(interval)) return bars[n - 2][4];
  const lastDay = localDayKey(bars[n - 1][0]);
  for (let i = n - 2; i >= 0; i--) {
    if (localDayKey(bars[i][0]) !== lastDay) return bars[i][4];
  }
  return bars[0][1] || bars[0][4];
}

function computeQuote(bars, meta, interval, dailyBars, prevOverride) {
  if (!bars.length) return {};
  meta = meta || {};
  const last = bars[bars.length - 1];
  const close = last[4];
  let price = meta.regularMarketPrice;
  if (!isNum(price) || price <= 0) price = close;

  let prev = null;
  if (isNum(prevOverride) && prevOverride > 0 && (!price || Math.abs(prevOverride - price) / price <= 0.6)) prev = prevOverride;
  if (prev === null && interval !== "1d" && dailyBars && dailyBars.length) {
    const ref = INTRADAY.has(interval) ? last[0] : (meta.regularMarketTime || dailyBars[dailyBars.length - 1][0]);
    prev = dailyPrevClose(dailyBars, localDayKey(ref));
  }
  if (!isNum(prev) || prev <= 0) prev = prevDayClose(bars, interval);
  if (!isNum(prev) || prev <= 0) {
    for (const key of ["regularMarketPreviousClose", "previousClose"]) {
      const v = meta[key];
      if (isNum(v) && v > 0 && (!price || Math.abs(v - price) / price <= 0.6)) { prev = v; break; }
    }
  }
  if (!isNum(prev) || prev <= 0) prev = price;

  const change = price - prev;
  const pct = prev ? (change / prev) * 100 : 0;
  const num = (v, fb) => (isNum(v) ? round(v, 6) : round(fb, 6));
  return {
    price: round(price, 6),
    prevClose: round(prev, 6),
    change: round(change, 6),
    changePct: round(pct, 4),
    open: num(meta.regularMarketOpen, last[1]),
    high: num(meta.regularMarketDayHigh, last[2]),
    low: num(meta.regularMarketDayLow, last[3]),
    volume: isNum(meta.regularMarketVolume) ? meta.regularMarketVolume : last[5],
    currency: meta.currency || "TRY",
    marketTime: meta.regularMarketTime === undefined ? null : meta.regularMarketTime,
  };
}

// ---------------------------------------------------------------------------
// Onbellek (isolate bellegi; alt istek ve KV yazma kotasi harcamaz)
// ---------------------------------------------------------------------------
const MEM = new Map();
const INFLIGHT = new Map();
async function memo(key, ttl, loader) {
  const now = Date.now();
  const hit = MEM.get(key);
  if (hit && now - hit.t < ttl) return { value: hit.v, cached: true };
  if (INFLIGHT.has(key)) return { value: await INFLIGHT.get(key), cached: false };
  const p = (async () => {
    const v = await loader();
    MEM.set(key, { t: Date.now(), v });
    if (MEM.size > 80) MEM.delete(MEM.keys().next().value);
    return v;
  })();
  INFLIGHT.set(key, p);
  try {
    return { value: await p, cached: false };
  } finally {
    INFLIGHT.delete(key);
  }
}

// ---------------------------------------------------------------------------
// /api/bars
// ---------------------------------------------------------------------------
const SYMBOL_RE = /^(SYN:[A-Za-z0-9]{1,20}|[A-Za-z0-9.=^_-]{1,24})$/;

async function buildBarsResponse(ctx, symbol, interval, rng, adjust) {
  const [base, seconds, factor] = INTERVALS[interval];
  const ttl = INTRADAY.has(interval) ? TTL_INTRADAY : TTL_DAILY;
  const key = ["bars", symbol, interval, rng, adjust ? 1 : 0].join("|");
  const { value, cached } = await memo(key, ttl, async () => {
    const spec = fetchSpec(interval, rng);
    let { bars, meta } = await downloadSeries(ctx, symbol, base, adjust, spec);
    if (factor > 1) bars = aggregate(bars, seconds, factor);
    // Gun ici ve haftalik/aylik: onceki kapanis gunluk seriden (son gunler yeter)
    let daily = null;
    if (interval !== "1d") {
      try {
        daily = (await downloadSeries(ctx, symbol, "1d", adjust, { range: "1mo" })).bars;
      } catch (e) { daily = null; }
    }
    return { bars, meta, daily, fetched: nowTs() };
  });
  // Yahoo'nun kendi onceki kapanisi (varsa) gunluk cubuktan turetilenin onune gecer
  let v7prev = null;
  if (ctx.env && !symbol.toUpperCase().startsWith(SYNTHETIC_PREFIX)) {
    const m = (await memo("v7|" + symbol, V7_TTL, () => yahooV7(ctx, [symbol]))).value;
    const lastBar = value.bars[value.bars.length - 1];
    const px = (value.meta && value.meta.regularMarketPrice) || (lastBar && lastBar[4]);
    v7prev = v7Prev(m, symbol, px);
  }
  const { out: sliced, info } = sliceRange(value.bars, interval, rng);
  return {
    symbol,
    interval,
    range: rng,
    bars: formatBars(sliced, interval),
    warmup: formatBars(warmupBars(value.bars, sliced), interval),
    quote: computeQuote(value.bars, value.meta || {}, interval, value.daily, v7prev),
    meta: {
      ...(value.meta || {}),
      rangeInfo: info,
      fetchedAt: value.fetched,
      cached,
      adjusted: !!adjust,
      tzOffset: IST_OFFSET,
    },
  };
}

// ---------------------------------------------------------------------------
// /api/quotes
// ---------------------------------------------------------------------------
async function fetchOneQuote(ctx, symbol) {
  const { value } = await memo("quote|" + symbol, QUOTE_TTL, async () => {
    try {
      if (symbol.toUpperCase().startsWith(SYNTHETIC_PREFIX)) {
        const { bars, meta } = await buildSynthetic(ctx, symbol, "1d", { range: "1mo" });
        const q = computeQuote(bars, meta, "1d", null);
        return { s: symbol, price: q.price, change: q.change, changePct: q.changePct };
      }
      const res = await yahooChart(ctx, symbol, "1d", { range: "5d" });
      const meta = res.meta || {};
      const price = meta.regularMarketPrice;
      const daily = parseBars(res).bars;
      let prev = null;
      const marketTime = meta.regularMarketTime || (daily.length ? daily[daily.length - 1][0] : null);
      if (marketTime) prev = dailyPrevClose(daily, localDayKey(marketTime));
      const yp = v7Prev(ctx.v7map, symbol, price);
      if (yp) prev = yp;
      if (!prev) prev = meta.regularMarketPreviousClose || meta.previousClose;
      let pct = meta.regularMarketChangePercent;
      if (!isNum(price)) throw new Error("fiyat yok");
      if (!isNum(prev) || prev <= 0) prev = isNum(pct) ? price / (1 + pct / 100) : price;
      pct = prev ? ((price - prev) / prev) * 100 : 0;
      return { s: symbol, price: round(price, 6), change: round(price - prev, 6), changePct: round(pct, 4), currency: meta.currency || "TRY" };
    } catch (e) {
      return { s: symbol, error: String(e && e.message ? e.message : e).slice(0, 80) };
    }
  });
  return value;
}

async function buildQuotes(ctx, symbols) {
  const out = new Array(symbols.length);
  ctx.v7map = {};
  if (ctx.env) {
    const real = symbols.filter((x) => !x.toUpperCase().startsWith(SYNTHETIC_PREFIX));
    ctx.v7map = (await memo("v7q|" + real.slice().sort().join(","), V7_TTL, () => yahooV7(ctx, real))).value;
  }
  let i = 0;
  const worker = async () => {
    while (i < symbols.length) {
      const k = i++;
      out[k] = await fetchOneQuote(ctx, symbols[k]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, symbols.length) }, worker));
  return out;
}

// ---------------------------------------------------------------------------
// /api/fundamentals: Is Yatirim "gelismis hisse arama" + Yahoo Finance v7/quote yedegi
// ---------------------------------------------------------------------------
const FUND_TTL = 30 * 60 * 1000;
const ISY_BASE = "https://www.isyatirim.com.tr";
const ISY_PAGE = ISY_BASE + "/tr-tr/analiz/hisse/Sayfalar/gelismis-hisse-arama.aspx";
const ISY_SCREEN = ISY_BASE + "/tr-tr/analiz/_Layouts/15/IsYatirim.Website/StockInfo/CompanyInfoAjax.aspx/getScreenerDataNEW";
// kriter no -> alan (borsapy CRITERIA_MAP): 28 cari F/K, 30 cari PD/DD, 422 cari ROE, 33 temettu verimi, 8 piyasa degeri (mn TL)
const FUND_FIELDS = { "28": "pe", "30": "pb", "422": "roe", "33": "dy", "8": "mcap" };
const FUND_CRITERIAS = [["28", "-100000", "100000", "False"], ["30", "-100000", "100000", "False"],
  ["422", "-100000", "100000", "False"], ["33", "-1000", "1000", "False"], ["8", "0", "100000000", "False"]];

function fundNum(v) {
  if (typeof v === "number") return isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\./g, (m, i, str) => (str.indexOf(",") >= 0 ? "" : m)).replace(",", ".");
  if (!t || !/^-?\d+(\.\d+)?$/.test(t)) return null;
  return parseFloat(t);
}

async function buildIsYatirimFundamentals(ctx) {
  const hdr = { "User-Agent": UA, "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" };
  const sig = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined;
  if (!spend(ctx)) throw new HttpError("Alt istek siniri doldu.", 429);
  const page = await fetch(ISY_PAGE, { headers: { ...hdr, Accept: "text/html,application/xhtml+xml,*/*;q=0.8" }, signal: sig });
  let cookies = [];
  if (page.headers && typeof page.headers.getSetCookie === "function") cookies = page.headers.getSetCookie();
  else if (page.headers && page.headers.get && page.headers.get("set-cookie")) cookies = [page.headers.get("set-cookie")];
  const cookie = cookies.map((c) => String(c).split(";")[0]).filter(Boolean).join("; ");
  let digest = "";
  try {
    const m = (await page.text()).match(/id="__REQUESTDIGEST"[^>]*value="([^"]+)"/);
    if (m) digest = m[1];
  } catch (e) { /* digest yoksa dene */ }
  if (!spend(ctx)) throw new HttpError("Alt istek siniri doldu.", 429);
  const res = await fetch(ISY_SCREEN, {
    method: "POST",
    headers: {
      ...hdr, Accept: "application/json, text/javascript, */*; q=0.01", "Content-Type": "application/json; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest", Origin: ISY_BASE, Referer: ISY_PAGE,
      ...(cookie ? { Cookie: cookie } : {}), ...(digest ? { "X-RequestDigest": digest } : {}),
    },
    body: JSON.stringify({ sektor: "", endeks: "", takip: "", oneri: "", criterias: FUND_CRITERIAS, lang: "1055" }),
    signal: sig,
  });
  if (!res.ok) throw new HttpError("Is Yatirim hata verdi (" + res.status + ")", 502);
  const data = await res.json();
  let rows;
  try { rows = JSON.parse((data && data.d) || "[]"); } catch (e) { rows = []; }
  if (!Array.isArray(rows) || !rows.length) throw new HttpError("Is Yatirim bos liste dondurdu.", 502);
  const items = {};
  rows.forEach((r) => {
    const code = String((r && r.Hisse) || "").split(" - ")[0].trim().toUpperCase();
    if (!code) return;
    const o = {};
    let any = false;
    Object.keys(FUND_FIELDS).forEach((id) => {
      const v = fundNum(r[id]);
      if (r[id] !== undefined) any = true;
      o[FUND_FIELDS[id]] = v;
    });
    if (any) items[code] = o;
  });
  if (!Object.keys(items).length) {
    const e = new HttpError("Is Yatirim alanlari eslesmedi.", 502);
    e.debug = { keys: Object.keys(rows[0] || {}), sample: rows[0] };
    throw e;
  }
  return { updated: nowTs(), count: Object.keys(items).length, source: "isyatirim", items, debug: { keys: Object.keys(rows[0] || {}), sample: rows[0] } };
}

async function buildYahooFundamentals(ctx, symbols) {
  if (!ctx.env || !symbols.length) throw new HttpError("Yahoo temel veri icin sembol listesi gerekli.", 502);
  const items = {};
  for (let i = 0; i < symbols.length; i += 40) {
    const chunk = symbols.slice(i, i + 40);
    let rows = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const auth = await yahooAuth(ctx, attempt > 0);
      if (!auth) break;
      if (!spend(ctx)) throw new HttpError("Alt istek siniri doldu.", 429);
      const url = "https://query1.finance.yahoo.com/v7/finance/quote?symbols=" +
        chunk.map((x) => encodeURIComponent(x)).join(",") + "&crumb=" + encodeURIComponent(auth.crumb);
      const res = await fetch(url, { headers: { ...V7_HEADERS, Cookie: auth.cookie } });
      if (res.status === 401 || res.status === 403 || res.status === 429) { YAUTH.at = 0; continue; }
      if (!res.ok) throw new HttpError("Yahoo temel veri hata verdi (" + res.status + ")", 502);
      const d = await res.json();
      rows = (d && d.quoteResponse && d.quoteResponse.result) || [];
      break;
    }
    if (!rows) throw new HttpError("Yahoo Finance oturumu alinamadi.", 502);
    rows.forEach((q) => {
      if (!q || !q.symbol) return;
      const code = String(q.symbol).replace(/\.IS$/i, "").trim().toUpperCase();
      if (!code) return;
      const pe = isNum(q.trailingPE) ? round(q.trailingPE, 2) : (isNum(q.forwardPE) ? round(q.forwardPE, 2) : null);
      const pb = isNum(q.priceToBook) ? round(q.priceToBook, 2) : null;
      const dy = isNum(q.trailingAnnualDividendYield)
        ? round(q.trailingAnnualDividendYield * 100, 2)
        : (isNum(q.dividendYield) ? round(q.dividendYield, 2) : null);
      const mcap = isNum(q.marketCap) ? round(q.marketCap / 1e6, 2) : null;
      items[code] = { pe, pb, roe: null, dy, mcap };
    });
  }
  if (!Object.keys(items).length) throw new HttpError("Yahoo Finance temel veri dondurmedi.", 502);
  return { updated: nowTs(), count: Object.keys(items).length, source: "yahoo", items };
}

async function buildFundamentals(ctx, symbols) {
  let isyErr = null;
  try {
    return await buildIsYatirimFundamentals(ctx);
  } catch (e) {
    isyErr = e;
  }
  if (symbols && symbols.length) {
    return await buildYahooFundamentals(ctx, symbols);
  }
  throw isyErr || new HttpError("Temel veriler alinamadi.", 502);
}

// ---------------------------------------------------------------------------
// Durum senkronu (KV)
// ---------------------------------------------------------------------------
const STATE_KEY = "state";
const STATE_MAX = 900000; // karakter

async function stateGet(env) {
  const raw = await env.GRAFIK_KV.get(STATE_KEY);
  if (!raw) return { rev: 0, updatedAt: null, data: null };
  try {
    const p = JSON.parse(raw);
    return { rev: p.rev || 0, updatedAt: p.updatedAt || null, data: p.data === undefined ? null : p.data };
  } catch (e) {
    return { rev: 0, updatedAt: null, data: null };
  }
}

async function statePut(env, body) {
  if (!body || typeof body !== "object" || !body.data || typeof body.data !== "object" || Array.isArray(body.data)) {
    return { status: 400, body: { error: "data nesne olmali." } };
  }
  const text = JSON.stringify(body.data);
  if (text.length > STATE_MAX) return { status: 413, body: { error: "Veri cok buyuk." } };
  const cur = await stateGet(env);
  const base = Number.isInteger(body.baseRev) ? body.baseRev : 0;
  if (base !== cur.rev) {
    return { status: 409, body: { error: "Sunucudaki surum daha yeni.", rev: cur.rev, updatedAt: cur.updatedAt } };
  }
  const next = { rev: cur.rev + 1, updatedAt: nowTs(), data: body.data };
  await env.GRAFIK_KV.put(STATE_KEY, JSON.stringify(next));
  return { status: 200, body: { ok: true, rev: next.rev, updatedAt: next.updatedAt } };
}

// ---------------------------------------------------------------------------
// Giris noktasi
// ---------------------------------------------------------------------------
function corsHeaders(env, request) {
  const allowed = env && env.ALLOWED_ORIGIN ? String(env.ALLOWED_ORIGIN).trim() : "";
  const origin = request.headers.get("Origin") || "";
  let allow = "*";
  if (allowed) allow = origin && allowed.split(",").map((s) => s.trim()).indexOf(origin) >= 0 ? origin : allowed.split(",")[0].trim();
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Pass",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function safeEq(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const reply = (body, status) => new Response(JSON.stringify(body), { status: status || 200, headers: JSON_HEADERS });

  if (path === "/api/health" || path === "/") {
    return reply({ ok: true, server: "BIST Terminal Worker", kv: !!(env && env.GRAFIK_KV), auth: !!(env && env.AUTH_PASSWORD), time: nowTs() });
  }
  if (!env || !env.AUTH_PASSWORD) return reply({ error: "Sunucu ayari eksik: AUTH_PASSWORD tanimli degil." }, 500);
  if (!safeEq(request.headers.get("X-Pass") || "", String(env.AUTH_PASSWORD))) return reply({ error: "Yetkisiz erisim. Parola hatali." }, 401);

  const ctx = { subrequests: 0, env: env };

  if (path === "/api/state") {
    if (!env.GRAFIK_KV) return reply({ error: "KV (GRAFIK_KV) Worker'a bagli degil." }, 500);
    if (request.method === "GET") return reply(await stateGet(env));
    if (request.method === "PUT") {
      let body = null;
      try { body = await request.json(); } catch (e) { return reply({ error: "Gecersiz JSON." }, 400); }
      const r = await statePut(env, body);
      return reply(r.body, r.status);
    }
    return reply({ error: "Desteklenmeyen metod." }, 405);
  }

  if (request.method !== "GET") return reply({ error: "Desteklenmeyen metod." }, 405);

  if (path === "/api/bars") {
    const symbol = (url.searchParams.get("symbol") || "").trim();
    const interval = (url.searchParams.get("interval") || "1d").trim();
    const rng = (url.searchParams.get("range") || "1y").trim();
    const adjust = ["1", "true", "yes"].indexOf(url.searchParams.get("adjust") || "0") >= 0;
    if (!symbol) return reply({ error: "symbol parametresi gerekli" }, 400);
    if (!SYMBOL_RE.test(symbol)) return reply({ error: "Gecersiz sembol: " + symbol }, 400);
    if (!Object.prototype.hasOwnProperty.call(INTERVALS, interval)) return reply({ error: "Gecersiz interval: " + interval }, 400);
    if (!Object.prototype.hasOwnProperty.call(RANGES, rng)) return reply({ error: "Gecersiz range: " + rng }, 400);
    try {
      return reply(await buildBarsResponse(ctx, symbol, interval, rng, adjust));
    } catch (e) {
      if (e instanceof HttpError) return reply({ error: e.status === 404 ? e.message + " - sembol: " + symbol : "Veri alinamadi: " + e.message }, e.status);
      return reply({ error: "Veri alinamadi: " + (e && e.message ? e.message : e) }, 502);
    }
  }

  if (path === "/api/quotes") {
    const raw = url.searchParams.get("symbols") || "";
    let symbols = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!symbols.length) return reply({ quotes: [] });
    symbols = symbols.slice(0, 40);
    const bad = symbols.find((s) => !SYMBOL_RE.test(s));
    if (bad) return reply({ error: "Gecersiz sembol: " + bad }, 400);
    try {
      return reply({ quotes: await buildQuotes(ctx, symbols) });
    } catch (e) {
      return reply({ error: "Fiyatlar alinamadi: " + (e && e.message ? e.message : e) }, 502);
    }
  }

  if (path === "/api/fundamentals") {
    const rawSyms = (url.searchParams.get("symbols") || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 150);
    const bad = rawSyms.find((s) => !SYMBOL_RE.test(s));
    if (bad) return reply({ error: "Gecersiz sembol: " + bad }, 400);
    const cacheKey = "fundamentals|" + (rawSyms.length ? rawSyms.slice().sort().join(",") : "all");
    try {
      const { value } = await memo(cacheKey, FUND_TTL, () => buildFundamentals(ctx, rawSyms));
      const out = { updated: value.updated, count: value.count, source: value.source || "isyatirim", items: value.items };
      if (url.searchParams.get("debug") && value.debug) out.debug = value.debug;
      return reply(out);
    } catch (e) {
      const body = { error: "Temel veriler alinamadi: " + (e && e.message ? e.message : e) };
      if (e && e.debug) body.debug = e.debug;
      return reply(body, 502);
    }
  }

  if (path === "/api/ratings") {
    const want = (url.searchParams.get("symbol") || "").trim();
    if (want) return reply({ symbol: want, rating: null, available: false });
    return reply({ updated: nowTs(), count: 0, ratings: {} });
  }

  if (path === "/api/heatmap" || path === "/api/scan") {
    return reply({ error: "Bu ozellik online surumde henuz yok (Paket 2)." }, 501);
  }

  return reply({ error: "Bilinmeyen uc nokta: " + path }, 404);
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(env, request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      res = await handle(request, env);
    } catch (e) {
      res = new Response(JSON.stringify({ error: "Sunucu hatasi: " + (e && e.message ? e.message : e) }), { status: 500, headers: JSON_HEADERS });
    }
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  },
};

// Testler icin
export const __test = {
  parseBars, aggregate, sliceRange, warmupBars, formatBars, computeQuote, buildBarsResponse, buildQuotes, YAUTH, yahooV7,
  buildSynthetic, fetchSpec, stateGet, statePut, handle, MEM, localDayKey,
};
