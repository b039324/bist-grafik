/**
 * Borsa Takip - Cloudflare Worker (online surum, Paket 1)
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
  const iv = encodeURIComponent(interval);
  const q = spec.period1 !== undefined
    ? "period1=" + encodeURIComponent(spec.period1) + "&period2=" + (nowTs() + 86400) + "&interval=" + iv
    : "range=" + encodeURIComponent(spec.range) + "&interval=" + iv;
  return "https://" + host + ".finance.yahoo.com/v8/finance/chart/" + sym + "?" + q + "&includePrePost=false&events=div%2Csplit";
}

// ---------------------------------------------------------------------------
// Yahoo hazir fiyat sorgusu (v7/quote): onceki kapanisi Yahoo kendisi verir.
// Cerez + crumb ister; alinamazsa sessizce atlanir ve chart yolu kullanilir.
// ctx.env yoksa (testler) hic calismaz.
// ---------------------------------------------------------------------------
const AUTH_TTL = 6 * 3600 * 1000;
const AUTH_FAIL_BACKOFF = 15 * 1000;
const V7_TTL = 20000;
const YAUTH = { cookie: null, crumb: null, at: 0, failAt: 0 };
const V7_HEADERS = { "User-Agent": UA, Accept: "application/json,text/plain,*/*", "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" };

function timeoutSig(ms) {
  return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(ms)
    : undefined;
}

function spend(ctx) {
  if (ctx.subrequests >= SUBREQUEST_LIMIT) return false;
  ctx.subrequests++;
  return true;
}

async function yahooAuth(ctx, force) {
  const now = Date.now();
  if (!force && YAUTH.crumb && now - YAUTH.at < AUTH_TTL) return YAUTH;
  if (!force && now - YAUTH.failAt < AUTH_FAIL_BACKOFF) return null;
  if (ctx && ctx.authPromise) return await ctx.authPromise;
  let p = null;
  p = (async () => {
    try {
      if (!spend(ctx)) return null;
      const r1 = await fetch("https://fc.yahoo.com/", { headers: V7_HEADERS, redirect: "manual", signal: timeoutSig(8000) });
      let cookies = [];
      if (r1.headers && typeof r1.headers.getSetCookie === "function") cookies = r1.headers.getSetCookie();
      else if (r1.headers && r1.headers.get && r1.headers.get("set-cookie")) cookies = [r1.headers.get("set-cookie")];
      const cookie = cookies.map((c) => String(c).split(";")[0]).filter(Boolean).join("; ");
      if (!cookie) throw new Error("cerez yok");
      let crumb = "";
      for (const host of ["query2", "query1"]) {
        if (!spend(ctx)) break;
        const r2 = await fetch("https://" + host + ".finance.yahoo.com/v1/test/getcrumb", { headers: { ...V7_HEADERS, Cookie: cookie }, signal: timeoutSig(8000) });
        if (!r2.ok) continue;
        const t = (await r2.text()).trim();
        if (t && t.length <= 40 && !/[<\s]/.test(t)) { crumb = t; break; }
      }
      if (!crumb) throw new Error("crumb alinamadi");
      YAUTH.cookie = cookie; YAUTH.crumb = crumb; YAUTH.at = Date.now(); YAUTH.failAt = 0;
      return YAUTH;
    } catch (e) {
      YAUTH.failAt = Date.now();
      return null;
    } finally {
      if (ctx && ctx.authPromise === p) ctx.authPromise = null;
    }
  })();
  if (ctx && p) ctx.authPromise = p;
  try {
    return await p;
  } finally {
    if (ctx && ctx.authPromise === p) ctx.authPromise = null;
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
      const res = await fetch(url, { headers: { ...V7_HEADERS, Cookie: auth.cookie }, signal: timeoutSig(10000) });
      if (res.status === 401 || res.status === 403) { YAUTH.at = 0; continue; }
      if (res.status === 429 || !res.ok) return out;
      const d = await res.json();
      const rows = (d && d.quoteResponse && d.quoteResponse.result) || [];
      rows.forEach((q) => {
        const prev = q && q.regularMarketPreviousClose;
        if (q && q.symbol && isNum(prev) && prev > 0) {
          out[String(q.symbol).toUpperCase()] = {
            prev: prev,
            price: isNum(q.regularMarketPrice) ? q.regularMarketPrice : null,
            vol: isNum(q.regularMarketVolume) ? q.regularMarketVolume : null,
            currency: (q && q.currency) || "TRY",
          };
        }
      });
      return out;
    } catch (e) {
      return out;
    }
  }
  return out;
}

function isIndexSym(symbol, meta) {
  if (meta && String(meta.instrumentType || "").toUpperCase() === "INDEX") return true;
  return /^(\^|X[A-Z0-9]{2,6}\.IS$)/i.test(String(symbol || ""));
}

// Gecerli onceki kapanis: pozitif ve fiyattan en fazla %60 uzak
// Yahoo bazen seans kapanisinda "onceki kapanis" yerine bugunun kapanisini verir (degisim 0 cikar).
// Boyle bir deger supheli sayilir; gunluk cubuktan turetilen onceki kapanis varsa o tercih edilir.
function prevEqualsPrice(prev, price) {
  return isNum(prev) && isNum(price) && price > 0 && Math.abs(prev - price) / price < 1e-7;
}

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
        signal: timeoutSig(10000),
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

// Yahoo ABD tatillerinde (orn. 25 Aralik Noel) canli meta'yi guncellerken gunluk (1d)
// gecmis seriye son BIST seans gununu gec ekleyebilir. Meta tarihi son mumdan yeniyse tamamla.
function appendLatestDailyBar(bars, meta) {
  if (!bars || !bars.length || !meta) return bars;
  const mt = meta.regularMarketTime;
  const price = meta.regularMarketPrice;
  if (!isNum(mt) || mt <= 0 || !isNum(price) || price <= 0) return bars;
  const mDay = localDayKey(mt);
  const lastDay = localDayKey(bars[bars.length - 1][0]);
  if (mDay <= lastDay) return bars;
  const c = +price;
  const o = isNum(meta.regularMarketOpen) && meta.regularMarketOpen > 0 ? +meta.regularMarketOpen : c;
  const h = Math.max(o, c, isNum(meta.regularMarketDayHigh) && meta.regularMarketDayHigh > 0 ? +meta.regularMarketDayHigh : c);
  const l = Math.min(o, c, isNum(meta.regularMarketDayLow) && meta.regularMarketDayLow > 0 ? +meta.regularMarketDayLow : c);
  const v = isNum(meta.regularMarketVolume) && meta.regularMarketVolume >= 0 ? +meta.regularMarketVolume : null;
  bars.push([Math.trunc(mt), o, h, l, c, v]);
  return bars;
}

async function downloadSeries(ctx, symbol, baseInterval, adjust, spec) {
  if (symbol.toUpperCase().startsWith(SYNTHETIC_PREFIX)) return buildSynthetic(ctx, symbol, baseInterval, spec);
  const parsed = parseBars(await yahooChart(ctx, symbol, baseInterval, spec), adjust);
  if (baseInterval === "1d") appendLatestDailyBar(parsed.bars, parsed.meta);
  return parsed;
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

// Yahoo v7 "onceki kapanis" bazen gun donumunden sonra bir seans eski kalir (evvelki gunun kapanisi).
// Gunluk seride son TAMAMLANMIS gunun kapanisina uymayip daha eski bir gunun kapanisina uyuyorsa bayat sayilir.
// (Hicbir gunluk kapanisa uymayan deger bayat sayilmaz: TOASO'da gunluk cubuk yanlisti, v7 dogruydu.)
function v7PrevStale(prev, dailyBars, dayKey) {
  if (!isNum(prev) || prev <= 0 || !dailyBars || dailyBars.length < 2) return false;
  let i = -1;
  for (let k = dailyBars.length - 1; k >= 0; k--) {
    if (localDayKey(dailyBars[k][0]) < dayKey) { i = k; break; }
  }
  if (i < 1) return false;
  const near = (a, b) => isNum(a) && a > 0 && Math.abs(a - b) / b <= 0.0005;
  if (near(dailyBars[i][4], prev)) return false;
  for (let k = i - 1; k >= 0; k--) if (near(dailyBars[k][4], prev)) return true;
  return false;
}

// Onceki kapanisin HANGI GUNE ait oldugunu gun ici mumlar belirler. Yahoo'nun gunluk serisinde dunun mumu
// eksik olabiliyor; o zaman hem gunluk seri hem v7 evvelki gunu gosterip degisimi iki gunluk yapiyordu.
// Resmi deger adaylari (v7, gunluk mum) yalniz o gunun son mumuna uyuyorsa kullanilir (kapanis seansi farki icin %2).
function pickPrevClose(intraBars, dayKey, candidates, price) {
  const days = new Map();
  (intraBars || []).forEach((b) => { const k = localDayKey(b[0]); if (k < dayKey && b[4] > 0) days.set(k, b[4]); });
  if (!days.size) return null;
  const closes = [...days.keys()].sort().map((k) => days.get(k));
  const last = closes.pop();
  for (const v of candidates) {
    if (!isNum(v) || v <= 0) continue;
    // Seans kapanisinda Yahoo bazen bugunun fiyatini onceki kapanis diye verir (degisim 0 cikar)
    if (isNum(price) && price > 0 && prevEqualsPrice(v, price) && Math.abs(last - price) / price > 0.002) continue;
    const diffLast = Math.abs(v - last) / last;
    if (diffLast > 0.02) continue;
    // Yatay hissede onceki gunun 18:05 kapanis fiyati (%0.5 icinde) eski bir gune de yakin olabilir;
    // yalniz >%0.5 sapma varsa VE daha eski bir gunun kapanisiyla birebir ortusuyorsa bayat say.
    if (diffLast > 0.005 && closes.some((o) => Math.abs(v - o) / o <= 0.0005)) continue;
    return v;
  }
  return last;
}

function dailyCloseOn(dailyBars, intraBars, dayKey) {
  let prevDay = null;
  (intraBars || []).forEach((b) => { const k = localDayKey(b[0]); if (k < dayKey && (prevDay === null || k > prevDay)) prevDay = k; });
  const row = (dailyBars || []).find((b) => localDayKey(b[0]) === prevDay);
  return row ? row[4] : null;
}

function computeQuote(bars, meta, interval, dailyBars, prevOverride, trusted) {
  if (!bars.length) return {};
  meta = meta || {};
  const last = bars[bars.length - 1];
  const close = last[4];
  let price = meta.regularMarketPrice;
  if (!isNum(price) || price <= 0) price = close;

  let prev = null;
  if (isNum(prevOverride) && prevOverride > 0 && (!price || Math.abs(prevOverride - price) / price <= 0.6)) prev = prevOverride;
  if (!trusted && prev !== null && prevEqualsPrice(prev, price)) prev = null;   // supheli: gunluk cubuga bak
  if (!trusted && prev !== null && isNum(prevOverride) && prev === prevOverride) {
    const dly = dailyBars && dailyBars.length ? dailyBars : (interval === "1d" ? bars : null);
    const ref = INTRADAY.has(interval) ? last[0] : (meta.regularMarketTime || last[0]);
    if (v7PrevStale(prev, dly, localDayKey(ref))) prev = null;   // bayat v7: gunluk seriden hesapla
  }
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
async function memo(key, ttl, loader) {
  const now = Date.now();
  const hit = MEM.get(key);
  if (hit && now - hit.t < ttl) {
    // Gercek LRU: sicak anahtari sona tasi
    MEM.delete(key);
    MEM.set(key, hit);
    return { value: hit.v, cached: true };
  }
  const v = await loader();
  const bad = v === null || v === undefined || (typeof v === "object" && v.error);
  if (!bad) {
    MEM.delete(key);
    MEM.set(key, { t: Date.now(), v });
    if (MEM.size > 80) MEM.delete(MEM.keys().next().value);
  }
  return { value: v, cached: false };
}

// ---------------------------------------------------------------------------
// /api/bars
// ---------------------------------------------------------------------------
const SYMBOL_RE = /^(SYN:[A-Za-z0-9]{1,20}|[A-Za-z0-9.=^_-]{1,24})$/;

async function buildBarsResponse(ctx, symbol, interval, rng, adjust, skipV7) {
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
  // Yahoo'nun kendi onceki kapanisi (varsa) gunluk cubuktan turetilenin onune gecer.
  // Endekslerde (XU100, XU030, XBANK vb.) Yahoo v7 seans kapanisinda regularMarketPreviousClose'u
  // bugunku kapanisa cekip %0.02-%0.03 hatali degisim urettigi icin endekslerde gunluk mum kullanilir.
  let v7prev = null;
  if (!skipV7 && ctx.env && !symbol.toUpperCase().startsWith(SYNTHETIC_PREFIX) && !isIndexSym(symbol, value.meta)) {
    const m = (await memo("v7|" + symbol, V7_TTL, () => yahooV7(ctx, [symbol]))).value;
    const lastBar = value.bars[value.bars.length - 1];
    const px = (value.meta && value.meta.regularMarketPrice) || (lastBar && lastBar[4]);
    v7prev = v7Prev(m, symbol, px);
  }
  let picked = null;
  if (!skipV7 && !symbol.toUpperCase().startsWith(SYNTHETIC_PREFIX) && value.bars.length) {
    const lastT = value.bars[value.bars.length - 1][0];
    const dayKey = localDayKey((value.meta && value.meta.regularMarketTime) || lastT);
    let intra = INTRADAY.has(interval) ? value.bars : null;
    if (!intra || !intra.some((b) => localDayKey(b[0]) < dayKey)) {
      try {
        intra = (await memo("intra|" + symbol, TTL_INTRADAY, async () =>
          (await downloadSeries(ctx, symbol, "30m", false, { range: "5d" })).bars)).value;
      } catch (e) { intra = null; }
    }
    const official = dailyCloseOn(value.daily || (interval === "1d" ? value.bars : null), intra, dayKey);
    // Gunluk seride onceki seans gunu VARSA eski yol aynen calisir; yalniz eksikse gun ici mumlar belirler
    if (official === null) {
      const pxRef = (value.meta && value.meta.regularMarketPrice) || (value.bars[value.bars.length - 1] && value.bars[value.bars.length - 1][4]);
      const cands = isIndexSym(symbol, value.meta)
        ? [v7prev]
        : [v7prev, value.meta && value.meta.regularMarketPreviousClose, value.meta && value.meta.previousClose];
      picked = pickPrevClose(intra, dayKey, cands, pxRef);
    }
  }
  const { out: sliced, info } = sliceRange(value.bars, interval, rng);
  return {
    symbol,
    interval,
    range: rng,
    bars: formatBars(sliced, interval),
    warmup: formatBars(warmupBars(value.bars, sliced), interval),
    quote: computeQuote(value.bars, value.meta || {}, interval, value.daily, picked || v7prev, !!picked),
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
      const v7row = ctx.v7map && ctx.v7map[String(symbol).toUpperCase()];
      // Tek istek: 30 dakikalik mumlar (fiyat + onceki seans gunu)
      const res = await yahooChart(ctx, symbol, "30m", { range: "5d" });
      const meta = res.meta || {};
      const price = meta.regularMarketPrice;
      const intra = parseBars(res).bars;
      const marketTime = meta.regularMarketTime || (intra.length ? intra[intra.length - 1][0] : null);
      const dayKey = marketTime ? localDayKey(marketTime) : null;
      let prev = null;
      if (dayKey) {
        let candidates;
        if (isIndexSym(symbol, meta)) {
          // Endekste v7 yerine resmi gunluk kapanis (yalniz endeks icin ek istek)
          let idxClose = null;
          try {
            const daily = parseBars(await yahooChart(ctx, symbol, "1d", { range: "5d" })).bars;
            idxClose = dailyCloseOn(daily, intra, dayKey);
          } catch (e) { idxClose = null; }
          candidates = [idxClose];
        } else {
          candidates = [v7Prev(ctx.v7map, symbol, price), meta.regularMarketPreviousClose, meta.previousClose];
        }
        prev = pickPrevClose(intra, dayKey, candidates, price);
      }
      if (!prev) prev = v7Prev(ctx.v7map, symbol, price) || meta.regularMarketPreviousClose || meta.previousClose;
      let pct = meta.regularMarketChangePercent;
      if (!isNum(price)) throw new Error("fiyat yok");
      if (!isNum(prev) || prev <= 0) prev = isNum(pct) ? price / (1 + pct / 100) : price;
      pct = prev ? ((price - prev) / prev) * 100 : 0;
      let vol = 0;
      if (isNum(meta.regularMarketVolume) && meta.regularMarketVolume > 0) vol = meta.regularMarketVolume;
      else if (v7row && isNum(v7row.vol) && v7row.vol > 0) vol = v7row.vol;
      else vol = intra.reduce((t, b) => (localDayKey(b[0]) === dayKey && isNum(b[5]) ? t + b[5] : t), 0);
      const volTl = vol > 0 ? round(vol * price, 2) : 0;
      return { s: symbol, price: round(price, 6), change: round(price - prev, 6), changePct: round(pct, 4), volume: vol > 0 ? Math.round(vol) : 0, volTl, currency: meta.currency || "TRY" };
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
// /api/fundamentals: Yahoo Finance v7/quote (F/K, PD/DD, temettu, piyasa degeri)
// ---------------------------------------------------------------------------
const FUND_TTL = 30 * 60 * 1000;

function yRaw(v) {
  if (isNum(v)) return v;
  if (v && isNum(v.raw)) return v.raw;
  return null;
}

function analystLabelOf(mark, keyStr) {
  const k = String(keyStr || "").toLowerCase();
  if (k.indexOf("strong_buy") >= 0 || k.indexOf("strong buy") >= 0) return "Güçlü Al";
  if (k.indexOf("strong_sell") >= 0 || k.indexOf("strong sell") >= 0) return "Güçlü Sat";
  if (k.indexOf("buy") >= 0) return "Al";
  if (k.indexOf("hold") >= 0) return "Tut";
  if (k.indexOf("underperform") >= 0 || k.indexOf("sell") >= 0) return "Sat";
  if (isNum(mark) && mark > 0) {
    if (mark <= 1.5) return "Güçlü Al";
    if (mark <= 2.5) return "Al";
    if (mark <= 3.5) return "Tut";
    if (mark <= 4.5) return "Sat";
    return "Güçlü Sat";
  }
  return null;
}

async function buildFundamentals(ctx, symbols) {
  if (!ctx.env || !symbols || !symbols.length) {
    throw new HttpError("Yahoo temel veri icin sembol listesi gerekli.", 400);
  }
  const items = {};
  for (let i = 0; i < symbols.length; i += 40) {
    const chunk = symbols.slice(i, i + 40);
    let rows = null;
    let needReauth = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const auth = await yahooAuth(ctx, needReauth);
      needReauth = false;
      if (!auth) break;
      if (!spend(ctx)) throw new HttpError("Alt istek siniri doldu.", 429);
      const host = ["query1", "query2", "query1"][attempt];
      const url = "https://" + host + ".finance.yahoo.com/v7/finance/quote?symbols=" +
        chunk.map((x) => encodeURIComponent(x)).join(",") + "&crumb=" + encodeURIComponent(auth.crumb);
      const res = await fetch(url, { headers: { ...V7_HEADERS, Cookie: auth.cookie }, signal: timeoutSig(10000) });
      if (res.status === 401 || res.status === 403) { YAUTH.at = 0; needReauth = true; continue; }
      if (res.status === 429) continue;
      if (!res.ok) throw new HttpError("Yahoo temel veri hata verdi (" + res.status + ")", 502);
      const d = await res.json();
      rows = (d && d.quoteResponse && d.quoteResponse.result) || [];
      break;
    }
    if (!rows) throw new HttpError("Yahoo Finance oturumu alinamadi veya istek siniri (429).", 502);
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
      const eps = isNum(q.epsTrailingTwelveMonths)
        ? round(q.epsTrailingTwelveMonths, 2)
        : (isNum(q.epsForward) ? round(q.epsForward, 2) : null);
      const h52 = isNum(q.fiftyTwoWeekHighChangePercent)
        ? round(q.fiftyTwoWeekHighChangePercent * 100, 2)
        : (isNum(q.fiftyTwoWeekHigh) && q.fiftyTwoWeekHigh > 0 && isNum(q.regularMarketPrice)
          ? round(((q.regularMarketPrice - q.fiftyTwoWeekHigh) / q.fiftyTwoWeekHigh) * 100, 2)
          : null);
      const rawAr = typeof q.averageAnalystRating === "string" ? q.averageAnalystRating : "";
      const mAr = rawAr.match(/^(\d+(?:\.\d+)?)/);
      const analystMark = mAr ? round(parseFloat(mAr[1]), 2) : null;
      const analyst = analystLabelOf(analystMark, rawAr);
      items[code] = { pe, pb, roe: null, dy, mcap, eps, h52, analyst, analystMark };
    });
  }
  if (!Object.keys(items).length) throw new HttpError("Yahoo Finance temel veri dondurmedi.", 502);
  return { updated: nowTs(), count: Object.keys(items).length, source: "yahoo", items };
}

async function buildYahooRating(ctx, symbol) {
  if (!ctx.env || !symbol) return null;
  if (symbol.toUpperCase().startsWith(SYNTHETIC_PREFIX) || /[=^]/.test(symbol) || /-USD$/i.test(symbol)) return null;
  let fd = null;
  let needReauth = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const auth = await yahooAuth(ctx, needReauth);
    needReauth = false;
    if (!auth) break;
    if (!spend(ctx)) return null;
    const host = ["query2", "query1", "query2"][attempt];
    const url = "https://" + host + ".finance.yahoo.com/v10/finance/quoteSummary/" +
      encodeURIComponent(symbol) + "?modules=financialData&crumb=" + encodeURIComponent(auth.crumb);
    const res = await fetch(url, { headers: { ...V7_HEADERS, Cookie: auth.cookie }, signal: timeoutSig(10000) });
    if (res.status === 401 || res.status === 403) { YAUTH.at = 0; needReauth = true; continue; }
    if (res.status === 429) continue;
    if (!res.ok) return null;
    const d = await res.json();
    fd = d && d.quoteSummary && d.quoteSummary.result && d.quoteSummary.result[0] && d.quoteSummary.result[0].financialData;
    break;
  }
  if (!fd) return null;
  const rawMark = yRaw(fd.recommendationMean);
  const analystMark = rawMark !== null ? round(rawMark, 2) : null;
  const analystLabel = analystLabelOf(analystMark, fd.recommendationKey);
  const rawCnt = yRaw(fd.numberOfAnalystOpinions);
  const analystCount = rawCnt !== null && rawCnt > 0 ? Math.round(rawCnt) : null;
  const targetAvg = yRaw(fd.targetMeanPrice);
  const targetLow = yRaw(fd.targetLowPrice);
  const targetHigh = yRaw(fd.targetHighPrice);
  if (!analystLabel && !analystCount && targetAvg === null) return null;
  return { source: "yahoo", analystLabel, analystMark, analystCount, targetAvg, targetLow, targetHigh };
}

async function buildYahooSummary(ctx, symbol) {
  if (!ctx.env || !symbol) return null;
  if (symbol.toUpperCase().startsWith(SYNTHETIC_PREFIX) || /[=^]/.test(symbol) || /-USD$/i.test(symbol)) return null;
  let res0 = null;
  let needReauth = false;
  const mods = "assetProfile,defaultKeyStatistics,financialData,summaryDetail,majorHoldersBreakdown,price";
  for (let attempt = 0; attempt < 3; attempt++) {
    const auth = await yahooAuth(ctx, needReauth);
    needReauth = false;
    if (!auth) break;
    if (!spend(ctx)) return null;
    const host = ["query2", "query1", "query2"][attempt];
    const url = "https://" + host + ".finance.yahoo.com/v10/finance/quoteSummary/" +
      encodeURIComponent(symbol) + "?modules=" + mods + "&crumb=" + encodeURIComponent(auth.crumb);
    const res = await fetch(url, { headers: { ...V7_HEADERS, Cookie: auth.cookie }, signal: timeoutSig(10000) });
    if (res.status === 401 || res.status === 403) { YAUTH.at = 0; needReauth = true; continue; }
    if (res.status === 429) continue;
    if (!res.ok) return null;
    const d = await res.json();
    res0 = d && d.quoteSummary && d.quoteSummary.result && d.quoteSummary.result[0];
    break;
  }
  if (!res0) return null;
  const ap = res0.assetProfile || {};
  const ks = res0.defaultKeyStatistics || {};
  const fd = res0.financialData || {};
  const sd = res0.summaryDetail || {};
  const mh = res0.majorHoldersBreakdown || {};
  const pr = res0.price || {};
  const first = (a, b) => (a !== null ? a : b);
  return {
    name: pr.longName || pr.shortName || null,
    sector: ap.sector || null,
    industry: ap.industry || null,
    currency: pr.currency || sd.currency || "TRY",
    marketCap: first(yRaw(sd.marketCap), yRaw(pr.marketCap)),
    trailingPE: yRaw(sd.trailingPE),
    forwardPE: first(yRaw(sd.forwardPE), yRaw(ks.forwardPE)),
    priceToBook: yRaw(ks.priceToBook),
    enterpriseToEbitda: yRaw(ks.enterpriseToEbitda),
    profitMargins: first(yRaw(fd.profitMargins), yRaw(ks.profitMargins)),
    operatingMargins: yRaw(fd.operatingMargins),
    returnOnEquity: yRaw(fd.returnOnEquity),
    returnOnAssets: yRaw(fd.returnOnAssets),
    revenueGrowth: yRaw(fd.revenueGrowth),
    earningsGrowth: yRaw(fd.earningsGrowth),
    trailingEps: yRaw(ks.trailingEps),
    forwardEps: yRaw(ks.forwardEps),
    debtToEquity: yRaw(fd.debtToEquity),
    currentRatio: yRaw(fd.currentRatio),
    dividendYield: first(yRaw(sd.trailingAnnualDividendYield), yRaw(sd.dividendYield)),
    payoutRatio: yRaw(sd.payoutRatio),
    heldPercentInstitutions: first(yRaw(mh.institutionsPercentHeld), yRaw(ks.heldPercentInstitutions)),
    heldPercentInsiders: first(yRaw(mh.insidersPercentHeld), yRaw(ks.heldPercentInsiders)),
  };
}

// ---------------------------------------------------------------------------
// /api/news: Google News RSS (Turkce BIST 100 ve sirket haberleri)
// ---------------------------------------------------------------------------
const NEWS_TTL = 5 * 60 * 1000;

function safeCodePoint(cp) {
  if (!isFinite(cp) || cp < 0 || cp > 0x10ffff) return "";
  try { return String.fromCodePoint(cp); } catch (e) { return ""; }
}

function xmlDecode(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => safeCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRssItems(xml, defaultSource) {
  const out = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(xml)) !== null) {
    const block = m[1];
    const tag = (name) => {
      const r = block.match(new RegExp("<" + name + "\\b[^>]*>([\\s\\S]*?)<\\/" + name + ">", "i"));
      return r ? xmlDecode(r[1]) : "";
    };
    let title = tag("title");
    const link = tag("link");
    const source = tag("source") || tag("news:Source") || tag("dc:creator");
    const pub = tag("pubDate") || tag("dc:date");
    if (!title || !link) continue;
    let src = source;
    if (src && title.endsWith(" - " + src)) {
      title = title.slice(0, title.length - src.length - 3).trim();
    } else if (!src) {
      const idx = title.lastIndexOf(" - ");
      if (idx > 15 && title.length - idx < 45) {
        src = title.slice(idx + 3).trim();
        title = title.slice(0, idx).trim();
      }
    }
    const ts = pub ? Math.floor(Date.parse(pub) / 1000) : 0;
    out.push({ title, link, source: src || defaultSource || "Haber", ts: isFinite(ts) && ts > 0 ? ts : 0 });
  }
  return out;
}

function cleanNewsCompany(name) {
  return String(name || "")
    .replace(/\b(T\.A\.S\.|A\.S\.|A\.O\.|T\.A\.Ş\.|A\.Ş\.|SANAYI|SANAYİ|TICARET|TİCARET|VE|TURK|TÜRK|ANONIM|ANONİM|SIRKETI|ŞİRKETİ)\b/gi, " ")
    .replace(/[.,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 3)
    .join(" ");
}

async function fetchTimeout(url, opts, ms) {
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), ms || 4000) : null;
  try {
    return await fetch(url, Object.assign({}, opts || {}, ctl ? { signal: ctl.signal } : {}));
  } finally {
    if (t) clearTimeout(t);
  }
}

async function fetchRssUrl(ctx, url, defaultSource) {
  if (!spend(ctx)) return [];
  const res = await fetchTimeout(url, {
    headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, */*", "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" },
  }, 4500);
  if (!res.ok) return [];
  const xml = await res.text();
  return parseRssItems(xml, defaultSource);
}

async function fetchGoogleNewsRss(ctx, query) {
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=tr&gl=TR&ceid=TR:tr";
  return await fetchRssUrl(ctx, url, "Google News");
}

async function fetchBingNewsRss(ctx, query) {
  const url = "https://www.bing.com/news/search?q=" + encodeURIComponent(query) + "&format=rss&mkt=tr-TR&setlang=tr";
  return await fetchRssUrl(ctx, url, "Bing News");
}

async function fetchYahooNews(ctx, q) {
  if (!spend(ctx)) return [];
  const url = "https://query1.finance.yahoo.com/v1/finance/search?q=" + encodeURIComponent(q) + "&newsCount=20&quotesCount=0";
  const res = await fetch(url, { headers: V7_HEADERS, signal: timeoutSig(8000) });
  if (!res.ok) return [];
  const d = await res.json();
  const list = (d && d.news) || [];
  return list.filter((n) => n && n.title && n.link).map((n) => ({
    title: String(n.title).trim(),
    link: String(n.link),
    source: n.publisher || "Yahoo Finance",
    ts: isNum(n.providerPublishTime) ? Math.floor(n.providerPublishTime) : 0,
  }));
}

function mergeNewsLists(lists) {
  const seen = new Set();
  const merged = [];
  lists.forEach((arr) => (arr || []).forEach((it) => {
    // yalniz http(s) baglanti: javascript:/data: gibi semalar tiklaninca kod calistirabilir
    if (!it || !it.title || !/^https?:\/\//i.test(String(it.link || ""))) return;
    const k = it.title.toLowerCase().slice(0, 70);
    if (seen.has(k)) return;
    seen.add(k);
    merged.push(it);
  }));
  merged.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return merged.slice(0, 40);
}

async function buildNews(ctx, mode, q, code, name, codesList) {
  let gQueries = [];
  let bQueries = [];
  if (q) {
    gQueries = [q + " (hisse OR borsa OR BIST OR şirket) when:30d"];
    bQueries = [q + " borsa hisse"];
  } else if (mode === "stock" && code) {
    const shortName = cleanNewsCompany(name);
    const term = shortName && shortName.toUpperCase() !== code.toUpperCase()
      ? '("' + code + '" OR "' + shortName + '")'
      : '"' + code + '"';
    gQueries = [term + " (hisse OR borsa OR BIST OR KAP) when:30d"];
    bQueries = [code + (shortName ? " " + shortName : "") + " hisse borsa"];
  } else if (mode === "fav" && codesList.length) {
    const slice = codesList.slice(0, 12);
    for (let i = 0; i < slice.length; i += 6) {
      const grp = slice.slice(i, i + 6).map((c) => '"' + c + '"').join(" OR ");
      gQueries.push("(" + grp + ") (hisse OR borsa OR BIST OR KAP) when:14d");
      bQueries.push(slice.slice(i, i + 4).join(" OR ") + " hisse borsa");
    }
  } else {
    gQueries = ['("BIST 100" OR "Borsa İstanbul" OR "KAP") (hisse OR şirket OR bilanço OR temettü) when:7d'];
    bQueries = ["BIST 100 Borsa İstanbul hisse"];
  }

  // 1) Google News RSS
  let provider = "Google News";
  let merged = mergeNewsLists(await Promise.all(gQueries.map((qr) => fetchGoogleNewsRss(ctx, qr).catch(() => []))));

  // 2) Yedek: Bing News Turkce RSS
  if (!merged.length) {
    provider = "Bing News";
    merged = mergeNewsLists(await Promise.all(bQueries.map((qr) => fetchBingNewsRss(ctx, qr).catch(() => []))));
  }

  // 3) Yedek: Dogrudan Turkce Ekonomi RSS (piyasa) veya Yahoo Finance News (hisse)
  if (!merged.length) {
    if (mode === "market" && !q) {
      provider = "Bloomberg HT / Ekonomim";
      const feeds = [
        ["https://www.bloomberght.com/rss", "Bloomberg HT"],
        ["https://www.ekonomim.com/export/rss", "Ekonomim"],
        ["https://www.dunya.com/rss", "Dünya"],
      ];
      merged = mergeNewsLists(await Promise.all(feeds.map(([u, s]) => fetchRssUrl(ctx, u, s).catch(() => []))));
    } else {
      provider = "Yahoo Finance";
      const yq = q || (code ? code + ".IS" : (codesList[0] ? codesList[0] + ".IS" : "XU100.IS"));
      merged = mergeNewsLists([await fetchYahooNews(ctx, yq).catch(() => [])]);
    }
  }

  if (!merged.length) throw new HttpError("Haber kaynaklari su an yanit vermedi, birazdan tekrar deneyin.", 502);
  return { updated: nowTs(), mode, source: provider, query: gQueries[0] || "", count: merged.length, items: merged };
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
// Mobil surum uclari (BIST Mobil PWA uyumlulugu)
// ---------------------------------------------------------------------------
const MOBIL_KV_SPEC = {
  watchlist: "items",
  portfolio: "positions",
  realized: "items",
  portfolio_history: "snapshots",
  crypto_watchlist: "items",
};

const MOBIL_CRYPTO = [
  ["BTC-USD","BTC","Bitcoin"],["ETH-USD","ETH","Ethereum"],["USDT-USD","USDT","Tether"],["XRP-USD","XRP","XRP"],
  ["BNB-USD","BNB","BNB"],["SOL-USD","SOL","Solana"],["USDC-USD","USDC","USD Coin"],["DOGE-USD","DOGE","Dogecoin"],
  ["TRX-USD","TRX","TRON"],["ADA-USD","ADA","Cardano"],["HYPE32196-USD","HYPE","Hyperliquid"],["LINK-USD","LINK","Chainlink"],
  ["AVAX-USD","AVAX","Avalanche"],["XLM-USD","XLM","Stellar"],["SUI20947-USD","SUI","Sui"],["TON-USD","TON","Toncoin"],
  ["BCH-USD","BCH","Bitcoin Cash"],["DOT-USD","DOT","Polkadot"],["LTC-USD","LTC","Litecoin"],["SHIB-USD","SHIB","Shiba Inu"],
  ["HBAR-USD","HBAR","Hedera"],["UNI7083-USD","UNI","Uniswap"],["MNT-USD","MNT","Mantle"],["AAVE-USD","AAVE","Aave"],
  ["NEAR-USD","NEAR","NEAR Protocol"],["APT21794-USD","APT","Aptos"],["ICP-USD","ICP","Internet Computer"],["ETC-USD","ETC","Ethereum Classic"],
  ["CRO-USD","CRO","Cronos"],["XMR-USD","XMR","Monero"],["OKB-USD","OKB","OKB"],["FIL-USD","FIL","Filecoin"],
  ["RENDER-USD","RENDER","Render"],["ATOM-USD","ATOM","Cosmos"],["ARB11841-USD","ARB","Arbitrum"],["VET-USD","VET","VeChain"],
  ["INJ-USD","INJ","Injective"],["OP-USD","OP","Optimism"],["ALGO-USD","ALGO","Algorand"],["SEI-USD","SEI","Sei"],
  ["KAS-USD","KAS","Kaspa"],["ONDO-USD","ONDO","Ondo"],["FET-USD","FET","Fetch.ai"],["TAO22974-USD","TAO","Bittensor"],
  ["TIA-USD","TIA","Celestia"],["WLD-USD","WLD","Worldcoin"],["PEPE24478-USD","PEPE","Pepe"],["DAI-USD","DAI","Dai"],
  ["LEO-USD","LEO","UNUS SED LEO"],["BGB-USD","BGB","Bitget Token"],
];

function mobilSym(s) {
  const t = String(s || "").trim().toUpperCase();
  if (!t) return "";
  if (/[.=^-]/.test(t)) return t;
  return t + ".IS";
}

async function mobilKvGet(env, key) {
  const state = await stateGet(env);
  const d = state.data || {};
  if (key === "watchlist" && Array.isArray(d.favorites)) {
    const meta = d.mobileWatchlistMeta || {};
    return d.favorites.filter((s) => typeof s === "string" && /\.IS$/i.test(s) && !/^XU\d+/i.test(s))
      .map((s) => ({ ...(meta[s] || {}), symbol: s.replace(/\.IS$/i, "").toUpperCase() }));
  }
  if (key === "portfolio" && Array.isArray(d.portfolio)) {
    return d.portfolio.filter((p) => p && typeof p.s === "string" && /\.IS$/i.test(p.s))
      .map((p) => ({ symbol: p.s.replace(/\.IS$/i, "").toUpperCase(), qty: p.qty, cost: p.cost }));
  }
  const shared = { realized: "realized", portfolio_history: "portfolio_history", crypto_watchlist: "crypto_watchlist" };
  if (shared[key] && Array.isArray(d[shared[key]])) return d[shared[key]];
  const raw = await env.GRAFIK_KV.get("mobil:" + key);
  if (raw !== null) {
    try { const arr = JSON.parse(raw); return Array.isArray(arr) ? arr : []; } catch (e) { return []; }
  }
  // Ilk acilista masaustu KV kaydindan favori/portfoy aktar
  if (key === "watchlist" || key === "portfolio") {
    try {
      const st = await stateGet(env);
      const d = st && st.data;
      if (key === "watchlist" && d && Array.isArray(d.favorites)) {
        return d.favorites
          .filter((s) => typeof s === "string" && /\.IS$/i.test(s) && !/^XU\d+/i.test(s))
          .map((s) => ({ symbol: s.replace(/\.IS$/i, "").toUpperCase(), addedAt: Date.now() }));
      }
      if (key === "portfolio" && d && Array.isArray(d.portfolio)) {
        return d.portfolio
          .filter((p) => p && typeof p.s === "string" && p.qty > 0 && p.cost > 0)
          .map((p) => ({ symbol: p.s.replace(/\.IS$/i, "").toUpperCase(), qty: p.qty, cost: p.cost }));
      }
    } catch (e) { /* yoksay */ }
  }
  return [];
}

async function mobilKvPost(env, key, body) {
  const field = MOBIL_KV_SPEC[key];
  const arr = body && Array.isArray(body[field]) ? body[field] : null;
  if (!arr) return { status: 400, body: { error: field + " dizi olmali." } };
  const text = JSON.stringify(arr);
  if (text.length > STATE_MAX) return { status: 413, body: { error: "Veri cok buyuk." } };
  const st = await stateGet(env);
  const data = { ...(st.data || {}) };
  if (key === "watchlist") {
    const other = (Array.isArray(data.favorites) ? data.favorites : [])
      .filter((s) => typeof s === "string" && (!/\.IS$/i.test(s) || /^XU\d+/i.test(s)));
    data.favorites = [...arr.map((x) => x.symbol.toUpperCase() + ".IS"), ...other];
    data.mobileWatchlistMeta = {};
    arr.forEach((x) => { data.mobileWatchlistMeta[x.symbol.toUpperCase() + ".IS"] = x; });
  } else if (key === "portfolio") {
    const old = Array.isArray(data.portfolio) ? data.portfolio : [];
    const other = old.filter((p) => p && typeof p.s === "string" && !/\.IS$/i.test(p.s));
    data.portfolio = [...arr.map((p) => {
      const s = p.symbol.toUpperCase() + ".IS";
      const existing = old.find((x) => x.s === s);
      return { ...existing, id: existing?.id || "p" + crypto.randomUUID(), s, code: p.symbol, qty: p.qty, cost: p.cost };
    }), ...other];
  } else data[key] = arr;
  return await statePut(env, { baseRev: st.rev, data });
}

async function mobilTrade(env, body) {
  const { symbol, qty, price, mode } = body || {};
  if (typeof symbol !== "string" || !/^[A-Z0-9]{1,16}$/.test(symbol) ||
      !isNum(qty) || qty <= 0 || !isNum(price) || price <= 0 || !["buy", "sell"].includes(mode)) {
    return { status: 400, body: { error: "İşlem bilgileri geçersiz." } };
  }
  const st = await stateGet(env);
  const data = { ...(st.data || {}) };
  const positions = Array.isArray(data.portfolio) ? data.portfolio.map((p) => ({ ...p })) :
    (await mobilKvGet(env, "portfolio")).map((p) => ({ id: "p" + crypto.randomUUID(), s: p.symbol + ".IS", code: p.symbol, qty: p.qty, cost: p.cost }));
  const s = symbol + ".IS";
  const p = positions.find((x) => x.s === s);
  if (mode === "buy") {
    if (p) { const total = p.qty + qty; p.cost = (p.qty * p.cost + qty * price) / total; p.qty = total; }
    else positions.push({ id: "p" + crypto.randomUUID(), s, code: symbol, qty, cost: price });
  } else {
    if (!p || qty > p.qty) return { status: 400, body: { error: "Satılabilir miktar yetersiz." } };
    const realized = Array.isArray(data.realized) ? data.realized.slice() : await mobilKvGet(env, "realized");
    realized.push({ symbol, qty, buyCost: p.cost, sellPrice: price, date: Date.now(),
      realizedPnL: qty * (price - p.cost), realizedPct: (price - p.cost) / p.cost * 100 });
    data.realized = realized;
    p.qty -= qty;
    if (p.qty < 1e-9) positions.splice(positions.indexOf(p), 1);
  }
  data.portfolio = positions;
  return await statePut(env, { baseRev: st.rev, data });
}

async function mobilV7Fetch(ctx, ySyms) {
  let rows = null;
  let needReauth = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const auth = await yahooAuth(ctx, needReauth);
    needReauth = false;
    if (!auth) break;
    if (!spend(ctx)) break;
    const host = ["query1", "query2", "query1"][attempt];
    const url = "https://" + host + ".finance.yahoo.com/v7/finance/quote?symbols=" +
      ySyms.map((x) => encodeURIComponent(x)).join(",") + "&crumb=" + encodeURIComponent(auth.crumb);
    const res = await fetch(url, { headers: { ...V7_HEADERS, Cookie: auth.cookie }, signal: timeoutSig(10000) });
    if (res.status === 401 || res.status === 403) { YAUTH.at = 0; needReauth = true; continue; }
    if (res.status === 429) continue;
    if (!res.ok) return null;
    const d = await res.json();
    rows = (d && d.quoteResponse && d.quoteResponse.result) || [];
    break;
  }
  return rows;
}

async function mobilQuoteBatch(ctx, rawSyms) {
  const ySyms = rawSyms.map(mobilSym).filter(Boolean).slice(0, 40);
  if (!ySyms.length) return { quoteResponse: { result: [] } };
  const key = "mqb|" + ySyms.slice().sort().join(",");
  const { value } = await memo(key, V7_TTL, async () => {
    let rows = [];
    try { rows = (await mobilV7Fetch(ctx, ySyms)) || []; } catch (e) { /* grafik yolunu dene */ }
    const found = new Set(rows.map((q) => String(q.symbol).toUpperCase()));
    const missing = ySyms.filter((s) => !found.has(s.toUpperCase()));
    if (!missing.length) return { quoteResponse: { result: rows } };
    // Yedek: chart tabanli buildQuotes
    const qs = await buildQuotes(ctx, missing);
    const fallback = qs.filter((q) => q && !q.error && isNum(q.price)).map((q) => ({
      symbol: q.s,
      shortName: q.s.replace(/\.IS$/i, ""),
      regularMarketPrice: q.price,
      regularMarketChangePercent: q.changePct,
      regularMarketPreviousClose: isNum(q.change) ? q.price - q.change : q.price,
      regularMarketVolume: q.volume || 0,
    }));
    return { quoteResponse: { result: [...rows, ...fallback] } };
  });
  return value;
}

async function mobilQuoteSummary(ctx, rawSym) {
  const sym = mobilSym(rawSym);
  if (!sym) throw new HttpError("symbol gerekli", 400);
  const { value } = await memo("mqs|" + sym, 10 * 60 * 1000, async () => {
    const mods = "summaryDetail,defaultKeyStatistics,financialData,price,assetProfile";
    let needReauth = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const auth = await yahooAuth(ctx, needReauth);
      needReauth = false;
      if (!auth) break;
      if (!spend(ctx)) throw new HttpError("Alt istek siniri doldu.", 429);
      const host = ["query2", "query1", "query2"][attempt];
      const url = "https://" + host + ".finance.yahoo.com/v10/finance/quoteSummary/" +
        encodeURIComponent(sym) + "?modules=" + mods + "&crumb=" + encodeURIComponent(auth.crumb);
      const res = await fetch(url, { headers: { ...V7_HEADERS, Cookie: auth.cookie }, signal: timeoutSig(10000) });
      if (res.status === 401 || res.status === 403) { YAUTH.at = 0; needReauth = true; continue; }
      if (res.status === 429) continue;
      if (!res.ok) throw new HttpError("Yahoo hata (" + res.status + ")", 502);
      return await res.json();
    }
    throw new HttpError("Yahoo quoteSummary alinamadi.", 502);
  });
  return value;
}

const MOBIL_RANGES = new Set(["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max"]);
const MOBIL_INTERVALS = new Set(["1m", "2m", "5m", "15m", "30m", "60m", "90m", "1h", "1d", "5d", "1wk", "1mo", "3mo"]);

async function mobilChart(ctx, rawSym, rng, interval) {
  const sym = mobilSym(rawSym);
  if (!sym) throw new HttpError("symbol gerekli", 400);
  const rClean = String(rng || "1y").trim().toLowerCase();
  const iClean = String(interval || "1d").trim().toLowerCase();
  if (!MOBIL_RANGES.has(rClean)) throw new HttpError("Gecersiz range: " + rClean, 400);
  if (!MOBIL_INTERVALS.has(iClean)) throw new HttpError("Gecersiz interval: " + iClean, 400);
  const ttl = iClean === "1d" || iClean === "1wk" || iClean === "1mo" ? 60000 : 20000;
  const { value } = await memo("mch|" + sym + "|" + rClean + "|" + iClean, ttl, async () => {
    const res = await yahooChart(ctx, sym, iClean, { range: rClean });
    return { chart: { result: [res] } };
  });
  return value;
}

async function mobilFx(ctx) {
  const { value } = await memo("mfx", 30000, async () => {
    const qs = await buildQuotes(ctx, ["USDTRY=X", "EURTRY=X"]);
    const map = {};
    qs.forEach((q) => { if (q && q.s && !q.error && isNum(q.price)) map[q.s] = q; });
    const rates = [];
    if (map["USDTRY=X"]) rates.push({ pair: "USDTRY", price: map["USDTRY=X"].price, changePct: map["USDTRY=X"].changePct });
    if (map["EURTRY=X"]) rates.push({ pair: "EURTRY", price: map["EURTRY=X"].price, changePct: map["EURTRY=X"].changePct });
    if (!rates.length) throw new HttpError("Kur verisi alinamadi.", 502);
    return { rates };
  });
  return value;
}

async function mobilCommodities(ctx) {
  const { value } = await memo("mcom", 30000, async () => {
    const qs = await buildQuotes(ctx, ["BZ=F", "GC=F", "USDTRY=X"]);
    const map = {};
    qs.forEach((q) => { if (q && q.s && !q.error && isNum(q.price)) map[q.s] = q; });
    const items = [];
    if (map["BZ=F"]) items.push({ id: "brent", price: map["BZ=F"].price, changePct: map["BZ=F"].changePct });
    if (map["GC=F"]) items.push({ id: "gold_oz", price: map["GC=F"].price, changePct: map["GC=F"].changePct });
    if (map["GC=F"] && map["USDTRY=X"]) {
      const g = map["GC=F"], u = map["USDTRY=X"];
      const gr = (g.price * u.price) / OUNCE_GRAM;
      const gPrev = isNum(g.change) ? g.price - g.change : g.price;
      const uPrev = isNum(u.change) ? u.price - u.change : u.price;
      const grPrev = (gPrev * uPrev) / OUNCE_GRAM;
      const grPct = grPrev > 0 ? ((gr - grPrev) / grPrev) * 100 : 0;
      items.push({ id: "gold_gr", price: round(gr, 2), changePct: round(grPct, 2) });
    }
    return { items };
  });
  return value;
}

async function mobilCrypto(ctx) {
  const { value } = await memo("mcrypto", 30000, async () => {
    const allSyms = MOBIL_CRYPTO.map((x) => x[0]);
    const [p1, p2, fx] = await Promise.all([
      mobilV7Fetch(ctx, allSyms.slice(0, 25)),
      mobilV7Fetch(ctx, allSyms.slice(25)),
      mobilFx(ctx).catch(() => null),
    ]);
    const bySym = {};
    (p1 || []).concat(p2 || []).forEach((q) => {
      if (q && q.symbol && isNum(q.regularMarketPrice)) bySym[String(q.symbol).toUpperCase()] = q;
    });
    const coins = [];
    MOBIL_CRYPTO.forEach(([ys, sym, name], idx) => {
      const q = bySym[ys.toUpperCase()];
      if (!q) return;
      coins.push({
        id: ys.toLowerCase(),
        sym,
        name: q.shortName ? q.shortName.replace(/\s+USD$/i, "") : name,
        rank: idx + 1,
        price: q.regularMarketPrice,
        chg24: isNum(q.regularMarketChangePercent) ? q.regularMarketChangePercent : 0,
        vol: isNum(q.regularMarketVolume) ? q.regularMarketVolume : 0,
      });
    });
    if (!coins.length) throw new HttpError("Kripto verisi alinamadi.", 502);
    const usdRow = fx && fx.rates && fx.rates.find((r) => r.pair === "USDTRY");
    return { usdtry: usdRow ? usdRow.price : null, coins };
  });
  return value;
}

async function mobilCryptoChart(ctx, id, sym) {
  let ys = "";
  const idUp = String(id || "").trim().toUpperCase();
  const symUp = String(sym || "").trim().toUpperCase();
  if (/-USD$/.test(idUp)) ys = idUp;
  else {
    const hit = MOBIL_CRYPTO.find((x) => x[1] === symUp || x[0].toLowerCase() === String(id || "").toLowerCase());
    ys = hit ? hit[0] : (symUp ? symUp + "-USD" : idUp + "-USD");
  }
  return await mobilChart(ctx, ys, "1y", "1d");
}

async function mobilMChart(ctx, id) {
  const k = String(id || "").toLowerCase();
  const direct = { usdtry: "USDTRY=X", eurtry: "EURTRY=X", brent: "BZ=F", gold: "GC=F" };
  if (direct[k]) return await mobilChart(ctx, direct[k], "1y", "1d");
  if (k === "gram") {
    const { value } = await memo("mch|gram", 60000, async () => {
      const { bars, meta } = await buildSynthetic(ctx, "SYN:GRALTIN", "1d", { range: "1y" });
      const ts = [], o = [], h = [], l = [], c = [], v = [];
      bars.forEach((b) => { ts.push(b[0]); o.push(b[1]); h.push(b[2]); l.push(b[3]); c.push(b[4]); v.push(0); });
      return { chart: { result: [{ meta, timestamp: ts, indicators: { quote: [{ open: o, high: h, low: l, close: c, volume: v }] } }] } };
    });
    return value;
  }
  throw new HttpError("Bilinmeyen piyasa: " + id, 400);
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
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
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
    return reply({ ok: true, server: "Borsa Takip Worker", surum: "2026-12-24", kv: !!(env && env.GRAFIK_KV), auth: !!(env && env.AUTH_PASSWORD), time: nowTs() });
  }
  if (!env || !env.AUTH_PASSWORD) return reply({ error: "Sunucu ayari eksik: AUTH_PASSWORD tanimli degil." }, 500);
  if (!safeEq(request.headers.get("X-Pass") || "", String(env.AUTH_PASSWORD))) return reply({ error: "Yetkisiz erisim. Parola hatali." }, 401);

  const ctx = { subrequests: 0, env: env };

  if (path === "/api/state") {
    if (!env.GRAFIK_KV) return reply({ error: "KV (GRAFIK_KV) Worker'a bagli degil." }, 500);
    if (request.method === "GET") return reply(await stateGet(env));
    if (request.method === "PUT") {
      if (Number(request.headers.get("content-length") || 0) > 1048576) return reply({ error: "Veri cok buyuk." }, 413);
      let body = null;
      try { body = await request.json(); } catch (e) { return reply({ error: "Gecersiz JSON." }, 400); }
      const r = await statePut(env, body);
      return reply(r.body, r.status);
    }
    return reply({ error: "Desteklenmeyen metod." }, 405);
  }

  // Mobil KV uclari: /api/watchlist, /api/portfolio, /api/realized, /api/portfolio_history, /api/crypto_watchlist
  if (path === "/api/trade" && request.method === "POST") {
    if (!env.GRAFIK_KV) return reply({ error: "KV bağlı değil." }, 500);
    let body;
    try { body = await request.json(); } catch (e) { return reply({ error: "Geçersiz JSON." }, 400); }
    const result = await mobilTrade(env, body);
    return reply(result.body, result.status);
  }
  const mKvKey = path.indexOf("/api/") === 0 ? path.slice(5) : "";
  if (Object.prototype.hasOwnProperty.call(MOBIL_KV_SPEC, mKvKey)) {
    if (!env.GRAFIK_KV) return reply({ error: "KV (GRAFIK_KV) Worker'a bagli degil." }, 500);
    if (request.method === "GET") return reply(await mobilKvGet(env, mKvKey));
    if (request.method === "POST") {
      if (Number(request.headers.get("content-length") || 0) > 1048576) return reply({ error: "Veri cok buyuk." }, 413);
      let body = null;
      try { body = await request.json(); } catch (e) { return reply({ error: "Gecersiz JSON." }, 400); }
      const r = await mobilKvPost(env, mKvKey, body);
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
      const skipV7 = url.searchParams.get("nov7") === "1";
      return reply(await buildBarsResponse(ctx, symbol, interval, rng, adjust, skipV7));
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
      const out = { updated: value.updated, count: value.count, source: value.source || "yahoo", items: value.items };
      if (url.searchParams.get("debug") && value.debug) out.debug = value.debug;
      return reply(out);
    } catch (e) {
      const body = { error: "Temel veriler alinamadi: " + (e && e.message ? e.message : e) };
      if (e && e.debug) body.debug = e.debug;
      return reply(body, 502);
    }
  }

  if (path === "/api/summary") {
    const sym = (url.searchParams.get("symbol") || "").trim();
    if (!sym || !SYMBOL_RE.test(sym)) return reply({ error: "Gecersiz sembol: " + sym }, 400);
    try {
      const { value } = await memo("summary|" + sym.toUpperCase(), FUND_TTL, () => buildYahooSummary(ctx, sym));
      return reply({ symbol: sym, summary: value, available: !!value, source: "yahoo" });
    } catch (e) {
      return reply({ symbol: sym, summary: null, available: false });
    }
  }

  if (path === "/api/news") {
    const mode = (url.searchParams.get("mode") || "market").trim().toLowerCase();
    const q = (url.searchParams.get("q") || "").trim().slice(0, 80);
    const code = (url.searchParams.get("code") || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    const name = (url.searchParams.get("name") || "").trim().slice(0, 80);
    const codesList = (url.searchParams.get("codes") || "").split(",").map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, "")).filter(Boolean).slice(0, 12);
    const ckey = ["news", mode, q, code, codesList.slice().sort().join(",")].join("|");
    try {
      const { value } = await memo(ckey, NEWS_TTL, () => buildNews(ctx, mode, q, code, name, codesList));
      return reply(value);
    } catch (e) {
      return reply({ error: "Haberler alinamadi: " + (e && e.message ? e.message : e) }, 502);
    }
  }

  if (path === "/api/ratings") {
    const want = (url.searchParams.get("symbol") || "").trim();
    if (want) {
      if (!SYMBOL_RE.test(want)) return reply({ error: "Gecersiz sembol: " + want }, 400);
      try {
        const { value } = await memo("rating|" + want.toUpperCase(), FUND_TTL, () => buildYahooRating(ctx, want));
        return reply({ symbol: want, rating: value, available: !!value, source: "yahoo" });
      } catch (e) {
        return reply({ symbol: want, rating: null, available: false });
      }
    }
    return reply({ updated: nowTs(), count: 0, ratings: {} });
  }

  if (path === "/api/quotebatch") {
    const syms = (url.searchParams.get("symbols") || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 40);
    try { return reply(await mobilQuoteBatch(ctx, syms)); }
    catch (e) { return reply({ error: "Fiyatlar alinamadi: " + (e && e.message ? e.message : e) }, 502); }
  }
  if (path === "/api/quote") {
    try { return reply(await mobilQuoteSummary(ctx, url.searchParams.get("symbol") || "")); }
    catch (e) { return reply({ error: "Ozet alinamadi: " + (e && e.message ? e.message : e) }, e instanceof HttpError ? e.status : 502); }
  }
  if (path === "/api/chart") {
    const sym = url.searchParams.get("symbol") || "";
    const rng = url.searchParams.get("range") || "1y";
    const iv = url.searchParams.get("interval") || "1d";
    try { return reply(await mobilChart(ctx, sym, rng, iv)); }
    catch (e) { return reply({ error: "Grafik alinamadi: " + (e && e.message ? e.message : e) }, e instanceof HttpError ? e.status : 502); }
  }
  if (path === "/api/fx") {
    try { return reply(await mobilFx(ctx)); }
    catch (e) { return reply({ error: "Kur alinamadi: " + (e && e.message ? e.message : e) }, 502); }
  }
  if (path === "/api/commodities") {
    try { return reply(await mobilCommodities(ctx)); }
    catch (e) { return reply({ error: "Emtia alinamadi: " + (e && e.message ? e.message : e) }, 502); }
  }
  if (path === "/api/crypto") {
    try { return reply(await mobilCrypto(ctx)); }
    catch (e) { return reply({ error: "Kripto alinamadi: " + (e && e.message ? e.message : e) }, 502); }
  }
  if (path === "/api/cryptochart") {
    try { return reply(await mobilCryptoChart(ctx, url.searchParams.get("id") || "", url.searchParams.get("sym") || "")); }
    catch (e) { return reply({ error: "Kripto grafik alinamadi: " + (e && e.message ? e.message : e) }, 502); }
  }
  if (path === "/api/mchart") {
    try { return reply(await mobilMChart(ctx, url.searchParams.get("id") || "")); }
    catch (e) { return reply({ error: "Piyasa grafigi alinamadi: " + (e && e.message ? e.message : e) }, e instanceof HttpError ? e.status : 502); }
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
  mobilKvGet, mobilKvPost, mobilTrade,
};
