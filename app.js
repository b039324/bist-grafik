/* ============================================================
   Borsa Takip - istemci uygulamasi
   Lightweight Charts v5 + saf JS
   ============================================================ */
(function () {
  "use strict";

  const LWC = window.LightweightCharts;
  if (!LWC) {
    document.body.innerHTML =
      '<div style="padding:40px;font-family:sans-serif;color:#d1d4dc">' +
      "Grafik kutuphanesi yuklenemedi (vendor/lightweight-charts...js bulunamadi).</div>";
    return;
  }

  let API = "";   // online surumde Worker adresi (connInit ayarlar)
  const isDesktop = !!(window.BIST_CONFIG && window.BIST_CONFIG.desktop);
  function useWorkerApi() { return conn.online || isDesktop; }

  // ============================================================
  // Mum / zaman araliklari
  // ============================================================
  const INTERVALS = [
    { id: "1m", label: "1 dk" },
    { id: "2m", label: "2 dk" },
    { id: "5m", label: "5 dk" },
    { id: "10m", label: "10 dk" },
    { id: "15m", label: "15 dk" },
    { id: "30m", label: "30 dk" },
    { id: "1h", label: "1 saat" },
    { id: "2h", label: "2 saat" },
    { id: "4h", label: "4 saat" },
    { id: "1d", label: "Günlük" },
    { id: "1wk", label: "Haftalık" },
    { id: "1mo", label: "Aylık" },
  ];

  // Çubukta sürekli görünenler; diğerleri "Diğer" menüsünde
  const MAIN_INTERVALS = ["1m", "5m", "15m", "1h", "1d"];
  const MAIN_RANGES = ["1d", "5d", "1mo", "3mo", "1y"];

  const RANGES = [
    { id: "1d", label: "1G" },
    { id: "5d", label: "5G" },
    { id: "1mo", label: "1A" },
    { id: "3mo", label: "3A" },
    { id: "6mo", label: "6A" },
    { id: "1y", label: "1Y" },
    { id: "5y", label: "5Y" },
    { id: "max", label: "Tümü" },
  ];

  // ============================================================
  // GOSTERGE TANIMLARI
  // ============================================================
  // params: ayarlanabilir sayisal alanlar. def = varsayilan.
  // overlay: true -> ana grafik uzerinde, false/undefined -> alt panel
  // lines: cizgi sayisi (renkleri sirayla kullanilir)
  const IND_GROUPS = [
    { id: "ma", label: "Hareketli Ortalamalar" },
    { id: "band", label: "Bantlar, Kanallar, Hacim" },
    { id: "pane", label: "Alt Paneller" },
  ];

  const P = (key, label, def, min, max, step) => ({ key, label, def, min: min || 1, max: max || 500, step: step || 1 });

  const IND_DEFS = {
    // --- SMA (periyot ayarlanabilir) ---
    sma21:  { label: "SMA",  grp: "ma", overlay: true, fn: "sma", color: "#ff9800", params: [P("period", "Periyot", 21)] },
    sma50:  { label: "SMA",  grp: "ma", overlay: true, fn: "sma", color: "#2962ff", params: [P("period", "Periyot", 50)] },
    sma100: { label: "SMA",  grp: "ma", overlay: true, fn: "sma", color: "#e91e63", params: [P("period", "Periyot", 100)] },
    sma200: { label: "SMA",  grp: "ma", overlay: true, fn: "sma", color: "#9c27b0", params: [P("period", "Periyot", 200)] },
    // --- EMA (periyot ayarlanabilir) ---
    ema9:   { label: "EMA",  grp: "ma", overlay: true, fn: "ema", color: "#00bcd4", params: [P("period", "Periyot", 9)] },
    ema21:  { label: "EMA",  grp: "ma", overlay: true, fn: "ema", color: "#4caf50", params: [P("period", "Periyot", 21)] },
    ema50:  { label: "EMA",  grp: "ma", overlay: true, fn: "ema", color: "#ffc107", params: [P("period", "Periyot", 50)] },
    ema100: { label: "EMA",  grp: "ma", overlay: true, fn: "ema", color: "#8bc34a", params: [P("period", "Periyot", 100)] },
    ema200: { label: "EMA",  grp: "ma", overlay: true, fn: "ema", color: "#ff5722", params: [P("period", "Periyot", 200)] },

    // --- Bantlar / kanallar ---
    boll:   { label: "Bollinger", grp: "band", overlay: true, special: "boll", color: "#9c6ade", lines: 3,
              params: [P("period", "Periyot", 20), P("mult", "Std.Carpan", 2, 0.5, 5, 0.1)] },
    ichimoku: { label: "Ichimoku", grp: "band", overlay: true, special: "ichimoku", color: "#2962ff", lines: 4,
              params: [P("tenkan", "Tenkan", 9), P("kijun", "Kijun", 26), P("senkou", "Senkou B", 52)] },
    supertrend: { label: "Supertrend", grp: "band", overlay: true, special: "supertrend", color: "#26a69a", lines: 1,
              params: [P("period", "ATR Periyot", 10), P("mult", "Carpan", 3, 0.5, 10, 0.5)] },
    psar:   { label: "Parabolic SAR", grp: "band", overlay: true, special: "psar", color: "#ff9800", lines: 1,
              params: [P("step", "Adim", 0.02, 0.001, 0.2, 0.001), P("max", "Maks", 0.2, 0.01, 1, 0.01)] },
    vwap:   { label: "VWAP", grp: "band", overlay: true, special: "vwap", color: "#ff9800", lines: 1, params: [] },
    sr:     { label: "Destek / Direnç", grp: "band", overlay: true, special: "sr", color: "#2962ff", lines: 0,
              params: [P("lookback", "Pencere", 120, 30, 300, 10), P("pivot", "Hassasiyet", 5, 2, 15, 1), P("zones", "Seviye", 3, 1, 6, 1)] },
    volume: { label: "Hacim", grp: "band", overlay: true, special: "volume", color: "#26a69a", lines: 0, params: [] },

    // --- Alt paneller ---
    rsi:    { label: "RSI", grp: "pane", special: "rsi", color: "#7e57c2", height: 110, lines: 1,
              params: [P("period", "Periyot", 14)] },
    macd:   { label: "MACD", grp: "pane", special: "macd", color: "#2962ff", height: 125, lines: 3,
              params: [P("fast", "Hizli", 12), P("slow", "Yavas", 26), P("signal", "Sinyal", 9)] },
    stoch:  { label: "Stokastik", grp: "pane", special: "stoch", color: "#00bcd4", height: 110, lines: 2,
              params: [P("period", "Periyot", 14), P("smooth", "Yumusatma", 3)] },
    atr:    { label: "ATR", grp: "pane", special: "atr", color: "#ff9800", height: 95, lines: 1,
              params: [P("period", "Periyot", 14)] },
    adx:    { label: "ADX / DMI", grp: "pane", special: "adx", color: "#2962ff", height: 120, lines: 3,
              params: [P("period", "Periyot", 14)] },
    obv:    { label: "OBV", grp: "pane", special: "obv", color: "#26a69a", height: 95, lines: 1, params: [] },
    cci:    { label: "CCI", grp: "pane", special: "cci", color: "#ff9800", height: 100, lines: 1,
              params: [P("period", "Periyot", 20)] },
    mfi:    { label: "MFI", grp: "pane", special: "mfi", color: "#e91e63", height: 100, lines: 1,
              params: [P("period", "Periyot", 14)] },
    willr:  { label: "Williams %R", grp: "pane", special: "willr", color: "#00bcd4", height: 95, lines: 1,
              params: [P("period", "Periyot", 14)] },
  };

  // Her gosterge icin cizgi renkleri (sirayla)
  const IND_LINE_COLORS = {
    boll: ["#9c6ade", "rgba(156,106,222,0.5)", "rgba(156,106,222,0.5)"],
    ichimoku: ["#2962ff", "#e91e63", "rgba(38,166,154,0.85)", "rgba(239,83,80,0.85)"],
    supertrend: ["#26a69a", "#ef5350"],
    psar: ["#ff9800"],
    adx: ["#2962ff", "#26a69a", "#ef5350"],
    macd: ["#2962ff", "#ff9800", "#26a69a"],
    stoch: ["#00bcd4", "#ff9800"],
  };

  const COLORS = {
    up: "#2fc4a5",
    down: "#ff6b70",
    macdSignal: "#ff9800",
    volUp: "rgba(47, 196, 165, 0.45)",
    volDown: "rgba(255, 107, 112, 0.45)",
  };

  const STORE_KEY = "bistTerminal.v1";
  const MAX_RECENT = 12;

  const CHART_TYPES = [
    { id: "candle", label: "Mum", icon: "▮" },
    { id: "line", label: "Çizgi", icon: "〰" },
    { id: "area", label: "Alan", icon: "◭" },
    { id: "bar", label: "Çubuk", icon: "‖" },
  ];

  // Karşılaştırma çizgileri için renk paleti
  const CMP_COLORS = ["#2962ff", "#ff9800", "#9c27b0", "#00bcd4", "#e91e63", "#4caf50"];

  // Sektör adlarının Türkçe karşılıkları
  const SECTOR_TR = {
    "Finance": "Finans",
    "Process Industries": "İşlenmiş Ürünler",
    "Producer Manufacturing": "Üretim / İmalat",
    "Consumer Non-Durables": "Tüketim (Dayanıksız)",
    "Non-Energy Minerals": "Madenler",
    "Utilities": "Enerji / Altyapı",
    "Consumer Services": "Tüketici Hizmetleri",
    "Consumer Durables": "Tüketim (Dayanıklı)",
    "Technology Services": "Teknoloji Hizmetleri",
    "Distribution Services": "Dağıtım",
    "Retail Trade": "Perakende",
    "Electronic Technology": "Elektronik",
    "Health Technology": "Sağlık Teknolojisi",
    "Health Services": "Sağlık Hizmetleri",
    "Transportation": "Ulaştırma",
    "Communications": "İletişim",
    "Energy Minerals": "Enerji Madenleri",
    "Commercial Services": "Ticari Hizmetler",
    "Industrial Services": "Endüstriyel Hizmetler",
    "Miscellaneous": "Diğer",
  };

  // ============================================================
  // Durum
  // ============================================================
  const state = {
    symbols: [],
    symbolMap: {},
    groups: {},
    symbol: "",
    code: "",
    name: "",
    sector: "",
    interval: "1d",
    range: "1y",
    bars: [],
    warmup: [],
    quote: {},
    meta: {},
    favorites: [],
    recent: [],
    quotes: {},
    indicators: { volume: true, sma50: true },
    indParams: {},        // { sma50: { period: 50 }, ... } kullanici ayarlari
    logScale: false,
    adjust: false,        // temettu duzeltmesi (adjclose)
    volumeUnavailable: false, // secili sembol/interval icin hacim verisi yok
    theme: "dark",
    sidebar: true,
    loading: false,
    searchIdx: -1,
    searchList: [],
    reqSeq: 0,
    listMode: "fav", // "fav" | "recent" | "all" | "portfolio"
    allGroup: "hisse",
    filter: "",
    sectorFilter: "",

    // yeni özellikler
    chartType: "candle",
    signalMode: "off",    // "off" | "supertrend" | "ema" | "combo"
    fullscreen: false,

    compare: [],          // [{ s, code, color, bars, pct }]
    compareLoading: false,

    alerts: [],           // [{ id, s, code, price, dir, active, triggered }]
    alertsFired: [],

    portfolio: [],        // [{ id, s, code, qty, cost, buyDate?, note? }]
    pfRealized: [],       // [{ id, s, code, qty, buyCost, sellPrice, date, realizedPnL, realizedPct, note? }]
    pfTxs: [],            // [{ id, type: "buy"|"sell", s, code, qty, price, date, note? }]
    pfPrices: {},

    drawings: [],         // [{ id, type, points:[], color }]
    drawTool: "none",
    drawDraft: null,
    drawVisible: true,
    showHandles: true,     // çizim tutamaçlarını göster

    replay: { on: false, playing: false, pos: 0, speed: 1, timer: null, savedBars: null },
  };

  // ============================================================
  // DOM
  // ============================================================
  const $ = (id) => document.getElementById(id);
  const el = {};

  function cacheDom() {
    [
      "searchInput", "searchResults", "symCode", "symName", "quotePrice", "quoteChange",
      "btnFavCurrent", "favCurrentIcon", "btnShot",
      "oOpen", "oHigh", "oLow", "oClose", "oVol",
      "intervalGroup", "rangeGroup", "indicatorMenu", "btnIndicators",
      "btnScale", "btnRefresh", "btnTheme", "btnSidebar", "btnLogout", "btnPanelClose", "btnAdjust",
      "btnChartType", "chartTypeIcon", "chartTypeLabel", "typeMenu",
      "btnSignal", "signalLabel", "signalMenu",
      "btnCompare", "compareMenu", "compareChips",
      "btnExport", "exportMenu", "backupFile",
      "btnAlerts", "alertsMenu", "alertDot",
      "btnFullscreen",
      "drawBar", "drawHint", "btnDrawUndo", "btnDrawClear", "btnDrawToggle",
      "sidebar", "sideFilter", "btnFilterClear", "sectorRow", "sectorSelect",
      "btnWlSelect", "wlSelectStar", "wlSelectName", "wlDropdown",
      "btnAddSymbol", "btnWlMenu", "wlMenuDropdown",
      "watchRows", "wlCount", "btnFootAdd", "sideFooterBar",
      "chartWrap", "chart", "legend", "notice", "loader", "errorBox",
      "dataBadge", "liveBadge",
      "btnChartView", "btnPortfolio", "ratingBox", "rtInterval", "rtLabel", "rtMark", "rtMa", "rtOsc", "rtAll", "todayBox", "tdLow", "tdHigh", "tdMark",
      "tvRatingBox", "tvRatingTitle", "tvTechBlock", "tvRatingNote", "tvTechLabel", "tvTechMark", "tvTechMa", "tvTechOsc",
      "tvAnalystLabel", "tvAnalystCount", "tvTargetAvg", "tvTargetRange", "tvUpside",
      "tdOpen", "tdMax", "tdMin", "tdPrev", "tdVwap", "tdVol",
      "btnHeatmap", "heatmapOverlay", "heatmapBody", "heatmapFoot", "btnHeatmapClose", "btnHeatmapBack",
      "btnRisk", "riskOverlay", "riskTitle", "riskCapital", "riskPct", "riskEntry", "riskStop", "riskTarget", "riskComm", "riskResult", "btnRiskClose", "btnRiskBack",
      "btnDetail", "detailOverlay", "detailTitle", "detailBody", "detailFoot", "detailNewest", "btnDetailClose", "btnDetailBack",
      "btnData", "dataOverlay", "dataTitle", "dataPre", "dataFoot", "btnDataCopy", "dataCopyLabel", "btnDataRefresh", "btnDataClose", "btnDataBack",
      "btnNews", "newsOverlay", "newsTabs", "newsTabStock", "newsSearch", "btnNewsSearchGo", "btnNewsSearchClear", "newsBody", "newsFoot", "btnNewsRefresh", "btnNewsClose", "btnNewsBack",
      "portfolioOverlay", "pfTabs", "btnPfPrivacy", "btnPfAddTx", "btnPfRefresh", "btnPfClose", "btnPfBack", "pfPageBody", "pfPageFoot",
      "pfTxModal", "pfTxForm", "pfTxTitle", "pfTxModeSeg", "btnPfTxClose", "btnPfTxCancel", "btnPfTxSave", "pfTxSym", "pfTxDate", "pfTxQty", "pfTxPrice", "pfTxPriceLbl", "pfTxNote", "pfTxErr", "pfSymList",
      "btnScanner", "scannerOverlay", "scannerBody", "scannerFoot", "scannerTabs", "scannerHideRisen",
      "btnScannerRefresh", "btnScannerClose", "btnScannerBack",
      "stocksFilter", "stocksToolbar", "cryptoFilter", "btnStocks", "stocksOverlay", "stocksBody", "stocksFoot", "stocksTabs", "btnStocksRefresh", "btnStocksClose", "btnStocksBack",
      "btnCrypto", "cryptoOverlay", "cryptoBody", "cryptoFoot", "btnCryptoRefresh", "btnCryptoClose", "btnCryptoBack",
      "btnReplay", "replayBar", "drawLayer",
      "btnGrid", "gridOverlay", "gridBody", "gridLayout", "btnGridClose", "btnGridBack",
    ].forEach((id) => (el[id] = $(id)));
  }

  // Bars API adresi (adjust parametresi dahil)
  function barsUrl(symbol, interval, range) {
    return API + "/api/bars?symbol=" + encodeURIComponent(symbol) +
      "&interval=" + encodeURIComponent(interval) +
      "&range=" + encodeURIComponent(range) +
      (state.adjust ? "&adjust=1" : "");
  }

  // ============================================================
  // Yardımcılar
  // ============================================================
  const NF = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const NF0 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

  function fmtPrice(v) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    if (v === 0) return "0.00";
    const a = Math.abs(v);
    if (a >= 10000) return NF0.format(v);
    if (a >= 1000) return NF.format(v);
    if (a >= 1) return v.toFixed(2);
    if (a >= 0.01) return v.toFixed(3);
    return v.toFixed(5);
  }

  function fmtCompact(v) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toFixed(2) + " Mr";
    if (a >= 1e6) return (v / 1e6).toFixed(2) + " Mn";
    if (a >= 1e3) return (v / 1e3).toFixed(1) + " B";
    return NF0.format(v);
  }

  function fmtPct(v) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    return (v > 0 ? "+" : "") + v.toFixed(2) + "%";
  }

  function fmtSigned(v) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    return (v > 0 ? "+" : "") + fmtPrice(v);
  }

  function dirClass(v) {
    if (!isFinite(v) || v === 0) return "flat";
    return v > 0 ? "up" : "down";
  }

  function debounce(fn, ms) {
    let t = null;
    return function () {
      // `this` ve argumanlari koru (arrow function KULLANMA)
      const self = this;
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(self, args), ms);
    };
  }

  function store(key, val) {
    let d = {};
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          d = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
        } catch (parseErr) {
          d = {};
        }
      }
      if (val === undefined) return d[key];
      d[key] = val;
      localStorage.setItem(STORE_KEY, JSON.stringify(d));
      syncTouch(key);
      return val;
    } catch (e) {
      // Yazma/kota hatasinda mevcut kullanici verisini SILME
      if (val === undefined) return d[key];
      return null;
    }
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // localStorage'dan gelen deger dizi degilse (eski surum kalintisi,
  // bozulmus veri) uygulamanin cokmesini engeller.
  function asArray(v) {
    return Array.isArray(v) ? v : [];
  }

  // Sadece gecerli elemanlari birak
  function cleanStrArray(v) {
    return asArray(v).filter(function (x) {
      return typeof x === "string" && x.length > 0 && x.length < 40;
    });
  }

  // ============================================================
  // Gösterge matematiği
  // ============================================================
  function sma(values, period) {
    const out = new Array(values.length).fill(null);
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= period) sum -= values[i - period];
      if (i >= period - 1) out[i] = sum / period;
    }
    return out;
  }

  function ema(values, period) {
    const out = new Array(values.length).fill(null);
    if (values.length < period) return out;
    const k = 2 / (period + 1);
    let prev = 0;
    for (let i = 0; i < period; i++) prev += values[i];
    prev /= period;
    out[period - 1] = prev;
    for (let i = period; i < values.length; i++) {
      prev = values[i] * k + prev * (1 - k);
      out[i] = prev;
    }
    return out;
  }

  function stdev(values, period, means) {
    const out = new Array(values.length).fill(null);
    for (let i = period - 1; i < values.length; i++) {
      let s = 0;
      for (let j = i - period + 1; j <= i; j++) s += Math.pow(values[j] - means[i], 2);
      out[i] = Math.sqrt(s / period);
    }
    return out;
  }

  function rsi(values, period) {
    const out = new Array(values.length).fill(null);
    if (values.length < period + 1) return out;
    let gain = 0;
    let loss = 0;
    for (let i = 1; i <= period; i++) {
      const d = values[i] - values[i - 1];
      if (d >= 0) gain += d;
      else loss -= d;
    }
    let ag = gain / period;
    let al = loss / period;
    out[period] = al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al);
    for (let i = period + 1; i < values.length; i++) {
      const d = values[i] - values[i - 1];
      const g = d > 0 ? d : 0;
      const l = d < 0 ? -d : 0;
      ag = (ag * (period - 1) + g) / period;
      al = (al * (period - 1) + l) / period;
      out[i] = al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al);
    }
    return out;
  }

  function macd(values, fast, slow, signal) {
    const ef = ema(values, fast);
    const es = ema(values, slow);
    const line = values.map((_, i) => (ef[i] !== null && es[i] !== null ? ef[i] - es[i] : null));
    const valid = line.filter((v) => v !== null);
    const start = line.findIndex((v) => v !== null);
    const sig = new Array(values.length).fill(null);
    if (valid.length >= signal) {
      const e = ema(valid, signal);
      for (let i = 0; i < e.length; i++) sig[start + i] = e[i];
    }
    const hist = line.map((v, i) => (v !== null && sig[i] !== null ? v - sig[i] : null));
    return { line, signal: sig, hist };
  }

  function stochastic(bars, period, dPeriod) {
    const k = new Array(bars.length).fill(null);
    for (let i = period - 1; i < bars.length; i++) {
      let hh = -Infinity;
      let ll = Infinity;
      for (let j = i - period + 1; j <= i; j++) {
        if (bars[j][2] > hh) hh = bars[j][2];
        if (bars[j][3] < ll) ll = bars[j][3];
      }
      k[i] = hh === ll ? 50 : ((bars[i][4] - ll) / (hh - ll)) * 100;
    }
    const dOut = new Array(bars.length).fill(null);
    if (bars.length >= period) {
      const valid = k.slice(period - 1);
      const dSub = sma(valid, dPeriod);
      for (let i = 0; i < dSub.length; i++) dOut[period - 1 + i] = dSub[i];
    }
    return { k: k, d: dOut };
  }

  // Wilder ATR: ilk deger basit ortalama, sonrasi yumusatma
  function atr(bars, period) {
    const res = new Array(bars.length).fill(null);
    if (bars.length <= period) return res;

    const trueRange = (i) => {
      const h = bars[i][2];
      const l = bars[i][3];
      const pc = bars[i - 1][4];
      return Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    };

    let s = 0;
    for (let i = 1; i <= period; i++) s += trueRange(i);
    res[period] = s / period;

    for (let i = period + 1; i < bars.length; i++) {
      res[i] = (res[i - 1] * (period - 1) + trueRange(i)) / period;
    }
    return res;
  }

  // VWAP capasi: intraday'de gun, gunluk mumda hafta, haftalikta ay, aylikta yil.
  // Mumlarin kendi periyodu capa olamaz; yoksa her mum kendi gunune sifirlanir ve
  // VWAP = o mumun tipik fiyati olur (duz cizgi gorunumu).
  const VWAP_ANCHOR = { "1d": "week", "1wk": "month", "1mo": "year" };

  function vwapAnchorKey(t, interval) {
    // BIST yerel saatiyle gun siniri: sunucu gun ici zamani zaten Istanbul (+3s) kaydirilmis saniye verir,
    // bu yuzden tarayici saat diliminden bagimsiz olmasi icin UTC alanlari okunur.
    const p = (n) => (n < 10 ? "0" + n : "" + n);
    let y, m, day, wd;
    if (typeof t === "string") {
      y = +t.slice(0, 4);
      m = +t.slice(5, 7);
      day = +t.slice(8, 10);
      const dt = new Date(Date.UTC(y, m - 1, day));
      wd = (dt.getUTCDay() + 6) % 7;
    } else {
      const dt = new Date(t * 1000);
      y = dt.getUTCFullYear();
      m = dt.getUTCMonth() + 1;
      day = dt.getUTCDate();
      wd = (dt.getUTCDay() + 6) % 7;
    }
    const anchor = VWAP_ANCHOR[interval] || "day";

    if (anchor === "year") return y + "";
    if (anchor === "month") return y + "-" + p(m);
    if (anchor === "week") {
      const mon = new Date(Date.UTC(y, m - 1, day - wd));
      return mon.getUTCFullYear() + "-" + p(mon.getUTCMonth() + 1) + "-" + p(mon.getUTCDate());
    }
    return y + "-" + p(m) + "-" + p(day);
  }

  function vwapSeries(bars, interval) {
    const out = new Array(bars.length).fill(null);
    let pv = 0;
    let vol = 0;
    let curKey = null;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const key = vwapAnchorKey(b[0], interval);
      if (key !== curKey) {
        curKey = key;
        pv = 0;
        vol = 0;
      }
      const tp = (b[2] + b[3] + b[4]) / 3;
      const v = b[5] || 0;
      pv += tp * v;
      vol += v;
      out[i] = vol > 0 ? pv / vol : tp;
    }
    return out;
  }

  function zip(bars, values) {
    const out = [];
    for (let i = 0; i < bars.length; i++) {
      const v = values[i];
      if (v === null || v === undefined || !isFinite(v)) continue;
      out.push({ time: bars[i][0], value: v });
    }
    return out;
  }

  // ============================================================
  // Ek gosterge matematigi
  // ============================================================
  function highest(bars, i, period, field) {
    let h = -Infinity;
    for (let j = Math.max(0, i - period + 1); j <= i; j++) {
      if (bars[j][field] > h) h = bars[j][field];
    }
    return h === -Infinity ? null : h;
  }

  function lowest(bars, i, period, field) {
    let l = Infinity;
    for (let j = Math.max(0, i - period + 1); j <= i; j++) {
      if (bars[j][field] < l) l = bars[j][field];
    }
    return l === Infinity ? null : l;
  }

  // Ichimoku: Tenkan, Kijun, Senkou A/B
  // Senkou A/B, geleneksel olarak kijun periyodu kadar ILERI kaydirilir.
  // Kaydirma bir indeks islemi oldugu icin veri zamanindan bagimsizdir; bu yuzden
  // noktalari dizi olarak donduruyoruz: [{ time, value }].
  function ichimoku(bars, tenkan, kijun, senkouB) {
    const n = bars.length;
    const tk = new Array(n).fill(null);
    const kj = new Array(n).fill(null);
    const sa = new Array(n).fill(null);
    const sb = new Array(n).fill(null);

    for (let i = 0; i < n; i++) {
      if (i >= tenkan - 1) {
        const h = highest(bars, i, tenkan, 2);
        const l = lowest(bars, i, tenkan, 3);
        if (h !== null && l !== null) tk[i] = (h + l) / 2;
      }
      if (i >= kijun - 1) {
        const h = highest(bars, i, kijun, 2);
        const l = lowest(bars, i, kijun, 3);
        if (h !== null && l !== null) kj[i] = (h + l) / 2;
      }
      if (i >= senkouB - 1) {
        const h = highest(bars, i, senkouB, 2);
        const l = lowest(bars, i, senkouB, 3);
        if (h !== null && l !== null) sb[i] = (h + l) / 2;
      }
      if (tk[i] !== null && kj[i] !== null) sa[i] = (tk[i] + kj[i]) / 2;
    }

    // Senkou A/B: kijun kadar ileri kaydir. Grafik zaman ekseni gecmis mumlardan
    // olustugu icin son mumun otesine tasan noktalar atilir (ayni zaman iki kez
    // yazilamaz; LWC tekrarli/azalan zaman kabul etmez).
    const shift = Math.max(0, Math.round(kijun));
    const shifted = (arr) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        if (arr[i] === null) continue;
        const j = i + shift;
        if (j >= n) break;                      // ileri tasan kisim gosterilemez
        out.push({ time: bars[j][0], value: arr[i] });
      }
      return out;
    };

    // Tenkan/Kijun ham dizi olarak donuyor (zip() ile eslestirilecek)
    return { tenkan: tk, kijun: kj, senkouA: shifted(sa), senkouB: shifted(sb) };
  }

  // Parabolic SAR
  function psar(bars, step, maxStep) {
    const n = bars.length;
    const out = new Array(n).fill(null);
    if (n < 3) return out;

    let isUp = bars[1][4] > bars[0][4];
    let af = step;
    let ep = isUp ? bars[1][2] : bars[1][3];
    let sar = isUp ? bars[0][3] : bars[0][2];
    out[0] = sar;
    out[1] = sar;

    for (let i = 2; i < n; i++) {
      sar = sar + af * (ep - sar);
      const h = bars[i][2];
      const l = bars[i][3];
      const ph1 = bars[i - 1][2];
      const pl1 = bars[i - 1][3];
      const ph2 = bars[i - 2][2];
      const pl2 = bars[i - 2][3];

      if (isUp) {
        sar = Math.min(sar, pl1, pl2);
        if (l < sar) {
          isUp = false;
          sar = ep;
          ep = l;
          af = step;
        } else if (h > ep) {
          ep = h;
          af = Math.min(af + step, maxStep);
        }
      } else {
        sar = Math.max(sar, ph1, ph2);
        if (h > sar) {
          isUp = true;
          sar = ep;
          ep = h;
          af = step;
        } else if (l < ep) {
          ep = l;
          af = Math.min(af + step, maxStep);
        }
      }
      out[i] = sar;
    }
    return out;
  }

  // Supertrend: TEK seri olarak dondurur. Eskiden up/down diye iki seri vardi;
  // her biri digerinin bos oldugu noktalarda null oldugu icin cizgi surekli
  // kopuyordu (trend degisiminde gorunur bosluklar). Simdi deger her barda
  // dolu, yon rengi ise nokta bazinda veriliyor.
  function supertrend(bars, period, mult) {
    const n = bars.length;
    const atrArr = atr(bars, period);
    const line = new Array(n).fill(null);
    const dirArr = new Array(n).fill(1);

    let prevUpper = null;
    let prevLower = null;
    let lastDir = 1;

    for (let i = 0; i < n; i++) {
      const a = atrArr[i];
      if (a === null || !isFinite(a)) continue;
      const mid = (bars[i][2] + bars[i][3]) / 2;
      let upper = mid + mult * a;
      let lower = mid - mult * a;

      if (prevUpper !== null && bars[i - 1][4] <= prevUpper) upper = Math.min(upper, prevUpper);
      if (prevLower !== null && bars[i - 1][4] >= prevLower) lower = Math.max(lower, prevLower);

      prevUpper = upper;
      prevLower = lower;

      const close = bars[i][4];
      let dir = lastDir;
      if (lastDir === 1 && close < lower) dir = -1;
      else if (lastDir === -1 && close > upper) dir = 1;

      lastDir = dir;
      dirArr[i] = dir;
      // Tek seri: yon neyse o taraftaki bant degeri yazilir
      line[i] = dir === 1 ? lower : upper;
    }
    return { line, dir: dirArr };
  }

  // ADX / +DI / -DI
  function adxCalc(bars, period) {
    const n = bars.length;
    const plusDI = new Array(n).fill(null);
    const minusDI = new Array(n).fill(null);
    const adxArr = new Array(n).fill(null);

    const trs = new Array(n).fill(0);
    const pdm = new Array(n).fill(0);
    const ndm = new Array(n).fill(0);

    for (let i = 1; i < n; i++) {
      const h = bars[i][2], l = bars[i][3];
      const ph = bars[i - 1][2], pl = bars[i - 1][3], pc = bars[i - 1][4];
      trs[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
      const upMove = h - ph;
      const downMove = pl - l;
      pdm[i] = upMove > downMove && upMove > 0 ? upMove : 0;
      ndm[i] = downMove > upMove && downMove > 0 ? downMove : 0;
    }

    let trSum = 0, pSum = 0, nSum = 0;
    for (let i = 1; i <= period && i < n; i++) {
      trSum += trs[i]; pSum += pdm[i]; nSum += ndm[i];
    }
    if (n <= period) return { adx: adxArr, plusDI, minusDI };

    let dxSum = 0;
    let dxCount = 0;

    for (let i = period; i < n; i++) {
      if (i > period) {
        trSum = trSum - trSum / period + trs[i];
        pSum = pSum - pSum / period + pdm[i];
        nSum = nSum - nSum / period + ndm[i];
      }
      const pdi = trSum > 0 ? (pSum / trSum) * 100 : 0;
      const ndi = trSum > 0 ? (nSum / trSum) * 100 : 0;
      plusDI[i] = pdi;
      minusDI[i] = ndi;
      const sum = pdi + ndi;
      const dx = sum > 0 ? (Math.abs(pdi - ndi) / sum) * 100 : 0;
      dxSum += dx;
      dxCount++;
      if (dxCount === period) {
        adxArr[i] = dxSum / period;
      } else if (dxCount > period && adxArr[i - 1] !== null) {
        adxArr[i] = (adxArr[i - 1] * (period - 1) + dx) / period;
      }
    }
    return { adx: adxArr, plusDI, minusDI };
  }

  // On Balance Volume
  function obvCalc(bars) {
    const out = new Array(bars.length).fill(null);
    let v = 0;
    out[0] = 0;
    for (let i = 1; i < bars.length; i++) {
      const c = bars[i][4], pc = bars[i - 1][4];
      const vol = bars[i][5] || 0;
      if (c > pc) v += vol;
      else if (c < pc) v -= vol;
      out[i] = v;
    }
    return out;
  }

  // Commodity Channel Index
  function cciCalc(bars, period) {
    const n = bars.length;
    const out = new Array(n).fill(null);
    const tp = bars.map((b) => (b[2] + b[3] + b[4]) / 3);
    for (let i = period - 1; i < n; i++) {
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) sum += tp[j];
      const ma = sum / period;
      let dev = 0;
      for (let j = i - period + 1; j <= i; j++) dev += Math.abs(tp[j] - ma);
      const md = dev / period;
      out[i] = md === 0 ? 0 : (tp[i] - ma) / (0.015 * md);
    }
    return out;
  }

  // Teknik derecelendirme: 5 ortalama + 5 osilatör oy verir (al +1, nötr 0, sat -1).
  // Skor = (al - sat) / oy sayısı. Yeterli mum yoksa o gösterge oy vermez.
  function ratingLabel(score) {
    if (score >= 0.5) return "Güçlü Al";
    if (score > 0.1) return "Al";
    if (score >= -0.1) return "Nötr";
    if (score > -0.5) return "Sat";
    return "Güçlü Sat";
  }

  function technicalRating(bars) {
    if (!bars || bars.length < 20) return null;
    const n = bars.length;
    const closes = bars.map((b) => b[4]);
    const last = closes[n - 1];
    const items = [];
    const add = (group, name, vote) => items.push({ group, name, vote });
    const side = (a, b) => (a > b ? "buy" : a < b ? "sell" : "neutral");

    [10, 20, 50, 100, 200].forEach((p) => {
      const v = ema(closes, p)[n - 1];
      if (v !== null) add("ma", "EMA" + p, side(last, v));
    });

    const r = rsi(closes, 14)[n - 1];
    if (r !== null) add("osc", "RSI", r < 30 ? "buy" : r > 70 ? "sell" : "neutral");

    const m = macd(closes, 12, 26, 9);
    if (m.line[n - 1] !== null && m.signal[n - 1] !== null) add("osc", "MACD", side(m.line[n - 1], m.signal[n - 1]));

    const st = stochastic(bars, 14, 3).k[n - 1];
    if (st !== null) add("osc", "Stokastik", st < 20 ? "buy" : st > 80 ? "sell" : "neutral");

    const c = cciCalc(bars, 20)[n - 1];
    if (c !== null) add("osc", "CCI", c < -100 ? "buy" : c > 100 ? "sell" : "neutral");

    if (n > 10) add("osc", "Momentum", side(last, closes[n - 11]));

    const count = (list, v) => list.filter((x) => x.vote === v).length;
    const ma = items.filter((x) => x.group === "ma");
    const osc = items.filter((x) => x.group === "osc");
    const buy = count(items, "buy");
    const sell = count(items, "sell");
    const score = items.length ? (buy - sell) / items.length : 0;
    return {
      score, label: ratingLabel(score), votes: items.length,
      buy, sell, neutral: items.length - buy - sell,
      ma: { buy: count(ma, "buy"), neutral: count(ma, "neutral"), sell: count(ma, "sell") },
      osc: { buy: count(osc, "buy"), neutral: count(osc, "neutral"), sell: count(osc, "sell") },
      items,
    };
  }

  // ============================================================
  // Scanner: günlük mumlardan erken yükseliş sinyalleri
  // ============================================================
  // Yaş = sinyalin kaç mum önce başladığı (0 = son mum). Mumlar: [t, o, h, l, c, v].
  // Gruplar: yeni (EMA20 yukarı kesti + MACD/RSI onayı), hacim (hacimli sakin başlangıç),
  // sikisma (Bollinger bandı çok dar), dip (RSI dipten dönüş). Eşikler başlangıç değeridir.
  function scanSignals(bars) {
    if (!bars || bars.length < 60) return null;
    const n = bars.length;
    const last = n - 1;
    const closes = bars.map((b) => b[4]);
    const close = closes[last];
    const e20 = ema(closes, 20);
    const rs = rsi(closes, 14);
    const mc = macd(closes, 12, 26, 9);
    const has = (...a) => a.every((x) => x !== null && x !== undefined);

    const changePct = closes[last - 1] ? (close / closes[last - 1] - 1) * 100 : 0;
    const ret5 = closes[last - 5] ? (close / closes[last - 5] - 1) * 100 : 0;

    let volSum = 0;
    let volN = 0;
    for (let i = last - 20; i < last; i++) {
      if (typeof bars[i][5] === "number") { volSum += bars[i][5]; volN++; }
    }
    const volAvg = volN ? volSum / volN : 0;
    const lastVol = bars[last][5];
    const volX = volAvg > 0 && typeof lastVol === "number" ? lastVol / volAvg : null;

    let hi = -Infinity;
    for (let i = Math.max(0, n - 252); i < n; i++) if (bars[i][2] > hi) hi = bars[i][2];
    const fromHigh = hi > 0 ? (close / hi - 1) * 100 : null;

    const above20 = has(e20[last]) && close > e20[last];

    // 1) Yeni başlayan yükseliş
    const emaX = (i) => has(e20[i], e20[i - 1]) && closes[i] > e20[i] && closes[i - 1] <= e20[i - 1];
    const macdX = (i) => has(mc.line[i], mc.signal[i], mc.line[i - 1], mc.signal[i - 1]) &&
      mc.line[i] > mc.signal[i] && mc.line[i - 1] <= mc.signal[i - 1];
    const rsiX = (i) => has(rs[i], rs[i - 1]) && rs[i] > 50 && rs[i - 1] <= 50;
    let k = -1;
    let j = -1;
    for (let a = 0; a < 3; a++) {
      if (k < 0 && emaX(last - a)) k = a;
      if (j < 0 && (macdX(last - a) || rsiX(last - a))) j = a;
    }
    const yeni = k >= 0 && j >= 0 && above20 ? { age: Math.min(k, j) } : null;

    // 2) Hacimli başlangıç
    const eps = 1e-9;
    const hacim = volX !== null && volX > 2 && changePct >= 0 && changePct <= 3 + eps && above20
      ? { age: 0 } : null;

    // 3) Sıkışma: bant genişliği son 100 günün en dar %10'unda, kapanış orta bandın üstünde
    const m20 = sma(closes, 20);
    const sd = stdev(closes, 20, m20);
    const width = closes.map((_, i) => (m20[i] ? (4 * sd[i]) / m20[i] : null));
    const squeezeAt = (i) => {
      if (i < 118 || !has(m20[i]) || !(closes[i] > m20[i])) return false;
      let smaller = 0;
      for (let q = i - 99; q <= i; q++) {
        if (width[q] === null) return false;
        if (width[q] < width[i]) smaller++;
      }
      return smaller < 10;
    };
    let sikisma = null;
    if (squeezeAt(last)) {
      let age = 0;
      while (age < 60 && squeezeAt(last - age - 1)) age++;
      sikisma = { age };
    }

    // 4) Dip dönüşü: RSI son 10 mumda 35 altına indi, dipten son 1-3 mumda döndü, zirveden >= %15 aşağıda
    let m = -1;
    let mv = Infinity;
    for (let i = Math.max(0, last - 9); i <= last; i++) {
      if (rs[i] !== null && rs[i] <= mv) { mv = rs[i]; m = i; }
    }
    let dip = null;
    if (m >= 0 && mv < 35 && last - m >= 1 && last - m <= 3 && rs[last] > rs[m] && rs[last] > rs[last - 1] &&
        hi > 0 && close <= hi * 0.85) {
      dip = { age: last - m };
    }

    return {
      close,
      changePct,
      ret5,
      rsi: rs[last],
      volX,
      fromHigh,
      groups: { yeni, hacim, sikisma, dip },
    };
  }

  // Sekmeye göre satırları süz ve sırala: önce en taze sinyal, sonra grup sayısı, sonra kod.
  function scanVisible(rows, tab, hideRisen) {
    const keys = ["yeni", "hacim", "sikisma", "dip"];
    const out = [];
    rows.forEach((r) => {
      const sig = r.sig;
      if (!sig) return;
      if (hideRisen && sig.ret5 > 5 + 1e-9) return;
      const ages = (tab === "hepsi" ? keys : [tab])
        .map((key) => sig.groups[key])
        .filter(Boolean)
        .map((x) => x.age);
      if (!ages.length) return;
      out.push({ row: r, age: Math.min(...ages), count: keys.filter((key) => sig.groups[key]).length });
    });
    out.sort((a, b) => a.age - b.age || b.count - a.count || (a.row.code < b.row.code ? -1 : 1));
    return out.map((x) => x.row);
  }

  // Money Flow Index
  function mfiCalc(bars, period) {
    const n = bars.length;
    const out = new Array(n).fill(null);
    const tp = bars.map((b) => (b[2] + b[3] + b[4]) / 3);
    const mf = bars.map((b, i) => tp[i] * (b[5] || 0));

    for (let i = period; i < n; i++) {
      let pos = 0, neg = 0;
      for (let j = i - period + 1; j <= i; j++) {
        if (tp[j] > tp[j - 1]) pos += mf[j];
        else if (tp[j] < tp[j - 1]) neg += mf[j];
      }
      out[i] = neg === 0 ? (pos === 0 ? 50 : 100) : 100 - 100 / (1 + pos / neg);
    }
    return out;
  }

  // Williams %R
  function willrCalc(bars, period) {
    const n = bars.length;
    const out = new Array(n).fill(null);
    for (let i = period - 1; i < n; i++) {
      const hh = highest(bars, i, period, 2);
      const ll = lowest(bars, i, period, 3);
      if (hh === null || ll === null || hh === ll) { out[i] = -50; continue; }
      out[i] = ((hh - bars[i][4]) / (hh - ll)) * -100;
    }
    return out;
  }

  // ============================================================
  // Grafik
  // ============================================================
  let chart = null;
  let sMain = null;
  let sMarkers = null;
  let sSR = null;
  let sMeasure = null;
  let sVolume = null;
  let cmpSeries = [];
  let drawSeries = [];
  let overlayLines = [];
  let overlayPanes = [];
  let ro = null;
  let lastSize = { w: 0, h: 0 };

  function isDark() {
    return state.theme === "dark";
  }

  // Hacim verisi var mi? Endekslerin intraday mumlarinda ve doviz ciftlerinde
  // hacim alani tamamen 0 gelir. Bu durumda histogram sifir yukseklikte bir
  // seri cizip ekranda YATAY DUZ BIR CIZGI gibi gorunuyordu; seriyi kapatip
  // efsanede "veri yok" yazmak dogru davranis.
  function hasVolume(bars) {
    if (!bars || !bars.length) return false;
    for (let i = 0; i < bars.length; i++) {
      if ((bars[i][5] || 0) > 0) return true;
    }
    return false;
  }

  function chartOptions() {
    const dark = isDark();
    return {
      layout: {
        background: { type: "solid", color: dark ? "#0c1016" : "#ffffff" },
        textColor: dark ? "#8f99aa" : "#131722",
        fontSize: 11,
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      },
      grid: {
        vertLines: { color: dark ? "#161c25" : "#eef0f4" },
        horzLines: { color: dark ? "#161c25" : "#eef0f4" },
      },
      crosshair: {
        mode: LWC.CrosshairMode.Normal,
        vertLine: {
          color: dark ? "#758696" : "#9598a1", width: 1,
          style: LWC.LineStyle.Dashed,
          labelBackgroundColor: dark ? "#363a45" : "#131722",
        },
        horzLine: {
          color: dark ? "#758696" : "#9598a1", width: 1,
          style: LWC.LineStyle.Dashed,
          labelBackgroundColor: dark ? "#363a45" : "#131722",
        },
      },
      rightPriceScale: {
        borderColor: dark ? "#202732" : "#e0e3eb",
        scaleMargins: { top: 0.08, bottom: 0.08 },
        mode: state.logScale ? LWC.PriceScaleMode.Logarithmic : LWC.PriceScaleMode.Normal,
      },
      timeScale: {
        borderColor: dark ? "#202732" : "#e0e3eb",
        timeVisible: true, secondsVisible: false,
        rightOffset: 5, barSpacing: 8, minBarSpacing: 0.5,
      },
      localization: {
        locale: "tr-TR",
        priceFormatter: (p) => fmtPrice(p),
        timeFormatter: (t) => {
          if (typeof t === "number") {
            return new Date(t * 1000).toLocaleString("tr-TR", {
              day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
            });
          }
          return t;
        },
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      width: Math.max(1, el.chartWrap.clientWidth),
      height: Math.max(1, el.chartWrap.clientHeight),
    };
  }

  // Tema/olcek degisiminde kullanilir: zaman ekseni olcegi (barSpacing, rightOffset) ve boyut
  // yeniden uygulanmaz, aksi halde kullanicinin yakinlastirmasi sifirlanir.
  function chartUpdateOptions() {
    const o = chartOptions();
    delete o.width;
    delete o.height;
    o.timeScale = { borderColor: o.timeScale.borderColor };
    return o;
  }

  function buildChart() {
    overlayLines = [];
    overlayPanes = [];
    cmpSeries = [];

    chart = LWC.createChart(el.chart, chartOptions());

    buildMainSeries();

    sVolume = chart.addSeries(LWC.HistogramSeries, {
      // Ozel bicimleyici: 0 -> "0", buyuk hacimler kisa (10.10 Mn); fiyat bicimine dusmez
      priceFormat: { type: "custom", formatter: fmtCompact, minMove: 1 },
      priceScaleId: "vol",
      // Sag tarafta son hacim degeri etiket olarak yazilsin
      lastValueVisible: true,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    // Hacim ekseni gorunur: cubuklarin degeri sagda okunabilsin.
    chart.priceScale("vol").applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      visible: true,
      borderVisible: false,
      entireTextOnly: true,
      minimumWidth: 0,
    });

    chart.subscribeCrosshairMove(onCrosshair);
    chart.subscribeClick(onChartClick);

    if (ro) ro.disconnect();
    if (window.ResizeObserver) {
      ro = new ResizeObserver(() => sizeChart());
      ro.observe(el.chartWrap);
    }
    window.addEventListener("resize", sizeChart);
    sizeChart();

    requestAnimationFrame(sizeChart);
    setTimeout(sizeChart, 60);
    setTimeout(sizeChart, 220);
    setTimeout(sizeChart, 600);
  }

  // Ana fiyat serisini secilen tipe gore olustur (mum / cizgi / alan / cubuk)
  function buildMainSeries() {
    sMarkers = null;
    sSR = null;
    sMeasure = null;
    if (sMain) {
      try { chart.removeSeries(sMain); } catch (e) { /* yoksay */ }
      sMain = null;
    }

    const base = {
      priceLineVisible: true,
      priceLineWidth: 1,
      priceLineStyle: LWC.LineStyle.Dotted,
      lastValueVisible: true,
    };

    switch (state.chartType) {
      case "line":
        sMain = chart.addSeries(LWC.LineSeries, {
          ...base, color: "#2962ff", lineWidth: 2,
          crosshairMarkerVisible: true, crosshairMarkerRadius: 3,
        });
        break;
      case "area":
        sMain = chart.addSeries(LWC.AreaSeries, {
          ...base, lineColor: "#2962ff", lineWidth: 2,
          topColor: "rgba(41, 98, 255, 0.30)",
          bottomColor: "rgba(41, 98, 255, 0.02)",
          crosshairMarkerVisible: true,
        });
        break;
      case "bar":
        sMain = chart.addSeries(LWC.BarSeries, {
          ...base,
          upColor: COLORS.up, downColor: COLORS.down,
          thinBars: false,
        });
        break;
      default:
        sMain = chart.addSeries(LWC.CandlestickSeries, {
          ...base,
          upColor: COLORS.up, downColor: COLORS.down,
          borderUpColor: COLORS.up, borderDownColor: COLORS.down,
          wickUpColor: COLORS.up, wickDownColor: COLORS.down,
        });
    }
  }

  function setChartType(id) {
    if (state.chartType === id) return;
    state.chartType = id;
    store("chartType", id);

    clearIndicators();
    buildMainSeries();
    setupIndicators();
    applyData();
    renderTypeMenu();
  }

  function sizeChart() {
    if (!chart) return;
    const w = Math.round(el.chartWrap.clientWidth);
    const h = Math.round(el.chartWrap.clientHeight);
    if (w <= 0 || h <= 0) return;
    if (w === lastSize.w && h === lastSize.h) return;
    const widthChanged = lastSize.w > 0 && w !== lastSize.w;
    let prevRange = null;
    if (widthChanged && state.bars && state.bars.length) {
      try { prevRange = chart.timeScale().getVisibleLogicalRange(); } catch (e) { prevRange = null; }
    }
    lastSize = { w: w, h: h };
    try {
      chart.resize(w, h);
      if (prevRange && isFinite(prevRange.from) && isFinite(prevRange.to)) {
        const from = prevRange.from < 0 ? 0 : prevRange.from;
        chart.timeScale().setVisibleLogicalRange({ from: from, to: prevRange.to });
      }
    } catch (e) { /* yoksay */ }
    try { renderDrawHandles(); } catch (e) { /* yoksay */ }
  }

  // ============================================================
  // Göstergeleri kur / ver
  // ============================================================
  function clearIndicators() {
    overlayLines.forEach((ln) => {
      try { chart.removeSeries(ln.series); } catch (e) { /* yoksay */ }
    });
    try {
      const panes = chart.panes();
      for (let i = panes.length - 1; i >= 1; i--) {
        try { chart.removePane(i); } catch (e) { /* yoksay */ }
      }
    } catch (e) { /* yoksay */ }
    overlayLines = [];
    overlayPanes = [];
  }

  function lineOpts(color, width) {
    return {
      color: color, lineWidth: width || 1,
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
    };
  }

  // Gosterge parametrelerini al (kaydedilmis veya varsayilan)
  function indParams(id) {
    const def = IND_DEFS[id];
    const p = {};
    if (!def || !def.params) return p;
    const saved = (state.indParams && state.indParams[id]) || {};
    def.params.forEach((prm) => {
      const v = saved[prm.key];
      p[prm.key] = typeof v === "number" && isFinite(v) ? v : prm.def;
    });
    return p;
  }

  // Gostergenin gorunen etiketi: "SMA 21" gibi
  function indLabel(id) {
    const def = IND_DEFS[id];
    if (!def) return id;
    const p = indParams(id);
    const vals = Object.keys(p).map((k) => p[k]);
    if (!vals.length) return def.label;
    // SMA/EMA icin periyot, digerlerinde parantez icinde
    if (def.fn === "sma" || def.fn === "ema") return def.label + " " + vals[0];
    return def.label + " (" + vals.join(", ") + ")";
  }

  // Gostergenin cizgi sayisi
  function indLineCount(id) {
    const def = IND_DEFS[id];
    if (!def) return 1;
    return def.lines === undefined ? 1 : def.lines;
  }

  function setupIndicators() {
    if (!chart) return;
    clearIndicators();
    const ind = state.indicators;

    // --- Ana grafik üzerindekiler ---
    Object.keys(ind).forEach((id) => {
      const def = IND_DEFS[id];
      if (!ind[id] || !def || def.grp === "pane" || id === "volume" || id === "sr") return;

      const nLines = indLineCount(id);
      const colors = IND_LINE_COLORS[id] || [];

      if (nLines <= 1) {
        overlayLines.push({
          series: chart.addSeries(LWC.LineSeries, lineOpts(def.color, 2)),
          id: id, def: def, lineIdx: 0,
        });
        return;
      }

      for (let i = 0; i < nLines; i++) {
        const col = colors[i] || def.color;
        const w = (id === "supertrend" || id === "psar") ? 2 : 1;
        overlayLines.push({
          series: chart.addSeries(LWC.LineSeries, lineOpts(col, w)),
          id: id, def: def, lineIdx: i,
        });
      }
    });

    // --- Alt paneller ---
    Object.keys(ind).forEach((id) => {
      const def = IND_DEFS[id];
      if (!ind[id] || !def || def.grp !== "pane") return;

      const pane = chart.addPane();
      const idx = pane.paneIndex();
      try { pane.setHeight(def.height || 110); } catch (e) { /* yoksay */ }

      const nLines = indLineCount(id);
      const colors = IND_LINE_COLORS[id] || [];
      const series = [];

      for (let i = 0; i < nLines; i++) {
        if (id === "macd" && i === 2) {
          series.push(chart.addSeries(LWC.HistogramSeries, {
            priceLineVisible: false, lastValueVisible: false,
          }, idx));
        } else {
          const col = colors[i] || def.color;
          const w = i === 0 ? 2 : 1;
          series.push(chart.addSeries(LWC.LineSeries, {
            ...lineOpts(col, w),
            lastValueVisible: i === 0,
          }, idx));
        }
      }
      overlayPanes.push({ index: idx, id: id, def: def, series: series });
    });
  }

  // Bir gostergenin seri verilerini hesapla -> dizi listesi dondurur
  function computeIndicator(id, bars, closes) {
    const p = indParams(id);
    const def = IND_DEFS[id];

    // Hareketli ortalamalar
    if (def.fn === "sma") return [zip(bars, sma(closes, p.period))];
    if (def.fn === "ema") return [zip(bars, ema(closes, p.period))];

    switch (id) {
      case "vwap":
        return [zip(bars, vwapSeries(bars, state.interval))];

      case "boll": {
        const m = sma(closes, p.period);
        const sd = stdev(closes, p.period, m);
        return [
          zip(bars, m),
          zip(bars, m.map((v, i) => (v !== null ? v + p.mult * sd[i] : null))),
          zip(bars, m.map((v, i) => (v !== null ? v - p.mult * sd[i] : null))),
        ];
      }

      case "ichimoku": {
        const ic = ichimoku(bars, p.tenkan, p.kijun, p.senkou);
        // Senkou A/B ileri kaydirilmis noktalar dondurur; Tenkan/Kijun ham dizi
        return [
          zip(bars, ic.tenkan), zip(bars, ic.kijun),
          ic.senkouA, ic.senkouB,
        ];
      }

      case "supertrend": {
        const st = supertrend(bars, p.period, p.mult);
        const pts = [];
        for (let i = 0; i < bars.length; i++) {
          const v = st.line[i];
          if (v === null || v === undefined || !isFinite(v)) continue;
          pts.push({ time: bars[i][0], value: v, color: st.dir[i] === -1 ? "#ef5350" : "#26a69a" });
        }
        return [pts];
      }

      case "psar":
        return [zip(bars, psar(bars, p.step, p.max))];

      case "rsi":
        return [zip(bars, rsi(closes, p.period))];

      case "atr":
        return [zip(bars, atr(bars, p.period))];

      case "stoch": {
        const st = stochastic(bars, p.period, p.smooth);
        return [zip(bars, st.k), zip(bars, st.d)];
      }

      case "macd": {
        const m = macd(closes, p.fast, p.slow, p.signal);
        return [
          zip(bars, m.line),
          zip(bars, m.signal),
          bars.map((b, i) => ({
            time: b[0],
            value: m.hist[i] === null ? 0 : m.hist[i],
            color: m.hist[i] >= 0 ? COLORS.volUp : COLORS.volDown,
          })),
        ];
      }

      case "adx": {
        const a = adxCalc(bars, p.period);
        return [zip(bars, a.adx), zip(bars, a.plusDI), zip(bars, a.minusDI)];
      }

      case "obv":
        return [zip(bars, obvCalc(bars))];

      case "cci":
        return [zip(bars, cciCalc(bars, p.period))];

      case "mfi":
        return [zip(bars, mfiCalc(bars, p.period))];

      case "willr":
        return [zip(bars, willrCalc(bars, p.period))];
    }
    return [];
  }

  // Göstergeler görünen mumlardan önceki mumlarla da hesaplanır (state.warmup);
  // ekrana yalnız görünen aralık verilir.
  function visibleIndicator(id, bars) {
    const warm = state.warmup || [];
    const all = warm.length ? warm.concat(bars) : bars;
    const sets = computeIndicator(id, all, all.map((b) => b[4]));
    if (!warm.length || !bars.length) return sets;
    const from = bars[0][0];
    return sets.map((s) => (s.length && typeof s[0] === "object"
      ? s.filter((p) => p.time >= from)
      : s.slice(warm.length)));
  }

  function applyData(opts) {
    const bars = state.bars;
    if (!chart || !bars.length || !sMain) return;

    // Ana seriyi tipine gore besle
    // Mum / cubuk OHLC bekler; cizgi / alan sadece kapanis degeri ister.
    if (state.chartType === "line" || state.chartType === "area") {
      sMain.setData(bars.map((b) => ({ time: b[0], value: b[4] })));
    } else {
      sMain.setData(bars.map((b) => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4] })));
    }

    // Hacim: veri yoksa (endeks intraday, doviz) bos bir 1px serit cizmek yerine
    // seriyi tamamen kapat. Aksi halde "yatay duz cizgi" gorunumu olusuyor.
    if (state.indicators.volume && hasVolume(bars)) {
      state.volumeUnavailable = false;
      sVolume.setData(bars.map((b) => ({
        time: b[0], value: b[5] || 0,
        color: b[4] >= b[1] ? COLORS.volUp : COLORS.volDown,
      })));
      chart.priceScale("vol").applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
        visible: true,
        borderVisible: false,
        entireTextOnly: true,
      });
    } else {
      state.volumeUnavailable = !!(state.indicators.volume && !hasVolume(bars));
      sVolume.setData([]);
      chart.priceScale("vol").applyOptions({ visible: false });
    }

    // Ana grafik cizgileri: her seri kendi gostergesinin ilgili cizgisini alir
    const overlayCache = {};
    legendMaps = {};
    lastCrosshairBar = null;
    overlayLines.forEach((ln) => {
      if (!overlayCache[ln.id]) overlayCache[ln.id] = visibleIndicator(ln.id, bars);
      const data = overlayCache[ln.id][ln.lineIdx];
      if (data) {
        ln.series.setData(data);
        if (ln.lineIdx === 0) cacheLegendMap(ln.id, data);
      }
    });

    // Alt paneller
    const paneCache = {};
    overlayPanes.forEach((p) => {
      if (!paneCache[p.id]) paneCache[p.id] = visibleIndicator(p.id, bars);
      const sets = paneCache[p.id];
      p.series.forEach((s, i) => {
        if (sets[i]) s.setData(sets[i]);
      });
    });

    if (!(opts && opts.keepView)) fitView();
    applySignals();
    applySRZones();
    renderLegend();
    renderDrawings();
    if (state.compare.length) drawCompare();
    sizeChart();
    updateToday();
    // Gosterge/tema degisimi Replay sirasinda gelecek mumlari acmasin
    if (state.replay.on) applyReplaySlice();
  }

  function fitView() {
    if (!chart || !state.bars.length) return;
    try {
      chart.priceScale("right").applyOptions({ autoScale: true });
      chart.priceScale("vol").applyOptions({ autoScale: true });
    } catch (e) { /* yoksay */ }
    const n = state.bars.length;
    const visible = Math.min(n, 180);
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - visible), to: n + 2 });
  }

  // ============================================================
  // Efsane
  // ============================================================
  function renderLegend(activeBar) {
    const parts = [];
    // Fare bir muma geliyorsa onu, gelmiyorsa son mumu kullan
    const bar = activeBar || state.bars[state.bars.length - 1];

    parts.push(
      '<div class="lg-row"><span class="lg-title">' + esc(state.code) + "</span>" +
      '<span class="lg-sep">·</span><span class="lg-sub">' +
      esc((INTERVALS.find((i) => i.id === state.interval) || {}).label) + "</span></div>"
    );

    // Ana grafik gostergeleri: her gosterge icin tek satir (ilk cizginin degeri)
    const seen = {};
    overlayLines.forEach((ln) => {
      if (seen[ln.id] || ln.lineIdx > 0) return;
      seen[ln.id] = true;
      const v = legendValue(ln.id, bar);
      parts.push(
        '<div class="lg-row"><span class="lg-swatch" style="background:' + ln.def.color + '"></span>' +
        "<span>" + esc(indLabel(ln.id)) + "</span>" +
        (v === null ? "" : '<span class="lg-val">' + v + "</span>") + "</div>"
      );
    });

    if (state.indicators.volume) {
      if (state.volumeUnavailable) {
        // Sembolde hacim verisi yok (endeks intraday / doviz)
        parts.push(
          '<div class="lg-row"><span class="lg-swatch" style="background:' + COLORS.up + ';opacity:.35"></span>' +
          '<span style="opacity:.6">Hacim</span><span class="lg-sub" style="opacity:.65">— veri yok</span></div>'
        );
      } else {
        // Son bar henuz olusmamis olabilir (hacmi 0). O durumda efsanede 0
        // yazip "hacim yok" izlenimi vermek yerine son dolu bari goster.
        let volBar = bar;
        if (!volBar || !(volBar[5] > 0)) {
          for (let i = state.bars.length - 1; i >= 0; i--) {
            if ((state.bars[i][5] || 0) > 0) { volBar = state.bars[i]; break; }
          }
        }
        const volRaw = volBar ? volBar[5] : null;
        const volShort = fmtCompact(volRaw);
        const volFull = volRaw === null || volRaw === undefined ? "" : NF0.format(volRaw);
        parts.push(
          '<div class="lg-row"><span class="lg-swatch" style="background:' + COLORS.up + '"></span>' +
          '<span>Hacim</span><span class="lg-val">' + volShort + "</span>" +
          (volFull && volFull !== volShort
            ? '<span class="lg-sub" style="margin-left:6px;opacity:.75">(' + volFull + ")</span>"
            : "") +
          "</div>"
        );
      }
    }

    if (state.meta && state.meta.rangeInfo && state.meta.rangeInfo.trimmed) {
      parts.push('<div class="lg-sub">' + state.bars.length + " mum</div>");
    }

    el.legend.innerHTML = parts.join("");
  }

  let legendMaps = {};
  let lastCrosshairBar = null;

  function cacheLegendMap(id, pts) {
    const m = new Map();
    if (Array.isArray(pts)) {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p && p.time !== undefined && isFinite(p.value)) m.set(p.time, p.value);
      }
    }
    legendMaps[id] = { map: m, last: Array.isArray(pts) && pts.length ? pts[pts.length - 1].value : null };
  }

  // Aktif mumdaki gosterge degeri (efsane icin, O(1) onbellekten)
  function legendValue(id, bar) {
    const bars = state.bars;
    if (!bars.length || !bar) return null;

    let entry = legendMaps[id];
    if (!entry) {
      try {
        const sets = visibleIndicator(id, bars);
        if (sets && sets[0]) cacheLegendMap(id, sets[0]);
        entry = legendMaps[id];
      } catch (e) {
        return null;
      }
    }
    if (!entry || !entry.map.size) return null;
    const v = entry.map.has(bar[0]) ? entry.map.get(bar[0]) : entry.last;
    if (v === null || v === undefined || !isFinite(v)) return null;

    const def = IND_DEFS[id];
    if (def && def.grp === "pane") return NF.format(v);
    return fmtPrice(v);
  }

  // ============================================================
  // Crosshair / OHLC
  // ============================================================
  function timeKey(t) {
    if (typeof t === "number") return t;
    if (typeof t === "string") return t;
    if (t && typeof t === "object" && t.year !== undefined) {
      const p = (n) => (n < 10 ? "0" + n : "" + n);
      return t.year + "-" + p(t.month) + "-" + p(t.day);
    }
    return null;
  }

  function onCrosshair(param) {
    if (!state.bars.length) return;
    let targetBar = state.bars[state.bars.length - 1];
    if (param && param.time !== undefined) {
      const key = timeKey(param.time);
      for (let i = state.bars.length - 1; i >= 0; i--) {
        if (state.bars[i][0] === key) { targetBar = state.bars[i]; break; }
      }
    }
    if (targetBar === lastCrosshairBar) return;
    lastCrosshairBar = targetBar;
    setOHLC(targetBar);
  }

  function setOHLC(bar) {
    if (!bar) return;
    el.oOpen.textContent = fmtPrice(bar[1]);
    el.oHigh.textContent = fmtPrice(bar[2]);
    el.oLow.textContent = fmtPrice(bar[3]);
    el.oClose.textContent = fmtPrice(bar[4]);

    // Hacim: kisa gosterim + tam sayi (ipucu)
    const v = bar[5];
    if (v === null || v === undefined) {
      el.oVol.textContent = "—";
      el.oVol.removeAttribute("title");
    } else {
      el.oVol.textContent = fmtCompact(v);
      el.oVol.title = NF0.format(v);
    }

    const chg = bar[1] ? ((bar[4] - bar[1]) / bar[1]) * 100 : 0;
    el.oClose.className = dirClass(chg);

    // Efsane de ayni mumu gostersin
    renderLegend(bar);
  }

  // ============================================================
  // Başlık
  // ============================================================
  // ============================================================
  // "Bugün" kutusu ve önceki kapanış çizgisi
  // ============================================================
  // Gün içi mumlarda son günün, günlükte son mumun özeti; haftalık/aylıkta yok.
  // Gün içi zamanlar sunucuda İstanbul saatine kaydırıldığı için gün = t / 86400.
  function dayStats(bars, interval, quote) {
    if (!bars || !bars.length || interval === "1wk" || interval === "1mo") return null;
    const last = bars[bars.length - 1];
    const intraday = interval !== "1d";
    const day = intraday
      ? bars.filter((b) => Math.floor(b[0] / 86400) === Math.floor(last[0] / 86400))
      : [last];
    let high = -Infinity, low = Infinity, volume = 0, pv = 0;
    day.forEach((b) => {
      high = Math.max(high, b[2]);
      low = Math.min(low, b[3]);
      volume += b[5] || 0;
      pv += ((b[2] + b[3] + b[4]) / 3) * (b[5] || 0);
    });
    const prev = quote && quote.prevClose;
    return {
      open: day[0][1], high: high, low: low, last: last[4], intraday: intraday,
      prevClose: prev === undefined || prev === null ? null : prev,
      volume: volume > 0 ? volume : null,
      vwap: intraday && volume > 0 ? pv / volume : null,
    };
  }

  // Günlük çubuktan gelen "önceki kapanış", önceki günün son mumundan %0,1'den fazla
  // farklıysa kullanıcıya görünür bir not üretir (Yahoo günlük/gün içi veri ayrışması).
  function prevCloseNote(bars, interval, prevClose) {
    if (!bars || !bars.length || interval === "1d" || interval === "1wk" || interval === "1mo") return null;
    if (prevClose === undefined || prevClose === null || !(prevClose > 0)) return null;
    const lastDay = Math.floor(bars[bars.length - 1][0] / 86400);
    let pb = null;
    for (let i = bars.length - 1; i >= 0; i--) {
      if (Math.floor(bars[i][0] / 86400) < lastDay) { pb = bars[i]; break; }
    }
    if (!pb) return null;
    if (Math.abs(pb[4] / prevClose - 1) <= 0.001) return null;
    const d = new Date(pb[0] * 1000);
    const hh = String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0");
    return { text: "Günlük çubuk: " + fmtPrice(prevClose) + " · " + hh + " mumu kapanışı: " + fmtPrice(pb[4]) };
  }

  let prevLine = null, prevLineSeries = null;

  function updatePrevLine(price) {
    // Grafik tipi değişince seri yeniden kurulur; eski çizgi onunla gider
    if (prevLineSeries !== sMain) prevLine = null;
    if (prevLine) {
      sMain.removePriceLine(prevLine);
      prevLine = null;
    }
    prevLineSeries = sMain;
    if (price === null || !sMain) return;
    prevLine = sMain.createPriceLine({
      price: price, color: "#8f99aa", lineWidth: 1, lineStyle: LWC.LineStyle.Dashed,
      axisLabelVisible: true, title: "Önceki",
    });
  }

  // ---- TradingView derecelendirmesi (teknik + analist) ----
  // Sunucudan tüm BIST için tek seferde gelir; sembol değişince yalnız tablodan
  // okunur, yeni istek atılmaz.
  const TV_CLIENT_TTL = 10 * 60 * 1000;  // tablo ve hisse ayrıntısı en çok bu kadar eski kalır
  const TV_RETRY_MS = 60 * 1000;         // hata sonrası yeniden deneme beklemesi
  const tvState = { table: null, at: 0, loading: false, retryAt: 0 };  // toplu tablo { "ASELS.IS": {...} }
  const tvDetail = {};  // sembol -> { at, data, pending, retryAt } (hedef fiyat dahil tekil yanıt)

  async function loadTvRatings() {
    const now = Date.now();
    if (tvState.loading || now < tvState.retryAt) return;
    if (tvState.table && now - tvState.at < TV_CLIENT_TTL) return;
    tvState.loading = true;
    try {
      const r = await apiFetch(API + "/api/ratings");
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      const table = d.ratings || {};
      // Sunucu TradingView'e ulaşamazsa boş tablo döner: bunu başarı sayma, eskisini koru
      if (!Object.keys(table).length) throw new Error("bos tablo");
      tvState.table = table;
      tvState.at = now;
      tvState.retryAt = 0;
    } catch (e) {
      tvState.retryAt = Date.now() + TV_RETRY_MS;
    }
    tvState.loading = false;
    renderTvRating();
  }

  async function fetchTvDetail(sym) {
    const now = Date.now();
    const cur = tvDetail[sym];
    if (cur && (cur.pending || now < cur.retryAt || (cur.at && now - cur.at < TV_CLIENT_TTL))) return;
    const rec = cur || (tvDetail[sym] = { at: 0, data: null, pending: false, retryAt: 0 });
    rec.pending = true;
    try {
      const r = await apiFetch(API + "/api/ratings?symbol=" + encodeURIComponent(sym));
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      rec.data = d.rating || null;
      rec.at = now;
      rec.retryAt = 0;
    } catch (e) {
      rec.retryAt = Date.now() + TV_RETRY_MS;   // eski ayrıntı varsa gösterilmeye devam eder
    }
    rec.pending = false;
    if (state.symbol === sym) renderTvRating();
  }

  // -1..1 skoru yüzde konumuna çevirir
  function ratingPos(score) {
    const s = typeof score === "number" && isFinite(score) ? score : 0;
    return Math.max(0, Math.min(1, (s + 1) / 2)) * 100;
  }

  function ratingClass(score) {
    if (typeof score !== "number" || !isFinite(score)) return "";
    if (score >= 0.1) return "buy";
    if (score <= -0.1) return "sell";
    return "";
  }

  function renderTvRatingFor(sym) {
    if (!el.tvRatingBox) return;
    // Replay sırasında gelecek bilgi göstermemek için gizle
    if (state.replay.on || !sym) {
      el.tvRatingBox.classList.add("hidden");
      return;
    }

    // Önce eldeki veriyle çiz; tablo/ayrıntı eskiyse veya yoksa arka planda yenilenir
    // (hepsi kendi içinde sınırlı: TTL, hata sonrası bekleme, tek istek).
    if (!useWorkerApi()) loadTvRatings();
    fetchTvDetail(sym);
    const base = tvState.table ? tvState.table[sym] : null;
    const detail = (tvDetail[sym] || {}).data;
    const r = (detail && base) ? { ...base, ...detail } : (detail || base);
    const show = !!r;
    el.tvRatingBox.classList.toggle("hidden", !show);
    if (!show) return;

    // --- Teknik (yalnız TradingView verisi varsa göster) ---
    const tech = r.technicalAll;
    const hasTech = typeof tech === "number" && isFinite(tech);
    if (el.tvTechBlock) el.tvTechBlock.classList.toggle("hidden", !hasTech);
    if (el.tvRatingTitle) el.tvRatingTitle.textContent = hasTech ? "TradingView derecelendirmesi" : "Analist derecelendirmesi";
    if (el.tvRatingNote) {
      el.tvRatingNote.textContent = (r.source === "yahoo" || !hasTech)
        ? "Kaynak: Yahoo Finance. Yatırım tavsiyesi değildir."
        : "Kaynak: TradingView tarayıcı. Yatırım tavsiyesi değildir.";
    }
    if (hasTech) {
      el.tvTechLabel.textContent = r.technicalLabel || "—";
      el.tvTechLabel.className = "rt-label tv-rt-label" + (ratingClass(tech) ? " " + ratingClass(tech) : "");
      el.tvTechMark.style.left = ratingPos(tech) + "%";

      const asVote = (v) => {
        if (typeof v !== "number" || !isFinite(v)) return "—";
        if (v >= 0.1) return "Al (" + v.toFixed(2) + ")";
        if (v <= -0.1) return "Sat (" + v.toFixed(2) + ")";
        return "Nötr (" + v.toFixed(2) + ")";
      };
      el.tvTechMa.textContent = asVote(r.technicalMa);
      el.tvTechOsc.textContent = asVote(r.technicalOsc);
    }

    // --- Analist ---
    const aLabel = r.analystLabel;
    if (aLabel) {
      el.tvAnalystLabel.textContent = aLabel;
      const mark = r.analystMark;
      const cls = (typeof mark === "number") ? (mark <= 2.5 ? " buy" : mark >= 3.5 ? " sell" : "") : "";
      el.tvAnalystLabel.className = "rt-label tv-rt-label" + cls;
    } else {
      el.tvAnalystLabel.textContent = "Analist yok";
      el.tvAnalystLabel.className = "rt-label tv-rt-label";
    }

    el.tvAnalystCount.textContent = r.analystCount ? String(r.analystCount) : "—";

    const avg = r.targetAvg;
    el.tvTargetAvg.textContent = typeof avg === "number" && isFinite(avg) ? fmtPrice(avg) : "—";

    const lo = r.targetLow, hi = r.targetHigh;
    el.tvTargetRange.textContent =
      (typeof lo === "number" && typeof hi === "number" && isFinite(lo) && isFinite(hi))
        ? fmtPrice(lo) + " – " + fmtPrice(hi)
        : "—";

    // Potansiyel: hedef ortalama / son fiyat - 1
    const price = (state.quote && state.quote.price) || (state.bars.length ? state.bars[state.bars.length - 1][4] : null);
    const upCell = el.tvUpside;
    if (typeof avg === "number" && isFinite(avg) && avg > 0 && price) {
      const pct = (avg / price - 1) * 100;
      upCell.textContent = fmtPct(pct);
      upCell.className = pct > 0 ? "up" : pct < 0 ? "down" : "";
    } else {
      upCell.textContent = "—";
      upCell.className = "";
    }
  }

  function renderTvRating() {
    return renderTvRatingFor(state.symbol);
  }

  function renderRating() {
    const warm = state.warmup || [];
    const r = state.replay.on ? null : technicalRating(warm.length ? warm.concat(state.bars) : state.bars);
    el.ratingBox.classList.toggle("hidden", !r);
    if (!r) return;
    if (el.rtInterval) {
      const iv = INTERVALS.find((i) => i.id === state.interval);
      el.rtInterval.textContent = "· " + (iv ? iv.label : state.interval);
    }
    el.rtLabel.textContent = r.label;
    el.rtLabel.className = "rt-label" + (r.score > 0.1 ? " buy" : r.score < -0.1 ? " sell" : "");
    el.rtMark.style.left = ((r.score + 1) / 2) * 100 + "%";
    const fmt = (x) => x.buy + " al · " + x.neutral + " nötr · " + x.sell + " sat";
    el.rtMa.textContent = fmt(r.ma);
    el.rtOsc.textContent = fmt(r.osc);
    el.rtAll.textContent = r.votes + " oy";
  }

  function updateToday() {
    renderRating();
    renderTvRating();
    // Replay sırasında gösterilmez: gelecekteki değerler görünmemeli
    const d = state.replay.on ? null : dayStats(state.bars, state.interval, state.quote);
    updatePrevLine(d && d.intraday ? d.prevClose : null);
    el.todayBox.classList.toggle("hidden", !d);
    if (!d) return;
    el.tdLow.textContent = fmtPrice(d.low);
    el.tdHigh.textContent = fmtPrice(d.high);
    const pos = d.high > d.low ? (d.last - d.low) / (d.high - d.low) : 0.5;
    el.tdMark.style.left = Math.max(0, Math.min(1, pos)) * 100 + "%";
    el.tdOpen.textContent = fmtPrice(d.open);
    el.tdMax.textContent = fmtPrice(d.high);
    el.tdMin.textContent = fmtPrice(d.low);
    const pcn = d.intraday ? prevCloseNote(state.bars, state.interval, d.prevClose) : null;
    el.tdPrev.textContent = fmtPrice(d.prevClose) + (pcn ? " ⚠" : "");
    el.tdPrev.title = pcn ? pcn.text : "";
    el.tdVwap.textContent = fmtPrice(d.vwap);
    el.tdVol.textContent = fmtCompact(d.volume);
  }

  // Replay'de oynatilan mumun fiyati ve onceki kapanisa gore degisimi
  function replayQuote(bars, pos) {
    if (!bars || !bars.length) return null;
    const i = Math.max(0, Math.min(pos, bars.length - 1));
    const price = bars[i][4];
    const prev = i > 0 ? bars[i - 1][4] : null;
    if (!prev) return { price: price, change: 0, changePct: 0 };
    return { price: price, change: price - prev, changePct: (price / prev - 1) * 100 };
  }

  // Ust cubuktaki fiyat: Replay'de oynatilan mum, aksi halde guncel fiyat
  function renderQuotePrice() {
    const q = (state.replay && state.replay.on ? replayQuote(state.bars, state.replay.pos) : state.quote) || {};
    if (q.price !== undefined && q.price !== null) {
      el.quotePrice.textContent = fmtPrice(q.price);
      const cls = dirClass(q.change);
      el.quotePrice.className = cls === "flat" ? "" : cls;
      el.quoteChange.textContent = fmtSigned(q.change) + "  (" + fmtPct(q.changePct) + ")";
      el.quoteChange.className = cls;
    } else {
      el.quotePrice.textContent = "—";
      el.quoteChange.textContent = "—";
    }
  }

  function renderQuote() {
    el.symCode.textContent = state.code;
    el.symName.textContent = state.name || "";
    renderFavCurrent();
    renderQuotePrice();

    const ri = (state.meta || {}).rangeInfo;
    if (ri && ri.clamped && ri.maxDaysForInterval) {
      showNotice(
        "Bu mum aralığı için ücretsiz kaynak en fazla " + ri.maxDaysForInterval +
        " günlük geçmiş veriyor. Daha geriye gitmek için daha büyük bir mum aralığı seç."
      );
    } else hideNotice();

    if (state.meta && state.meta.cached) {
      el.dataBadge.className = "badge info";
      el.dataBadge.textContent = "önbellek";
    } else el.dataBadge.className = "badge info hidden";

    renderFreshness();
    updateToday();
  }

  // Verinin gerçek yasini goster: "canlı", "3 dk gecikmeli", "piyasa kapalı"
  function renderFreshness() {
    const badge = el.liveBadge;
    if (!badge) return;

    const mt = state.quote && state.quote.marketTime;
    if (!mt) {
      badge.className = "badge live hidden";
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const ageSec = nowSec - mt;
    const ageMin = Math.floor(ageSec / 60);

    // BIST seansi: 09:55 - 18:10 (Istanbul, UTC+3)
    // +3 saat eklenip UTC alanlari okunur: bilgisayarin saat diliminden bagimsiz
    const trNow = new Date(Date.now() + 3 * 3600 * 1000);
    const dow = trNow.getUTCDay();
    const mins = trNow.getUTCHours() * 60 + trNow.getUTCMinutes();
    // Kripto 7/24 işlem görür: hafta sonu / seans saati kuralı uygulanmaz
    const isCrypto = /-USD$/.test(state.symbol || "");
    const weekday = isCrypto || (dow >= 1 && dow <= 5);
    const inSession = isCrypto || (weekday && mins >= (9 * 60 + 55) && mins <= (18 * 60 + 15));
    // Kaynak ~15 dk gecikmeli; 45 dk'ya kadar seans verisi sayilir
    const marketOpen = inSession && ageSec < 45 * 60;

    let label, cls, title;

    if (marketOpen && ageSec <= 90) {
      label = "canlı";
      cls = "badge live";
      title = "Veri akıyor · son güncelleme " + ageSec + " sn önce";
    } else if (marketOpen) {
      label = ageMin < 1 ? "canlı" : ageMin + " dk gecikmeli";
      cls = ageMin >= 15 ? "badge delay" : "badge live";
      title = "Kaynak gecikmesi · son veri " + ageMin + " dk önce";
    } else if (weekday && mins > (18 * 60 + 15) && ageSec < 8 * 3600) {
      label = "piyasa kapalı";
      cls = "badge closed";
      title = "Son kapanış verisi";
    } else if (!weekday) {
      label = "hafta sonu";
      cls = "badge closed";
      title = "Borsa hafta sonu kapalı";
    } else {
      label = "kapalı";
      cls = "badge closed";
      title = "Piyasa kapalı · son veri " + ageMin + " dk önce";
    }

    badge.className = cls;
    badge.innerHTML = "<i></i>" + label;
    badge.title = title;
    badge.classList.remove("hidden");
  }

  function showNotice(msg) {
    el.notice.innerHTML = "<span>" + esc(msg) + '</span><button type="button" id="noticeClose" title="Kapat">×</button>';
    el.notice.classList.remove("hidden");
    const btn = $("noticeClose");
    if (btn) btn.onclick = () => el.notice.classList.add("hidden");
  }

  function hideNotice() {
    el.notice.classList.add("hidden");
  }

  // ============================================================
  // Sunucu
  // ============================================================
  async function loadSymbols() {
    // online ve masaustu: sembol listesi statik dosya; eski yerel python sunucu: /api/symbols
    const r = await (useWorkerApi() ? fetch("data/symbols.json") : fetch(API + "/api/symbols"));
    if (!r.ok) throw new Error("Sembol listesi alinamadi");
    const d = await r.json();
    state.groups = {};
    state.symbols = [];
    state.symbolMap = {};
    (d.groups || []).forEach((g) => {
      state.groups[g.id] = g;
      g.items.forEach((it) => {
        const item = { ...it, group: g.id };
        state.symbols.push(item);
        state.symbolMap[it.s] = item;
      });
    });
  }

  async function loadBars() {
    // Sembol/aralik degisince Replay kapanir
    if (state.replay.on) endReplay();
    const seq = ++state.reqSeq;
    state.loading = true;
    el.loader.classList.remove("hidden");
    el.errorBox.classList.add("hidden");

    try {
      const url =
        barsUrl(state.symbol, state.interval, state.range);
      const r = await apiFetch(url);
      if (!r.ok) {
        let msg = "Veri alinamadi (" + r.status + ")";
        try {
          const e = await r.json();
          if (e && e.error) msg = e.error;
        } catch (e2) { /* yoksay */ }
        throw new Error(msg);
      }
      const d = await r.json();
      if (seq !== state.reqSeq) return;

      state.bars = d.bars || [];
      state.warmup = d.warmup || [];
      state.quote = d.quote || {};
      state.meta = d.meta || {};

      if (!state.bars.length) throw new Error("Bu sembol için seçilen aralıkta veri bulunamadı.");

      applyData();
      renderQuote();
      setOHLC(state.bars[state.bars.length - 1]);
      refreshQuoteOnly();   // başlık fiyatı listedeki ile aynı kaynaktan gelsin

      // Karsilastirma serileri ayni interval/range/adjust ile yenilenmeli
      if (state.compare.length) await loadCompareBars();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      showError(err.message || String(err));
    } finally {
      if (seq === state.reqSeq) {
        state.loading = false;
        el.loader.classList.add("hidden");
      }
    }
  }

  // Grafik, izleme listesi, Hisseler tablosu ve kripto listesi AYNI sürede yenilenir
  const REFRESH_MS = 15000;

  // TEK FİYAT KAYNAĞI: /api/quotes'tan gelen her fiyat önce buraya girer; grafik başlığı, sol liste,
  // Hisseler ve Kripto tabloları aynı değeri gösterir (mum yanıtındaki quote yalnız ilk açılışta kullanılır).
  // Tablolardan (Hisseler/Kripto) gelen fiyat grafik başlığına ve sol listeye de yansısın
  function syncChartQuote() {
    const q = state.quotes[state.symbol];
    if (q && typeof q.price === "number" && !state.replay.on && state.quote) {
      state.quote = { ...state.quote, price: q.price, change: q.change, changePct: q.changePct };
      renderQuotePrice();
    }
    renderRows();
  }

  function shareQuote(q) {
    if (!q || !q.s || q.error || typeof q.price !== "number") return;
    state.quotes[q.s] = q;
    const tick = { price: q.price, changePct: q.changePct };
    if (/\.IS$/.test(q.s)) {
      const c = q.s.replace(/\.IS$/, "");
      if (typeof stocks !== "undefined" && stocks.codes !== undefined) stocks.quotes[c] = tick;
    } else if (typeof cryptoUi !== "undefined") {
      cryptoUi.quotes[q.s] = tick;
    }
    if (q.s === state.symbol && !state.replay.on && state.quote) {
      state.quote = { ...state.quote, price: q.price, change: q.change, changePct: q.changePct };
    }
  }

  async function loadQuotes() {
    const list = [];
    (state.favorites || []).forEach((s) => list.push(s));
    (state.recent || []).forEach((s) => { if (list.indexOf(s) < 0) list.push(s); });
    if (!list.length) return;

    try {
      for (let i = 0; i < list.length; i += 25) {
        const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(list.slice(i, i + 25).join(",")));
        if (!r.ok) continue;
        const d = await r.json();
        (d.quotes || []).forEach(shareQuote);
      }
      renderQuotePrice();
      renderRows();
    } catch (e) { /* sessiz */ }
  }

  // Kripto listesi (tum liste modu): ekrandaki liste fiyatlari 25'erli parcalarla
  let listQuotesBusy = false;
  async function loadListQuotes() {
    if (state.listMode !== "all" || state.allGroup !== "kripto") return;
    const items = (state.groups["kripto"] || {}).items || [];
    if (!items.length || listQuotesBusy) return;
    listQuotesBusy = true;
    try {
      for (let i = 0; i < items.length; i += 25) {
        const syms = items.slice(i, i + 25).map((it) => it.s);
        const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(syms.join(",")));
        if (!r.ok) continue;
        const d = await r.json();
        (d.quotes || []).forEach(shareQuote);
      }
      if (state.listMode === "all" && state.allGroup === "kripto") renderRows();
    } catch (e) { /* sessiz */ }
    finally { listQuotesBusy = false; }
  }

  function showError(msg) {
    el.errorBox.innerHTML =
      "<h3>Veri yüklenemedi</h3><p>" + esc(msg) +
      "</p><p style='margin-top:10px;opacity:.7'>İnternet bağlantını kontrol edip yenile (F5) veya ↻ düğmesine bas.</p>";
    el.errorBox.classList.remove("hidden");
  }

  // ============================================================
  // Ekran görüntüsü
  // ============================================================
  function takeScreenshot() {
    if (!chart || !state.bars.length) {
      toast("Grafik henüz hazır değil.", true);
      return;
    }

    let shot;
    try {
      // addTimeScale=true  -> alttaki zaman ölçeği de dahil
      // disableCrosshair=true -> crosshair çizgileri görüntüde olmasın
      shot = chart.takeScreenshot(true, true);
    } catch (e) {
      toast("Ekran görüntüsü alınamadı: " + e.message, true);
      return;
    }
    if (!shot) {
      toast("Ekran görüntüsü alınamadı.", true);
      return;
    }

    // --- Üst bilgi şeridi + filigran için yeni tuval ---
    const HEADER_H = Math.round(46 * (window.devicePixelRatio > 1 ? 2 : 1));
    const dpr = Math.max(1, Math.round(shot.width / Math.max(1, el.chartWrap.clientWidth)));

    const out = document.createElement("canvas");
    out.width = shot.width;
    out.height = shot.height + HEADER_H;
    const ctx = out.getContext("2d");

    const dark = isDark();
    const bg = dark ? "#0c1016" : "#ffffff";
    const fg = dark ? "#d1d4dc" : "#131722";
    const dim = dark ? "#787b86" : "#707a8a";

    // arka plan
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);

    // grafik
    ctx.drawImage(shot, 0, HEADER_H);

    // --- başlık şeridi ---
    const pad = Math.round(14 * dpr);
    const big = Math.max(12, Math.round(15 * dpr));
    const small = Math.max(9, Math.round(10.5 * dpr));

    let x = pad;
    const yBase = Math.round(HEADER_H * 0.62);

    // sembol kodu
    ctx.font = "bold " + big + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    ctx.fillStyle = dark ? "#f0f3fa" : "#131722";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(state.code, x, yBase);
    x += ctx.measureText(state.code).width + Math.round(12 * dpr);

    // mum aralığı
    const ivLabel = (INTERVALS.find((i) => i.id === state.interval) || {}).label || "";
    ctx.font = small + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    ctx.fillStyle = dim;
    ctx.fillText(ivLabel, x, yBase);
    x += ctx.measureText(ivLabel).width + Math.round(16 * dpr);

    // fiyat + değişim
    const q = state.quote || {};
    if (q.price !== undefined && q.price !== null) {
      const up = (q.change || 0) >= 0;
      const col = up ? (dark ? "#26a69a" : "#089981") : dark ? "#ef5350" : "#f23645";
      ctx.font = "bold " + big + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
      ctx.fillStyle = col;
      const priceTxt = fmtPrice(q.price);
      ctx.fillText(priceTxt, x, yBase);
      x += ctx.measureText(priceTxt).width + Math.round(8 * dpr);

      ctx.font = small + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
      const chgTxt = fmtSigned(q.change) + " (" + fmtPct(q.changePct) + ")";
      ctx.fillText(chgTxt, x, yBase);
      x += ctx.measureText(chgTxt).width + Math.round(16 * dpr);
    }

    // açık göstergeler (küçük, soluk)
    const activeInd = Object.keys(state.indicators)
      .filter((id) => state.indicators[id] && IND_DEFS[id])
      .map((id) => IND_DEFS[id].label.split(" (")[0]);
    if (activeInd.length) {
      ctx.font = small + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
      ctx.fillStyle = dim;
      const indTxt = activeInd.join(" · ");
      const avail = out.width - x - pad - Math.round(150 * dpr);
      if (ctx.measureText(indTxt).width < avail) ctx.fillText(indTxt, x, yBase);
    }

    // sağ üst: tarih/saat + kaynak
    const now = new Date();
    const stamp = now.toLocaleString("tr-TR", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
    ctx.textAlign = "right";
    ctx.font = small + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    ctx.fillStyle = dim;
    ctx.fillText(stamp, out.width - pad, yBase);
    ctx.font = "bold " + small + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    ctx.fillText("Borsa Takip", out.width - pad, yBase - Math.round(14 * dpr));
    ctx.textAlign = "left";

    // ayırıcı çizgi
    ctx.strokeStyle = dark ? "#2a2e39" : "#e0e3eb";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, HEADER_H - 0.5);
    ctx.lineTo(out.width, HEADER_H - 0.5);
    ctx.stroke();

    // --- filigran (sağ alt, soluk) ---
    ctx.save();
    ctx.globalAlpha = dark ? 0.07 : 0.05;
    ctx.font = "bold " + Math.round(30 * dpr) + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    ctx.fillStyle = fg;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(state.code, out.width - Math.round(70 * dpr), out.height - Math.round(10 * dpr));
    ctx.restore();

    // --- indir ---
    // Dosya adinda mum araliginin okunabilir karsiligi kullanilir.
    const IV_FILE = {
      "1m": "1dk", "2m": "2dk", "5m": "5dk", "10m": "10dk", "15m": "15dk", "30m": "30dk",
      "1h": "1saat", "2h": "2saat", "4h": "4saat",
      "1d": "gunluk", "1wk": "haftalik", "1mo": "aylik",
    };
    const fileIv = IV_FILE[state.interval] || state.interval;
    const datePart = now.toISOString().slice(0, 10);
    const filename = state.code + "_" + fileIv + "_" + datePart + ".png";

    out.toBlob(function (blob) {
      if (!blob) {
        toast("Görüntü oluşturulamadı.", true);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast("Grafik indirildi: " + filename);
    }, "image/png");
  }

  let toastTimer = null;
  function toast(msg, isError) {
    let t = document.getElementById("toastBox");
    if (!t) {
      t = document.createElement("div");
      t.id = "toastBox";
      t.className = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.className = "toast" + (isError ? " error" : "") + " show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  // ============================================================
  // Grafik tipi menüsü
  // ============================================================
  function renderTypeMenu() {
    el.typeMenu.innerHTML = CHART_TYPES.map((t) =>
      '<div class="dd-item' + (state.chartType === t.id ? " on" : "") + '" data-type="' + t.id + '">' +
      '<span class="dd-check">' + (state.chartType === t.id ? "✓" : "") + "</span>" +
      '<span style="width:14px;text-align:center;opacity:.7">' + t.icon + "</span>" +
      "<span>" + esc(t.label) + "</span></div>"
    ).join("");

    el.typeMenu.querySelectorAll("[data-type]").forEach((n) => {
      n.onclick = (ev) => {
        ev.stopPropagation();
        setChartType(n.dataset.type);
        el.typeMenu.classList.add("hidden");
      };
    });

    const cur = CHART_TYPES.find((t) => t.id === state.chartType) || CHART_TYPES[0];
    el.chartTypeIcon.textContent = cur.icon;
    el.chartTypeLabel.textContent = cur.label;
  }

  // ============================================================
  // AL / SAT Sinyalleri (grafik marker'ları)
  // ============================================================
  const SIGNAL_MODES = [
    { id: "off", label: "Kapalı", short: "Sinyal", desc: "Grafikte sinyal gösterme" },
    { id: "supertrend", label: "Supertrend (10, 3)", short: "Sinyal · ST", desc: "Trend yeşile dönünce AL, kırmızıya dönünce SAT" },
    { id: "ema", label: "EMA 21 / 50 Kesişimi", short: "Sinyal · EMA", desc: "EMA 21, EMA 50'yi yukarı kesince AL, aşağı kesince SAT" },
    { id: "combo", label: "Karma (EMA 21 + MACD)", short: "Sinyal · Karma", desc: "Fiyat EMA 21 üstünde + MACD pozitifte AL; tersinde SAT" },
  ];
  const SHORT_INTRA = new Set(["1m", "2m", "5m", "10m", "15m", "30m"]);

  function computeSignals(mode, warm, bars) {
    if (!mode || mode === "off" || !bars || !bars.length) return [];
    const w = Array.isArray(warm) ? warm : [];
    const all = w.length ? w.concat(bars) : bars;
    const off = w.length;
    const n = all.length;
    const closes = all.map((b) => b[4]);
    const out = [];
    const push = (i, side) => {
      if (i < off) return;
      out.push({
        time: all[i][0],
        side: side,
        low: all[i][3],
        high: all[i][2],
        price: all[i][4],
      });
    };

    if (mode === "supertrend") {
      const st = supertrend(all, 10, 3);
      for (let i = 1; i < n; i++) {
        if (st.line[i] === null || st.line[i - 1] === null) continue;
        if (st.dir[i] !== st.dir[i - 1]) push(i, st.dir[i] === 1 ? "buy" : "sell");
      }
    } else if (mode === "ema") {
      const e21 = ema(closes, 21);
      const e50 = ema(closes, 50);
      for (let i = 1; i < n; i++) {
        if (e21[i] === null || e50[i] === null || e21[i - 1] === null || e50[i - 1] === null) continue;
        if (e21[i - 1] <= e50[i - 1] && e21[i] > e50[i]) push(i, "buy");
        else if (e21[i - 1] >= e50[i - 1] && e21[i] < e50[i]) push(i, "sell");
      }
    } else if (mode === "combo") {
      const e21 = ema(closes, 21);
      const mc = macd(closes, 12, 26, 9);
      const rs = rsi(closes, 14);
      let pos = 0;
      for (let i = 1; i < n; i++) {
        if (e21[i] === null || mc.line[i] === null || mc.signal[i] === null) continue;
        const c = all[i][4];
        const bull = c > e21[i] && mc.line[i] > mc.signal[i] && (rs[i] === null || rs[i] < 72);
        const bear = c < e21[i] && mc.line[i] < mc.signal[i];
        if (bull && pos !== 1) { pos = 1; push(i, "buy"); }
        else if (bear && pos !== -1) { pos = -1; push(i, "sell"); }
      }
    }
    return out;
  }

  function createSignalPrimitive() {
    let _chart = null;
    let _series = null;
    let _reqUpdate = null;
    let _signals = [];

    const drawRoundRect = (ctx, x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    const renderer = {
      draw(target) {
        if (!_chart || !_series || !_signals.length) return;
        target.useMediaCoordinateSpace((scope) => {
          const ctx = scope.context;
          const W = scope.mediaSize.width;
          const H = scope.mediaSize.height;
          ctx.save();
          ctx.font = "700 11px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const bh = 21, rad = 5, arrow = 6, gap = 7;

          for (let i = 0; i < _signals.length; i++) {
            const s = _signals[i];
            const x = _chart.timeScale().timeToCoordinate(s.time);
            if (x === null || !isFinite(x) || x < -40 || x > W + 40) continue;
            const yRef = state.chartType === "line" || state.chartType === "area"
              ? s.price
              : (s.side === "buy" ? s.low : s.high);
            const y = _series.priceToCoordinate(yRef);
            if (y === null || !isFinite(y)) continue;

            const isBuy = s.side === "buy";
            const label = isBuy ? "▲ AL" : "▼ SAT";
            const fill = isBuy ? "#00b86b" : "#e53935";
            const stroke = isBuy ? "#043320" : "#420a0a";
            const bw = Math.round(ctx.measureText(label).width + 14);
            const bx = Math.round(Math.max(2, Math.min(W - bw - 2, x - bw / 2)));

            let tipY, by;
            if (isBuy) {
              tipY = Math.min(H - bh - arrow - 4, y + gap);
              by = Math.round(tipY + arrow);
            } else {
              tipY = Math.max(bh + arrow + 4, y - gap);
              by = Math.round(tipY - arrow - bh);
            }

            // Gölge + rozet kutusu
            ctx.save();
            ctx.shadowColor = "rgba(0,0,0,0.5)";
            ctx.shadowBlur = 5;
            ctx.shadowOffsetY = 2;
            ctx.fillStyle = fill;
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 1.2;
            drawRoundRect(ctx, bx, by, bw, bh, rad);
            ctx.fill();
            ctx.stroke();

            // Ok ucu (üçgen)
            ctx.shadowColor = "transparent";
            ctx.beginPath();
            if (isBuy) {
              ctx.moveTo(x, tipY);
              ctx.lineTo(x - 5, by + 1);
              ctx.lineTo(x + 5, by + 1);
            } else {
              ctx.moveTo(x, tipY);
              ctx.lineTo(x - 5, by + bh - 1);
              ctx.lineTo(x + 5, by + bh - 1);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // Kalın beyaz metin
            ctx.fillStyle = "#ffffff";
            ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
          }
          ctx.restore();
        });
      },
    };

    const view = { zOrder: () => "top", renderer: () => renderer };
    return {
      attached(param) {
        _chart = param.chart;
        _series = param.series;
        _reqUpdate = param.requestUpdate;
      },
      detached() {
        _chart = null;
        _series = null;
        _reqUpdate = null;
      },
      paneViews() { return [view]; },
      setSignals(list) {
        _signals = list || [];
        if (_reqUpdate) _reqUpdate();
      },
    };
  }

  function applySignals() {
    if (!sMain) return;
    const list = state.signalMode === "off"
      ? []
      : computeSignals(state.signalMode, state.warmup, state.bars);
    try {
      if (!sMarkers && typeof sMain.attachPrimitive === "function") {
        sMarkers = createSignalPrimitive();
        sMain.attachPrimitive(sMarkers);
      }
      if (sMarkers && typeof sMarkers.setSignals === "function") {
        sMarkers.setSignals(list);
      }
    } catch (e) { /* yoksay */ }
  }

  // ============================================================
  // Destek / Direnç Bölgeleri Göstergesi (Swing Pivot + ATR Kümeleme)
  // ============================================================
  function calcSRZones(warm, bars, lookback, pivotLen, maxZones) {
    const w = Array.isArray(warm) ? warm : [];
    const all = w.length ? w.concat(bars) : (bars || []);
    if (all.length < pivotLen * 2 + 5) return [];
    const sub = all.slice(-Math.max(lookback, pivotLen * 2 + 5));
    const n = sub.length;
    const lastClose = sub[n - 1][4];
    if (!(lastClose > 0)) return [];

    // ATR(14) tabanli uyarlanabilir bant kalinligi ve kumeleme toleransi
    const atrArr = atr(sub, 14);
    let atrVal = null;
    for (let i = n - 1; i >= 0; i--) {
      if (atrArr[i] !== null && isFinite(atrArr[i]) && atrArr[i] > 0) { atrVal = atrArr[i]; break; }
    }
    const bandHalf = Math.max(atrVal ? atrVal * 0.35 : 0, lastClose * 0.004);
    const tol = Math.max(atrVal ? atrVal * 0.95 : 0, lastClose * 0.015);

    const pivots = [];
    for (let i = pivotLen; i < n - pivotLen; i++) {
      let isHigh = true;
      let isLow = true;
      const hi = sub[i][2];
      const lo = sub[i][3];
      for (let j = i - pivotLen; j <= i + pivotLen; j++) {
        if (j === i) continue;
        if (sub[j][2] > hi) isHigh = false;
        if (sub[j][3] < lo) isLow = false;
        if (!isHigh && !isLow) break;
      }
      if (isHigh) pivots.push({ price: hi, time: sub[i][0], idx: i });
      if (isLow) pivots.push({ price: lo, time: sub[i][0], idx: i });
    }
    if (!pivots.length) return [];

    // Fiyata gore sirala ve yakin pivotlari tek bolgede kumele
    pivots.sort((a, b) => a.price - b.price);
    const clusters = [];
    for (let i = 0; i < pivots.length; i++) {
      const pv = pivots[i];
      const cur = clusters.length ? clusters[clusters.length - 1] : null;
      if (cur && Math.abs(pv.price - cur.mid) <= tol) {
        cur.sum += pv.price;
        cur.touches++;
        cur.mid = cur.sum / cur.touches;
        cur.low = Math.min(cur.low, pv.price);
        cur.high = Math.max(cur.high, pv.price);
        if (pv.idx < cur.firstIdx) { cur.firstIdx = pv.idx; cur.firstTime = pv.time; }
      } else {
        clusters.push({
          sum: pv.price,
          touches: 1,
          mid: pv.price,
          low: pv.price,
          high: pv.price,
          firstIdx: pv.idx,
          firstTime: pv.time,
        });
      }
    }

    // Her bolgeye en az bandHalf kalinlik ver (tek temaslar da bolge olarak gorunsun)
    const zones = clusters.map((c) => {
      const lo = Math.min(c.low, c.mid - bandHalf);
      const hi = Math.max(c.high, c.mid + bandHalf);
      const type = c.mid > lastClose ? "res" : "sup";
      const dist = Math.abs(c.mid - lastClose) / lastClose;
      return { type, low: lo, high: hi, mid: c.mid, touches: c.touches, firstTime: c.firstTime, dist };
    });

    // Fiyata en yakin maxZones direnc + maxZones destek sec (cok yakin cakisanlari ele)
    const pick = (list) => {
      list.sort((a, b) => a.dist - b.dist);
      const out = [];
      for (let i = 0; i < list.length && out.length < maxZones; i++) {
        const z = list[i];
        if (out.some((o) => !(z.high < o.low || z.low > o.high))) continue;
        out.push(z);
      }
      return out;
    };
    const res = pick(zones.filter((z) => z.type === "res"));
    const sup = pick(zones.filter((z) => z.type === "sup"));
    res.forEach((z, i) => { z.tag = "D" + (i + 1); });
    sup.forEach((z, i) => { z.tag = "S" + (i + 1); });
    return res.concat(sup);
  }

  function createSRPrimitive() {
    let _chart = null;
    let _series = null;
    let _reqUpdate = null;
    let _zones = [];

    const renderer = {
      draw(target) {
        if (!_chart || !_series || !_zones.length) return;
        target.useMediaCoordinateSpace((scope) => {
          const ctx = scope.context;
          const W = scope.mediaSize.width;
          const H = scope.mediaSize.height;
          const dark = isDark();
          ctx.save();
          ctx.font = "600 10.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";

          for (let i = 0; i < _zones.length; i++) {
            const z = _zones[i];
            const yRaw = _series.priceToCoordinate(z.mid);
            if (yRaw === null || !isFinite(yRaw)) continue;
            if (yRaw < -20 || yRaw > H + 20) continue;
            const y = Math.round(yRaw) + 0.5;

            let rawX0 = _chart.timeScale().timeToCoordinate(z.firstTime);
            if (rawX0 !== null && isFinite(rawX0) && rawX0 > W) continue;
            const hasVisiblePivot = rawX0 !== null && isFinite(rawX0) && rawX0 >= 0;
            const x0 = hasVisiblePivot ? rawX0 : 0;

            const isRes = z.type === "res";
            const strong = z.touches > 1;
            const lineCol = isRes
              ? (dark ? (strong ? "rgba(255, 99, 105, 0.88)" : "rgba(255, 107, 112, 0.62)")
                      : (strong ? "rgba(211, 47, 47, 0.85)" : "rgba(211, 47, 47, 0.58)"))
              : (dark ? (strong ? "rgba(47, 212, 178, 0.88)" : "rgba(47, 196, 165, 0.62)")
                      : (strong ? "rgba(0, 137, 95, 0.85)" : "rgba(0, 137, 95, 0.58)"));
            const txtCol = isRes
              ? (dark ? "#ff8a8f" : "#b71c1c")
              : (dark ? "#54e3c5" : "#0b6e4f");

            // Yatay destek/direnc cizgisi (2+ temas duz ve kalin, 1 temas kesikli)
            ctx.save();
            ctx.strokeStyle = lineCol;
            ctx.lineWidth = strong ? 1.5 : 1;
            if (!strong) ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(x0, y);
            ctx.lineTo(W, y);
            ctx.stroke();

            // Baslangic pivot noktasi isareti (sadece ekran icindeyse)
            if (hasVisiblePivot) {
              ctx.setLineDash([]);
              ctx.fillStyle = lineCol;
              ctx.beginPath();
              ctx.arc(x0, y, strong ? 3 : 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();

            // Sag kenarda kompakt etiket: "D1 · 61.20 (3x)"
            const label = z.tag + " · " + fmtPrice(z.mid) + (strong ? " (" + z.touches + "x)" : "");
            if (y > 10 && y < H - 10) {
              const tw = ctx.measureText(label).width;
              const padX = 5;
              const bh = 16;
              const bw = tw + padX * 2;
              const lx = W - 4;
              const bx = lx - tw - padX;
              const by = y - bh / 2;

              ctx.save();
              ctx.fillStyle = dark ? "rgba(12, 16, 22, 0.88)" : "rgba(255, 255, 255, 0.92)";
              ctx.strokeStyle = lineCol;
              ctx.lineWidth = 1;
              ctx.beginPath();
              if (typeof ctx.roundRect === "function") {
                ctx.roundRect(bx, by, bw, bh, 3);
              } else {
                ctx.rect(bx, by, bw, bh);
              }
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = txtCol;
              ctx.fillText(label, lx, y + 0.5);
              ctx.restore();
            }
          }
          ctx.restore();
        });
      },
    };

    const view = { zOrder: () => "bottom", renderer: () => renderer };
    return {
      attached(param) {
        _chart = param.chart;
        _series = param.series;
        _reqUpdate = param.requestUpdate;
      },
      detached() {
        _chart = null;
        _series = null;
        _reqUpdate = null;
      },
      paneViews() { return [view]; },
      setZones(list) {
        _zones = list || [];
        if (_reqUpdate) _reqUpdate();
      },
    };
  }

  function applySRZones() {
    if (!sMain) return;
    let zones = [];
    if (state.indicators && state.indicators.sr && state.bars && state.bars.length) {
      const p = indParams("sr");
      zones = calcSRZones(state.warmup, state.bars, p.lookback || 120, p.pivot || 5, p.zones || 3);
    }
    try {
      if (!sSR && zones.length && typeof sMain.attachPrimitive === "function") {
        sSR = createSRPrimitive();
        sMain.attachPrimitive(sSR);
      }
      if (sSR && typeof sSR.setZones === "function") {
        sSR.setZones(zones);
      }
    } catch (e) { /* yoksay */ }
  }

  function setSignalMode(id) {
    if (!SIGNAL_MODES.some((m) => m.id === id)) id = "off";
    state.signalMode = id;
    store("signalMode", id);
    renderSignalMenu();
    applySignals();
    if (id !== "off" && SHORT_INTRA.has(state.interval)) {
      toast("3+ ay vade için Günlük / 1Y önerilir (Sinyal menüsünden tek tıkla geçebilirsin)");
    }
  }

  function renderSignalMenu() {
    if (!el.signalMenu) return;
    const showDailyJump = state.interval !== "1d" || state.range !== "1y";
    el.signalMenu.innerHTML =
      SIGNAL_MODES.map((m) =>
        '<div class="dd-item' + (state.signalMode === m.id ? " on" : "") + '" data-sig="' + m.id + '" title="' + esc(m.desc) + '">' +
        '<span class="dd-check">' + (state.signalMode === m.id ? "✓" : "") + "</span>" +
        "<span>" + esc(m.label) + "</span></div>"
      ).join("") +
      (showDailyJump
        ? '<div class="dd-sep"></div>' +
          '<div class="dd-item" data-sig-daily="1" title="3+ ay vade için en az gürültülü görünüm">' +
          '<span class="dd-check"></span><span>Günlük / 1Y\'ye geç (3+ ay vade)</span></div>'
        : "");

    el.signalMenu.querySelectorAll("[data-sig]").forEach((n) => {
      n.onclick = (ev) => {
        ev.stopPropagation();
        setSignalMode(n.dataset.sig);
        el.signalMenu.classList.add("hidden");
      };
    });
    const jump = el.signalMenu.querySelector("[data-sig-daily]");
    if (jump) {
      jump.onclick = (ev) => {
        ev.stopPropagation();
        el.signalMenu.classList.add("hidden");
        state.interval = "1d";
        state.range = "1y";
        store("interval", "1d");
        store("range", "1y");
        buildButtons();
        loadBars();
      };
    }

    const cur = SIGNAL_MODES.find((m) => m.id === state.signalMode) || SIGNAL_MODES[0];
    if (el.signalLabel) el.signalLabel.textContent = cur.short;
    if (el.btnSignal) el.btnSignal.classList.toggle("active", state.signalMode !== "off");
  }

  // ============================================================
  // Tam ekran
  // ============================================================
  function toggleFullscreen() {
    const doc = document;
    const target = document.documentElement;

    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      const req = target.requestFullscreen || target.webkitRequestFullscreen;
      if (req) {
        req.call(target).catch(() => {
          // tarayici izin vermezse CSS tabanli tam ekran
          setPseudoFullscreen(true);
        });
      } else setPseudoFullscreen(true);
    } else {
      const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
      if (exit) exit.call(doc).catch(() => setPseudoFullscreen(false));
      else setPseudoFullscreen(false);
    }
  }

  function setPseudoFullscreen(on) {
    state.fullscreen = on;
    document.body.classList.toggle("pseudo-fullscreen", on);
    el.btnFullscreen.classList.toggle("active", on);
    requestAnimationFrame(sizeChart);
    setTimeout(sizeChart, 120);
    setTimeout(sizeChart, 350);
  }

  function onFullscreenChange() {
    const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
    state.fullscreen = active;
    el.btnFullscreen.classList.toggle("active", active);
    document.body.classList.toggle("pseudo-fullscreen", active && !document.fullscreenElement);
    requestAnimationFrame(sizeChart);
    setTimeout(sizeChart, 120);
    setTimeout(sizeChart, 350);
  }

  // ============================================================
  // CSV dışa aktarma
  // ============================================================
  function renderExportMenu() {
    el.exportMenu.innerHTML =
      '<div class="dd-item" data-exp="csv">' +
      '<span style="width:14px;text-align:center;opacity:.7">▤</span>' +
      "<span>Grafik verisini CSV indir</span></div>" +
      '<div class="dd-item" data-exp="csvall">' +
      '<span style="width:14px;text-align:center;opacity:.7">☰</span>' +
      "<span>Tüm favorilerin fiyatlarını CSV</span></div>" +
      '<div class="dd-item" data-exp="backup">' +
      '<span style="width:14px;text-align:center;opacity:.7">⇩</span>' +
      "<span>Ayarları yedekle (JSON)</span></div>" +
      '<div class="dd-item" data-exp="restore">' +
      '<span style="width:14px;text-align:center;opacity:.7">⇧</span>' +
      "<span>Yedekten geri yükle…</span></div>" +
      '<div class="dd-hint">CSV Excel / Google Sheets ile açılır. Yedek: favori, alarm, portföy, çizim ve ayarlar.</div>';

    el.exportMenu.querySelectorAll("[data-exp]").forEach((n) => {
      n.onclick = (ev) => {
        ev.stopPropagation();
        el.exportMenu.classList.add("hidden");
        if (n.dataset.exp === "csv") exportCsv();
        else if (n.dataset.exp === "backup") exportBackup();
        else if (n.dataset.exp === "restore") el.backupFile.click();
        else exportQuotesCsv();
      };
    });
  }

  // ============================================================
  // Bağlantı ve senkron (online sürüm: GitHub Pages + Cloudflare Worker + KV)
  // Yerel sunucuda (127.0.0.1) hiçbiri devreye girmez.
  // ============================================================
  const CONN_KEY = "bistTerminal.conn";      // Worker adresi + parola + senkron sürümü (yedeğe ve KV'ye girmez)
  const SYNC_LOCAL_KEYS = ["sidebar", "drawCollapsed"];   // cihaza özgü görünüm: senkronlanmaz
  const SYNC_HARD_KEYS = ["favorites", "alerts", "portfolio", "pfRealized", "pfTxs", "drawings", "indicators", "indParams", "riskParams", "adjust"];
  const SYNC_PUSH_DELAY = 8000;              // değişiklikten sonra toplu gönderme (KV günlük 1000 yazma sınırı)
  const SYNC_TICK = 60000;                   // sekme açıkken sunucuyu yoklama
  const conn = { online: false, url: "", pass: "", rev: 0, dirty: false };
  let syncTimer = null;
  let syncBusy = false;
  let syncBadgeTimer = null;

  function isLocalHost(h) {
    return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
  }

  // "abc.workers.dev/" -> "https://abc.workers.dev"; geçersizse ""
  function connNormalizeUrl(u) {
    let s = String(u === null || u === undefined ? "" : u).trim();
    if (!s) return "";
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s;
    try {
      const x = new URL(s);
      if (x.protocol !== "https:" && !(x.protocol === "http:" && isLocalHost(x.hostname))) return "";
      if (!x.hostname || (x.hostname.indexOf(".") < 0 && !isLocalHost(x.hostname))) return "";
      return x.origin;
    } catch (e) {
      return "";
    }
  }

  function syncIsLocalKey(k) { return SYNC_LOCAL_KEYS.indexOf(k) >= 0; }
  function syncIsHardKey(k) { return SYNC_HARD_KEYS.indexOf(k) >= 0; }

  // Sunucuya giden veri: cihaza özgü anahtarlar çıkarılır
  function syncStrip(data) {
    const o = {};
    Object.keys(data || {}).forEach((k) => { if (!syncIsLocalKey(k)) o[k] = data[k]; });
    return o;
  }

  // Sunucudan gelen veri bu cihazın yerel anahtarlarıyla birleştirilir
  function syncApply(localData, remoteData) {
    const o = syncStrip(remoteData);
    SYNC_LOCAL_KEYS.forEach((k) => { if (localData && localData[k] !== undefined) o[k] = localData[k]; });
    return o;
  }

  // Kullanıcı verisi (favori, alarm, portföy, çizim...) var mı?
  function syncHasData(data) {
    const d = data || {};
    return SYNC_HARD_KEYS.some((k) => {
      const v = d[k];
      if (Array.isArray(v)) return v.length > 0;
      if (v && typeof v === "object") return Object.keys(v).length > 0;
      return false;
    });
  }

  // local: { rev, dirty, hasData }, remote: { rev }  ->  none | same | push | pull | conflict
  function syncDecide(local, remote) {
    if (!remote || !(remote.rev > 0)) return local.hasData ? "push" : "none";
    if (local.rev === 0) return local.hasData ? "conflict" : "pull";   // bu cihaz hiç senkronlanmadı
    if (remote.rev === local.rev) return local.dirty ? "push" : "same";
    if (remote.rev > local.rev) return local.dirty ? "conflict" : "pull";
    return "conflict";
  }

  function connLoad() {
    try {
      const o = JSON.parse(localStorage.getItem(CONN_KEY) || "{}");
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch (e) {
      return {};
    }
  }

  function connSave() {
    try {
      localStorage.setItem(CONN_KEY, JSON.stringify({ url: conn.url, pass: conn.pass, rev: conn.rev, dirty: conn.dirty }));
    } catch (e) { /* yoksay */ }
  }

  function syncLocalData() {
    try {
      const o = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch (e) {
      return {};
    }
  }

  function syncBadge(text, kind) {
    let b = document.getElementById("syncBadge");
    clearTimeout(syncBadgeTimer);
    if (!text) {
      if (b) b.remove();
      return;
    }
    if (!b) {
      b = document.createElement("div");
      b.id = "syncBadge";
      document.body.appendChild(b);
    }
    b.className = "sync-badge" + (kind ? " " + kind : "");
    b.textContent = text;
    if (kind === "ok") syncBadgeTimer = setTimeout(() => syncBadge(""), 2500);
  }

  // Tüm API istekleri bundan geçer: online'da parola başlığı ve varsayılan zaman aşımı eklenir
  function apiFetch(url, opts) {
    const o = Object.assign({}, opts || {});
    let ctl = null;
    let timer = null;
    if (!o.signal && typeof AbortController === "function") {
      ctl = new AbortController();
      o.signal = ctl.signal;
      timer = setTimeout(() => ctl.abort(), 15000);
    }
    const clear = () => { if (timer) clearTimeout(timer); };
    if (!conn.online) return fetch(url, o).finally(clear);
    o.headers = Object.assign({}, o.headers || {}, { "X-Pass": conn.pass });
    return fetch(url, o).then((r) => {
      if (r.status === 401) {
        // Parola geçersiz: silinir, sayfa yenilenince bağlantı penceresi açılır
        conn.pass = "";
        connSave();
        location.reload();
      }
      return r;
    }).finally(clear);
  }

  function syncFetchState(init) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
    const o = Object.assign({}, init || {}, ctl ? { signal: ctl.signal } : {});
    o.headers = Object.assign({}, o.headers || {}, { "X-Pass": conn.pass });
    return fetch(conn.url + "/api/state", o).finally(() => { if (t) clearTimeout(t); });
  }

  function syncErrText(e) {
    if (e && (e.name === "AbortError" || /aborted/i.test(String(e.message || "")))) return "zaman aşımı, tekrar denenecek";
    return (e && e.message) || "hata";
  }

  // Bağlantı denemesi: { ok, status, error }
  async function connTest(url, pass) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
    try {
      const r = await fetch(url + "/api/state", { headers: { "X-Pass": pass }, signal: ctl ? ctl.signal : undefined });
      if (r.ok) return { ok: true, status: r.status };
      let msg = "HTTP " + r.status;
      try { msg = (await r.json()).error || msg; } catch (e2) { /* yoksay */ }
      return { ok: false, status: r.status, error: r.status === 401 ? "Parola hatalı." : msg };
    } catch (e) {
      return { ok: false, status: 0, error: "Worker'a ulaşılamadı. Adres doğru mu, Worker açık mı?" };
    } finally {
      if (t) clearTimeout(t);
    }
  }

  // Giris penceresi. lockUrl: adres config.js'ten geliyorsa yalniz parola sorulur
  function connDialog(prefillUrl, firstMessage, lockUrl) {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.className = "conn-overlay";
      wrap.innerHTML =
        '<form class="conn-box" autocomplete="off">' +
        '<div class="conn-logo"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5-6 4 4 8-9"/></svg></div>' +
        '<div class="conn-title">Borsa <span>Takip</span></div>' +
        '<p class="conn-help">' + (lockUrl ? "Devam etmek için parolanı gir." : "Worker adresini ve parolayı gir. Bu cihazda saklanır.") + "</p>" +
        (lockUrl ? "" : '<input id="connUrl" type="url" placeholder="https://adin.hesap.workers.dev" spellcheck="false">') +
        '<input id="connPass" type="password" placeholder="Parola" spellcheck="false" autocomplete="current-password">' +
        '<div class="conn-err" id="connErr"></div>' +
        '<button type="submit" id="connGo">Giriş</button>' +
        "</form>";
      document.body.appendChild(wrap);
      const urlIn = wrap.querySelector("#connUrl");
      const passIn = wrap.querySelector("#connPass");
      const err = wrap.querySelector("#connErr");
      const go = wrap.querySelector("#connGo");
      if (urlIn) urlIn.value = prefillUrl || "";
      err.textContent = firstMessage || "";
      (urlIn && !prefillUrl ? urlIn : passIn).focus();
      wrap.querySelector("form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const url = lockUrl ? prefillUrl : connNormalizeUrl(urlIn.value);
        if (!url) { err.textContent = "Geçerli bir https adresi gir (örnek: https://adin.hesap.workers.dev)."; return; }
        if (!passIn.value) { err.textContent = "Parolayı gir."; return; }
        go.disabled = true;
        go.textContent = "Bağlanılıyor…";
        err.textContent = "";
        const r = await connTest(url, passIn.value);
        go.disabled = false;
        go.textContent = "Giriş";
        if (!r.ok) { err.textContent = r.error || "Bağlanılamadı."; passIn.select(); return; }
        conn.url = url;
        conn.pass = passIn.value;
        connSave();
        wrap.remove();
        resolve();
      });
    });
  }

  function syncMarkDirty() {
    if (!conn.online) return;
    conn.dirty = true;
    connSave();
  }

  // store() her yazışta çağırır: yalnız kullanıcı verisi değişince gönderme planlanır
  function syncTouch(key) {
    if (!conn.online || syncIsLocalKey(key) || !syncIsHardKey(key)) return;
    syncMarkDirty();
    syncBadge("↻ Senkron bekliyor", "wait");
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncFlush, SYNC_PUSH_DELAY);
  }

  // İki cihaz farklı: kullanıcıya sor. true = sunucudakini al
  function syncAskConflict(localData, remote) {
    const takeRemote = confirm(
      "Bu cihazdaki ve sunucudaki ayarlar (favori, alarm, portföy, çizim) farklı.\n\n" +
      "Tamam: sunucudaki alınır (bu cihazdakiler bist-yedek-onceki-....json olarak iner).\n" +
      "İptal: bu cihazdaki sunucuya yazılır (sunucudakiler silinir)."
    );
    if (takeRemote && syncHasData(localData)) {
      const now = new Date();
      downloadBlob(backupBuild(localData, now.toISOString()), backupFileName(now, "onceki"), "application/json;charset=utf-8");
    }
    return takeRemote;
  }

  async function syncPush(baseRev) {
    const data = syncStrip(syncLocalData());
    const r = await syncFetchState({
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseRev: baseRev, data: data }),
    });
    let body = {};
    try { body = await r.json(); } catch (e) { /* yoksay */ }
    if (r.status === 409) return { conflict: true };
    if (!r.ok) throw new Error(body.error || "HTTP " + r.status);
    conn.rev = body.rev;
    conn.dirty = false;
    connSave();
    return { conflict: false };
  }

  function stableJson(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(stableJson).join(",") + "]";
    const keys = Object.keys(v).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableJson(v[k])).join(",") + "}";
  }

  // Sunucu ile bu cihazı eşitler. atBoot: açılışta (sayfa yenilemeden uygular).
  // Dönüş: none | same | pushed | pulled | skipped
  async function syncReconcile(atBoot) {
    const r = await syncFetchState();
    if (r.status === 401) throw new Error("Parola hatalı.");
    if (!r.ok) throw new Error("HTTP " + r.status);
    const remote = await r.json();
    const localData = syncLocalData();
    let act = syncDecide({ rev: conn.rev, dirty: conn.dirty, hasData: syncHasData(localData) }, remote);
    if (act === "conflict") {
      if (stableJson(syncStrip(localData)) === stableJson(syncStrip(remote && remote.data))) {
        conn.rev = remote.rev;
        conn.dirty = false;
        connSave();
        return "same";
      }
      act = syncAskConflict(localData, remote) ? "pull" : "force-push";
    }
    if (act === "pull") {
      if (!atBoot && (state.drawDraft || (state.replay && state.replay.on))) return "skipped";  // çizim/Replay sürerken sayfa yenilenmez
      localStorage.setItem(STORE_KEY, JSON.stringify(syncApply(localData, remote.data)));
      conn.rev = remote.rev;
      conn.dirty = false;
      connSave();
      if (!atBoot) location.reload();
      return "pulled";
    }
    if (act === "push" || act === "force-push") {
      const p = await syncPush(remote.rev);
      if (p.conflict) throw new Error("Sunucu bu sırada değişti; tekrar denenecek.");
      return "pushed";
    }
    return act;
  }

  async function syncFlush() {
    if (!conn.online || syncBusy) return;
    syncBusy = true;
    clearTimeout(syncTimer);
    try {
      const res = await syncReconcile(false);
      if (res === "pushed") syncBadge("✓ Senkron tamam", "ok");
      else if (res === "skipped") syncBadge("↻ Başka cihazda değişiklik var", "wait");
      else if (conn.dirty) syncBadge("↻ Senkron bekliyor", "wait");
      else syncBadge("");
    } catch (e) {
      syncBadge("⚠ Senkron: " + syncErrText(e), "err");
      if (conn.dirty) syncTimer = setTimeout(syncFlush, SYNC_TICK);
    } finally {
      syncBusy = false;
    }
  }

  async function connLogout() {
    if (!conn.online) return;
    if (conn.dirty) {
      try { await syncFlush(); } catch (e) { /* en iyi çaba */ }
    }
    conn.pass = "";
    connSave();
    location.reload();
  }

  // Açılışta bir kez: bağlantıyı kur, sunucudaki veriyi al, dinleyicileri başlat
  async function connInit() {
    if (isLocalHost(location.hostname)) return;   // yerel sunucu: eskisi gibi
    conn.online = true;
    if (el.btnLogout) el.btnLogout.classList.remove("hidden");
    const cfg = window.BIST_CONFIG || {};
    const saved = connLoad();
    const fixedUrl = connNormalizeUrl(cfg.apiBase || "");   // config.js'te varsa adres sorulmaz
    conn.url = fixedUrl || connNormalizeUrl(saved.url || "");
    conn.pass = typeof saved.pass === "string" ? saved.pass : "";
    conn.rev = Number.isInteger(saved.rev) ? saved.rev : 0;
    conn.dirty = saved.dirty === true;
    let msg = "";
    if (conn.url && conn.pass) {
      const t = await connTest(conn.url, conn.pass);
      if (!t.ok && t.status === 401) { conn.pass = ""; msg = "Parola geçersiz. Yeniden gir."; }
    }
    if (!conn.url || !conn.pass) await connDialog(conn.url, msg, !!fixedUrl);
    API = conn.url;
    try {
      const res = await syncReconcile(true);
      if (res === "pulled") syncBadge("✓ Ayarlar sunucudan alındı", "ok");
      else if (res === "pushed") syncBadge("✓ Senkron tamam", "ok");
    } catch (e) {
      syncBadge("⚠ Senkron: " + syncErrText(e), "err");
    }
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" || conn.dirty) syncFlush(); });
    window.addEventListener("online", syncFlush);
    window.addEventListener("pagehide", () => {
      if (!conn.dirty) return;
      try {
        fetch(conn.url + "/api/state", {
          method: "PUT", keepalive: true,
          headers: { "X-Pass": conn.pass, "Content-Type": "application/json" },
          body: JSON.stringify({ baseRev: conn.rev, data: syncStrip(syncLocalData()) }),
        });
      } catch (e) { /* en iyi çaba */ }
    });
    setInterval(() => { if (document.visibilityState === "visible") syncFlush(); }, SYNC_TICK);
  }

  // ============================================================
  // Yedekle / geri yükle (tüm yerel ayarlar tek JSON dosyasında)
  // ============================================================
  const BACKUP_APP = "borsa-takip";
  const BACKUP_APP_LEGACY = "bist-terminal";
  const BACKUP_VERSION = 1;
  const BACKUP_MAX_CHARS = 5 * 1024 * 1024;

  function backupFileName(d, tag) {
    return "bist-yedek-" + (tag ? tag + "-" : "") + d.toISOString().slice(0, 10) + ".json";
  }

  function backupBuild(data, nowIso) {
    return JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, savedAt: nowIso, data: data }, null, 1);
  }

  function backupParse(text) {
    if (typeof text !== "string" || !text.trim()) return { ok: false, error: "Dosya boş." };
    if (text.length > BACKUP_MAX_CHARS) return { ok: false, error: "Dosya çok büyük (5 MB üstü)." };
    let o;
    try { o = JSON.parse(text); } catch (e) { return { ok: false, error: "Dosya okunamadı (geçerli JSON değil)." }; }
    if (!o || typeof o !== "object" || Array.isArray(o) || (o.app !== BACKUP_APP && o.app !== BACKUP_APP_LEGACY)) {
      return { ok: false, error: "Bu bir Borsa Takip yedeği değil." };
    }
    if (typeof o.version !== "number" || o.version > BACKUP_VERSION) {
      return { ok: false, error: "Yedek daha yeni bir sürümden; bu sürüm okuyamıyor." };
    }
    if (!o.data || typeof o.data !== "object" || Array.isArray(o.data)) {
      return { ok: false, error: "Yedek verisi bozuk." };
    }
    const count = Object.keys(o.data).length;
    if (!count) return { ok: false, error: "Yedek boş; mevcut ayarlar silinmesin diye yüklenmedi." };
    return { ok: true, data: o.data, count: count, savedAt: o.savedAt || "" };
  }

  function backupSummary(data) {
    const n = (v) => (Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : 0);
    const d = data || {};
    return n(d.favorites) + " favori, " + n(d.alerts) + " alarm, " + n(d.portfolio) + " portföy kaydı, " +
      n(d.drawings) + " sembolde çizim";
  }

  function exportBackup() {
    let data = {};
    try { data = JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {}; } catch (e) { data = {}; }
    if (!Object.keys(data).length) {
      toast("Yedeklenecek ayar yok.", true);
      return;
    }
    const now = new Date();
    const name = backupFileName(now);
    downloadBlob(backupBuild(data, now.toISOString()), name, "application/json;charset=utf-8");
    toast("Yedek indirildi: " + name + " (" + backupSummary(data) + ")");
  }

  async function importBackup(file) {
    if (!file) return;
    let text = "";
    try { text = await file.text(); } catch (e) { toast("Dosya okunamadı.", true); return; }
    const r = backupParse(text);
    if (!r.ok) {
      toast(r.error, true);
      return;
    }
    const when = r.savedAt ? " (" + r.savedAt.slice(0, 10) + ")" : "";
    const ok = confirm(
      "Yedek" + when + ": " + backupSummary(r.data) + ".\n\n" +
      "Mevcut favoriler, alarmlar, portföy, çizimler ve ayarlar bununla DEĞİŞTİRİLECEK.\n" +
      "Önceki durum otomatik olarak bist-yedek-onceki-....json diye indirilecek.\nDevam edilsin mi?"
    );
    if (!ok) return;
    // Yanlis dosya secildiyse donus yolu: mevcut durumun otomatik yedegi
    try {
      const cur = JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {};
      if (Object.keys(cur).length) {
        const now = new Date();
        downloadBlob(backupBuild(cur, now.toISOString()), backupFileName(now, "onceki"), "application/json;charset=utf-8");
      }
    } catch (e) { /* okunamadiysa geri yukleme yine de devam eder */ }
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(r.data));
    } catch (e) {
      toast("Yedek yazılamadı: " + e.message, true);
      return;
    }
    syncMarkDirty();   // online: sayfa yenilenince sunucuya yazılır
    location.reload();
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportCsv() {
    if (!state.bars.length) {
      toast("Dışa aktarılacak veri yok.", true);
      return;
    }
    const rows = [["Tarih", "Acilis", "Yuksek", "Dusuk", "Kapanis", "Hacim"]];
    state.bars.forEach((b) => rows.push([b[0], b[1], b[2], b[3], b[4], b[5] === null ? "" : b[5]]));

    // Turkce Excel icin noktali virgul ayirici + BOM
    const csv = "\ufeff" + rows.map((r) => r.join(";")).join("\r\n");
    const fileIv = { "1m": "1dk", "2m": "2dk", "5m": "5dk", "10m": "10dk", "15m": "15dk", "30m": "30dk",
      "1h": "1saat", "2h": "2saat", "4h": "4saat", "1d": "gunluk", "1wk": "haftalik", "1mo": "aylik" }[state.interval] || state.interval;
    const name = state.code + "_" + fileIv + "_" + new Date().toISOString().slice(0, 10) + ".csv";
    downloadBlob(csv, name, "text/csv;charset=utf-8");
    toast("CSV indirildi: " + name + " (" + state.bars.length + " satır)");
  }

  function exportQuotesCsv() {
    if (!state.favorites.length) {
      toast("Önce favorilere hisse ekle.", true);
      return;
    }
    const rows = [["Sembol", "Unvan", "Fiyat", "Degisim", "Degisim%"]];
    state.favorites.forEach((s) => {
      const it = state.symbolMap[s] || { code: s, name: "" };
      const q = state.quotes[s] || {};
      rows.push([
        it.code, (it.name || "").replace(/;/g, ","),
        q.price === undefined ? "" : q.price,
        q.change === undefined ? "" : q.change,
        q.changePct === undefined ? "" : q.changePct,
      ]);
    });
    const csv = "\ufeff" + rows.map((r) => r.join(";")).join("\r\n");
    downloadBlob(csv, "favoriler_" + new Date().toISOString().slice(0, 10) + ".csv", "text/csv;charset=utf-8");
    toast("Favori listesi CSV olarak indirildi.");
  }

  // ============================================================
  // Çizim araçları
  // ============================================================
  const DRAW_TOOLS = {
    none: null,
    hline: { points: 1, label: "Fiyat seviyesine tıkla" },
    trend: { points: 2, label: "Başlangıç ve bitiş noktasına tıkla" },
    ray: { points: 2, label: "Işının başlangıcı ve yönüne tıkla" },
    fib: { points: 2, label: "Fibonacci için dip ve tepe noktalarına tıkla" },
    rect: { points: 2, label: "Bölgenin iki köşesine tıkla" },
    measure: { points: 2, label: "Ölçüm için ilk ve ikinci muma tıkla" },
  };

  const DRAW_COLORS = {
    hline: "#f0a800",
    trend: "#2962ff",
    ray: "#26a69a",
    fib: "#9c6ade",
    rect: "rgba(41, 98, 255, 0.85)",
    measure: "#f0a800",
  };

  function setDrawTool(tool) {
    state.drawTool = tool || "none";
    state.drawDraft = null;

    document.querySelectorAll(".draw-btn[data-tool]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tool === state.drawTool && state.drawTool !== "none");
    });

    if (state.drawTool === "none") {
      el.drawHint.classList.add("hidden");
      el.chart.style.cursor = "";
    } else {
      const def = DRAW_TOOLS[state.drawTool];
      el.drawHint.textContent = def ? def.label + " · iptal için Esc" : "";
      el.drawHint.classList.remove("hidden");
      el.chart.style.cursor = "crosshair";
    }
    renderDrawings();
  }

  // Grafik tıklaması: çizim aracı aktifse nokta ekle
  function onChartClick(param) {
    // Çizim aracı kapalıyken: bir çizime tıklandıysa seç, değilse seçimi kaldır
    if (state.drawTool === "none") {
      const hit = pickDrawingAt(param);
      if (hit) {
        drawSelId = hit;
        setDrawEditable(true);
        renderDrawHandles();
      } else {
        drawSelId = null;
        renderDrawHandles();
      }
      return;
    }

    if (!param || !param.time) return;

    const tool = state.drawTool;
    const def = DRAW_TOOLS[tool];
    if (!def) return;

    const price = getPriceFromPoint(param);
    if (price === null) return;

    const t = timeKey(param.time);

    if (!state.drawDraft) state.drawDraft = { type: tool, points: [] };
    state.drawDraft.points.push({ time: t, price: price });

    if (state.drawDraft.points.length >= def.points) {
      state.drawings.push({
        id: "d" + Date.now() + Math.random().toString(36).slice(2, 6),
        symbol: state.symbol,
        type: tool,
        points: state.drawDraft.points.slice(),
        color: DRAW_COLORS[tool] || "#2962ff",
      });
      state.drawDraft = null;
      store("drawings", state.drawings);
      renderDrawings();

      // Tek noktalık araçlarda araç açık kalsın, iki noktalıda imlece dön
      if (def.points > 1) setDrawTool("none");
    } else {
      renderDrawings();
    }
  }

  function isCurDrawing(d) {
    return !!(d && (!d.symbol || d.symbol === state.symbol));
  }

  function getPriceFromPoint(param) {
    try {
      // Oncelik: tiklanan piksel Y koordinatinin gercek fiyati
      if (param && param.point && sMain && typeof sMain.coordinateToPrice === "function") {
        const py = sMain.coordinateToPrice(param.point.y);
        if (py !== null && isFinite(py)) return py;
      }
      if (param && param.seriesData && sMain) {
        const d = param.seriesData.get(sMain);
        if (d) {
          if (d.close !== undefined) return d.close;
          if (d.value !== undefined) return d.value;
        }
      }
    } catch (e) { /* yoksay */ }
    return null;
  }

  // Çizimleri grafiğe uygula
  function renderDrawings() {
    if (!chart) return;

    // Eski çizim serilerini kaldır
    drawSeries.forEach((s) => {
      try { chart.removeSeries(s); } catch (e) { /* yoksay */ }
    });
    drawSeries = [];

    const curList = state.drawings.filter(isCurDrawing);
    const all = curList.slice();
    if (state.drawDraft && state.drawDraft.points.length) {
      all.push({ ...state.drawDraft, color: DRAW_COLORS[state.drawDraft.type] || "#2962ff", draft: true });
    }

    const bars = state.bars;
    if (!bars.length) {
      applyMeasurePrimitive([]);
      return;
    }

    const measureItems = [];

    all.forEach((d) => {
      try {
        if (d.type === "hline") {
          renderHLine(d);
        } else if (d.type === "trend" || d.type === "ray") {
          renderTrendLine(d, d.type === "ray");
        } else if (d.type === "rect") {
          renderRect(d);
        } else if (d.type === "fib") {
          renderFib(d);
        } else if (d.type === "measure") {
          renderMeasure(d, measureItems);
        }
      } catch (e) { /* tek çizim hatası diğerlerini bozmasın */ }
    });

    applyMeasurePrimitive(measureItems);

    el.drawBar.classList.toggle("has-drawings", curList.length > 0);

    // Tutamacları senkronize et
    try { renderDrawHandles(); } catch (e) { /* yoksay */ }
  }

  function cmpBarTime(a, b) {
    return a > b ? 1 : a < b ? -1 : 0;
  }

  // Yatay çizgi
  function renderHLine(d) {
    if (!d.points.length) return;
    const p = d.points[0];
    const tFirst = firstTime();
    const tLast = lastTime();
    const line = chart.addSeries(LWC.LineSeries, {
      color: d.color,
      lineWidth: d.lineWidth || (d.label ? 1.5 : 1),
      lineStyle: d.lineStyle === "solid" ? LWC.LineStyle.Solid : LWC.LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: !!d.label,
      crosshairMarkerVisible: false,
      title: d.label || "",
    });
    drawSeries.push(line);
    line.setData(tFirst === tLast
      ? [{ time: tFirst, value: p.price }]
      : [{ time: tFirst, value: p.price }, { time: tLast, value: p.price }]);
  }

  function firstTime() { return state.bars[0][0]; }
  function lastTime() { return state.bars[state.bars.length - 1][0]; }

  // Trend çizgisi / ışın: iki nokta arasında düz çizgi
  function renderTrendLine(d, isRay) {
    if (d.points.length < 2) {
      renderPointMarker(d.points[0], d.color);
      return;
    }
    const [p1, p2] = d.points;
    const t1 = p1.time;
    let t2 = p2.time;
    let price2 = p2.price;

    // Işın: hem sayisal hem "YYYY-MM-DD" mumlarda son bara kadar uzat
    if (isRay && state.bars.length > 1) {
      let i1 = -1, i2 = -1;
      for (let i = 0; i < state.bars.length; i++) {
        if (state.bars[i][0] === t1) i1 = i;
        if (state.bars[i][0] === t2) i2 = i;
      }
      if (i1 >= 0 && i2 >= 0 && i2 !== i1) {
        const lastIdx = state.bars.length - 1;
        if (i2 > i1 && lastIdx > i2) {
          const slope = (p2.price - p1.price) / (i2 - i1);
          price2 = p1.price + slope * (lastIdx - i1);
          t2 = state.bars[lastIdx][0];
        } else if (i2 < i1 && i2 > 0) {
          const slope = (p2.price - p1.price) / (i2 - i1);
          price2 = p1.price + slope * (0 - i1);
          t2 = state.bars[0][0];
        }
      } else if (typeof t1 === "number" && typeof t2 === "number" && t2 !== t1) {
        const tmax = lastTime();
        const slope = (p2.price - p1.price) / (t2 - t1);
        const tgt = Math.max(tmax, t2);
        price2 = p1.price + slope * (tgt - t1);
        t2 = tgt;
      }
    }

    if (t1 !== t2) {
      const line = chart.addSeries(LWC.LineSeries, {
        color: d.color, lineWidth: 2, priceLineVisible: false,
        lastValueVisible: false, crosshairMarkerVisible: false,
      });
      drawSeries.push(line);
      const data = [{ time: t1, value: p1.price }, { time: t2, value: price2 }];
      data.sort((a, b) => cmpBarTime(a.time, b.time));
      line.setData(data);
    }

    renderPointMarker(p1, d.color);
    renderPointMarker(p2, d.color);
  }

  function renderPointMarker(p, color) {
    const s = chart.addSeries(LWC.LineSeries, {
      color: color, lineWidth: 1, pointMarkersVisible: true,
      pointMarkersRadius: 3, priceLineVisible: false,
      lastValueVisible: false, crosshairMarkerVisible: false,
    });
    drawSeries.push(s);
    s.setData([{ time: p.time, value: p.price }]);
  }

  // Mum ölçümü: iki nokta arasındaki değişim (fiyat, %, mum sayısı)
  function measureInfo(bars, p1, p2) {
    if (!p1 || !p2 || !isFinite(p1.price) || !isFinite(p2.price) || !p1.price) return null;
    const idx = (t) => {
      for (let i = 0; i < bars.length; i++) if (bars[i][0] === t) return i;
      return -1;
    };
    const i1 = idx(p1.time);
    const i2 = idx(p2.time);
    const change = p2.price - p1.price;
    return {
      change: change,
      pct: (change / p1.price) * 100,
      bars: i1 >= 0 && i2 >= 0 ? Math.abs(i2 - i1) : null,
    };
  }

  function createMeasurePrimitive() {
    let _chart = null;
    let _series = null;
    let _reqUpdate = null;
    let _items = [];

    const renderer = {
      draw(target) {
        if (!_chart || !_series || !_items.length) return;
        target.useMediaCoordinateSpace((scope) => {
          const ctx = scope.context;
          const W = scope.mediaSize.width;
          const H = scope.mediaSize.height;
          const dark = isDark();
          ctx.save();

          for (let i = 0; i < _items.length; i++) {
            const it = _items[i];
            const x1 = _chart.timeScale().timeToCoordinate(it.p1.time);
            const x2 = _chart.timeScale().timeToCoordinate(it.p2.time);
            const y1 = _series.priceToCoordinate(it.p1.price);
            const y2 = _series.priceToCoordinate(it.p2.price);
            if (x1 === null || x2 === null || y1 === null || y2 === null) continue;
            if (!isFinite(x1) || !isFinite(x2) || !isFinite(y1) || !isFinite(y2)) continue;

            const up = it.m.change >= 0;
            const left = Math.min(x1, x2);
            const right = Math.max(x1, x2);
            const top = Math.min(y1, y2);
            const bot = Math.max(y1, y2);
            const bw = Math.max(2, right - left);
            const bh = Math.max(2, bot - top);

            const fill = up
              ? (dark ? "rgba(38, 166, 154, 0.16)" : "rgba(0, 150, 106, 0.14)")
              : (dark ? "rgba(239, 83, 80, 0.16)" : "rgba(229, 57, 53, 0.14)");
            const stroke = up
              ? (dark ? "rgba(47, 212, 178, 0.72)" : "rgba(0, 137, 95, 0.72)")
              : (dark ? "rgba(255, 107, 112, 0.72)" : "rgba(211, 47, 47, 0.72)");
            const badgeBg = up
              ? (dark ? "#0f9d76" : "#0b8763")
              : (dark ? "#d9383a" : "#c62828");

            // 1) Yari saydam olcum alani + ince cerceve
            ctx.fillStyle = fill;
            ctx.fillRect(left, top, bw, bh);
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 1;
            ctx.strokeRect(Math.round(left) + 0.5, Math.round(top) + 0.5, Math.round(bw), Math.round(bh));

            // 2) Merkez yatay ve dikey yon oklari (TradingView stili)
            const xm = (x1 + x2) / 2;
            const ym = (y1 + y2) / 2;
            ctx.strokeStyle = stroke;
            ctx.fillStyle = stroke;
            ctx.lineWidth = 1.25;

            if (bh > 12) {
              ctx.beginPath();
              ctx.moveTo(xm, y1);
              ctx.lineTo(xm, y2);
              ctx.stroke();
              const dirY = y2 >= y1 ? 1 : -1;
              ctx.beginPath();
              ctx.moveTo(xm, y2);
              ctx.lineTo(xm - 4, y2 - dirY * 6);
              ctx.lineTo(xm + 4, y2 - dirY * 6);
              ctx.closePath();
              ctx.fill();
            }
            if (bw > 12) {
              ctx.beginPath();
              ctx.moveTo(x1, ym);
              ctx.lineTo(x2, ym);
              ctx.stroke();
              const dirX = x2 >= x1 ? 1 : -1;
              ctx.beginPath();
              ctx.moveTo(x2, ym);
              ctx.lineTo(x2 - dirX * 6, ym - 4);
              ctx.lineTo(x2 - dirX * 6, ym + 4);
              ctx.closePath();
              ctx.fill();
            }

            // Baslangic / bitis nokta isaretleri
            ctx.fillStyle = badgeBg;
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.5;
            [ [x1, y1], [x2, y2] ].forEach(([px, py]) => {
              ctx.beginPath();
              ctx.arc(px, py, 3.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            });

            // 3) Yuksek kontrastli ters renkli sonuc kutucugu
            const line1 = fmtPct(it.m.pct) + "  (" + fmtSigned(it.m.change) + ")";
            const line2 = (it.m.bars !== null ? it.m.bars + " mum · " : "") +
              fmtPrice(it.p1.price) + " → " + fmtPrice(it.p2.price);

            ctx.font = "700 13px 'JetBrains Mono', ui-monospace, monospace";
            const w1 = ctx.measureText(line1).width;
            ctx.font = "500 10.5px 'JetBrains Mono', ui-monospace, monospace";
            const w2 = ctx.measureText(line2).width;

            const padX = 10;
            const padY = 6;
            const boxW = Math.ceil(Math.max(w1, w2) + padX * 2);
            const boxH = 38;

            let bx = xm - boxW / 2;
            let by = up ? (top - boxH - 8) : (bot + 8);
            // Ekrandan tasmamasi icin sinirlara sigdir
            if (by < 8) by = bot + 8;
            if (by + boxH > H - 8) by = Math.max(8, top - boxH - 8);
            bx = Math.max(8, Math.min(W - boxW - 8, bx));

            ctx.save();
            ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
            ctx.shadowBlur = 8;
            ctx.shadowOffsetY = 2;
            ctx.fillStyle = badgeBg;
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") {
              ctx.roundRect(bx, by, boxW, boxH, 6);
            } else {
              ctx.rect(bx, by, boxW, boxH);
            }
            ctx.fill();
            ctx.restore();

            ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") {
              ctx.roundRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1, 6);
            } else {
              ctx.rect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
            }
            ctx.stroke();

            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#ffffff";
            ctx.font = "700 13px 'JetBrains Mono', ui-monospace, monospace";
            ctx.fillText(line1, bx + boxW / 2, by + padY + 8);
            ctx.fillStyle = "rgba(255, 255, 255, 0.90)";
            ctx.font = "500 10.5px 'JetBrains Mono', ui-monospace, monospace";
            ctx.fillText(line2, bx + boxW / 2, by + padY + 23);
          }
          ctx.restore();
        });
      },
    };

    const view = { zOrder: () => "top", renderer: () => renderer };
    return {
      attached(param) {
        _chart = param.chart;
        _series = param.series;
        _reqUpdate = param.requestUpdate;
      },
      detached() {
        _chart = null;
        _series = null;
        _reqUpdate = null;
      },
      paneViews() { return [view]; },
      setItems(list) {
        _items = list || [];
        if (_reqUpdate) _reqUpdate();
      },
    };
  }

  function applyMeasurePrimitive(items) {
    if (!sMain) return;
    try {
      if (!sMeasure && items.length && typeof sMain.attachPrimitive === "function") {
        sMeasure = createMeasurePrimitive();
        sMain.attachPrimitive(sMeasure);
      }
      if (sMeasure && typeof sMeasure.setItems === "function") {
        sMeasure.setItems(items);
      }
    } catch (e) { /* yoksay */ }
  }

  function renderMeasure(d, measureItems) {
    if (d.points.length < 2) {
      renderPointMarker(d.points[0], d.color);
      return;
    }
    const [p1, p2] = d.points;
    const m = measureInfo(state.bars, p1, p2);
    if (!m) return;
    if (measureItems) {
      measureItems.push({ p1, p2, m });
    }
  }

  // Dikdörtgen: iki yatay çizgi
  function renderRect(d) {
    if (d.points.length < 2) {
      renderPointMarker(d.points[0], d.color);
      return;
    }
    const [p1, p2] = d.points;
    const hi = Math.max(p1.price, p2.price);
    const lo = Math.min(p1.price, p2.price);
    const t1 = p1.time;
    const t2 = p2.time;
    if (t1 === t2) {
      renderPointMarker(p1, d.color);
      renderPointMarker(p2, d.color);
      return;
    }

    const top = chart.addSeries(LWC.LineSeries, {
      color: d.color, lineWidth: 1, priceLineVisible: false,
      lastValueVisible: false, crosshairMarkerVisible: false,
    });
    const bot = chart.addSeries(LWC.LineSeries, {
      color: d.color, lineWidth: 1, priceLineVisible: false,
      lastValueVisible: false, crosshairMarkerVisible: false,
    });
    drawSeries.push(top, bot);
    const sorted = [t1, t2].sort(cmpBarTime);
    top.setData([{ time: sorted[0], value: hi }, { time: sorted[1], value: hi }]);
    bot.setData([{ time: sorted[0], value: lo }, { time: sorted[1], value: lo }]);
  }

  // Fibonacci geri çekilme seviyeleri
  const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

  function renderFib(d) {
    if (d.points.length < 2) {
      renderPointMarker(d.points[0], d.color);
      return;
    }
    const [p1, p2] = d.points;
    const t1 = p1.time;
    const t2 = p2.time;
    if (t1 === t2) {
      renderPointMarker(p1, d.color);
      renderPointMarker(p2, d.color);
      return;
    }
    const sorted = [t1, t2].sort(cmpBarTime);
    const hi = Math.max(p1.price, p2.price);
    const lo = Math.min(p1.price, p2.price);
    const span = hi - lo;

    FIB_LEVELS.forEach((lv) => {
      const price = hi - span * lv;
      const isKey = lv === 0 || lv === 0.5 || lv === 1;
      const line = chart.addSeries(LWC.LineSeries, {
        color: lv === 0.618 ? "#ff9800" : d.color,
        lineWidth: isKey ? 1.5 : 1,
        lineStyle: lv === 0.618 ? LWC.LineStyle.Solid : LWC.LineStyle.Dashed,
        priceLineVisible: false, lastValueVisible: true,
        crosshairMarkerVisible: false,
        title: (lv * 100).toFixed(1) + "%",
      });
      drawSeries.push(line);
      line.setData([
        { time: sorted[0], value: price },
        { time: sorted[1], value: price },
      ]);
    });

    renderPointMarker(p1, d.color);
    renderPointMarker(p2, d.color);
  }

  function undoDrawing() {
    if (state.drawDraft) {
      state.drawDraft = null;
      renderDrawings();
      return;
    }
    for (let i = state.drawings.length - 1; i >= 0; i--) {
      if (isCurDrawing(state.drawings[i])) {
        state.drawings.splice(i, 1);
        store("drawings", state.drawings);
        renderDrawings();
        return;
      }
    }
  }

  function clearDrawings() {
    const hasCur = state.drawings.some(isCurDrawing);
    if (!hasCur && !state.drawDraft) return;
    if (!confirm("Bu semboldeki tüm çizimler silinsin mi?")) return;
    state.drawings = state.drawings.filter((d) => !isCurDrawing(d));
    state.drawDraft = null;
    store("drawings", state.drawings);
    renderDrawings();
  }

  // ============================================================
  // Portföy takibi
  // ============================================================
  function pfSummary() {
    let cost = 0;
    let value = 0;
    let dayChange = 0;

    state.portfolio.forEach((h) => {
      const q = state.pfPrices[h.s] || state.quotes[h.s] || {};
      const price = q.price;
      const c = h.qty * h.cost;
      cost += c;
      if (typeof price === "number") {
        value += h.qty * price;
        if (typeof q.change === "number") dayChange += h.qty * q.change;
      } else {
        value += c; // fiyat yoksa maliyeti say
      }
    });

    const pl = value - cost;
    const plPct = cost > 0 ? (pl / cost) * 100 : 0;
    return { cost, value, pl, plPct, dayChange };
  }

  function renderPortfolio() {
    const rows = state.portfolio;
    if (!rows.length) {
      el.watchRows.innerHTML =
        '<div class="tv-empty">' +
        '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 19V9m5 10V5m5 14v-6m5 6V8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><br>' +
        "Portföy boş.<br>Aşağıdaki <b>Hisse ekle</b> ile<br>aldığın hisseleri ve maliyetini gir." +
        "</div>";
      el.wlCount.textContent = "0";
      updatePfSummaryBar();
      return;
    }

    el.watchRows.innerHTML = rows.map((h) => {
      const it = state.symbolMap[h.s] || { code: h.code || h.s, name: "" };
      const q = state.pfPrices[h.s] || state.quotes[h.s] || {};
      const price = q.price;
      const cost = h.qty * h.cost;
      const value = typeof price === "number" ? h.qty * price : cost;
      const pl = value - cost;
      const plPct = cost > 0 ? (pl / cost) * 100 : 0;
      const cls = dirClass(pl);

      return (
        '<div class="tv-row pf" data-s="' + esc(h.s) + '">' +
        '<span class="tv-row-sym">' +
        '<span class="tv-row-star" style="opacity:1;color:' + (isFav(h.s) ? "var(--warn)" : "var(--text-dim)") +
        '" data-fav="' + esc(h.s) + '">' + (isFav(h.s) ? "★" : "☆") + "</span>" +
        '<span class="tv-row-code">' + esc(it.code) + "</span>" +
        '<span class="tv-row-name">' + esc(Number(h.qty) || 0) + " × " + fmtPrice(h.cost) + "</span>" +
        "</span>" +
        '<span class="tv-row-last">' + fmtPrice(price) + "</span>" +
        '<span class="tv-row-chg ' + (q.changePct !== undefined ? dirClass(q.changePct) : "flat") + '">' +
        (q.changePct !== undefined ? fmtPct(q.changePct) : "—") + "</span>" +
        '<span class="pf-pl ' + cls + '">' + fmtSigned(pl) + "<small>" + fmtPct(plPct) + "</small></span>" +
        '<span class="tv-row-del" data-del-pf="' + esc(h.id) + '" title="Portföyden çıkar">×</span>' +
        "</div>"
      );
    }).join("");

    el.watchRows.querySelectorAll(".tv-row").forEach((n) => {
      n.onclick = (ev) => {
        const star = ev.target.closest("[data-fav]");
        if (star) { ev.stopPropagation(); toggleFavorite(star.dataset.fav); return; }
        const del = ev.target.closest("[data-del-pf]");
        if (del) { ev.stopPropagation(); removePortfolio(del.dataset.delPf); return; }
        const s = n.dataset.s;
        const item = state.symbolMap[s] || { s: s, code: s.replace(/\..*$/, ""), name: "" };
        selectSymbol(item);
      };
    });

    el.wlCount.textContent = rows.length + " hisse";
    updatePfSummaryBar();
  }

  function updatePfSummaryBar() {
    const sm = pfSummary();
    if (!state.portfolio.length) {
      el.sideFooterBar.innerHTML = '<span>Portföy boş</span>';
      return;
    }
    const cls = dirClass(sm.pl);
    el.sideFooterBar.innerHTML =
      '<span>Maliyet ' + fmtPrice(sm.cost) + "</span>" +
      '<span>Değer ' + fmtPrice(sm.value) + "</span>" +
      '<span class="' + cls + '">' + fmtSigned(sm.pl) + " (" + fmtPct(sm.plPct) + ")</span>";
  }

  function todayIsoTr() {
    return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function fmtDateTr(iso) {
    if (!iso || typeof iso !== "string" || iso.length < 10) return "—";
    return iso.slice(8, 10) + "." + iso.slice(5, 7) + "." + iso.slice(0, 4);
  }

  function fmtMoneyTl(n) {
    if (typeof n !== "number" || !isFinite(n)) return "—";
    const abs = Math.abs(n);
    const digits = abs >= 1000 ? 0 : 2;
    return (n < 0 ? "-" : "") + new Intl.NumberFormat("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(abs) + " ₺";
  }

  function fmtSignedTl(n) {
    if (typeof n !== "number" || !isFinite(n)) return "—";
    return (n > 0 ? "+" : "") + fmtMoneyTl(n);
  }

  function addPortfolio(s, code, qty, cost, buyDate, note) {
    if (!s || !qty || !cost) return;
    const dt = (typeof buyDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(buyDate)) ? buyDate : todayIsoTr();
    const existing = state.portfolio.find((h) => h.s === s);

    if (existing) {
      // Ortalama maliyet güncelle
      const totalQty = existing.qty + qty;
      existing.cost = (existing.qty * existing.cost + qty * cost) / totalQty;
      existing.qty = totalQty;
      if (!existing.buyDate || dt < existing.buyDate) existing.buyDate = dt;
      if (note) existing.note = note;
    } else {
      state.portfolio.push({
        id: "p" + Date.now() + Math.random().toString(36).slice(2, 6),
        s: s, code: code, qty: qty, cost: cost, buyDate: dt, note: note || "",
      });
    }
    state.pfTxs.push({
      id: "t" + Date.now() + Math.random().toString(36).slice(2, 6),
      type: "buy", s: s, code: code, qty: qty, price: cost, date: dt, note: note || "",
    });
    store("portfolio", state.portfolio);
    store("pfTxs", state.pfTxs);
    renderPortfolio();
    if (portfolioOpen()) {
      renderPortfolioPage();
      loadPortfolioHistory(true);
    }
    loadPortfolioPrices();
    toast("Portföye eklendi: " + code);
  }

  function sellPortfolio(s, qty, sellPrice, sellDate, note) {
    const idx = state.portfolio.findIndex((h) => h.s === s);
    if (idx < 0) return { ok: false, error: "Bu hisse portföyünde bulunmuyor." };
    const h = state.portfolio[idx];
    if (!(qty > 0) || qty > h.qty + 1e-6) {
      return { ok: false, error: "En fazla " + NF.format(h.qty) + " adet satabilirsin." };
    }
    const dt = (typeof sellDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sellDate)) ? sellDate : todayIsoTr();
    const buyCost = h.cost;
    const realizedPnL = qty * (sellPrice - buyCost);
    const realizedPct = buyCost > 0 ? ((sellPrice - buyCost) / buyCost) * 100 : 0;

    state.pfRealized.unshift({
      id: "r" + Date.now() + Math.random().toString(36).slice(2, 6),
      s: h.s, code: h.code, qty: qty, buyCost: buyCost, sellPrice: sellPrice,
      date: dt, realizedPnL: realizedPnL, realizedPct: realizedPct, note: note || "",
    });
    state.pfTxs.push({
      id: "t" + Date.now() + Math.random().toString(36).slice(2, 6),
      type: "sell", s: h.s, code: h.code, qty: qty, price: sellPrice, date: dt, note: note || "",
    });

    h.qty = Number((h.qty - qty).toFixed(6));
    if (h.qty <= 0.0001) state.portfolio.splice(idx, 1);

    store("portfolio", state.portfolio);
    store("pfRealized", state.pfRealized);
    store("pfTxs", state.pfTxs);
    renderPortfolio();
    if (portfolioOpen()) {
      renderPortfolioPage();
      loadPortfolioHistory(true);
    }
    toast(h.code + " satışı kaydedildi (" + fmtSignedTl(realizedPnL) + ")");
    return { ok: true };
  }

  function editPortfolioItem(id, qty, cost, buyDate, note) {
    const h = state.portfolio.find((x) => x.id === id);
    if (!h) return;
    h.qty = qty;
    h.cost = cost;
    if (buyDate && /^\d{4}-\d{2}-\d{2}$/.test(buyDate)) h.buyDate = buyDate;
    h.note = note || "";
    // Bu sembolun gecmis tekil alim kaydini guncelle (tarihsel grafikle tutarli olsun)
    const symTxs = state.pfTxs.filter((t) => t.s === h.s);
    if (symTxs.length <= 1) {
      state.pfTxs = state.pfTxs.filter((t) => t.s !== h.s);
      state.pfTxs.push({
        id: "t" + Date.now() + Math.random().toString(36).slice(2, 6),
        type: "buy", s: h.s, code: h.code, qty: qty, price: cost, date: h.buyDate || todayIsoTr(), note: h.note,
      });
      store("pfTxs", state.pfTxs);
    }
    store("portfolio", state.portfolio);
    renderPortfolio();
    if (portfolioOpen()) {
      renderPortfolioPage();
      loadPortfolioHistory(true);
    }
    toast(h.code + " güncellendi.");
  }

  function removePortfolio(id) {
    const i = state.portfolio.findIndex((h) => h.id === id);
    if (i < 0) return;
    const h = state.portfolio[i];
    state.portfolio.splice(i, 1);
    state.pfTxs = state.pfTxs.filter((t) => t.s !== h.s);
    store("portfolio", state.portfolio);
    store("pfTxs", state.pfTxs);
    renderPortfolio();
    if (portfolioOpen()) {
      renderPortfolioPage();
      loadPortfolioHistory(true);
    }
    toast(h.code + " portföyden çıkarıldı.");
  }

  function removeRealizedItem(id) {
    const i = state.pfRealized.findIndex((r) => r.id === id);
    if (i < 0) return;
    state.pfRealized.splice(i, 1);
    store("pfRealized", state.pfRealized);
    if (portfolioOpen()) renderPortfolioPage();
    toast("Satış kaydı silindi.");
  }

  async function loadPortfolioPrices() {
    const syms = state.portfolio.map((h) => h.s);
    if (syms.indexOf("USDTRY=X") < 0) syms.push("USDTRY=X");
    if (portfolioOpen() && syms.indexOf("XU100.IS") < 0) syms.push("XU100.IS");
    if (!syms.length) return;
    try {
      for (let i = 0; i < syms.length; i += 25) {
        const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(syms.slice(i, i + 25).join(",")));
        if (!r.ok) continue;
        const d = await r.json();
        (d.quotes || []).forEach((q) => {
          if (q && q.s && !q.error) {
            state.pfPrices[q.s] = q;
            state.quotes[q.s] = q;
          }
        });
      }
      if (state.listMode === "portfolio") renderPortfolio();
      if (portfolioOpen()) {
        if (pfPage.series && pfPage.series.length) pfPage.series = computePortfolioSeries(pfEffectiveTxs());
        renderPortfolioPage();
      }
    } catch (e) { /* sessiz */ }
  }

  // ============================================================
  // Özel Tam Ekran Portföy Sayfası (Değer Grafiği + Dağılım + Tablo)
  // ============================================================
  const PF_COLORS = ["#2962ff", "#26a69a", "#ff9800", "#ab47bc", "#ef5350", "#26c6da", "#ec407a", "#66bb6a", "#ffa726", "#7e57c2"];
  const pfPage = {
    tab: "open",        // "open" | "realized"
    chartMode: "tl",    // "tl" | "pct"
    chartRange: "ALL",  // "1A" | "3A" | "ALL"
    distMode: "stock",  // "stock" | "sector"
    sort: { key: "value", dir: "desc" },
    hide: false,
    bars: {},           // { "THYAO.IS": [[date, o, h, l, c, v], ...], "XU100.IS": [...] }
    barsAt: 0,
    loadingBars: false,
    series: [],         // [{ d, val, cost, pct, xu }]
    hoverIdx: -1,
    modalMode: "buy",   // "buy" | "sell" | "edit"
    editId: null,
  };

  function portfolioOpen() {
    return !!el.portfolioOverlay && !el.portfolioOverlay.classList.contains("hidden");
  }

  function fmtQty(n) {
    if (typeof n !== "number" || !isFinite(n)) return "—";
    return Math.abs(n - Math.round(n)) < 1e-6 ? NF0.format(Math.round(n)) : NF.format(n);
  }

  function closeOtherScreens(except) {
    if (except !== "grid" && el.gridOverlay && !el.gridOverlay.classList.contains("hidden")) closeGrid(true);
    if (except !== "heatmap" && el.heatmapOverlay && !el.heatmapOverlay.classList.contains("hidden")) closeHeatmap(true);
    if (except !== "risk" && el.riskOverlay && !el.riskOverlay.classList.contains("hidden")) closeRisk(true);
    if (except !== "detail" && detailOpen()) closeDetail(true);
    if (except !== "data" && dataOpen()) closeData(true);
    if (except !== "news" && newsOpen()) closeNews(true);
    if (except !== "portfolio" && portfolioOpen()) closePortfolioPage(true);
    if (except !== "crypto" && cryptoOpen()) closeCrypto(true);
    if (except !== "stocks" && stocksOpen()) closeStocks(true);
    if (except !== "scanner" && el.scannerOverlay && !el.scannerOverlay.classList.contains("hidden")) closeScanner(true);
  }

  function syncNavActive() {
    const activeMap = {
      stocks: stocksOpen(),
      crypto: cryptoOpen(),
      heatmap: !!(el.heatmapOverlay && !el.heatmapOverlay.classList.contains("hidden")),
      scanner: !!(el.scannerOverlay && !el.scannerOverlay.classList.contains("hidden")),
      grid: !!(el.gridOverlay && !el.gridOverlay.classList.contains("hidden")),
      portfolio: portfolioOpen(),
      news: newsOpen(),
    };
    const anyOverlay = Object.keys(activeMap).some((k) => activeMap[k]) ||
      !!(el.riskOverlay && !el.riskOverlay.classList.contains("hidden")) ||
      detailOpen() || dataOpen();
    if (el.btnChartView) el.btnChartView.classList.toggle("active", !anyOverlay);
    if (el.btnStocks) el.btnStocks.classList.toggle("active", activeMap.stocks);
    if (el.btnCrypto) el.btnCrypto.classList.toggle("active", activeMap.crypto);
    if (el.btnHeatmap) el.btnHeatmap.classList.toggle("active", activeMap.heatmap);
    if (el.btnScanner) el.btnScanner.classList.toggle("active", activeMap.scanner);
    if (el.btnGrid) el.btnGrid.classList.toggle("active", activeMap.grid);
    if (el.btnPortfolio) el.btnPortfolio.classList.toggle("active", activeMap.portfolio);
    if (el.btnNews) el.btnNews.classList.toggle("active", activeMap.news);
  }

  function openPortfolioPage() {
    if (!el.portfolioOverlay) { showPortfolio(); return; }
    closeOtherScreens("portfolio");
    el.portfolioOverlay.classList.remove("hidden");
    syncNavActive();
    syncPfHeader();
    renderPortfolioPage();
    loadPortfolioPrices();
    loadPortfolioHistory(false);
  }

  function closePortfolioPage(silent) {
    closePfTxModal();
    if (el.portfolioOverlay) el.portfolioOverlay.classList.add("hidden");
    if (!silent) syncNavActive();
  }

  function syncPfHeader() {
    if (el.pfTabs) {
      el.pfTabs.querySelectorAll("[data-pf-tab]").forEach((b) => {
        b.classList.toggle("active", b.dataset.pfTab === pfPage.tab);
      });
    }
    if (el.btnPfPrivacy) {
      el.btnPfPrivacy.textContent = pfPage.hide ? "👁 Göster" : "👁 Gizle";
      el.btnPfPrivacy.classList.toggle("active", pfPage.hide);
    }
  }

  function pfEffectiveTxs() {
    // Kayitli islemler + islem kaydi olmayan eski/manuel portfoy pozisyonlari
    const txBySym = new Set(state.pfTxs.map((t) => t.s));
    const list = state.pfTxs.slice();
    const fallbackDate = todayIsoTr();
    state.portfolio.forEach((h) => {
      if (!txBySym.has(h.s)) {
        list.push({
          type: "buy", s: h.s, code: h.code, qty: h.qty, price: h.cost,
          date: (h.buyDate && /^\d{4}-\d{2}-\d{2}$/.test(h.buyDate)) ? h.buyDate : fallbackDate,
        });
      }
    });
    list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return list;
  }

  async function loadPortfolioHistory(force) {
    const txs = pfEffectiveTxs();
    const symSet = new Set();
    txs.forEach((t) => { if (t && t.s) symSet.add(t.s); });
    state.portfolio.forEach((h) => { if (h && h.s) symSet.add(h.s); });
    if (!symSet.size) {
      pfPage.series = [];
      if (portfolioOpen()) renderPortfolioPage();
      return;
    }
    symSet.add("XU100.IS");
    const need = Array.from(symSet).filter((s) => force || !pfPage.bars[s] || !pfPage.bars[s].length);
    if (!need.length && pfPage.barsAt && Date.now() - pfPage.barsAt < 10 * 60 * 1000) {
      pfPage.series = computePortfolioSeries(txs);
      if (portfolioOpen()) renderPortfolioPage();
      return;
    }
    if (pfPage.loadingBars) return;
    pfPage.loadingBars = true;
    if (portfolioOpen()) renderPortfolioPage();
    try {
      await poolRun(need.length ? need : Array.from(symSet), 5, async (sym) => {
        try {
          const r = await apiFetch(barsUrl(sym, "1d", "1y") + "&nov7=1");
          if (!r.ok) return;
          const d = await r.json();
          const all = ((d && d.warmup) || []).concat((d && d.bars) || []);
          if (all.length) pfPage.bars[sym] = all;
        } catch (e) { /* tek sembol hatasi digerlerini bozmasin */ }
      });
      pfPage.barsAt = Date.now();
      pfPage.series = computePortfolioSeries(txs);
    } finally {
      pfPage.loadingBars = false;
    }
    if (portfolioOpen()) renderPortfolioPage();
  }

  function computePortfolioSeries(txs) {
    txs = txs || pfEffectiveTxs();
    if (!txs || !txs.length) return [];
    const startDate = txs[0].date || todayIsoTr();
    const today = todayIsoTr();
    const dateSet = new Set();
    const priceMaps = {};

    const allSyms = new Set(txs.map((t) => t.s));
    allSyms.add("XU100.IS");
    allSyms.forEach((sym) => {
      const m = new Map();
      const arr = pfPage.bars[sym] || [];
      for (let i = 0; i < arr.length; i++) {
        const d = arr[i][0];
        if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && typeof arr[i][4] === "number" && arr[i][4] > 0) {
          m.set(d, arr[i][4]);
          if (d >= startDate && d <= today) dateSet.add(d);
        }
      }
      priceMaps[sym] = m;
    });
    dateSet.add(startDate);
    dateSet.add(today);

    const dates = Array.from(dateSet).sort();
    const holdings = {}; // sym -> { qty, cost }
    const lastPrice = {};
    let txIdx = 0;
    let xuBase = null;
    let xuLast = null;
    const out = [];

    for (let di = 0; di < dates.length; di++) {
      const d = dates[di];
      const isLast = di === dates.length - 1;

      while (txIdx < txs.length && txs[txIdx].date <= d) {
        const tx = txs[txIdx++];
        if (!holdings[tx.s]) holdings[tx.s] = { qty: 0, cost: 0 };
        const h = holdings[tx.s];
        if (tx.type === "sell") {
          h.qty = Math.max(0, h.qty - tx.qty);
          if (h.qty <= 0.0001) { h.qty = 0; h.cost = 0; }
        } else {
          const nq = h.qty + tx.qty;
          h.cost = nq > 0 ? (h.qty * h.cost + tx.qty * tx.price) / nq : tx.price;
          h.qty = nq;
          if (!lastPrice[tx.s]) lastPrice[tx.s] = tx.price;
        }
      }

      if (priceMaps["XU100.IS"] && priceMaps["XU100.IS"].has(d)) xuLast = priceMaps["XU100.IS"].get(d);
      if (isLast && state.quotes["XU100.IS"] && state.quotes["XU100.IS"].price > 0) xuLast = state.quotes["XU100.IS"].price;
      if (xuBase === null && xuLast > 0) xuBase = xuLast;

      let dayVal = 0;
      let dayCost = 0;
      Object.keys(holdings).forEach((s) => {
        const h = holdings[s];
        if (priceMaps[s] && priceMaps[s].has(d)) lastPrice[s] = priceMaps[s].get(d);
        if (isLast) {
          const q = state.pfPrices[s] || state.quotes[s];
          if (q && typeof q.price === "number" && q.price > 0) lastPrice[s] = q.price;
        }
        if (h.qty > 0.0001) {
          const px = lastPrice[s] > 0 ? lastPrice[s] : h.cost;
          dayVal += h.qty * px;
          dayCost += h.qty * h.cost;
        }
      });

      if (dayCost > 0 || dayVal > 0) {
        const pct = dayCost > 0 ? ((dayVal - dayCost) / dayCost) * 100 : 0;
        const xuPct = xuBase > 0 && xuLast > 0 ? ((xuLast - xuBase) / xuBase) * 100 : 0;
        out.push({ d, val: dayVal, cost: dayCost, pct, xu: xuPct });
      }
    }
    return out;
  }

  function pfChartSlice() {
    const all = pfPage.series || [];
    if (!all.length || pfPage.chartRange === "ALL") return all;
    const days = pfPage.chartRange === "1A" ? 30 : 90;
    const cut = new Date(Date.now() + 3 * 3600 * 1000 - days * 86400000).toISOString().slice(0, 10);
    const sub = all.filter((p) => p.d >= cut);
    return sub.length >= 2 ? sub : all;
  }

  function drawPortfolioChart(canvas, tipEl) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const W = rect.width;
    const H = rect.height;
    const dark = isDark();
    const cs = getComputedStyle(document.documentElement);
    const cAccent = cs.getPropertyValue("--accent").trim() || "#2962ff";
    const cUp = cs.getPropertyValue("--up").trim() || "#26a69a";
    const cDim = cs.getPropertyValue("--text-dim").trim() || "#848b9c";
    const cBorder = cs.getPropertyValue("--border").trim() || "#2a2e39";

    ctx.clearRect(0, 0, W, H);
    const data = pfChartSlice();
    if (!data.length) {
      ctx.fillStyle = cDim;
      ctx.font = "12px -apple-system, 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pfPage.loadingBars ? "Portföy geçmişi hesaplanıyor…" : "Grafik için en az bir hisse ekleyin.", W / 2, H / 2);
      return;
    }

    const mode = pfPage.chartMode;
    const baseXu = data[0].xu || 0;
    const vals1 = data.map((p) => (mode === "tl" ? p.val : p.pct));
    const vals2 = data.map((p) => (mode === "tl" ? p.cost : (p.xu - baseXu)));
    const allV = vals1.concat(vals2);
    let mn = Math.min(...allV);
    let mx = Math.max(...allV);
    const span = mx - mn;
    const padV = span > 0 ? span * 0.14 : Math.max(1, Math.abs(mx) * 0.05);
    mn -= padV;
    mx += padV;

    ctx.font = "11px 'JetBrains Mono', ui-monospace, monospace";
    const yTicks = [];
    let maxLblW = 0;
    for (let g = 0; g <= 3; g++) {
      const v = mn + ((mx - mn) * g) / 3;
      const lbl = mode === "tl" ? (pfPage.hide ? "•••" : fmtCompact(v) + " ₺") : fmtPct(v);
      yTicks.push({ v, lbl });
      maxLblW = Math.max(maxLblW, ctx.measureText(lbl).width);
    }
    const padL = Math.max(66, Math.ceil(maxLblW) + 12);
    const padR = 22;
    const padT = 12;
    const padB = 24;
    pfPage.padL = padL;
    pfPage.padR = padR;
    const cw = W - padL - padR;
    const ch = H - padT - padB;
    const xAt = (i) => padL + (data.length === 1 ? cw / 2 : (i / (data.length - 1)) * cw);
    const yAt = (v) => padT + (1 - (v - mn) / (mx - mn || 1)) * ch;

    ctx.fillStyle = cDim;
    ctx.strokeStyle = cBorder;
    ctx.lineWidth = 1;
    for (let g = 0; g < yTicks.length; g++) {
      const { v, lbl } = yTicks[g];
      const y = Math.round(yAt(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(lbl, padL - 6, y + 4);
    }

    const stepX = Math.max(1, Math.ceil(data.length / 6));
    const lastX = xAt(data.length - 1);
    ctx.textAlign = "center";
    for (let i = 0; i < data.length; i++) {
      const isEnd = i === data.length - 1;
      if (i === 0 || isEnd || i % stepX === 0) {
        const xi = xAt(i);
        // Son tarihe cok yakin (cakisan) bir onceki etiketi atla
        if (!isEnd && i > 0 && lastX - xi < 44) continue;
        const dStr = data[i].d.slice(8, 10) + "." + data[i].d.slice(5, 7);
        ctx.fillText(dStr, xi, H - 6);
      }
    }

    // 2. seri: Basamakli maliyet (TL) veya BIST 100 (%)
    ctx.save();
    ctx.strokeStyle = mode === "tl" ? cDim : cUp;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(mode === "tl" ? [5, 4] : [3, 3]);
    ctx.beginPath();
    vals2.forEach((v, i) => {
      const x = xAt(i);
      const y = yAt(v);
      if (i === 0) ctx.moveTo(x, y);
      else if (mode === "tl") { ctx.lineTo(x, yAt(vals2[i - 1])); ctx.lineTo(x, y); }
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();

    // 1. seri: Dolgu + ana cizgi
    if (data.length > 1) {
      const grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
      grad.addColorStop(0, dark ? "rgba(41, 98, 255, 0.30)" : "rgba(41, 98, 255, 0.20)");
      grad.addColorStop(1, "rgba(41, 98, 255, 0.0)");
      ctx.beginPath();
      vals1.forEach((v, i) => (i === 0 ? ctx.moveTo(xAt(i), yAt(v)) : ctx.lineTo(xAt(i), yAt(v))));
      ctx.lineTo(xAt(vals1.length - 1), padT + ch);
      ctx.lineTo(xAt(0), padT + ch);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      vals1.forEach((v, i) => (i === 0 ? ctx.moveTo(xAt(i), yAt(v)) : ctx.lineTo(xAt(i), yAt(v))));
      ctx.strokeStyle = cAccent;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    const hi = pfPage.hoverIdx >= 0 && pfPage.hoverIdx < data.length ? pfPage.hoverIdx : data.length - 1;
    const hx = xAt(hi);
    const hy = yAt(vals1[hi]);
    if (pfPage.hoverIdx >= 0 && pfPage.hoverIdx < data.length) {
      ctx.save();
      ctx.strokeStyle = cDim;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + ch); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = cAccent;
    ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();

    if (tipEl) {
      const pt = data[hi];
      const pl = pt.val - pt.cost;
      if (mode === "tl") {
        tipEl.innerHTML =
          esc(fmtDateTr(pt.d)) +
          ' · Değer: <b class="pf-amt">' + esc(fmtMoneyTl(pt.val)) + "</b>" +
          ' · Maliyet: <span class="pf-amt">' + esc(fmtMoneyTl(pt.cost)) + "</span>" +
          ' · K/Z: <b class="' + dirClass(pl) + '"><span class="pf-amt">' + esc(fmtSignedTl(pl)) + "</span> (" + esc(fmtPct(pt.pct)) + ")</b>";
      } else {
        const xuRel = pt.xu - baseXu;
        tipEl.innerHTML =
          esc(fmtDateTr(pt.d)) +
          ' · Portföy: <b class="' + dirClass(pt.pct) + '">' + esc(fmtPct(pt.pct)) + "</b>" +
          ' · BIST 100: <b class="' + dirClass(xuRel) + '">' + esc(fmtPct(xuRel)) + "</b>";
      }
    }
  }

  function renderPortfolioPage() {
    if (!el.pfPageBody) return;
    syncPfHeader();
    el.pfPageBody.classList.toggle("pf-hide", !!pfPage.hide);

    const sm = pfSummary();
    const usdQ = state.pfPrices["USDTRY=X"] || state.quotes["USDTRY=X"] || {};
    const usdRate = typeof usdQ.price === "number" && usdQ.price > 0 ? usdQ.price : null;
    const totalUsd = usdRate ? sm.value / usdRate : null;
    const dayPct = (sm.value - sm.dayChange) > 0 ? (sm.dayChange / (sm.value - sm.dayChange)) * 100 : 0;
    const realizedSum = state.pfRealized.reduce((a, r) => a + (Number(r.realizedPnL) || 0), 0);

    const txs = pfEffectiveTxs();
    const firstDate = txs.length ? fmtDateTr(txs[0].date) : "—";

    const rows = state.portfolio.map((h, i) => {
      const it = state.symbolMap[h.s] || { code: h.code, name: "", sector: "" };
      const q = state.pfPrices[h.s] || state.quotes[h.s] || {};
      const price = typeof q.price === "number" && q.price > 0 ? q.price : h.cost;
      const cost = h.qty * h.cost;
      const value = h.qty * price;
      const pl = value - cost;
      const plPct = cost > 0 ? (pl / cost) * 100 : 0;
      const dayChg = typeof q.change === "number" ? h.qty * q.change : 0;
      const dayChgPct = typeof q.changePct === "number" ? q.changePct : null;
      const weight = sm.value > 0 ? (value / sm.value) * 100 : 0;
      const sec = it.sector ? (SECTOR_TR[it.sector] || it.sector) : "Diğer";
      return {
        id: h.id, s: h.s, code: it.code || h.code, name: it.name || "", sector: sec,
        buyDate: h.buyDate || "", note: h.note || "",
        qty: h.qty, avgCost: h.cost, price, cost, value, pl, plPct, dayChg, dayChgPct, weight,
        color: PF_COLORS[i % PF_COLORS.length],
      };
    });

    // En güçlü / en zayıf
    const byPct = rows.slice().sort((a, b) => b.plPct - a.plPct);
    const best = byPct.length ? byPct[0] : null;
    const worst = byPct.length > 1 ? byPct[byPct.length - 1] : null;

    // Dağılım öğeleri
    let distItems = [];
    if (pfPage.distMode === "stock") {
      distItems = rows.map((r) => ({ label: r.code, sub: r.sector, val: r.value, pct: r.weight, color: r.color }));
    } else {
      const map = {};
      rows.forEach((r) => {
        if (!map[r.sector]) map[r.sector] = { label: r.sector, sub: "", val: 0, pct: 0, color: r.color };
        map[r.sector].val += r.value;
        map[r.sector].pct += r.weight;
      });
      distItems = Object.values(map);
    }
    distItems.sort((a, b) => b.val - a.val);

    // Tablo sıralaması
    const sk = pfPage.sort.key;
    const sd = pfPage.sort.dir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      if (sk === "code") return sd * a.code.localeCompare(b.code, "tr");
      if (sk === "buyDate") return sd * String(a.buyDate).localeCompare(String(b.buyDate));
      return sd * ((Number(a[sk]) || 0) - (Number(b[sk]) || 0));
    });

    const th = (key, label, left) => {
      const on = pfPage.sort.key === key;
      return '<th class="' + (left ? "sc-left " : "") + (on ? "sorted" : "") + '" data-pf-sort="' + key + '">' +
        esc(label) + (on ? (pfPage.sort.dir === "asc" ? " ▲" : " ▼") : "") + "</th>";
    };

    const openTableHtml = rows.length
      ? '<div class="pf-table-card"><div class="pf-table-scroll"><table class="pf-table"><thead><tr>' +
          th("code", "Hisse", true) +
          th("buyDate", "Alım Tarihi") +
          th("qty", "Adet") +
          th("avgCost", "Ort. Maliyet") +
          th("price", "Güncel") +
          th("dayChgPct", "Gün %") +
          th("value", "Değer (₺)") +
          th("pl", "Toplam K/Z") +
          th("weight", "Ağırlık") +
          "<th>İşlem</th>" +
          "</tr></thead><tbody>" +
          rows.map((r) =>
            '<tr data-pf-sym="' + esc(r.s) + '">' +
            '<td class="sc-left" style="font-family:inherit"><span class="sc-code">' + esc(r.code) + '</span><span class="sc-name">' + esc(r.name) + "</span></td>" +
            '<td class="flat">' + esc(fmtDateTr(r.buyDate)) + "</td>" +
            "<td>" + esc(fmtQty(r.qty)) + "</td>" +
            "<td>" + fmtPrice(r.avgCost) + "</td>" +
            "<td><b>" + fmtPrice(r.price) + "</b></td>" +
            '<td class="' + (r.dayChgPct !== null ? dirClass(r.dayChgPct) : "flat") + '">' + (r.dayChgPct !== null ? fmtPct(r.dayChgPct) : "—") + "</td>" +
            '<td><b class="pf-amt">' + esc(fmtMoneyTl(r.value)) + "</b></td>" +
            '<td class="' + dirClass(r.pl) + '"><b class="pf-amt">' + esc(fmtSignedTl(r.pl)) + '</b> <span style="opacity:.85">(' + fmtPct(r.plPct) + ")</span></td>" +
            '<td class="flat">%' + r.weight.toFixed(1) + "</td>" +
            '<td style="font-family:inherit">' +
              '<button type="button" class="pf-act-btn buy" data-pf-buy="' + esc(r.code) + '" title="Alım ekle">+Al</button>' +
              '<button type="button" class="pf-act-btn sell" data-pf-sell="' + esc(r.code) + '" title="Satış yap">-Sat</button>' +
              '<button type="button" class="pf-act-btn" data-pf-edit="' + esc(r.id) + '" title="Düzenle">✎</button>' +
              '<button type="button" class="pf-act-btn del" data-pf-del="' + esc(r.id) + '" title="Portföyden sil">×</button>' +
            "</td></tr>"
          ).join("") +
          "</tbody></table></div></div>"
      : '<div class="pf-card" style="align-items:center;padding:34px;text-align:center;gap:10px">' +
          '<div style="font-size:13px;color:var(--text-dim)">Portföyün şu an boş. Sağ üstteki <b>+ Alım / Satım Ekle</b> düğmesiyle tarihli hisse ekleyebilirsin.</div>' +
          '<button type="button" class="overlay-back pf-primary-btn" id="btnPfEmptyAdd">+ İlk Hisseyi Ekle</button>' +
        "</div>";

    const realizedTableHtml = state.pfRealized.length
      ? '<div class="pf-table-card"><div class="pf-table-scroll"><table class="pf-table"><thead><tr>' +
          '<th class="sc-left">Hisse</th><th>Satış Tarihi</th><th>Adet</th><th>Alış Maliyeti</th><th>Satış Fiyatı</th><th>Realize K/Z</th><th>Not</th><th>Sil</th>' +
          "</tr></thead><tbody>" +
          state.pfRealized.map((r) => {
            const it = state.symbolMap[r.s] || {};
            return '<tr data-pf-sym="' + esc(r.s) + '">' +
              '<td class="sc-left" style="font-family:inherit"><span class="sc-code">' + esc(r.code) + '</span><span class="sc-name">' + esc(it.name || "") + "</span></td>" +
              '<td class="flat">' + esc(fmtDateTr(r.date)) + "</td>" +
              "<td>" + esc(fmtQty(r.qty)) + "</td>" +
              "<td>" + fmtPrice(r.buyCost) + "</td>" +
              "<td>" + fmtPrice(r.sellPrice) + "</td>" +
              '<td class="' + dirClass(r.realizedPnL) + '"><b class="pf-amt">' + esc(fmtSignedTl(r.realizedPnL)) + "</b> (" + fmtPct(r.realizedPct) + ")</td>" +
              '<td class="flat" style="font-family:inherit">' + esc(r.note || "—") + "</td>" +
              '<td><button type="button" class="pf-act-btn del" data-pf-del-real="' + esc(r.id) + '" title="Kaydı sil">×</button></td>' +
              "</tr>";
          }).join("") +
          "</tbody></table></div></div>"
      : '<div class="pf-card" style="align-items:center;padding:30px;color:var(--text-dim)">Henüz gerçekleşmiş satış kaydı yok. Açık bir pozisyonda <b>-Sat</b> düğmesiyle satış kaydedebilirsin.</div>';

    const distHtml = distItems.length
      ? distItems.map((it) =>
          '<div class="pf-dist-row">' +
          '<div class="pf-dist-top">' +
          '<span class="pf-dist-name">' + esc(it.label) + (it.sub ? "<small>· " + esc(it.sub) + "</small>" : "") + "</span>" +
          '<span class="pf-dist-val"><span class="pf-amt">' + esc(fmtMoneyTl(it.val)) + "</span><b>%" + it.pct.toFixed(1) + "</b></span>" +
          "</div>" +
          '<div class="pf-dist-track"><div class="pf-dist-fill" style="width:' + Math.min(100, it.pct).toFixed(1) + "%;background:" + it.color + '"></div></div>' +
          "</div>"
        ).join("")
      : '<div style="color:var(--text-dim);font-size:12px;padding:12px 0">Dağılım için hisse ekleyin.</div>';

    const spanLabel = pfPage.series.length ? "(" + fmtDateTr(pfPage.series[0].d) + " → " + fmtDateTr(pfPage.series[pfPage.series.length - 1].d) + ")" : "";

    el.pfPageBody.innerHTML =
      '<div class="pf-kpis">' +
        '<div class="pf-kpi"><div class="pf-kpi-lbl">Toplam Portföy Değeri</div>' +
          '<div class="pf-kpi-val pf-amt">' + esc(fmtMoneyTl(sm.value)) + "</div>" +
          '<div class="pf-kpi-sub">' + (totalUsd !== null ? '<span class="pf-amt">≈ $' + esc(NF0.format(Math.round(totalUsd))) + "</span> · USD " + fmtPrice(usdRate) : state.portfolio.length + " açık pozisyon") + "</div></div>" +
        '<div class="pf-kpi"><div class="pf-kpi-lbl">Toplam Maliyet</div>' +
          '<div class="pf-kpi-val pf-amt">' + esc(fmtMoneyTl(sm.cost)) + "</div>" +
          '<div class="pf-kpi-sub">İlk alım: ' + esc(firstDate) + "</div></div>" +
        '<div class="pf-kpi"><div class="pf-kpi-lbl">Toplam Kâr / Zarar</div>' +
          '<div class="pf-kpi-val ' + dirClass(sm.pl) + '"><span class="pf-amt">' + esc(fmtSignedTl(sm.pl)) + "</span></div>" +
          '<div class="pf-kpi-sub ' + dirClass(sm.pl) + '">' + fmtPct(sm.plPct) + (state.pfRealized.length ? ' · Realize: <span class="pf-amt">' + esc(fmtSignedTl(realizedSum)) + "</span>" : "") + "</div></div>" +
        '<div class="pf-kpi"><div class="pf-kpi-lbl">Günlük Kâr / Zarar</div>' +
          '<div class="pf-kpi-val ' + dirClass(sm.dayChange) + '"><span class="pf-amt">' + esc(fmtSignedTl(sm.dayChange)) + "</span></div>" +
          '<div class="pf-kpi-sub ' + dirClass(sm.dayChange) + '">' + fmtPct(dayPct) + " bugün</div></div>" +
      "</div>" +
      '<div class="pf-mid">' +
        '<div class="pf-card">' +
          '<div class="pf-card-head">' +
            '<div><div class="pf-card-title">Portföy Değer Grafiği <span style="font-weight:400;color:var(--text-dim);font-size:11.5px">' + esc(spanLabel) + "</span></div>" +
            '<div class="pf-card-sub" id="pfChartTip">' + (pfPage.loadingBars ? "Geçmiş günlük veriler indiriliyor…" : "—") + "</div></div>" +
            '<div class="pf-ctrl-row">' +
              '<div class="pf-seg"><button type="button" data-pf-cmode="tl" class="' + (pfPage.chartMode === "tl" ? "active" : "") + '">Değer (₺)</button>' +
              '<button type="button" data-pf-cmode="pct" class="' + (pfPage.chartMode === "pct" ? "active" : "") + '">Getiri % vs BIST 100</button></div>' +
              '<div class="pf-seg"><button type="button" data-pf-crng="1A" class="' + (pfPage.chartRange === "1A" ? "active" : "") + '">1A</button>' +
              '<button type="button" data-pf-crng="3A" class="' + (pfPage.chartRange === "3A" ? "active" : "") + '">3A</button>' +
              '<button type="button" data-pf-crng="ALL" class="' + (pfPage.chartRange === "ALL" ? "active" : "") + '">Tümü</button></div>' +
            "</div>" +
          "</div>" +
          '<div class="pf-chart-wrap"><canvas id="pfCanvas"></canvas></div>' +
          '<div class="pf-chart-foot">' +
            '<div class="pf-leg">' +
              '<span><i class="pf-dot" style="background:var(--accent)"></i>' + (pfPage.chartMode === "tl" ? "Portföy Değeri" : "Portföy Getirisi (%)") + "</span>" +
              '<span><i class="pf-dash" style="border-top-color:' + (pfPage.chartMode === "tl" ? "var(--text-dim)" : "var(--up)") + '"></i>' + (pfPage.chartMode === "tl" ? "Toplam Maliyet" : "BIST 100 (%)") + "</span>" +
            "</div>" +
            "<span>Alım tarihlerindeki gerçek günlük kapanışlardan hesaplanır</span>" +
          "</div>" +
        "</div>" +
        '<div class="pf-card">' +
          '<div class="pf-card-head">' +
            '<div class="pf-card-title">Portföy Dağılımı</div>' +
            '<div class="pf-seg">' +
              '<button type="button" data-pf-dist="stock" class="' + (pfPage.distMode === "stock" ? "active" : "") + '">Hisse</button>' +
              '<button type="button" data-pf-dist="sector" class="' + (pfPage.distMode === "sector" ? "active" : "") + '">Sektör</button>' +
            "</div>" +
          "</div>" +
          '<div class="pf-dist-list">' + distHtml + "</div>" +
          '<div class="pf-dist-foot">' +
            '<span>En güçlü: ' + (best ? '<b class="' + dirClass(best.plPct) + '">' + esc(best.code) + " (" + fmtPct(best.plPct) + ")</b>" : "—") + "</span>" +
            '<span>En zayıf: ' + (worst ? '<b class="' + dirClass(worst.plPct) + '">' + esc(worst.code) + " (" + fmtPct(worst.plPct) + ")</b>" : "—") + "</span>" +
          "</div>" +
        "</div>" +
      "</div>" +
      (pfPage.tab === "open" ? openTableHtml : realizedTableHtml);

    // Alt bilgi
    if (el.pfPageFoot) {
      el.pfPageFoot.innerHTML =
        "<span>" + state.portfolio.length + " açık pozisyon · " + state.pfRealized.length + " satış kaydı</span>" +
        "<span>Canlı fiyatlar 15 sn'de bir yenilenir</span>" +
        '<span class="sc-foot-note">Satıra tıklayarak hissenin grafiğini açabilirsin. Yatırım tavsiyesi değildir.</span>';
    }

    // Olay bağlantıları
    const canvas = document.getElementById("pfCanvas");
    const tipEl = document.getElementById("pfChartTip");
    if (canvas) {
      drawPortfolioChart(canvas, tipEl);
      canvas.onmousemove = (ev) => {
        const data = pfChartSlice();
        if (!data.length) return;
        const r = canvas.getBoundingClientRect();
        const padL = pfPage.padL || 72, padR = pfPage.padR || 22;
        const frac = Math.max(0, Math.min(1, (ev.clientX - r.left - padL) / Math.max(1, r.width - padL - padR)));
        const idx = Math.round(frac * (data.length - 1));
        if (idx !== pfPage.hoverIdx) {
          pfPage.hoverIdx = idx;
          drawPortfolioChart(canvas, tipEl);
        }
      };
      canvas.onmouseleave = () => {
        if (pfPage.hoverIdx !== -1) {
          pfPage.hoverIdx = -1;
          drawPortfolioChart(canvas, tipEl);
        }
      };
    }

    el.pfPageBody.querySelectorAll("[data-pf-cmode]").forEach((b) => {
      b.onclick = () => { pfPage.chartMode = b.dataset.pfCmode; pfPage.hoverIdx = -1; renderPortfolioPage(); };
    });
    el.pfPageBody.querySelectorAll("[data-pf-crng]").forEach((b) => {
      b.onclick = () => { pfPage.chartRange = b.dataset.pfCrng; pfPage.hoverIdx = -1; renderPortfolioPage(); };
    });
    el.pfPageBody.querySelectorAll("[data-pf-dist]").forEach((b) => {
      b.onclick = () => { pfPage.distMode = b.dataset.pfDist; renderPortfolioPage(); };
    });
    el.pfPageBody.querySelectorAll("[data-pf-sort]").forEach((thEl) => {
      thEl.onclick = () => {
        const k = thEl.dataset.pfSort;
        if (pfPage.sort.key === k) pfPage.sort.dir = pfPage.sort.dir === "asc" ? "desc" : "asc";
        else { pfPage.sort.key = k; pfPage.sort.dir = k === "code" || k === "buyDate" ? "asc" : "desc"; }
        renderPortfolioPage();
      };
    });
    el.pfPageBody.querySelectorAll("[data-pf-buy]").forEach((b) => {
      b.onclick = (ev) => { ev.stopPropagation(); openPfTxModal("buy", b.dataset.pfBuy); };
    });
    el.pfPageBody.querySelectorAll("[data-pf-sell]").forEach((b) => {
      b.onclick = (ev) => { ev.stopPropagation(); openPfTxModal("sell", b.dataset.pfSell); };
    });
    el.pfPageBody.querySelectorAll("[data-pf-edit]").forEach((b) => {
      b.onclick = (ev) => { ev.stopPropagation(); openPfTxModal("edit", null, b.dataset.pfEdit); };
    });
    el.pfPageBody.querySelectorAll("[data-pf-del]").forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        if (confirm("Bu pozisyon portföyden silinsin mi?")) removePortfolio(b.dataset.pfDel);
      };
    });
    el.pfPageBody.querySelectorAll("[data-pf-del-real]").forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        if (confirm("Bu satış kaydı silinsin mi?")) removeRealizedItem(b.dataset.pfDelReal);
      };
    });
    el.pfPageBody.querySelectorAll("tr[data-pf-sym]").forEach((tr) => {
      tr.onclick = () => {
        const s = tr.dataset.pfSym;
        closePortfolioPage();
        const item = state.symbolMap[s] || { s: s, code: s.replace(/\..*$/, ""), name: "" };
        selectSymbol(item);
      };
    });
    const emptyAdd = document.getElementById("btnPfEmptyAdd");
    if (emptyAdd) emptyAdd.onclick = () => openPfTxModal("buy");
  }

  function populatePfSymList() {
    if (!el.pfSymList) return;
    const list = ((state.groups && state.groups.hisse && state.groups.hisse.items) || []).concat(
      ((state.groups && state.groups.kripto && state.groups.kripto.items) || [])
    );
    el.pfSymList.innerHTML = list.map((it) => '<option value="' + esc(it.code) + '">' + esc(it.name || "") + "</option>").join("");
  }

  function syncPfTxModalMode() {
    const isEdit = pfPage.modalMode === "edit";
    const isSell = pfPage.modalMode === "sell";
    if (el.pfTxModeSeg) {
      el.pfTxModeSeg.classList.toggle("hidden", isEdit);
      el.pfTxModeSeg.querySelectorAll("[data-tx-mode]").forEach((b) => {
        b.classList.toggle("active", b.dataset.txMode === pfPage.modalMode);
      });
    }
    if (el.pfTxTitle) el.pfTxTitle.textContent = isEdit ? "Pozisyonu Düzenle" : (isSell ? "Satış Kaydet (Realize)" : "Yeni Alım Ekle");
    if (el.pfTxPriceLbl) el.pfTxPriceLbl.textContent = isEdit ? "Ort. Maliyet (₺)" : (isSell ? "Satış Fiyatı (₺)" : "Alış Fiyatı (₺)");
    if (el.pfTxSym) el.pfTxSym.disabled = isEdit;
  }

  function openPfTxModal(mode, prefillCode, editId) {
    if (!el.pfTxModal) return;
    pfPage.modalMode = mode || "buy";
    pfPage.editId = editId || null;
    if (el.pfTxErr) el.pfTxErr.textContent = "";

    if (mode === "edit" && editId) {
      const h = state.portfolio.find((x) => x.id === editId);
      if (!h) return;
      el.pfTxSym.value = h.code;
      el.pfTxDate.value = h.buyDate || todayIsoTr();
      el.pfTxQty.value = String(h.qty);
      el.pfTxPrice.value = String(Number(h.cost.toFixed(4)));
      el.pfTxNote.value = h.note || "";
    } else {
      const code = (prefillCode || state.code || "").toUpperCase();
      el.pfTxSym.value = code;
      el.pfTxDate.value = todayIsoTr();
      const held = state.portfolio.find((x) => x.code === code);
      el.pfTxQty.value = mode === "sell" && held ? String(held.qty) : "100";
      const sym = (state.symbolMap[code + ".IS"] || state.symbols.find((x) => x.code === code) || {}).s || (code ? code + ".IS" : "");
      const q = (sym && (state.pfPrices[sym] || state.quotes[sym])) || {};
      el.pfTxPrice.value = typeof q.price === "number" ? String(q.price) : "";
      el.pfTxNote.value = "";
    }
    syncPfTxModalMode();
    el.pfTxModal.classList.remove("hidden");
    (mode === "edit" ? el.pfTxQty : (el.pfTxSym.value ? el.pfTxQty : el.pfTxSym)).focus();
  }

  function closePfTxModal() {
    if (el.pfTxModal) el.pfTxModal.classList.add("hidden");
    pfPage.editId = null;
  }

  function submitPfTxModal(ev) {
    ev.preventDefault();
    if (el.pfTxErr) el.pfTxErr.textContent = "";
    const qty = parseFloat(String(el.pfTxQty.value || "").trim().replace(",", "."));
    const price = parseFloat(String(el.pfTxPrice.value || "").trim().replace(",", "."));
    const date = String(el.pfTxDate.value || "").trim() || todayIsoTr();
    const note = String(el.pfTxNote.value || "").trim();

    if (!(qty > 0)) { el.pfTxErr.textContent = "Geçerli bir adet girin."; return; }
    if (!(price > 0)) { el.pfTxErr.textContent = "Geçerli bir fiyat girin."; return; }

    if (pfPage.modalMode === "edit" && pfPage.editId) {
      editPortfolioItem(pfPage.editId, qty, price, date, note);
      closePfTxModal();
      return;
    }

    const upper = String(el.pfTxSym.value || "").trim().toUpperCase().replace(/\.IS$/, "");
    if (!upper) { el.pfTxErr.textContent = "Hisse kodu girin (örn. THYAO)."; return; }
    const item = state.symbolMap[upper + ".IS"] || state.symbolMap[upper] ||
      state.symbols.find((x) => (x.code || "").toUpperCase() === upper) ||
      (/^[A-Z0-9]{2,6}$/.test(upper) ? { s: upper + ".IS", code: upper } : null);
    if (!item) { el.pfTxErr.textContent = "Sembol bulunamadı: " + upper; return; }

    if (pfPage.modalMode === "sell") {
      const r = sellPortfolio(item.s, qty, price, date, note);
      if (!r.ok) { el.pfTxErr.textContent = r.error; return; }
      closePfTxModal();
      return;
    }

    addPortfolio(item.s, item.code, qty, price, date, note);
    closePfTxModal();
  }

  function openPortfolioAdd() {
    if (el.portfolioOverlay) {
      openPortfolioPage();
      openPfTxModal("buy", state.code || "");
      return;
    }
    const code = prompt("Hisse kodu (örn. ASELS):", state.code || "");
    if (!code) return;
    const upper = String(code).trim().toUpperCase();
    const item = state.symbolMap[upper + ".IS"] ||
      state.symbols.find((x) => (x.code || "").toUpperCase() === upper);
    if (!item) { toast("Sembol bulunamadı: " + upper, true); return; }

    const qtyStr = prompt(item.code + " - Adet:", "100");
    if (!qtyStr) return;
    const qty = parseFloat(String(qtyStr).replace(",", "."));
    if (!qty || qty <= 0) { toast("Geçersiz adet.", true); return; }

    const cur = state.quotes[item.s] || state.pfPrices[item.s] || {};
    const defCost = cur.price !== undefined ? cur.price : (item.last || "");
    const costStr = prompt(item.code + " - Ortalama maliyet:", String(defCost));
    if (!costStr) return;
    const cost = parseFloat(String(costStr).replace(",", "."));
    if (!cost || cost <= 0) { toast("Geçersiz maliyet.", true); return; }

    addPortfolio(item.s, item.code, qty, cost);
  }

  // ============================================================
  // Fiyat alarmları
  // ============================================================
  function renderAlerts() {
    const active = state.alerts.filter((a) => a.active);
    el.alertDot.classList.toggle("hidden", active.length === 0);

    let html = "";
    if (!state.alerts.length) {
      html += '<div class="tv-empty" style="padding:16px 12px">Henüz alarm yok.<br>Aşağıdan ekle.</div>';
    } else {
      html += '<div class="dd-label">Alarmlar</div>';
      state.alerts.forEach((a) => {
        const q = state.quotes[a.s] || {};
        const triggered = a.triggered && a.active;
        html +=
          '<div class="dd-item alarm-item' + (triggered ? " on" : "") + '" data-alert="' + esc(a.id) + '">' +
          '<span style="width:12px;text-align:center;color:' + (a.active ? (triggered ? "var(--warn)" : "var(--up)") : "var(--text-dim)") + '">' +
          (a.active ? (triggered ? "!" : "•") : "○") + "</span>" +
          '<span style="flex:1;min-width:0">' +
          '<b style="font-family:var(--font-mono)">' + esc(a.code) + "</b> " +
          (a.dir === "above" ? "≥" : "≤") + " <span style='font-family:var(--font-mono)'>" + fmtPrice(a.price) + "</span>" +
          (q.price !== undefined ? '<span style="color:var(--text-dim);font-size:10px"> (şu an ' + fmtPrice(q.price) + ")</span>" : "") +
          "</span>" +
          '<button class="tv-row-del" style="display:flex;position:static;transform:none" data-del-alert="' + esc(a.id) + '">×</button>' +
          "</div>";
      });
    }

    html +=
      '<div class="dd-sep"></div>' +
      '<div class="dd-item" data-new-alert="1">' +
      '<span style="width:12px;text-align:center;color:var(--accent)">＋</span>' +
      "<span>Yeni alarm ekle</span></div>" +
      '<div class="dd-hint">Alarmlar 15 sn\'de bir kontrol edilir. Tarayıcı bildirimi de gönderilir.</div>';

    el.alertsMenu.innerHTML = html;

    el.alertsMenu.querySelectorAll("[data-del-alert]").forEach((n) => {
      n.onclick = (ev) => {
        ev.stopPropagation();
        removeAlert(n.dataset.delAlert);
      };
    });

    el.alertsMenu.querySelectorAll("[data-alert]").forEach((n) => {
      n.onclick = (ev) => {
        if (ev.target.closest("[data-del-alert]")) return;
        const a = state.alerts.find((x) => x.id === n.dataset.alert);
        if (!a) return;
        a.active = !a.active;
        if (a.active) a.triggered = false;
        store("alerts", state.alerts);
        renderAlerts();
      };
    });

    const addBtn = el.alertsMenu.querySelector("[data-new-alert]");
    if (addBtn) addBtn.onclick = (ev) => { ev.stopPropagation(); createAlert(); };
  }

  async function createAlert() {
    const code = prompt("Alarm kurulacak hisse kodu:", state.code || "");
    if (!code) return;
    const upper = String(code).trim().toUpperCase();
    const item = state.symbolMap[upper + ".IS"] ||
      state.symbols.find((x) => (x.code || "").toUpperCase() === upper);
    if (!item) { toast("Sembol bulunamadı: " + upper, true); return; }

    // Yon belirlemek icin guncel fiyat sart; onbellekte yoksa cek
    let q = state.quotes[item.s] || {};
    if (q.price === undefined) {
      try {
        const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(item.s));
        const d = r.ok ? await r.json() : null;
        const found = d && (d.quotes || [])[0];
        if (found && !found.error && found.price !== undefined) q = state.quotes[item.s] = found;
      } catch (e) { /* asagida bildirilir */ }
      if (q.price === undefined) { toast(item.code + ": fiyat alınamadı, alarm kurulmadı.", true); return; }
    }
    const defPrice = q.price !== undefined ? q.price : (item.last || "");
    const priceStr = prompt(item.code + " - Fiyat seviyesi:", String(defPrice));
    if (!priceStr) return;
    const price = parseFloat(String(priceStr).replace(",", "."));
    if (!price || price <= 0) { toast("Geçersiz fiyat.", true); return; }

    const cur = q.price;
    const dir = price < cur ? "below" : "above";

    state.alerts.push({
      id: "a" + Date.now() + Math.random().toString(36).slice(2, 6),
      s: item.s, code: item.code, price: price, dir: dir,
      active: true, triggered: false,
    });
    store("alerts", state.alerts);
    renderAlerts();

    // bildirim izni iste
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    toast("Alarm kuruldu: " + item.code + " " + (dir === "above" ? "≥" : "≤") + " " + fmtPrice(price));
  }

  function removeAlert(id) {
    const i = state.alerts.findIndex((a) => a.id === id);
    if (i < 0) return;
    state.alerts.splice(i, 1);
    store("alerts", state.alerts);
    renderAlerts();
  }

  async function checkAlerts() {
    if (!state.alerts.length) return;

    // Alarmlı sembollerin fiyatlarını çek (25'lik gruplarla)
    const syms = [...new Set(state.alerts.filter((a) => a.active).map((a) => a.s))];
    if (!syms.length) return;

    let changed = false;
    for (let offset = 0; offset < syms.length; offset += 25) {
      const batch = syms.slice(offset, offset + 25);
      try {
        const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(batch.join(",")));
        if (!r.ok) continue;
        const d = await r.json();
        if (!d || !d.quotes) continue;

        d.quotes.forEach((q) => {
          if (!q || q.error || q.price === undefined) return;
          state.quotes[q.s] = q;

          state.alerts.forEach((a) => {
            if (!a.active || a.s !== q.s) return;
            const hit = a.dir === "above" ? q.price >= a.price : q.price <= a.price;
            if (hit && !a.triggered) {
              a.triggered = true;
              changed = true;
              fireAlert(a, q.price);
            }
          });
        });
      } catch (e) { /* sessiz */ }
    }

    if (changed) {
      store("alerts", state.alerts);
      renderAlerts();
    }
  }

  function fireAlert(a, price) {
    const msg = a.code + " " + (a.dir === "above" ? "≥" : "≤") + " " + fmtPrice(a.price) + " (şu an " + fmtPrice(price) + ")";
    toast("🔔 ALARM: " + msg);

    // sesli uyarı (basit bip)
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ctx = new AC();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = 880;
        osc.type = "sine";
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
        osc.onended = () => { try { ctx.close(); } catch (e2) { /* yoksay */ } };
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
      }
    } catch (e) { /* yoksay */ }

    // tarayıcı bildirimi
    try {
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("Borsa Takip Alarm", { body: msg, tag: a.id });
      }
    } catch (e) { /* yoksay */ }
  }

  // Tüm açılır menüleri kapat (istediğin menü hariç)
  function closeAllMenus(except) {
    [el.indicatorMenu, el.typeMenu, el.signalMenu, el.compareMenu, el.exportMenu, el.alertsMenu,
     el.wlDropdown, el.wlMenuDropdown,
     ...document.querySelectorAll(".more-menu")].forEach((m) => {
      if (!m || m === except) return;
      // Sabit konumlu menüler kapanırken konum/sınıf temizlenir
      if (m.classList.contains("tv-dropdown-fixed")) hideFixedMenu(m);
      else m.classList.add("hidden");
    });
  }

  // Kaydırılabilir panel içindeki menü, panelin overflow'u yüzünden kırpılıyordu.
  // Menüyü, açan düğmenin altına gövdeye sabitleyerek konumlandırırız.
  function placeFixedMenu(menu, anchor, alignRight) {
    if (!menu || !anchor) return;
    menu.classList.add("tv-dropdown-fixed");
    menu.classList.remove("hidden");

    const a = anchor.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    const pad = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Yatay: düğmenin soluna hizala; sağa taşarsa içeri çek
    let left = alignRight ? a.right - m.width : a.left;
    left = Math.max(pad, Math.min(left, vw - m.width - pad));

    // Dikey: düğmenin altına; aşağı taşarsa yukarı aç
    let top = a.bottom + 4;
    if (top + m.height > vh - pad) {
      const above = a.top - m.height - 4;
      top = above >= pad ? above : Math.max(pad, vh - m.height - pad);
    }

    menu.style.left = left + "px";
    menu.style.top = top + "px";
    menu.style.right = "auto";
  }

  // Fixed menüleri temizle (kapatırken konum sıfırlanır)
  function hideFixedMenu(menu) {
    if (!menu) return;
    menu.classList.add("hidden");
    menu.classList.remove("tv-dropdown-fixed");
    menu.style.left = "";
    menu.style.top = "";
  }

  // ============================================================
  // Sembol karşılaştırma
  // ============================================================
  function renderCompareMenu() {
    const max = 5;
    const full = state.compare.length >= max;

    let html = '<div class="dd-label">Karşılaştır (yüzde olarak)</div>';

    html += state.compare.map((c) =>
      '<div class="dd-item on" data-cmp-toggle="' + esc(c.s) + '">' +
      '<span class="lg-swatch" style="background:' + c.color + '"></span>' +
      "<span>" + esc(c.code) + "</span>" +
      '<span class="tv-dd-count" style="color:var(--down)">kaldır</span></div>'
    ).join("");

    html += '<div class="dd-sep"></div>';

    if (full) {
      html += '<div class="dd-hint">En fazla ' + max + " sembol karşılaştırılabilir.</div>";
    } else {
      // Favorilerden hızlı seçim
      const favs = state.favorites.filter((s) => !state.compare.some((c) => c.s === s));
      if (favs.length) {
        html += '<div class="dd-label">Favorilerden ekle</div>';
        html += favs.slice(0, 8).map((s) => {
          const it = state.symbolMap[s] || { code: s };
          return '<div class="dd-item" data-cmp-add="' + esc(s) + '">' +
            '<span style="width:12px;text-align:center;opacity:.6">＋</span>' +
            "<span>" + esc(it.code) + "</span></div>";
        }).join("");
      }

      // Endeksler (kıyas için en sık kullanılan)
      const idx = ((state.groups["endeks"] || {}).items || []).slice(0, 5)
        .filter((it) => !state.compare.some((c) => c.s === it.s));
      if (idx.length) {
        html += '<div class="dd-label">Endeksler</div>';
        html += idx.map((it) =>
          '<div class="dd-item" data-cmp-add="' + esc(it.s) + '">' +
          '<span style="width:12px;text-align:center;opacity:.6">＋</span>' +
          "<span>" + esc(it.code) + "</span></div>"
        ).join("");
      }

      html += '<div class="dd-sep"></div>' +
        '<div class="dd-item" data-cmp-add-prompt="1">' +
        '<span style="width:12px;text-align:center;color:var(--accent)">＋</span>' +
        "<span>Başka sembol ekle…</span></div>";
    }

    html += '<div class="dd-hint">Her sembol kendi başlangıç fiyatına göre % olarak çizilir.</div>';
    el.compareMenu.innerHTML = html;

    el.compareMenu.querySelectorAll("[data-cmp-toggle]").forEach((n) => {
      n.onclick = (ev) => { ev.stopPropagation(); removeCompare(n.dataset.cmpToggle); };
    });
    el.compareMenu.querySelectorAll("[data-cmp-add]").forEach((n) => {
      n.onclick = (ev) => { ev.stopPropagation(); addCompare(n.dataset.cmpAdd); };
    });
    const promptBtn = el.compareMenu.querySelector("[data-cmp-add-prompt]");
    if (promptBtn) {
      promptBtn.onclick = (ev) => {
        ev.stopPropagation();
        const v = prompt("Karşılaştırılacak sembol kodu (örn. XU100):", "");
        if (!v) return;
        const upper = String(v).trim().toUpperCase();
        const item = state.symbolMap[upper + ".IS"] ||
          state.symbols.find((x) => (x.code || "").toUpperCase() === upper);
        if (item) addCompare(item.s);
        else toast("Sembol bulunamadı: " + upper, true);
      };
    }
  }

  async function addCompare(s) {
    if (!s || state.compare.length >= 5) return;
    if (state.compare.some((c) => c.s === s)) return;

    const it = state.symbolMap[s] || { s: s, code: s.replace(/\..*$/, "") };
    const color = CMP_COLORS[state.compare.length % CMP_COLORS.length];

    state.compare.push({ s: s, code: it.code, color: color, bars: [], pct: [] });
    el.compareMenu.classList.add("hidden");
    renderChips();
    await loadCompareBars();
  }

  function removeCompare(s) {
    const i = state.compare.findIndex((c) => c.s === s);
    if (i < 0) return;
    state.compare.splice(i, 1);
    // renkleri yeniden ata
    state.compare.forEach((c, idx) => { c.color = CMP_COLORS[idx % CMP_COLORS.length]; });
    el.compareMenu.classList.add("hidden");
    renderChips();
    drawCompare();
    renderCompareMenu();
  }

  async function loadCompareBars(silent) {
    if (!state.compare.length) return;
    const seq = state.reqSeq;
    state.compareLoading = true;

    await Promise.all(state.compare.map(async (c) => {
      try {
        const url = barsUrl(c.s, state.interval, state.range);
        const r = await apiFetch(url);
        if (!r.ok) return;
        const d = await r.json();
        if (seq === state.reqSeq) c.bars = d.bars || [];
      } catch (e) { /* sessiz */ }
    }));

    state.compareLoading = false;
    if (seq !== state.reqSeq || (silent && state.replay.on)) return;
    drawCompare();
    if (!silent) renderCompareMenu();
  }

  // Karsilastirma mumlarini verilen ana zamana kadar (dahil) kes; cut yoksa hepsi
  function compareUpTo(bars, cut) {
    if (cut === null || cut === undefined) return bars;
    return bars.filter((b) => b[0] <= cut);
  }

  // Karşılaştırma çizgilerini çiz (yüzde normalize)
  function drawCompare() {
    if (!chart) return;

    cmpSeries.forEach((s) => {
      try { chart.removeSeries(s); } catch (e) { /* yoksay */ }
    });
    cmpSeries = [];

    if (!state.compare.length || !state.bars.length) {
      try { chart.priceScale("left").applyOptions({ visible: false }); } catch (e) { /* yoksay */ }
      renderChips();
      return;
    }

    // Ana sembolün ilk kapanışı referans
    const baseClose = state.bars[0][4];
    // Replay acikken gelecegi gostermesin: oynatilan muma kadar
    const cut = state.replay && state.replay.on
      ? state.bars[Math.min(state.replay.pos, state.bars.length - 1)][0]
      : null;

    state.compare.forEach((c) => {
      if (!c.bars || !c.bars.length) return;
      const cBase = c.bars[0][4];
      if (!cBase) return;

      const data = compareUpTo(c.bars, cut).map((b) => ({
        time: b[0],
        value: (b[4] / cBase) * 100, // 100 = başlangıç
      }));

      const s = chart.addSeries(LWC.LineSeries, {
        color: c.color, lineWidth: 1.5,
        priceScaleId: "left",          // sol eksende yüzde
        priceLineVisible: false, lastValueVisible: true,
        crosshairMarkerVisible: false,
        title: c.code,
      });
      s.setData(data);
      cmpSeries.push(s);
    });

    // Sol eksen görünür olsun (yüzde)
    try {
      chart.priceScale("left").applyOptions({
        visible: true,
        borderColor: "transparent",
        scaleMargins: { top: 0.08, bottom: 0.22 },
      });
    } catch (e) { /* yoksay */ }

    // Ana seri sağ eksende; sol ekseni gorunur yapinca cizim alanini kucultmesin
    void baseClose;
    renderChips();
  }

  function renderChips() {
    if (!el.compareChips) return;
    if (!state.compare.length) {
      el.compareChips.innerHTML = "";
      return;
    }
    el.compareChips.innerHTML = state.compare.map((c) =>
      '<span class="cmp-chip"><span class="cmp-dot" style="background:' + c.color + '"></span>' +
      esc(c.code) +
      '<button class="cmp-x" data-cmp-rm="' + esc(c.s) + '" title="Kaldır">×</button></span>'
    ).join("");

    el.compareChips.querySelectorAll("[data-cmp-rm]").forEach((n) => {
      n.onclick = (ev) => { ev.stopPropagation(); removeCompare(n.dataset.cmpRm); };
    });
  }

  // ============================================================
  // Çoklu grafik ızgarası
  // ============================================================
  let gridCharts = [];   // [{ cell, chart, series, symbol, code, name, bars }]
  let gridCount = 4;

  function gridSymbols() {
    // Izgara için varsayılan semboller: favoriler + mevcut + birkaç endeks
    const pool = [];
    (state.favorites || []).forEach((s) => pool.push(s));
    if (state.symbol) pool.push(state.symbol);
    ["XU100.IS", "GARAN.IS", "THYAO.IS", "ASELS.IS", "XBANK.IS", "USDTRY=X"].forEach((s) => pool.push(s));

    const uniq = [];
    pool.forEach((s) => {
      if (s && uniq.indexOf(s) < 0 && state.symbolMap[s]) uniq.push(s);
    });
    return uniq.slice(0, 8);
  }

  async function openGrid() {
    closeOtherScreens("grid");
    el.gridOverlay.classList.remove("hidden");
    syncNavActive();
    await buildGrid(gridCount);
  }

  function closeGrid(silent) {
    el.gridOverlay.classList.add("hidden");
    destroyGrid();
    if (!silent) syncNavActive();
  }

  function destroyGrid() {
    if (gridRO) {
      try { gridRO.disconnect(); } catch (e) { /* yoksay */ }
      gridRO = null;
    }
    gridCharts.forEach((g) => {
      try { g.chart.remove(); } catch (e) { /* yoksay */ }
    });
    gridCharts = [];
    if (el.gridBody) el.gridBody.innerHTML = "";
  }

  async function buildGrid(count) {
    gridCount = count;
    destroyGrid();
    el.gridBody.setAttribute("data-count", String(count));
    el.gridBody.innerHTML = "";

    const syms = gridSymbols();
    if (!syms.length) {
      el.gridBody.innerHTML = '<div class="tv-empty" style="padding:30px">Önce bir sembol aç veya favori ekle.</div>';
      return;
    }

    // Hücre iskeletlerini kur
    for (let i = 0; i < count; i++) {
      const sym = syms[i % syms.length];
      const it = state.symbolMap[sym] || { code: sym, name: "" };

      const cell = document.createElement("div");
      cell.className = "grid-cell";
      cell.dataset.idx = String(i);
      cell.innerHTML =
        '<div class="grid-cell-head">' +
        '<span class="grid-cell-code">' + esc(it.code) + "</span>" +
        '<span class="grid-cell-price" data-gprice="' + i + '">—</span>' +
        '<span class="grid-cell-chg" data-gchg="' + i + '">—</span>' +
        "</div>" +
        '<div class="grid-cell-body" data-gbody="' + i + '"></div>' +
        '<div class="grid-cell-actions">' +
        '<button class="grid-cell-btn" data-gchange="' + i + '" title="Sembol değiştir">⇄</button>' +
        '<button class="grid-cell-btn" data-gfocus="' + i + '" title="Ana grafikte aç">⤢</button>' +
        "</div>";

      el.gridBody.appendChild(cell);

      // Mini grafik
      const bodyEl = cell.querySelector('[data-gbody="' + i + '"]');
      let chart = null;
      let series = null;
      try {
        chart = LWC.createChart(bodyEl, {
          layout: {
            background: { type: "solid", color: isDark() ? "#0c1016" : "#ffffff" },
            textColor: isDark() ? "#d1d4dc" : "#131722",
            fontSize: 9,
            fontFamily: '-apple-system, "Segoe UI", Roboto, sans-serif',
          },
          grid: {
            vertLines: { color: isDark() ? "#1a1e29" : "#f2f4f8" },
            horzLines: { color: isDark() ? "#1a1e29" : "#f2f4f8" },
          },
          rightPriceScale: { borderColor: isDark() ? "#2a2e39" : "#e0e3eb", scaleMargins: { top: 0.18, bottom: 0.08 } },
          timeScale: { borderColor: isDark() ? "#2a2e39" : "#e0e3eb", timeVisible: false, secondsVisible: false, visible: false },
          crosshair: { mode: LWC.CrosshairMode.Normal },
          handleScroll: false,
          handleScale: false,
          width: Math.max(1, bodyEl.clientWidth),
          height: Math.max(1, bodyEl.clientHeight),
        });

        series = chart.addSeries(LWC.CandlestickSeries, {
          upColor: COLORS.up, downColor: COLORS.down,
          borderUpColor: COLORS.up, borderDownColor: COLORS.down,
          wickUpColor: COLORS.up, wickDownColor: COLORS.down,
          priceLineVisible: false, lastValueVisible: false,
        });
      } catch (e) {
        chart = null;
      }

      gridCharts.push({
        cell: cell, chart: chart, series: series, bodyEl: bodyEl,
        symbol: sym, code: it.code, name: it.name || "", bars: [], quote: null,
      });
    }

    // Boyutlandırma
    requestAnimationFrame(resizeGrid);
    setTimeout(resizeGrid, 120);
    setTimeout(resizeGrid, 400);

    // Verileri yükle
    await Promise.all(gridCharts.map((g) => loadGridChart(g)));

    bindGridEvents();
  }

  function resizeGrid() {
    gridCharts.forEach((g) => {
      if (!g.chart) return;
      const w = g.bodyEl.clientWidth;
      const h = g.bodyEl.clientHeight;
      if (w > 0 && h > 0) {
        try { g.chart.resize(w, h); } catch (e) { /* yoksay */ }
      }
    });
  }

  async function loadGridChart(g, silent) {
    if (!g.chart || !g.series) return;
    const symbol = g.symbol;
    try {
      const url =
        barsUrl(g.symbol, state.interval, state.range);
      const r = await apiFetch(url);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      // Beklerken kutu kapandiysa veya sembolu degistiyse yaniti at
      if (g.symbol !== symbol || gridCharts.indexOf(g) < 0) return;
      g.bars = d.bars || [];
      g.quote = d.quote || {};

      const oldErr = g.cell && g.cell.querySelector(".grid-cell-err");
      if (oldErr) oldErr.remove();

      g.series.setData(g.bars.map((b) => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4] })));
      if (!silent) g.chart.timeScale().fitContent();

      // Başlıkta fiyat/değişim
      const pEl = document.querySelector('[data-gprice="' + g.cell.dataset.idx + '"]');
      const cEl = document.querySelector('[data-gchg="' + g.cell.dataset.idx + '"]');
      if (pEl) pEl.textContent = fmtPrice(g.quote.price);
      if (cEl) {
        cEl.textContent = fmtPct(g.quote.changePct);
        cEl.className = "grid-cell-chg " + dirClass(g.quote.change);
      }
    } catch (e) {
      if (silent || g.symbol !== symbol || gridCharts.indexOf(g) < 0) return;
      if (g.cell && !g.cell.querySelector(".grid-cell-err")) {
        const errDiv = document.createElement("div");
        errDiv.className = "grid-cell-err tv-empty";
        errDiv.style.cssText = "position:absolute;inset:24px 0 0 0;display:flex;align-items:center;justify-content:center;font-size:10px;pointer-events:none;background:rgba(12,16,22,0.55)";
        errDiv.textContent = "yüklenemedi";
        g.cell.appendChild(errDiv);
      }
    }
  }

  function bindGridEvents() {
    // Hücreye tıkla -> ana grafiğe geç
    el.gridBody.querySelectorAll(".grid-cell").forEach((cell) => {
      cell.onclick = (ev) => {
        if (ev.target.closest("[data-gchange]") || ev.target.closest("[data-gfocus]")) return;
        const i = parseInt(cell.dataset.idx, 10);
        const g = gridCharts[i];
        if (!g) return;
        closeGrid();
        selectSymbolByCode(g.code);
      };
    });

    // Sembol değiştir
    el.gridBody.querySelectorAll("[data-gchange]").forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        const i = parseInt(b.dataset.gchange, 10);
        const g = gridCharts[i];
        if (!g) return;
        const v = prompt("Yeni sembol kodu:", g.code);
        if (!v) return;
        const upper = String(v).trim().toUpperCase();
        const item = state.symbolMap[upper + ".IS"] ||
          state.symbols.find((x) => (x.code || "").toUpperCase() === upper);
        if (!item) { toast("Sembol bulunamadı: " + upper, true); return; }
        changeGridSymbol(i, item);
      };
    });

    // Ana grafikte aç
    el.gridBody.querySelectorAll("[data-gfocus]").forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        const i = parseInt(b.dataset.gfocus, 10);
        const g = gridCharts[i];
        if (!g) return;
        closeGrid();
        selectSymbolByCode(g.code);
      };
    });

    // Pencere boyutu değişince
    if (window.ResizeObserver && el.gridBody) {
      if (gridRO) gridRO.disconnect();
      gridRO = new ResizeObserver(() => resizeGrid());
      gridRO.observe(el.gridBody);
    }
  }

  let gridRO = null;

  async function changeGridSymbol(idx, item) {
    const g = gridCharts[idx];
    if (!g || !g.chart) return;

    g.symbol = item.s;
    g.code = item.code;
    g.name = item.name || "";

    const codeEl = g.cell.querySelector(".grid-cell-code");
    if (codeEl) codeEl.textContent = item.code;

    await loadGridChart(g);
  }

  let heatmapData = null;                 // ekrandaki seçimin verisi
  let heatmapIndex = "XU030";             // XU030 | XU100 | all
  const heatmapCache = {};
  const heatmapLoading = {};

  async function openHeatmap() {
    closeOtherScreens("heatmap");
    el.heatmapOverlay.classList.remove("hidden");
    syncNavActive();
    syncHeatmapTabs();
    if (!heatmapData) {
      await loadHeatmap();
    } else {
      renderHeatmap();
      loadHeatmap(true);
    }
  }

  function closeHeatmap(silent) {
    el.heatmapOverlay.classList.add("hidden");
    if (!silent) syncNavActive();
  }

  function syncHeatmapTabs() {
    document.querySelectorAll("[data-hm-index]").forEach((b) => {
      b.classList.toggle("active", b.dataset.hmIndex === heatmapIndex);
    });
  }

  function setHeatmapIndex(id) {
    if (id === heatmapIndex) return;
    heatmapIndex = id;
    store("heatmapIndex", id);
    syncHeatmapTabs();
    heatmapData = heatmapCache[id] || null;
    el.heatmapBody.scrollTop = 0;
    if (el.heatmapFoot) el.heatmapFoot.innerHTML = "";
    if (heatmapData) {
      renderHeatmap();
      loadHeatmap(true);
    } else {
      loadHeatmap();
    }
  }

  // ============================================================
  // Online: Scanner ve ısı haritası istemcide derlenir
  // (Worker ücretsiz planda çağrı başına 50 alt istekle sınırlı; 100 hisse tek çağrıya sığmaz)
  // ============================================================
  const ONLINE_QUOTE_CHUNK = 25;     // /api/quotes çağrısı başına en çok sembol (Cloudflare 45 alt-istek sınırı için güvenli)
  const ONLINE_SCAN_PARALLEL = 6;    // aynı anda en çok günlük mum isteği
  const ONLINE_SCAN_BARS = 260;      // sunucudaki SCAN_BARS ile aynı

  // Listeyi en çok `limit` iş aynı anda çalışacak şekilde işler; sonuçlar sıra korunarak döner
  async function poolRun(items, limit, fn) {
    const out = new Array(items.length);
    let next = 0;
    async function lane() {
      while (next < items.length) {
        const k = next++;
        out[k] = await fn(items[k], k);
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
    return out;
  }

  function chunkList(list, size) {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
  }

  // /api/bars yanıtından Scanner'ın kullandığı mum listesi (ısınma mumları + görünen, son 260)
  function scanBarsOf(resp) {
    const all = ((resp && resp.warmup) || []).concat((resp && resp.bars) || []);
    return all.slice(-ONLINE_SCAN_BARS);
  }

  // Endeks listesi + sembol bilgisi + fiyatlardan ısı haritası verisi (sunucu yanıtıyla aynı şekil)
  function buildHeatmapData(index, codes, infoOf, quotes, seconds) {
    let missing = 0;
    const items = codes.map((code, i) => {
      const q = quotes[i];
      const failed = !q || !!q.error || typeof q.price !== "number";
      if (failed) missing++;
      const inf = infoOf(code) || {};
      return {
        code: code,
        name: inf.name || "",
        sector: inf.sector || "",
        price: failed ? null : q.price,
        change: failed ? null : (typeof q.changePct === "number" ? q.changePct : null),
        volume: failed ? null : (typeof q.volume === "number" ? q.volume : null),
        volTl: failed ? 0 : (typeof q.volTl === "number" && q.volTl > 0 ? q.volTl : (typeof q.volume === "number" && q.volume > 0 ? q.volume * q.price : 0)),
        mcap: inf.mcap || null,
      };
    });
    return { updated: Math.floor(Date.now() / 1000), index: index, count: items.length, missing: missing, seconds: seconds, items: items, source: "Yahoo" };
  }

  async function loadIndexCodes(index) {
    const r = await fetch("data/endeks.json");
    if (!r.ok) throw new Error("Endeks listesi alinamadi");
    const d = await r.json();
    const list = d && d.indexes && d.indexes[index];
    if (!Array.isArray(list) || !list.length) throw new Error("Endeks listesi bos: " + index);
    return list;
  }

  async function fetchHeatmapOnline(index) {
    const started = Date.now();
    const codes = await loadIndexCodes(index);
    const chunks = chunkList(codes.map((c) => c + ".IS"), ONLINE_QUOTE_CHUNK);
    const parts = await poolRun(chunks, 3, async (syms) => {
      try {
        const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(syms.join(",")));
        if (!r.ok) throw new Error("HTTP " + r.status);
        const d = await r.json();
        return syms.map((s, i) => (d.quotes && d.quotes[i]) || { s: s, error: "yok" });
      } catch (e) {
        return syms.map((s) => ({ s: s, error: String(e.message || e) }));
      }
    });
    const quotes = [].concat.apply([], parts);
    const data = buildHeatmapData(index, codes, (c) => state.symbolMap[c + ".IS"], quotes, Math.round((Date.now() - started) / 100) / 10);
    if (data.missing === data.count) throw new Error("Yahoo'dan fiyat alinamadi: " + ((quotes[0] && quotes[0].error) || ""));
    return data;
  }

  async function fetchScanOnline(index, onProgress) {
    const started = Date.now();
    const codes = await loadIndexCodes(index);
    let done = 0;
    let lastError = "";
    const got = await poolRun(codes, ONLINE_SCAN_PARALLEL, async (code) => {
      let bars = null;
      for (let attempt = 0; attempt < 2 && !bars; attempt++) {
        try {
          const sig = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
            ? AbortSignal.timeout(10000)
            : undefined;
          const r = await apiFetch(barsUrl(code + ".IS", "1d", "1y") + "&nov7=1", sig ? { signal: sig } : undefined);
          if (!r.ok) throw new Error("HTTP " + r.status);
          bars = scanBarsOf(await r.json());
          if (!bars.length) bars = null;
        } catch (e) {
          lastError = String(e.message || e);
        }
      }
      done++;
      if (onProgress) onProgress(done, codes.length);
      return bars;
    });
    const items = [];
    codes.forEach((c, i) => {
      if (got[i]) items.push({ code: c, name: (state.symbolMap[c + ".IS"] || {}).name || "", bars: got[i] });
    });
    if (!items.length) throw new Error("Yahoo'dan mum alinamadi: " + lastError);
    return {
      updated: Math.floor(Date.now() / 1000), index: index, count: items.length, missing: codes.length - items.length,
      seconds: Math.round((Date.now() - started) / 100) / 10, items: items, source: "Yahoo",
    };
  }

  async function loadHeatmap(silent) {
    const index = heatmapIndex;
    if (!silent) el.heatmapBody.innerHTML = '<div class="tv-empty">Yükleniyor…</div>';
    if (heatmapLoading[index]) return;
    heatmapLoading[index] = true;
    try {
      if (useWorkerApi()) {
        heatmapCache[index] = await fetchHeatmapOnline(index);
      } else {
        const r = await apiFetch(API + "/api/heatmap?index=" + index);
        if (!r.ok) {
          let msg = "HTTP " + r.status;
          try { msg = (await r.json()).error || msg; } catch (e2) { /* yoksay */ }
          throw new Error(msg);
        }
        heatmapCache[index] = await r.json();
      }
    } catch (e) {
      // Seçim bu arada değiştiyse hata yeni ekrana yazılmaz
      if (!silent && index === heatmapIndex) {
        el.heatmapBody.innerHTML = '<div class="tv-empty">Isı haritası yüklenemedi: ' + esc(e.message) + "</div>";
      }
      return;
    } finally {
      heatmapLoading[index] = false;
    }
    if (index !== heatmapIndex) return;
    heatmapData = heatmapCache[index];
    const top = el.heatmapBody.scrollTop;
    renderHeatmap();
    el.heatmapBody.scrollTop = top;
  }

  // Degisim yuzdesine gore renk: eksi kirmizi, arti yesil, 0 / veri yok nötr gri
  function heatColor(chg) {
    if (chg === null || chg === undefined || !isFinite(chg) || chg === 0) return "#363c48";
    const mix = (a, b, t) => Math.round(a + (b - a) * t);
    if (chg > 0) {
      const t = Math.min(1, Math.pow(chg / 4, 0.7));
      return "rgb(" + mix(24, 14, t) + "," + mix(72, 148, t) + "," + mix(54, 86, t) + ")";
    }
    const t = Math.min(1, Math.pow(-chg / 4, 0.7));
    return "rgb(" + mix(92, 198, t) + "," + mix(34, 40, t) + "," + mix(42, 52, t) + ")";
  }

  // Hissenin TL islem hacmi: once Worker'dan gelen volTl, yoksa mumdan, yoksa adet * fiyat
  function hmVolTl(it) {
    if (typeof it.volTl === "number" && it.volTl > 0) return it.volTl;
    if (scanner.data && scanner.data.items) {
      const f = scanner.data.items.find((x) => x.code === it.code);
      const lb = f && f.bars && f.bars[f.bars.length - 1];
      if (lb && typeof lb[5] === "number" && lb[5] > 0) return lb[5] * (it.price || lb[4] || 0);
    }
    if (typeof it.volume === "number" && it.volume > 0 && typeof it.price === "number") return it.volume * it.price;
    return 0;
  }

  // Squarified treemap (Bruls-Huizing-van Wijk). items: _w'ye gore azalan sirali; { item, x, y, w, h } doner
  function layoutTreemap(items, x, y, w, h) {
    if (!items.length || w <= 0 || h <= 0) return [];
    const total = items.reduce((s, it) => s + it._w, 0);
    if (!(total > 0)) return [];
    const scale = (w * h) / total;
    const nodes = items.map((it) => ({ it: it, a: it._w * scale }));
    const out = [];
    let rx = x, ry = y, rw = w, rh = h;
    let row = [];
    const worst = (areas, side) => {
      const s = areas.reduce((p, c) => p + c, 0);
      if (s <= 0 || side <= 0) return Infinity;
      const rmax = Math.max.apply(null, areas);
      const rmin = Math.min.apply(null, areas);
      if (rmin <= 0) return Infinity;
      return Math.max((side * side * rmax) / (s * s), (s * s) / (side * side * rmin));
    };
    const flush = () => {
      if (!row.length) return;
      const area = row.reduce((p, n) => p + n.a, 0);
      if (rw >= rh) {
        const stripW = Math.min(rw, area / rh);
        let cy = ry;
        row.forEach((n, i) => {
          const ih = i === row.length - 1 ? ry + rh - cy : n.a / stripW;
          out.push({ item: n.it, x: rx, y: cy, w: Math.max(0, stripW), h: Math.max(0, ih) });
          cy += ih;
        });
        rx += stripW; rw -= stripW;
      } else {
        const stripH = Math.min(rh, area / rw);
        let cx = rx;
        row.forEach((n, i) => {
          const iw = i === row.length - 1 ? rx + rw - cx : n.a / stripH;
          out.push({ item: n.it, x: cx, y: ry, w: Math.max(0, iw), h: Math.max(0, stripH) });
          cx += iw;
        });
        ry += stripH; rh -= stripH;
      }
      row = [];
    };
    nodes.forEach((n) => {
      const side = Math.min(rw, rh);
      const cur = row.map((r) => r.a);
      if (!row.length || worst(cur.concat(n.a), side) <= worst(cur, side)) row.push(n);
      else { flush(); row.push(n); }
    });
    flush();
    return out;
  }

  let heatmapRO = null;
  function ensureHeatmapObserver() {
    if (heatmapRO || !window.ResizeObserver || !el.heatmapBody) return;
    let raf = 0;
    heatmapRO = new ResizeObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!el.heatmapOverlay.classList.contains("hidden")) renderHeatmap();
      });
    });
    heatmapRO.observe(el.heatmapBody);
  }

  function renderHeatmap() {
    if (!heatmapData || !heatmapData.items) return;
    ensureHeatmapObserver();
    const pad = 6;
    const w = Math.floor(el.heatmapBody.clientWidth) - pad * 2;
    const h = Math.floor(el.heatmapBody.clientHeight) - pad * 2;
    if (w < 40 || h < 40) return;

    let total = 0, sumChg = 0, upCount = 0, downCount = 0, totalVolTl = 0;
    const list = heatmapData.items.filter((it) => it.change !== null && it.change !== undefined && isFinite(it.change));
    list.forEach((it) => {
      it._vol = hmVolTl(it);
      total++;
      sumChg += it.change;
      totalVolTl += it._vol;
      if (it.change > 0) upCount++;
      else if (it.change < 0) downCount++;
    });
    list.sort((a, b) => (b._vol - a._vol) || a.code.localeCompare(b.code, "tr"));
    let minPos = 0;
    list.forEach((it) => { if (it._vol > 0 && (!minPos || it._vol < minPos)) minPos = it._vol; });
    list.forEach((it) => { it._w = it._vol > 0 ? it._vol : (minPos > 0 ? minPos * 0.25 : 1); });
    list.sort((a, b) => (b._w - a._w) || a.code.localeCompare(b.code, "tr"));

    const rects = layoutTreemap(list, 0, 0, w, h);
    const boxes = rects.map((r) => {
      const it = r.item;
      const minDim = Math.min(r.w, r.h);
      let inner = "";
      if (r.w >= 26 && r.h >= 16) inner += '<span class="hm-code" style="font-size:' + Math.max(8, Math.min(22, Math.floor(minDim * 0.23))) + 'px">' + esc(it.code) + "</span>";
      if (r.w >= 34 && r.h >= 30) inner += '<span class="hm-chg" style="font-size:' + Math.max(8, Math.min(15, Math.floor(minDim * 0.16))) + 'px">' + fmtPct(it.change) + "</span>";
      if (it._vol > 0 && r.w >= 58 && r.h >= 50) inner += '<span class="hm-vol" style="font-size:' + Math.max(8, Math.min(12, Math.floor(minDim * 0.12))) + 'px">' + fmtCompact(it._vol) + " ₺</span>";
      const tip = it.code + " — " + (it.name || "") + " | Fiyat: " + fmtPrice(it.price) + " (" + fmtPct(it.change) + ")" +
        (it._vol > 0 ? " | Hacim: " + fmtCompact(it._vol) + " ₺" : "");
      return '<button class="hm-box" data-hm="' + esc(it.code) + '" title="' + esc(tip) + '" style="left:' + r.x.toFixed(1) + "px;top:" + r.y.toFixed(1) +
        "px;width:" + r.w.toFixed(1) + "px;height:" + r.h.toFixed(1) + "px;background:" + heatColor(it.change) + '">' + inner + "</button>";
    }).join("");
    el.heatmapBody.innerHTML = '<div class="hm-treemap" style="width:' + w + "px;height:" + h + 'px">' + boxes + "</div>";

    el.heatmapBody.querySelectorAll("[data-hm]").forEach((b) => {
      b.onclick = () => {
        closeHeatmap();
        selectSymbolByCode(b.dataset.hm);
      };
    });

    el.heatmapFoot.innerHTML =
      "<span>" + total + " hisse</span>" +
      "<span>" + (totalVolTl > 0 ? "Toplam hacim " + fmtCompact(totalVolTl) + " ₺" : "Hacim bekleniyor") + "</span>" +
      '<span style="color:var(--up)">' + upCount + " yükselen</span>" +
      '<span style="color:var(--down)">' + downCount + " düşen</span>" +
      "<span>Ortalama " + fmtPct(total ? sumChg / total : 0) + "</span>" +
      "<span>" + new Date(heatmapData.updated * 1000).toLocaleTimeString("tr-TR") + "</span>" +
      (heatmapData.missing ? "<span>" + heatmapData.missing + " hisse alınamadı</span>" : "") +
      "<span>Kaynak: Yahoo (gecikmeli), " + heatmapData.seconds + " sn'de alındı</span>";
  }

  // ============================================================
  // Risk hesaplayıcı: stop mesafesine göre kaç lot
  // ============================================================
  // Virgüllü ("62,4") veya noktalı yazılmış negatif olmayan sayı; geçersizse null.
  function parseRiskNum(str) {
    if (typeof str === "number") return isFinite(str) && str >= 0 ? str : null;
    const t = String(str === null || str === undefined ? "" : str).trim().replace(",", ".");
    if (!/^\d+(\.\d+)?$/.test(t)) return null;
    return parseFloat(t);
  }

  // Risk = sermaye * risk%. Hisse başı risk = |giriş - stop| + komisyon (giriş ve çıkış bacağı).
  // Stop girişin altındaysa long, üstündeyse short. Lot aşağı yuvarlanır.
  function riskCalc(p) {
    const num = (v) => typeof v === "number" && isFinite(v);
    if (!num(p.entry) || p.entry <= 0) return { ok: false, error: "Giriş fiyatı gerekli." };
    if (!num(p.stop) || p.stop <= 0) return { ok: false, error: "Stop fiyatı gerekli." };
    if (p.stop === p.entry) return { ok: false, error: "Stop, girişten farklı olmalı." };
    if (!num(p.capital) || p.capital <= 0) return { ok: false, error: "Sermaye gerekli." };
    if (!num(p.riskPct) || p.riskPct <= 0 || p.riskPct > 100) return { ok: false, error: "Risk %, 0 ile 100 arasında olmalı." };
    const commPct = p.commissionPct === null || p.commissionPct === undefined ? 0 : p.commissionPct;
    if (!num(commPct) || commPct < 0) return { ok: false, error: "Komisyon negatif olamaz." };
    const comm = commPct / 100;

    const side = p.stop < p.entry ? "long" : "short";
    const perShareRisk = Math.abs(p.entry - p.stop) + comm * (p.entry + p.stop);
    const riskAmount = (p.capital * p.riskPct) / 100;
    const shares = Math.floor(riskAmount / perShareRisk + 1e-9);
    const affordable = Math.floor(p.capital / p.entry + 1e-9);
    const positionValue = shares * p.entry;

    let rr = null;
    let potentialProfit = null;
    let targetWrongSide = false;
    if (num(p.target) && p.target > 0) {
      targetWrongSide = side === "long" ? p.target <= p.entry : p.target >= p.entry;
      if (!targetWrongSide) {
        const reward = Math.abs(p.target - p.entry) - comm * (p.entry + p.target);
        rr = reward / perShareRisk;
        potentialProfit = shares * reward;
      }
    }

    return {
      ok: true,
      side,
      riskAmount,
      perShareRisk,
      shares,
      positionValue,
      positionPct: (positionValue / p.capital) * 100,
      actualRisk: shares * perShareRisk,
      affordable,
      exceedsCapital: shares > affordable,
      rr,
      potentialProfit,
      targetWrongSide,
    };
  }

  let riskSymbol = "";

  function openRisk() {
    closeOtherScreens("risk");
    el.riskOverlay.classList.remove("hidden");
    syncNavActive();
    const saved = store("riskParams") || {};
    if (!el.riskCapital.value) el.riskCapital.value = saved.capital || "";
    if (!el.riskPct.value) el.riskPct.value = saved.riskPct || "1";
    if (!el.riskComm.value) el.riskComm.value = saved.comm || "0";
    const price = (state.quote && state.quote.price) || (state.bars.length ? state.bars[state.bars.length - 1][4] : null);
    if (riskSymbol !== state.code) {
      riskSymbol = state.code;
      el.riskStop.value = "";
      el.riskTarget.value = "";
      el.riskEntry.value = price ? String(price).replace(".", ",") : "";
    }
    el.riskTitle.textContent = "Risk hesaplayıcı · " + (state.code || "");
    renderRisk();
  }

  function closeRisk(silent) {
    el.riskOverlay.classList.add("hidden");
    if (!silent) syncNavActive();
  }

  function renderRisk() {
    const val = {
      capital: parseRiskNum(el.riskCapital.value),
      riskPct: parseRiskNum(el.riskPct.value),
      entry: parseRiskNum(el.riskEntry.value),
      stop: parseRiskNum(el.riskStop.value),
      target: parseRiskNum(el.riskTarget.value),
      commissionPct: parseRiskNum(el.riskComm.value),
    };
    store("riskParams", { capital: el.riskCapital.value, riskPct: el.riskPct.value, comm: el.riskComm.value });
    const r = riskCalc(val);
    if (!r.ok) {
      el.riskResult.innerHTML = '<div class="sc-empty">' + esc(r.error) + "</div>";
      return;
    }
    const money = (v) => NF.format(v) + " ₺";
    const row = (k, v, cls) => '<div class="rk-row"><span>' + k + '</span><b class="' + (cls || "") + '">' + v + "</b></div>";
    let html =
      row("Yön", r.side === "long" ? "Long (alış)" : "Short (açığa satış)") +
      row("Lot", NF0.format(r.shares), "rk-big") +
      row("Pozisyon değeri", money(r.positionValue) + " (sermayenin %" + r.positionPct.toFixed(1) + "'i)") +
      row("Risk tutarı", money(r.actualRisk) + " (hedef " + money(r.riskAmount) + ")") +
      row("Hisse başı risk", fmtPrice(r.perShareRisk) + " ₺");
    if (r.rr !== null) {
      html += row("Risk / ödül", "1 : " + r.rr.toFixed(2), r.rr >= 2 ? "up" : r.rr < 1 ? "down" : "");
      html += row("Hedefte kâr", money(r.potentialProfit), "up");
    }
    if (r.targetWrongSide) html += '<div class="rk-warn">Hedef, stopun ters tarafında; R:R hesaplanmadı.</div>';
    if (r.shares === 0) html += '<div class="rk-warn">Risk tutarı bir lota bile yetmiyor; riski artır veya stopu yakınlaştır.</div>';
    if (r.exceedsCapital) {
      html += '<div class="rk-warn">Bu lot sermayeyi aşıyor (en fazla ' + NF0.format(r.affordable) +
        " lot alınabilir). Kaldıraç gerekir veya stop mesafesini artır.</div>";
    }
    el.riskResult.innerHTML = html;
  }

  function setRiskStopPct(pct) {
    const entry = parseRiskNum(el.riskEntry.value);
    if (!entry) return;
    el.riskStop.value = (entry * (1 - pct / 100)).toFixed(2).replace(".", ",");
    renderRisk();
  }

  // ============================================================
  // Mum detayı: ekrandaki her mum satır satır
  // ============================================================
  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  // Gün içi zaman: İstanbul saatine kaydırılmış UTC saniyesi; günlük+: "YYYY-MM-DD"
  function detailTime(t) {
    if (typeof t === "string") return "";
    const d = new Date(t * 1000);
    return pad2(d.getUTCHours()) + "." + pad2(d.getUTCMinutes());
  }

  function detailDate(t) {
    if (typeof t === "string") {
      const p = t.split("-");
      return p[2] + "." + p[1] + "." + p[0];
    }
    const d = new Date(t * 1000);
    return pad2(d.getUTCDate()) + "." + pad2(d.getUTCMonth() + 1) + "." + d.getUTCFullYear();
  }

  // bars: [t, o, h, l, c, v]. Değişim: önceki mumun kapanışına göre (ilk mumda yok).
  function detailRows(bars, newestFirst) {
    const rows = bars.map((b, i) => ({
      date: detailDate(b[0]),
      time: detailTime(b[0]),
      open: b[1],
      close: b[4],
      high: b[2],
      low: b[3],
      volume: b[5] === undefined ? null : b[5],
      changePct: i > 0 && bars[i - 1][4] ? (b[4] / bars[i - 1][4] - 1) * 100 : null,
    }));
    rows.multiDay = rows.some((r) => r.date !== rows[0].date);
    if (newestFirst) {
      const md = rows.multiDay;
      rows.reverse();
      rows.multiDay = md;
    }
    return rows;
  }

  let detailNewestFirst = false;

  function detailOpen() {
    return el.detailOverlay && !el.detailOverlay.classList.contains("hidden");
  }

  function openDetail() {
    closeOtherScreens("detail");
    el.detailOverlay.classList.remove("hidden");
    syncNavActive();
    el.detailNewest.checked = detailNewestFirst;
    renderDetail();
  }

  function closeDetail(silent) {
    el.detailOverlay.classList.add("hidden");
    if (!silent) syncNavActive();
  }

  function renderDetail() {
    if (!detailOpen()) return;
    const ivLabel = (INTERVALS.find((i) => i.id === state.interval) || {}).label || state.interval;
    const bars = state.bars || [];
    el.detailTitle.textContent = "Mum detayı · " + (state.code || "") + " · " + ivLabel + " · " + bars.length + " mum";
    if (!bars.length) {
      el.detailBody.innerHTML = '<div class="sc-empty">Gösterilecek mum yok.</div>';
      return;
    }
    const rows = detailRows(bars, detailNewestFirst);
    const showDate = rows.multiDay || !rows[0].time;
    const showTime = !!rows[0].time;
    el.detailBody.innerHTML =
      '<table class="sc-table"><thead><tr>' +
      (showDate ? '<th class="sc-left">Tarih</th>' : "") +
      (showTime ? '<th class="sc-left">Saat</th>' : "") +
      "<th>Açılış</th><th>Kapanış</th><th>En yüksek</th><th>En düşük</th><th>Hacim</th><th>Değişim</th></tr></thead><tbody>" +
      rows.map((r) =>
        "<tr>" +
        (showDate ? '<td class="sc-left">' + r.date + "</td>" : "") +
        (showTime ? '<td class="sc-left">' + r.time + "</td>" : "") +
        "<td>" + fmtPrice(r.open) + "</td>" +
        '<td class="' + dirClass(r.close - r.open) + '">' + fmtPrice(r.close) + "</td>" +
        "<td>" + fmtPrice(r.high) + "</td>" +
        "<td>" + fmtPrice(r.low) + "</td>" +
        "<td>" + (r.volume === null ? "—" : NF0.format(r.volume)) + "</td>" +
        '<td class="' + (r.changePct === null ? "flat" : dirClass(r.changePct)) + '">' + fmtPct(r.changePct) + "</td>" +
        "</tr>"
      ).join("") +
      "</tbody></table>";
    el.detailFoot.innerHTML =
      "<span>" + bars.length + " mum · ekrandaki dönem</span>" +
      "<span>Değişim: önceki mumun kapanışına göre</span>";
  }

  // ============================================================
  // Veri Raporu (düz metin teknik + temel analiz + kopyala)
  // ============================================================
  const dataState = { sym: "", text: "", loading: false, at: 0, seq: 0, copyTimer: null };

  function dataOpen() {
    return el.dataOverlay && !el.dataOverlay.classList.contains("hidden");
  }

  function dPadL(s, n) {
    s = String(s);
    return s.length >= n ? s : " ".repeat(n - s.length) + s;
  }

  function dPadR(s, n) {
    s = String(s);
    return s.length >= n ? s : s + " ".repeat(n - s.length);
  }

  function dDateParts(t) {
    if (typeof t === "string" && /^\d{4}-\d{2}-\d{2}/.test(t)) {
      const p = t.slice(0, 10).split("-");
      return { y: +p[0], m: +p[1], d: +p[2], key: t.slice(0, 10) };
    }
    const dt = new Date((Number(t) + 3 * 3600) * 1000);
    const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
    const pad = (x) => (x < 10 ? "0" + x : "" + x);
    return { y, m, d, key: y + "-" + pad(m) + "-" + pad(d) };
  }

  function dDateTR(t) {
    const p = dDateParts(t);
    const pad = (x) => (x < 10 ? "0" + x : "" + x);
    return pad(p.d) + "." + pad(p.m) + "." + p.y;
  }

  function dNowTR() {
    try {
      const s = new Date().toLocaleString("tr-TR", {
        timeZone: "Europe/Istanbul",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
      });
      return s.replace(",", "");
    } catch (e) {
      const dt = new Date();
      const p = (x) => (x < 10 ? "0" + x : "" + x);
      return p(dt.getDate()) + "." + p(dt.getMonth() + 1) + "." + dt.getFullYear() + " " +
        p(dt.getHours()) + ":" + p(dt.getMinutes()) + ":" + p(dt.getSeconds());
    }
  }

  function dNum(v, dec) {
    return typeof v === "number" && isFinite(v) ? v.toFixed(dec === undefined ? 2 : dec) : "N/A";
  }

  function dPct(v, dec, signed) {
    if (typeof v !== "number" || !isFinite(v)) return "N/A";
    const s = (signed && v > 0 ? "+" : "") + v.toFixed(dec === undefined ? 2 : dec) + "%";
    return s;
  }

  function dInt(v) {
    if (typeof v !== "number" || !isFinite(v)) return "N/A";
    return Math.round(v).toLocaleString("en-US");
  }

  function cmfCalc(bars, period) {
    const n = bars.length;
    if (n < period) return null;
    let mfv = 0, vol = 0;
    for (let i = n - period; i < n; i++) {
      const h = bars[i][2], l = bars[i][3], c = bars[i][4], v = bars[i][5] || 0;
      const mfm = h === l ? 0 : ((c - l) - (h - c)) / (h - l);
      mfv += mfm * v;
      vol += v;
    }
    return vol > 0 ? mfv / vol : null;
  }

  function vwapWindow(bars, period) {
    const n = bars.length;
    if (n < period) return null;
    let pv = 0, vol = 0;
    for (let i = n - period; i < n; i++) {
      const tp = (bars[i][2] + bars[i][3] + bars[i][4]) / 3;
      const v = bars[i][5] || 0;
      pv += tp * v;
      vol += v;
    }
    return vol > 0 ? pv / vol : null;
  }

  function aggWeekly(bars) {
    const weeks = [];
    let curKey = "", cur = null;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const p = dDateParts(b[0]);
      const dt = new Date(Date.UTC(p.y, p.m - 1, p.d));
      const day = (dt.getUTCDay() + 6) % 7; // Mon=0..Sun=6
      dt.setUTCDate(dt.getUTCDate() - day + 3);
      const jan4 = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4));
      const wk = 1 + Math.round(((dt - jan4) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
      const key = dt.getUTCFullYear() + "-W" + (wk < 10 ? "0" + wk : wk);
      if (key !== curKey) {
        if (cur) weeks.push(cur);
        curKey = key;
        cur = { date: dDateTR(b[0]), close: b[4] };
      } else {
        cur.date = dDateTR(b[0]);
        cur.close = b[4];
      }
    }
    if (cur) weeks.push(cur);
    return weeks;
  }

  function aggMonthly(bars) {
    const months = [];
    let curKey = "", cur = null;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const p = dDateParts(b[0]);
      const pad = (x) => (x < 10 ? "0" + x : "" + x);
      const key = p.y + "-" + pad(p.m);
      if (key !== curKey) {
        if (cur) months.push(cur);
        curKey = key;
        cur = { key, label: pad(p.m) + "." + p.y, close: b[4] };
      } else {
        cur.close = b[4];
      }
    }
    if (cur) months.push(cur);
    return months;
  }

  function calcSR(bars, win) {
    const sub = bars.slice(-win);
    if (!sub.length) return { hi: null, lo: null, res: [], sup: [] };
    const close = sub[sub.length - 1][4];
    let hi = -Infinity, lo = Infinity;
    sub.forEach((b) => { if (b[2] > hi) hi = b[2]; if (b[3] < lo) lo = b[3]; });
    const rawH = [], rawL = [];
    const span = win >= 40 ? 2 : 1;
    for (let i = span; i < sub.length - span; i++) {
      let isH = true, isL = true;
      for (let j = i - span; j <= i + span; j++) {
        if (j === i) continue;
        if (sub[j][2] > sub[i][2]) isH = false;
        if (sub[j][3] < sub[i][3]) isL = false;
      }
      if (isH) rawH.push(sub[i][2]);
      if (isL) rawL.push(sub[i][3]);
    }
    const cluster = (vals) => {
      vals.sort((a, b) => a - b);
      const groups = [];
      vals.forEach((v) => {
        const g = groups.length ? groups[groups.length - 1] : null;
        if (g && Math.abs(v - g.avg) / g.avg <= 0.015) {
          g.sum += v; g.cnt++; g.avg = g.sum / g.cnt;
        } else {
          groups.push({ sum: v, cnt: 1, avg: v });
        }
      });
      return groups.map((g) => ({ price: g.avg, touches: g.cnt }));
    };
    const res = cluster(rawH).filter((g) => g.price > close * 1.001).sort((a, b) => a.price - b.price).slice(0, 3);
    const sup = cluster(rawL).filter((g) => g.price < close * 0.999).sort((a, b) => b.price - a.price).slice(0, 3);
    return { hi, lo, res, sup };
  }

  function calcVolProfile(bars, win, binCount) {
    const sub = bars.slice(-win);
    if (!sub.length) return null;
    const close = sub[sub.length - 1][4];
    let minL = Infinity, maxH = -Infinity, totV = 0;
    sub.forEach((b) => { if (b[3] < minL) minL = b[3]; if (b[2] > maxH) maxH = b[2]; totV += (b[5] || 0); });
    if (!(maxH > minL) || !(totV > 0)) return null;
    const step = (maxH - minL) / binCount;
    const bins = Array.from({ length: binCount }, (_, i) => ({
      lo: minL + i * step,
      hi: minL + (i + 1) * step,
      vol: 0,
    }));
    sub.forEach((b) => {
      const tp = (b[2] + b[3] + b[4]) / 3;
      const idx = Math.max(0, Math.min(binCount - 1, Math.floor((tp - minL) / step)));
      bins[idx].vol += (b[5] || 0);
    });
    let pocIdx = 0;
    bins.forEach((b, i) => { if (b.vol > bins[pocIdx].vol) pocIdx = i; });
    let vaLo = pocIdx, vaHi = pocIdx, vaVol = bins[pocIdx].vol;
    while (vaVol < totV * 0.70 && (vaLo > 0 || vaHi < binCount - 1)) {
      const vL = vaLo > 0 ? bins[vaLo - 1].vol : -1;
      const vR = vaHi < binCount - 1 ? bins[vaHi + 1].vol : -1;
      if (vL >= vR && vaLo > 0) { vaLo--; vaVol += bins[vaLo].vol; }
      else if (vaHi < binCount - 1) { vaHi++; vaVol += bins[vaHi].vol; }
      else break;
    }
    const vaLowP = bins[vaLo].lo, vaHighP = bins[vaHi].hi;
    const pos = close > vaHighP ? "değer alanının ÜSTÜNDE" : close < vaLowP ? "değer alanının ALTINDA" : "değer alanının İÇİNDE";
    const top5 = bins.map((b) => ({ ...b, pct: (b.vol / totV) * 100 }))
      .sort((a, b) => b.vol - a.vol).slice(0, 5).sort((a, b) => b.hi - a.hi);
    return { poc: { ...bins[pocIdx], pct: (bins[pocIdx].vol / totV) * 100 }, vaLowP, vaHighP, pos, top5 };
  }

  function calcRelPerf(stockBars, benchBars) {
    if (!stockBars || !stockBars.length || !benchBars || !benchBars.length) return null;
    const bMap = {};
    benchBars.forEach((b) => { bMap[dDateParts(b[0]).key] = b[4]; });
    const aligned = [];
    stockBars.forEach((b) => {
      const k = dDateParts(b[0]).key;
      if (bMap[k] > 0 && b[4] > 0) aligned.push([b[4], bMap[k]]);
    });
    const n = aligned.length;
    if (n < 6) return null;
    const periods = [5, 20, 60, 120];
    const rows = periods.map((p) => {
      if (n <= p) return { p, sRet: null, bRet: null, diff: null };
      const sRet = (aligned[n - 1][0] / aligned[n - 1 - p][0] - 1) * 100;
      const bRet = (aligned[n - 1][1] / aligned[n - 1 - p][1] - 1) * 100;
      return { p, sRet, bRet, diff: sRet - bRet };
    });
    const rsArr = aligned.map((x) => x[0] / x[1]);
    const rs20 = n > 20 ? (rsArr[n - 1] / rsArr[n - 21] - 1) * 100 : null;
    const rsEma = ema(rsArr, 21);
    const lastRs = rsArr[n - 1], lastEma = rsEma[n - 1];
    const trend = lastEma !== null ? (lastRs >= lastEma ? "YUKARI (RS > RS EMA21)" : "AŞAĞI (RS < RS EMA21)") : "N/A";
    return { rows, rs20, trend };
  }

  function buildDataReportText(opts) {
    const { symbol, code, bars, summary, xuBars, xbankBars, usdQuote } = opts;
    const nowStr = dNowTR();
    const n = bars.length;
    const last = bars[n - 1];
    const prev = n > 1 ? bars[n - 2] : null;
    const dtStr = dDateTR(last[0]);
    const close = last[4];
    const chgPct = prev && prev[4] ? (close / prev[4] - 1) * 100 : null;
    const closes = bars.map((b) => b[4]);

    const e9 = ema(closes, 9)[n - 1];
    const e21 = ema(closes, 21)[n - 1];
    const e50 = ema(closes, 50)[n - 1];
    const e100 = ema(closes, 100)[n - 1];
    const e200 = ema(closes, 200)[n - 1];
    const s20 = sma(closes, 20)[n - 1];
    const s50 = sma(closes, 50)[n - 1];
    const s200 = sma(closes, 200)[n - 1];
    const dist = (ref) => (typeof ref === "number" && ref > 0 ? (close / ref - 1) * 100 : null);

    const rsi14 = rsi(closes, 14)[n - 1];
    const mc = macd(closes, 12, 26, 9);
    const st = stochastic(bars, 14, 3);
    const adxR = adxCalc(bars, 14);
    const atr14 = atr(bars, 14)[n - 1];
    const atrPct = atr14 !== null && close > 0 ? (atr14 / close) * 100 : null;
    const bbMid = s20;
    const bbSd = stdev(closes, 20, sma(closes, 20))[n - 1];
    const bbUp = bbMid !== null && bbSd !== null ? bbMid + 2 * bbSd : null;
    const bbLo = bbMid !== null && bbSd !== null ? bbMid - 2 * bbSd : null;
    const bbW = bbMid && bbUp !== null && bbLo !== null ? ((bbUp - bbLo) / bbMid) * 100 : null;

    const todayVol = typeof last[5] === "number" ? last[5] : null;
    let vol20Sum = 0, vol20Cnt = 0;
    for (let i = Math.max(0, n - 20); i < n; i++) {
      if (typeof bars[i][5] === "number") { vol20Sum += bars[i][5]; vol20Cnt++; }
    }
    const vol20Avg = vol20Cnt ? vol20Sum / vol20Cnt : null;
    const volRatio = todayVol !== null && vol20Avg > 0 ? todayVol / vol20Avg : null;
    const vwap20 = vwapWindow(bars, 20);
    const obvVal = obvCalc(bars)[n - 1];
    const cmf20 = cmfCalc(bars, 20);
    const mfi14 = mfiCalc(bars, 14)[n - 1];

    // Temel veriler
    const sm = summary || {};
    const inf = state.symbolMap[symbol] || {};
    const curUnit = sm.currency === "TRY" || !sm.currency ? "TL" : sm.currency;
    const pct100 = (v) => (typeof v === "number" && isFinite(v) ? dPct(v * 100, 2, false) : "N/A");
    const fundRows = [
      ["Şirket", sm.name || inf.name || "N/A", false],
      ["Sektör", sm.sector ? (SECTOR_TR[sm.sector] || sm.sector) : (inf.sector ? (SECTOR_TR[inf.sector] || inf.sector) : "N/A"), false],
      ["Endüstri", sm.industry || "N/A", false],
      ["Piyasa Değ.", typeof sm.marketCap === "number" ? dInt(sm.marketCap) + " " + curUnit : "N/A " + curUnit, typeof sm.marketCap !== "number"],
      ["F/K (TTM)", dNum(sm.trailingPE, 2), typeof sm.trailingPE !== "number", "F/K"],
      ["İleri F/K", dNum(sm.forwardPE, 2), typeof sm.forwardPE !== "number", "İleri F/K"],
      ["PD/DD", dNum(sm.priceToBook, 2), typeof sm.priceToBook !== "number", "PD/DD"],
      ["FD/FAVÖK", dNum(sm.enterpriseToEbitda, 2), typeof sm.enterpriseToEbitda !== "number", "FD/FAVÖK"],
      ["Kâr Marjı", pct100(sm.profitMargins), typeof sm.profitMargins !== "number", "Kâr Marjı"],
      ["Faaliyet Marjı", pct100(sm.operatingMargins), typeof sm.operatingMargins !== "number", "Faaliyet Marjı"],
      ["ROE", pct100(sm.returnOnEquity), typeof sm.returnOnEquity !== "number", "ROE"],
      ["ROA", pct100(sm.returnOnAssets), typeof sm.returnOnAssets !== "number", "ROA"],
      ["Gelir Büyüme", pct100(sm.revenueGrowth), typeof sm.revenueGrowth !== "number", "Gelir Büyüme"],
      ["Kâr Büyüme", pct100(sm.earningsGrowth), typeof sm.earningsGrowth !== "number", "Kâr Büyüme"],
      ["EPS (TTM)", dNum(sm.trailingEps, 2), typeof sm.trailingEps !== "number", "EPS (TTM)"],
      ["İleri EPS", dNum(sm.forwardEps, 2), typeof sm.forwardEps !== "number", "İleri EPS"],
      ["Borç/Özkaynak", dNum(sm.debtToEquity, 2), typeof sm.debtToEquity !== "number", "Borç/Özkaynak"],
      ["Cari Oran", dNum(sm.currentRatio, 2), typeof sm.currentRatio !== "number", "Cari Oran"],
      ["Temettü Ver.", pct100(sm.dividendYield), typeof sm.dividendYield !== "number", "Temettü Verimi"],
      ["Dağıtım Oranı", pct100(sm.payoutRatio), typeof sm.payoutRatio !== "number", "Dağıtım Oranı"],
    ];
    const missingNames = fundRows.filter((r) => r[2] && r[3]).map((r) => r[3]);

    // 52 haftalık
    const sub52 = bars.slice(-252);
    let hi52 = -Infinity, lo52 = Infinity;
    sub52.forEach((b) => { if (b[2] > hi52) hi52 = b[2]; if (b[3] < lo52) lo52 = b[3]; });
    const pos52 = hi52 > lo52 ? ((close - lo52) / (hi52 - lo52)) * 100 : null;

    // Haftalık & Aylık
    const weeks = aggWeekly(bars);
    const wCloses = weeks.map((x) => x.close);
    const wEma21 = ema(wCloses, 21)[wCloses.length - 1];
    const wEma50 = ema(wCloses, 50)[wCloses.length - 1];
    const months = aggMonthly(bars);
    const mCloses = months.map((x) => x.close);
    const mEma10 = ema(mCloses, 10)[mCloses.length - 1];

    const tDay = e21 !== null ? close > e21 : null;
    const tWk = wEma21 !== null ? close > wEma21 : null;
    const tMo = mEma10 !== null ? close > mEma10 : null;
    const upCnt = [tDay, tWk, tMo].filter((x) => x === true).length;

    const sr60 = calcSR(bars, 60);
    const sr20 = calcSR(bars, 20);
    const vp = calcVolProfile(bars, 60, 20);
    const relXu = calcRelPerf(bars, xuBars);
    const relXb = calcRelPerf(bars, xbankBars);

    const L = [];
    L.push("# " + code + " Analiz");
    L.push("");
    L.push("_Veri çekim zamanı: " + nowStr + " (İstanbul)_");
    L.push("");
    L.push("==================================================");
    L.push("  " + symbol + " - TEKNİK + TEMEL VERİ");
    L.push("  Tarih: " + dtStr);
    L.push("==================================================");
    L.push("");
    L.push("FİYAT (" + dtStr + ")");
    L.push("  Kapanış      : " + dNum(close, 2));
    L.push("  Açılış       : " + dNum(last[1], 2));
    L.push("  Yüksek       : " + dNum(last[2], 2));
    L.push("  Düşük        : " + dNum(last[3], 2));
    L.push("  Değişim      : " + dPct(chgPct, 2, true));
    L.push("");
    L.push("EMA / SMA DEĞERLERİ (" + dtStr + ")");
    L.push("  EMA 9        : " + dNum(e9, 2));
    L.push("  EMA 21       : " + dNum(e21, 2));
    L.push("  EMA 50       : " + dNum(e50, 2));
    L.push("  EMA 100      : " + dNum(e100, 2));
    L.push("  EMA 200      : " + dNum(e200, 2));
    L.push("  SMA 20       : " + dNum(s20, 2));
    L.push("  SMA 50       : " + dNum(s50, 2));
    L.push("  SMA 200      : " + dNum(s200, 2));
    L.push("");
    L.push("FİYATIN EMA'LARA UZAKLIĞI (" + dtStr + ")");
    L.push("  EMA 21       : " + dPct(dist(e21), 2, true));
    L.push("  EMA 50       : " + dPct(dist(e50), 2, true));
    L.push("  EMA 100      : " + dPct(dist(e100), 2, true));
    L.push("  EMA 200      : " + dPct(dist(e200), 2, true));
    L.push("");
    L.push("MOMENTUM (" + dtStr + ")");
    L.push("  RSI (14)     : " + dNum(rsi14, 2));
    L.push("  MACD         : " + dNum(mc.line[n - 1], 3));
    L.push("  MACD Sinyal  : " + dNum(mc.signal[n - 1], 3));
    L.push("  MACD Hist    : " + dNum(mc.hist[n - 1], 3));
    L.push("  Stoch %K     : " + dNum(st.k[n - 1], 2));
    L.push("  Stoch %D     : " + dNum(st.d[n - 1], 2));
    L.push("");
    L.push("TREND GÜCÜ (" + dtStr + ")");
    L.push("  ADX (14)     : " + dNum(adxR.adx[n - 1], 2));
    L.push("  +DI          : " + dNum(adxR.plusDI[n - 1], 2));
    L.push("  -DI          : " + dNum(adxR.minusDI[n - 1], 2));
    L.push("");
    L.push("VOLATİLİTE (" + dtStr + ")");
    L.push("  ATR (14)     : " + dNum(atr14, 2));
    L.push("  ATR %        : " + dPct(atrPct, 2, false));
    L.push("  BB Üst       : " + dNum(bbUp, 2));
    L.push("  BB Orta      : " + dNum(bbMid, 2));
    L.push("  BB Alt       : " + dNum(bbLo, 2));
    L.push("  BB Genişlik  : " + dPct(bbW, 2, false));
    L.push("");
    L.push("HACİM (" + dtStr + ")");
    L.push("  Bugünkü      : " + dInt(todayVol));
    L.push("  20g Ortalama : " + dInt(vol20Avg));
    L.push("  Oran         : " + (volRatio !== null ? volRatio.toFixed(2) + "x" : "N/A"));
    L.push("  VWAP (20g)   : " + dNum(vwap20, 2));
    L.push("  OBV (bugün)  : " + dInt(obvVal));
    L.push("");
    L.push("HACİM BAZLI GÖSTERGELER (" + dtStr + ")");
    L.push("  CMF (20)     : " + dNum(cmf20, 2));
    L.push("  MFI (14)     : " + dNum(mfi14, 2));
    L.push("  Kurumsal Sahip.: " + (typeof sm.heldPercentInstitutions === "number" ? pct100(sm.heldPercentInstitutions) : "N/A (Yahoo, varsa)"));
    L.push("  İçeriden Sahip.: " + (typeof sm.heldPercentInsiders === "number" ? pct100(sm.heldPercentInsiders) : "N/A (Yahoo, varsa)"));
    L.push("  Not          : Kurum alım-satım (AKD) verisi Yahoo'da yok.");
    L.push("");
    L.push("TEMEL VERİLER (" + dtStr + ")");
    fundRows.forEach((r) => {
      L.push("  " + dPadR(r[0], 13) + ": " + r[1]);
    });
    L.push("");
    L.push("SON 10 GÜN (OHLC + Hacim)");
    L.push("  " + dPadR("Tarih", 12) + dPadL("Açılış", 9) + dPadL("Yüksek", 9) + dPadL("Düşük", 9) + dPadL("Kapanış", 9) + dPadL("Hacim", 14));
    bars.slice(-10).forEach((b) => {
      L.push("  " + dPadR(dDateTR(b[0]), 12) + dPadL(dNum(b[1], 2), 9) + dPadL(dNum(b[2], 2), 9) + dPadL(dNum(b[3], 2), 9) + dPadL(dNum(b[4], 2), 9) + dPadL(dInt(b[5]), 14));
    });
    L.push("");
    L.push("52 HAFTALIK (" + dtStr + ")");
    L.push("  52h Yüksek   : " + dNum(hi52, 2));
    L.push("  52h Düşük    : " + dNum(lo52, 2));
    L.push("  52h Konum    : " + dPct(pos52, 2, false));
    L.push("");
    L.push("HAFTALIK KAPANIŞ (son 5, Cuma) (" + dtStr + ")");
    const wStart = Math.max(0, weeks.length - 5);
    for (let i = wStart; i < weeks.length; i++) {
      const w = weeks[i];
      const pw = i > 0 ? weeks[i - 1].close : null;
      const wp = pw ? (w.close / pw - 1) * 100 : null;
      L.push("  " + dPadR(w.date, 13) + dPadL(dNum(w.close, 2), 9) + dPadL(dPct(wp, 2, true), 10));
    }
    L.push("  EMA 21 (H)   : " + dNum(wEma21, 2) + (wEma21 ? "  (fiyat " + dPct(dist(wEma21), 2, true) + ")" : ""));
    L.push("  EMA 50 (H)   : " + dNum(wEma50, 2) + (wEma50 ? "  (fiyat " + dPct(dist(wEma50), 2, true) + ")" : ""));
    L.push("");
    L.push("AYLIK KAPANIŞ (son 6) (" + dtStr + ")");
    const mStart = Math.max(0, months.length - 6);
    for (let i = mStart; i < months.length; i++) {
      const m = months[i];
      const pm = i > 0 ? months[i - 1].close : null;
      const mp = pm ? (m.close / pm - 1) * 100 : null;
      const suf = i === months.length - 1 ? "  (devam ediyor)" : "";
      L.push("  " + dPadR(m.label, 13) + dPadL(dNum(m.close, 2), 9) + dPadL(dPct(mp, 2, true), 10) + suf);
    }
    L.push("  EMA 10 (A)   : " + dNum(mEma10, 2) + (mEma10 ? "  (fiyat " + dPct(dist(mEma10), 2, true) + ")" : ""));
    L.push("");
    L.push("TREND UYUMU (" + dtStr + ")");
    L.push("  Günlük  (fiyat > EMA21)  : " + (tDay === null ? "N/A" : tDay ? "YUKARI" : "AŞAĞI"));
    L.push("  Haftalık(fiyat > EMA21 H): " + (tWk === null ? "N/A" : tWk ? "YUKARI" : "AŞAĞI"));
    L.push("  Aylık   (fiyat > EMA10 A): " + (tMo === null ? "N/A" : tMo ? "YUKARI" : "AŞAĞI"));
    L.push("  Uyum         : " + upCnt + "/3 zaman diliminde YUKARI");
    L.push("");
    const pushSR = (title, sr, win) => {
      L.push(title + " (" + dtStr + ")");
      L.push("  " + win + "g Yüksek  : " + dNum(sr.hi, 2));
      L.push("  " + win + "g Düşük   : " + dNum(sr.lo, 2));
      if (sr.res.length) {
        sr.res.forEach((r, i) => {
          const pct = (r.price / close - 1) * 100;
          L.push("  Direnç " + (i + 1) + "    : " + dNum(r.price, 2) + "  (" + r.touches + " temas, " + dPct(pct, 2, true) + ")");
        });
      } else {
        L.push("  Direnç       : pivot direnç yok; " + win + "g tepe " + dNum(sr.hi, 2) + " (" + dPct(sr.hi ? (sr.hi / close - 1) * 100 : null, 2, true) + ")");
      }
      if (sr.sup.length) {
        sr.sup.forEach((s, i) => {
          const pct = (s.price / close - 1) * 100;
          L.push("  Destek " + (i + 1) + "    : " + dNum(s.price, 2) + "  (" + s.touches + " temas, " + dPct(pct, 2, true) + ")");
        });
      } else {
        L.push("  Destek       : pivot destek yok; " + win + "g dip " + dNum(sr.lo, 2) + " (" + dPct(sr.lo ? (sr.lo / close - 1) * 100 : null, 2, true) + ")");
      }
      L.push("");
    };
    pushSR("DESTEK / DİRENÇ - SON 60 GÜN", sr60, 60);
    pushSR("DESTEK / DİRENÇ - SON 20 GÜN", sr20, 20);
    if (vp) {
      L.push("HACİM PROFİLİ - SON 60 GÜN (" + dtStr + ")");
      L.push("  POC (en yoğun): " + dNum(vp.poc.lo, 2) + " - " + dNum(vp.poc.hi, 2) + "  (%" + vp.poc.pct.toFixed(1) + " hacim)");
      L.push("  Değer alanı %70: " + dNum(vp.vaLowP, 2) + " - " + dNum(vp.vaHighP, 2));
      L.push("  Fiyat konumu : " + vp.pos);
      L.push("  En yoğun 5 bant (fiyata göre yüksekten düşüğe):");
      vp.top5.forEach((b) => {
        const barLen = Math.max(1, Math.round(b.pct));
        L.push("         " + dPadL(dNum(b.lo, 2), 6) + " - " + dPadL(dNum(b.hi, 2), 6) + "      %" + dPadL(b.pct.toFixed(1), 5) + " " + "█".repeat(barLen));
      });
      L.push("");
    }
    const xuLast = xuBars && xuBars.length ? xuBars[xuBars.length - 1] : null;
    const xuPrev = xuBars && xuBars.length > 1 ? xuBars[xuBars.length - 2] : null;
    const xuChg = xuLast && xuPrev && xuPrev[4] ? (xuLast[4] / xuPrev[4] - 1) * 100 : null;
    L.push("KARŞILAŞTIRMA (" + dtStr + ")");
    L.push("  XU100        : " + (xuLast ? dNum(xuLast[4], 2) + " (" + dPct(xuChg, 2, true) + ")" : "N/A"));
    L.push("  USD/TRY      : " + (usdQuote && typeof usdQuote.price === "number" ? dNum(usdQuote.price, 4) : "N/A"));
    L.push("");
    const pushRel = (label, rel) => {
      if (!rel) return;
      L.push("GÖRECELİ PERFORMANS - " + label + " KARŞISINDA (" + dtStr + ")");
      L.push("  " + dPadR("Periyot", 10) + dPadL("Hisse", 9) + dPadL(label, 9) + dPadL("Fark(puan)", 12));
      rel.rows.forEach((r) => {
        L.push("  " + dPadR(r.p + "g", 10) + dPadL(dPct(r.sRet, 2, true), 9) + dPadL(dPct(r.bRet, 2, true), 9) + dPadL(r.diff !== null ? (r.diff > 0 ? "+" : "") + r.diff.toFixed(2) : "N/A", 12));
      });
      L.push("  RS 20g değ.  : " + dPct(rel.rs20, 2, true));
      L.push("  RS trendi    : " + rel.trend);
      L.push("");
    };
    pushRel("XU100", relXu);
    pushRel("XBANK", relXb);
    L.push("VERİ NOTU");
    L.push("  Kaynak       : Yahoo Finance (gecikmeli olabilir)");
    L.push("  Son mum      : " + dtStr);
    L.push("  Gün sayısı   : " + n);
    L.push("  Eksik alanlar: " + (missingNames.length ? missingNames.join(", ") : "Yok"));
    L.push("  Yöntem       : RSI, ATR, ADX = Wilder (14); MFI 14; CMF 20");
    L.push("");
    L.push("==================================================");
    L.push("  VERİ ÇEKİM ZAMANI: " + nowStr + " (İstanbul)");
    L.push("==================================================");
    L.push("");
    L.push("Yalnız yukarıdaki verilere dayan. Veride olmayan bir şeyi tahmin etme.");
    L.push("1) Trend, momentum, hacim ve temel verileri ayrı ayrı özetle.");
    L.push("2) Birbiriyle çelişen göstergeleri belirt.");
    L.push("3) Yukarı ve aşağı senaryo için izlenecek seviyeleri yaz.");
    L.push("4) Eksik veriyi söyle.");
    return L.join("\n");
  }

  async function fetchJsonSafe(url) {
    const r = await apiFetch(url);
    if (!r.ok) return null;
    return await r.json();
  }

  async function loadDataReport(force) {
    const sym = state.symbol;
    const code = state.code || sym.replace(/\.IS$/i, "");
    if (!sym) return;
    if (!force && dataState.sym === sym && dataState.text && Date.now() - dataState.at < 120000) {
      el.dataTitle.textContent = "Veri Raporu · " + code;
      el.dataPre.textContent = dataState.text;
      return;
    }
    const seq = ++dataState.seq;
    dataState.loading = true;
    el.dataTitle.textContent = "Veri Raporu · " + code;
    el.dataPre.textContent = code + " verileri Yahoo Finance'ten çekiliyor…";
    el.dataFoot.innerHTML = "<span>Yükleniyor…</span>";

    const inf = state.symbolMap[sym] || {};
    const wantXbank = inf.sector === "Finance" && /\.IS$/i.test(sym);
    const jobs = [
      fetchJsonSafe(barsUrl(sym, "1d", "5y") + "&nov7=1"),
      useWorkerApi() ? fetchJsonSafe(API + "/api/summary?symbol=" + encodeURIComponent(sym)) : Promise.resolve(null),
      fetchJsonSafe(barsUrl("XU100.IS", "1d", "1y") + "&nov7=1"),
      fetchJsonSafe(API + "/api/quotes?symbols=" + encodeURIComponent("USDTRY=X")),
      wantXbank ? fetchJsonSafe(barsUrl("XBANK.IS", "1d", "1y") + "&nov7=1") : Promise.resolve(null),
    ];
    const res = await Promise.allSettled(jobs);
    if (seq !== dataState.seq) return;
    dataState.loading = false;

    const val = (i) => (res[i].status === "fulfilled" ? res[i].value : null);
    const mainD = val(0);
    const bars = mainD ? ((mainD.warmup || []).concat(mainD.bars || [])) : [];
    if (!bars.length) {
      el.dataPre.textContent = "Hata: " + sym + " için günlük mum verisi alınamadı.";
      el.dataFoot.innerHTML = "<span>Veri alınamadı</span>";
      return;
    }
    const sumD = val(1);
    const xuD = val(2);
    const usdD = val(3);
    const xbD = val(4);
    const xuBars = xuD ? ((xuD.warmup || []).concat(xuD.bars || [])) : [];
    const xbankBars = xbD ? ((xbD.warmup || []).concat(xbD.bars || [])) : [];
    const usdQuote = usdD && usdD.quotes && usdD.quotes[0] ? usdD.quotes[0] : null;

    const text = buildDataReportText({
      symbol: sym, code, bars,
      summary: sumD && sumD.summary ? sumD.summary : null,
      xuBars, xbankBars, usdQuote,
    });
    dataState.sym = sym;
    dataState.text = text;
    dataState.at = Date.now();
    el.dataPre.textContent = text;
    el.dataFoot.innerHTML =
      "<span>" + code + " · " + bars.length + " günlük mum</span>" +
      "<span>Güncellendi " + new Date(dataState.at).toLocaleTimeString("tr-TR") + "</span>" +
      '<span class="sc-foot-note">Kaynak: Yahoo Finance (gecikmeli). Kopyala düğmesiyle tüm metni tek tıkla kopyalayabilirsiniz.</span>';
  }

  function openData() {
    closeOtherScreens("data");
    el.dataOverlay.classList.remove("hidden");
    syncNavActive();
    loadDataReport(false);
  }

  function closeData(silent) {
    el.dataOverlay.classList.add("hidden");
    if (!silent) syncNavActive();
  }

  async function copyDataReport() {
    const txt = dataState.text || (el.dataPre ? el.dataPre.textContent : "");
    if (!txt) return;
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
        ok = true;
      }
    } catch (e) { /* fallback */ }
    if (!ok) {
      try {
        const ta = document.createElement("textarea");
        ta.value = txt;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch (e2) { ok = false; }
    }
    if (ok) {
      toast("Veri panoya kopyalandı");
      if (el.btnDataCopy && el.dataCopyLabel) {
        el.btnDataCopy.classList.add("copied");
        el.dataCopyLabel.textContent = "Kopyalandı ✓";
        clearTimeout(dataState.copyTimer);
        dataState.copyTimer = setTimeout(() => {
          el.btnDataCopy.classList.remove("copied");
          el.dataCopyLabel.textContent = "Kopyala";
        }, 2000);
      }
    } else {
      toast("Kopyalama başarısız — metni seçip Ctrl+C ile kopyalayabilirsiniz", true);
    }
  }

  // ============================================================
  // Haberler (BIST 100 / Seçili Hisse / Favorilerim — Google News RSS)
  // ============================================================
  const newsState = { tab: "stock", q: "", items: [], updated: 0, source: "", loading: false, error: "", seq: 0, cache: {} };

  function newsOpen() {
    return el.newsOverlay && !el.newsOverlay.classList.contains("hidden");
  }

  function syncNewsTabs() {
    if (el.newsTabStock) {
      el.newsTabStock.textContent = state.code ? state.code : "Seçili Hisse";
    }
    if (el.newsTabs) {
      el.newsTabs.querySelectorAll("[data-nw-tab]").forEach((b) => {
        b.classList.toggle("active", !newsState.q && b.dataset.nwTab === newsState.tab);
      });
    }
    if (el.btnNewsSearchClear) {
      el.btnNewsSearchClear.classList.toggle("hidden", !newsState.q && !(el.newsSearch && el.newsSearch.value.trim()));
    }
  }

  function fmtNewsTime(ts) {
    if (!ts) return "";
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
    if (diff < 3600) return Math.max(1, Math.floor(diff / 60)) + " dk önce";
    if (diff < 86400) return Math.floor(diff / 3600) + " saat önce";
    if (diff < 7 * 86400) return Math.floor(diff / 86400) + " gün önce";
    const d = new Date(ts * 1000);
    return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function renderNews() {
    if (!el.newsBody) return;
    syncNewsTabs();
    if (newsState.loading && !newsState.items.length) {
      el.newsBody.innerHTML = '<div class="sc-empty">Haberler yükleniyor…</div>';
      el.newsFoot.innerHTML = "<span>Yükleniyor…</span>";
      return;
    }
    if (newsState.error && !newsState.items.length) {
      el.newsBody.innerHTML = '<div class="sc-empty">Haberler alınamadı: ' + esc(newsState.error) + "</div>";
      el.newsFoot.innerHTML = "<span>Hata</span>";
      return;
    }
    if (!newsState.items.length) {
      el.newsBody.innerHTML = '<div class="sc-empty">Bu seçim için güncel haber bulunamadı.</div>';
      el.newsFoot.innerHTML = "<span>0 haber</span>";
      return;
    }
    el.newsBody.innerHTML = '<div class="nw-list">' + newsState.items.map((it) => {
      const tStr = fmtNewsTime(it.ts) || it.pubText || "";
      const exact = it.ts ? new Date(it.ts * 1000).toLocaleString("tr-TR") : (it.pubText || "");
      const safeHref = /^https?:\/\//i.test(String(it.link || "").trim()) ? esc(String(it.link).trim()) : "#";
      return (
        '<a class="nw-item" href="' + safeHref + '" target="_blank" rel="noopener noreferrer">' +
        '<div class="nw-title">' + esc(it.title) + "</div>" +
        '<div class="nw-meta">' +
        '<span class="nw-src">' + esc(it.source || "Haber") + "</span>" +
        (tStr ? '<span class="nw-time" title="' + esc(exact) + '">' + esc(tStr) + "</span>" : "") +
        "</div></a>"
      );
    }).join("") + "</div>";

    const tabLabel = newsState.q
      ? 'Arama: "' + newsState.q + '"'
      : (newsState.tab === "stock" ? (state.code || "Seçili Hisse") : newsState.tab === "fav" ? "Favorilerim" : "BIST 100 / Piyasa");
    el.newsFoot.innerHTML =
      "<span>" + esc(tabLabel) + " · " + newsState.items.length + " haber</span>" +
      (newsState.updated ? "<span>Güncellendi " + new Date(newsState.updated * 1000).toLocaleTimeString("tr-TR") + "</span>" : "") +
      '<span class="sc-foot-note">Kaynak: ' + esc(newsState.source || "Google News") + ". Haberlere tıklayınca yeni sekmede açılır.</span>";
  }

  async function loadNews(force) {
    const mode = newsState.tab;
    const q = newsState.q;
    const code = state.code || (state.symbol || "").replace(/\.IS$/i, "");
    const name = state.name || "";
    const favCodes = (state.favorites || [])
      .filter((s) => /\.IS$/i.test(s) && !/^XU\d+/i.test(s))
      .map((s) => s.replace(/\.IS$/i, "").toUpperCase())
      .slice(0, 12);

    if (!q && mode === "fav" && !favCodes.length) {
      newsState.loading = false;
      newsState.error = "";
      newsState.items = [];
      newsState.updated = 0;
      el.newsBody.innerHTML = '<div class="sc-empty">Favori listenizde BIST hissesi yok. Sol/sağ listeden ★ ile hisse ekleyebilir veya "BIST 100 / Piyasa" sekmesine bakabilirsiniz.</div>';
      el.newsFoot.innerHTML = "<span>Favorilerim · 0 haber</span>";
      syncNewsTabs();
      return;
    }

    const params = new URLSearchParams();
    params.set("mode", mode);
    if (q) params.set("q", q);
    else if (mode === "stock") { params.set("code", code); params.set("name", name); }
    else if (mode === "fav") { params.set("codes", favCodes.join(",")); }

    const ckey = params.toString();
    const cached = newsState.cache[ckey];
    if (!force && cached && Date.now() - cached.at < 3 * 60 * 1000) {
      newsState.items = cached.items;
      newsState.updated = cached.updated;
      newsState.source = cached.source || "";
      newsState.error = "";
      newsState.loading = false;
      renderNews();
      return;
    }

    const seq = ++newsState.seq;
    newsState.loading = true;
    newsState.error = "";
    if (!cached) newsState.items = [];
    renderNews();

    try {
      const ctl = typeof AbortController === "function" ? new AbortController() : null;
      const tmr = ctl ? setTimeout(() => ctl.abort(), 12000) : null;
      let r;
      try {
        r = await apiFetch(API + "/api/news?" + ckey, ctl ? { signal: ctl.signal } : undefined);
      } finally {
        if (tmr) clearTimeout(tmr);
      }
      const d = await r.json().catch(() => ({}));
      if (seq !== newsState.seq) return;
      if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
      newsState.items = Array.isArray(d.items) ? d.items : [];
      newsState.updated = d.updated || Math.floor(Date.now() / 1000);
      newsState.source = d.source || "";
      if (newsState.items.length) {
        newsState.cache[ckey] = { at: Date.now(), items: newsState.items, updated: newsState.updated, source: newsState.source };
      }
    } catch (e) {
      if (seq !== newsState.seq) return;
      newsState.error = String(e && e.message ? e.message : e).slice(0, 120);
    } finally {
      if (seq === newsState.seq) {
        newsState.loading = false;
        if (newsOpen()) renderNews();
      }
    }
  }

  function openNews() {
    closeOtherScreens("news");
    el.newsOverlay.classList.remove("hidden");
    syncNavActive();
    syncNewsTabs();
    loadNews(false);
  }

  function closeNews(silent) {
    el.newsOverlay.classList.add("hidden");
    if (!silent) syncNavActive();
  }

  // ============================================================
  // Scanner sayfası
  // ============================================================
  const SCAN_GROUPS = [
    ["yeni", "Yeni başlayan yükseliş"],
    ["hacim", "Hacimli başlangıç"],
    ["sikisma", "Sıkışma"],
    ["dip", "Dip dönüşü"],
  ];
  const SCAN_STALE_MS = 2 * 60 * 1000;
  const scanner = { data: null, rows: [], at: 0, loading: false, progress: "", tab: "hepsi", hideRisen: true, error: "" };

  function scanAgeText(age) {
    return age === 0 ? "bugün" : age + " mum önce";
  }

  // ============================================================
  // Hisseler: BIST 100 / BIST 30 tablosu (günlük mum + canlı fiyat)
  // ============================================================
  // Mumlar Scanner ile ortak (scanner.data); fiyat ve gün değişimi 30 sn'de bir /api/quotes'tan gelir.
  // Dönem değişimleri: canlı fiyat / N seans önceki kapanış (son mum = güncel seans).
  const STOCK_PERIODS = [["w", 5], ["m", 21], ["m3", 63], ["m6", 126], ["y", 252]];
  const STOCK_COLS = [
    ["code", "Sembol", "Alfabetik sıra", true],
    ["price", "Fiyat", "Canlı fiyat (Yahoo, gecikmeli)", false],
    ["day", "Gün %", "Önceki kapanışa göre günlük değişim", false],
    ["vol", "Hacim ₺", "Bugünkü hacim × fiyat", false],
    ["avgVol", "30 gün ort. ₺", "Son mumdan önceki 30 seansın ortalama (kapanış × hacim) değeri", false],
    ["w", "Hafta %", "5 seans önceki kapanışa göre", false],
    ["m", "Ay %", "21 seans önceki kapanışa göre", false],
    ["m3", "3 Ay %", "63 seans önceki kapanışa göre", false],
    ["m6", "6 Ay %", "126 seans önceki kapanışa göre", false],
    ["y", "Yıl %", "252 seans önceki kapanışa göre", false],
    ["rsi", "RSI", "RSI(14), günlük", false],
    ["macd", "MACD", "MACD(12,26,9) çizgisi sinyalin üstündeyse Al, altındaysa Sat", false],
    ["tech", "Teknik (1G)", "10 göstergenin günlük mum oyundan: Güçlü Al / Al / Bekle / Sat / Güçlü Sat", false],
  ];
  // Temel analiz sütunları (yalnız Hisseler tablosu; Yahoo Finance, Worker /api/fundamentals)
  const FUND_COLS = [
    ["mcap", "Piy. Değ.", "Piyasa değeri (Yahoo Finance)", false],
    ["pe", "F/K", "Fiyat / Kazanç: şirketin yıllık kazancının kaç katı fiyatla işlem gördüğü (Yahoo Finance)", false],
    ["pb", "PD/DD", "Piyasa değeri / defter değeri (Yahoo Finance)", false],
    ["eps", "EPS", "Hisse başına kâr (Yahoo Finance)", false],
    ["dy", "Temettü %", "Temettü verimi (Yahoo Finance)", false],
    ["h52", "52H Zirve %", "52 haftalık zirveye uzaklık", false],
    ["sector", "Sektör", "Şirket sektörü", true],
    ["analyst", "Analist", "Analist konsensüs derecelendirmesi (Yahoo Finance)", false],
  ];
  const EXTRA_STOCK_COLS = [
    ["relVol", "Gör. Hacim", "Göreceli hacim: bugünkü hacmin 30 gün ortalamasına oranı", false],
  ];
  const STOCK_ALL_COLS = STOCK_COLS.concat(EXTRA_STOCK_COLS).concat(FUND_COLS);
  const STOCK_COL_MAP = {};
  STOCK_ALL_COLS.forEach((c) => { STOCK_COL_MAP[c[0]] = c; });
  const STOCK_VIEW_TABS = [
    ["overview", "Genel Bakış", ["code", "price", "day", "vol", "relVol", "mcap", "pe", "eps", "dy", "sector", "tech", "analyst"]],
    ["perf", "Performans", ["code", "price", "day", "w", "m", "m3", "m6", "y", "h52"]],
    ["tech", "Teknikler", ["code", "price", "day", "vol", "avgVol", "relVol", "rsi", "macd", "tech"]],
    ["val", "Değerleme", ["code", "price", "mcap", "pe", "pb", "eps", "dy", "sector", "analyst"]],
    ["all", "Tümü", STOCK_ALL_COLS.map((c) => c[0])],
  ];
  const STOCK_PRESETS = [
    { id: "mcap", label: "En Büyükler", sort: { key: "mcap", dir: "desc" }, filter: {} },
    { id: "vol", label: "Yüksek Hacim (1.5x+)", sort: { key: "relVol", dir: "desc" }, filter: { vol: "x1.5" } },
    { id: "pe", label: "Ucuz F/K (<10)", sort: { key: "pe", dir: "asc" }, filter: { pe: "low" } },
    { id: "dy", label: "Temettü (%2+)", sort: { key: "dy", dir: "desc" }, filter: { dy: "2" } },
    { id: "h52", label: "52H Zirveye Yakın", sort: { key: "h52", dir: "desc" }, filter: { h52: "near" } },
    { id: "al", label: "Teknik Al", sort: { key: "tech", dir: "desc" }, filter: { tech: "al" } },
  ];
  const FUND_TTL_MS = 30 * 60 * 1000;
  const FUND_RETRY_MS = 30 * 1000;
  const stockCols = () => STOCK_ALL_COLS;
  const STOCKS_QUOTE_MS = REFRESH_MS;
  const STOCKS_BARS_MS = 10 * 60 * 1000;
  // Tablo filtresi boş hali (Hisseler + Kripto ortak)
  const FILTER_EMPTY = { q: "", rsi: "", macd: "", tech: "", vol: "", day: "", pe: "", dy: "", h52: "" };
  const stocks = { index: "XU100", view: "overview", preset: "", sort: { key: "code", dir: "asc" }, quotes: {}, ticks: {}, codes: {}, busy: false, quotesAt: 0, timer: null, codesError: "", fav: { bars: {}, at: 0, loading: false, last: {}, fail: {} }, extra: { bars: {}, loading: {}, error: {}, names: {} }, filter: Object.assign({}, FILTER_EMPTY), fund: { items: null, at: 0, tried: 0, loading: false, error: "" } };

  // Son mumun kapanışını canlı fiyatla değiştirir (gösterge değerleri canlı hesaplansın diye)
  function stockLiveBars(bars, price) {
    if (!bars || !bars.length || typeof price !== "number" || !isFinite(price) || price <= 0) return bars;
    const out = bars.slice();
    const b = bars[bars.length - 1];
    out[out.length - 1] = [b[0], b[1], Math.max(b[2], price), Math.min(b[3], price), price, b[5]];
    return out;
  }

  function stockTechLabel(score) {
    const l = ratingLabel(score);
    return l === "Nötr" ? "Bekle" : l;
  }

  // bars: günlük mumlar [t,o,h,l,c,v]; quote: { price, changePct } (yoksa son kapanış kullanılır)
  // opts: { periods: [[anahtar, seans]...], volIsQuote: true -> mum hacmi zaten dolar cinsinden (kripto) }
  function stockMetrics(bars, quote, opts) {
    if (!bars || bars.length < 30) return null;
    const periods = (opts && opts.periods) || STOCK_PERIODS;
    const volQuote = !!(opts && opts.volIsQuote);
    const noVol = !!(opts && opts.noVol);   // endeks/döviz/emtia: hacim anlamlı değil
    const n = bars.length;
    const last = bars[n - 1];
    const price = quote && typeof quote.price === "number" && isFinite(quote.price) ? quote.price : last[4];
    const live = stockLiveBars(bars, price);
    const closes = live.map((b) => b[4]);
    const out = { price: price };
    if (quote && typeof quote.changePct === "number" && isFinite(quote.changePct)) out.day = quote.changePct;
    // Hissede gun % yalniz sunucu fiyatindan: Yahoo gunluk serisinde dunun mumu eksik olabiliyor (iki gunluk degisim cikar).
    // Kripto 7/24 oldugu icin mumdan hesap kalir.
    else out.day = volQuote && bars[n - 2][4] ? (price / bars[n - 2][4] - 1) * 100 : null;
    periods.forEach((p) => {
      const ref = n - 1 - p[1] >= 0 ? bars[n - 1 - p[1]][4] : null;
      out[p[0]] = ref ? (price / ref - 1) * 100 : null;
    });
    out.vol = !noVol && typeof last[5] === "number" ? (volQuote ? last[5] : last[5] * price) : null;
    let sum = 0;
    let cnt = 0;
    for (let i = Math.max(0, n - 31); i < n - 1; i++) {
      if (!noVol && typeof bars[i][5] === "number") { sum += volQuote ? bars[i][5] : bars[i][5] * bars[i][4]; cnt++; }
    }
    out.avgVol = cnt ? sum / cnt : null;
    out.relVol = out.vol !== null && out.avgVol !== null && out.avgVol > 0 ? out.vol / out.avgVol : null;
    let hi52 = -Infinity;
    for (let i = Math.max(0, n - 252); i < n; i++) {
      if (typeof bars[i][2] === "number" && bars[i][2] > hi52) hi52 = bars[i][2];
    }
    out.h52Bar = hi52 > 0 && isFinite(hi52) ? ((price - hi52) / hi52) * 100 : null;
    out.rsi = rsi(closes, 14)[n - 1];
    const mc = macd(closes, 12, 26, 9);
    const ml = mc.line[n - 1];
    const ms = mc.signal[n - 1];
    out.macdSide = ml === null || ms === null ? null : ml > ms ? "Al" : ml < ms ? "Sat" : "Bekle";
    out.macd = ml === null || ms === null || !price ? null : ((ml - ms) / price) * 100;   // fiyata oranlı fark: sıralama için
    const t = technicalRating(live);
    out.tech = t ? t.score : null;
    out.techLabel = t ? stockTechLabel(t.score) : null;
    return out;
  }

  // rows: [{ code, name, m }]; boş değerler hep sonda, eşitlikte sembol sırası
  function stockSort(rows, key, dir) {
    const sgn = dir === "asc" ? 1 : -1;
    const byCode = (a, b) => a.code.localeCompare(b.code, "tr");
    return rows.slice().sort((a, b) => {
      if (key === "code") return sgn * byCode(a, b);
      const x = a.m ? a.m[key] : null;
      const y = b.m ? b.m[key] : null;
      if (key === "sector") {
        const xs = String(x || "");
        const ys = String(y || "");
        if (!xs && !ys) return byCode(a, b);
        if (!xs) return 1;
        if (!ys) return -1;
        const cmp = xs.localeCompare(ys, "tr");
        return cmp === 0 ? byCode(a, b) : sgn * cmp;
      }
      const xn = x === null || x === undefined || !isFinite(x);
      const yn = y === null || y === undefined || !isFinite(y);
      if (xn && yn) return byCode(a, b);
      if (xn) return 1;
      if (yn) return -1;
      if (x === y) return byCode(a, b);
      return sgn * (x - y);
    });
  }

  // Aynı başlığa tekrar tıklayınca yön değişir; yeni başlıkta sembol A→Z, sayılar büyükten küçüğe
  function stockNextSort(cur, key) {
    if (cur.key === key) return { key: key, dir: cur.dir === "asc" ? "desc" : "asc" };
    return { key: key, dir: key === "code" ? "asc" : "desc" };
  }

  // ---- Tablo filtresi (Hisseler + Kripto): sade Türkçe seçeneklerle ----
  const FILTER_DEFS = [
    ["rsi", "RSI", [["", "Hepsi"], ["low", "30 altı (çok düşmüş)"], ["mid", "Normal (30–70)"], ["high", "70 üstü (çok yükselmiş)"]],
      "RSI: son 14 günde ne kadar hızlı yükseldiğini/düştüğünü 0–100 arası ölçer. 30 altı aşırı satılmış, 70 üstü aşırı alınmış sayılır."],
    ["macd", "MACD", [["", "Hepsi"], ["Al", "Al (yükseliş yönlü)"], ["Sat", "Sat (düşüş yönlü)"]],
      "MACD: kısa vadeli trendin uzun vadeli trendi geçip geçmediğine bakar. Al = kısa trend üstte, Sat = altta."],
    ["tech", "Teknik", [["", "Hepsi"], ["al", "Al / Güçlü Al"], ["bekle", "Bekle"], ["sat", "Sat / Güçlü Sat"]],
      "Teknik: 10 göstergenin (5 ortalama + 5 osilatör) oy sonucu."],
    ["vol", "Hacim", [["", "Hepsi"], ["x1.5", "Ortalamanın 1,5 katı+"], ["x2", "Ortalamanın 2 katı+"]],
      "Hacim: bugünkü hacmin 30 gün ortalamasına oranı. Gün başında oran düşük görünür (gün henüz bitmedi)."],
    ["day", "Bugün", [["", "Hepsi"], ["up", "Yükselenler"], ["down", "Düşenler"]],
      "Bugünkü fiyat değişimine göre."],
  ];

  // Temel analiz filtreleri (yalnız Hisseler tablosunda gösterilir)
  const FUND_DEFS = [
    ["pe", "F/K", [["", "Hepsi"], ["low", "10 altı (ucuz sayılır)"], ["mid", "10–20"], ["high", "20 üstü (pahalı sayılır)"]],
      "F/K: fiyatın yıllık kazancın kaç katı olduğu. Düşük olması ucuz, yüksek olması pahalı sayılır; sektöre göre değişir. Zarardaki şirketlerin F/K'sı yoktur, bu filtrede görünmezler."],
    ["dy", "Temettü", [["", "Hepsi"], ["2", "%2 üstü"], ["5", "%5 üstü"]],
      "Temettü: fiyata göre dağıtılan kâr payı oranı (verim)."],
    ["h52", "52H Zirve", [["", "Hepsi"], ["near", "Zirveye yakın (−%5+)"], ["mid", "−%15'e kadar"], ["deep", "−%25'ten fazla düşüş"]],
      "52H Zirve: fiyatın son 52 haftalık zirvesine olan yüzdesel uzaklığı."],
  ];

  function stockFilterActive(f) {
    return !!f && Object.keys(FILTER_EMPTY).some((k) => !!f[k]);
  }

  // rows: [{ code, name, m }]; filtre boşsa aynı dizi döner. Göstergesi olmayan (m yok) satır, gösterge filtresinde elenir.
  function stockFilterRows(rows, f) {
    if (!stockFilterActive(f)) return rows;
    const q = String(f.q || "").trim().toLocaleLowerCase("tr");
    const needM = !!(f.rsi || f.macd || f.tech || f.vol || f.day || f.pe || f.dy || f.h52);
    return rows.filter((r) => {
      if (q && (r.code || "").toLocaleLowerCase("tr").indexOf(q) < 0 && (r.name || "").toLocaleLowerCase("tr").indexOf(q) < 0) return false;
      if (!needM) return true;
      const m = r.m;
      if (!m) return false;
      if (f.rsi) {
        if (typeof m.rsi !== "number" || !isFinite(m.rsi)) return false;
        if (f.rsi === "low" && !(m.rsi < 30)) return false;
        if (f.rsi === "mid" && !(m.rsi >= 30 && m.rsi <= 70)) return false;
        if (f.rsi === "high" && !(m.rsi > 70)) return false;
      }
      if (f.macd && m.macdSide !== f.macd) return false;
      if (f.tech) {
        const t = m.techLabel;
        if (f.tech === "al" && t !== "Al" && t !== "Güçlü Al") return false;
        if (f.tech === "bekle" && t !== "Bekle") return false;
        if (f.tech === "sat" && t !== "Sat" && t !== "Güçlü Sat") return false;
      }
      if (f.vol) {
        if (!(typeof m.vol === "number" && typeof m.avgVol === "number" && m.avgVol > 0)) return false;
        const k = f.vol === "x2" ? 2 : 1.5;
        if (!(m.vol / m.avgVol >= k)) return false;
      }
      if (f.pe) {
        if (typeof m.pe !== "number" || !isFinite(m.pe) || m.pe <= 0) return false;
        if (f.pe === "low" && !(m.pe < 10)) return false;
        if (f.pe === "mid" && !(m.pe >= 10 && m.pe <= 20)) return false;
        if (f.pe === "high" && !(m.pe > 20)) return false;
      }
      if (f.dy) {
        if (typeof m.dy !== "number" || !isFinite(m.dy) || !(m.dy > Number(f.dy))) return false;
      }
      if (f.h52) {
        if (typeof m.h52 !== "number" || !isFinite(m.h52)) return false;
        if (f.h52 === "near" && !(m.h52 >= -5)) return false;
        if (f.h52 === "mid" && !(m.h52 >= -15)) return false;
        if (f.h52 === "deep" && !(m.h52 <= -25)) return false;
      }
      if (f.day) {
        if (typeof m.day !== "number" || !isFinite(m.day)) return false;
        if (f.day === "up" && !(m.day > 0)) return false;
        if (f.day === "down" && !(m.day < 0)) return false;
      }
      return true;
    });
  }

  // Filtre çubuğunu kurar (bir kez). get/set: durum; onChange: tabloyu yeniden çiz
  function buildFilterBar(box, get, set, onChange, defs) {
    defs = defs || FILTER_DEFS;
    if (!box || box.dataset.built) return;
    box.dataset.built = "1";
    const opts = (list, cur) => list.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("");
    const f = get();
    box.innerHTML =
      '<input type="text" class="st-f-q" placeholder="Sembol / ad ara" value="' + esc(f.q || "") + '">' +
      defs.map((d) => '<label class="st-f" title="' + esc(d[3]) + '"><span>' + d[1] + '</span><select data-f="' + d[0] + '">' + opts(d[2], f[d[0]] || "") + "</select></label>").join("") +
      '<button class="overlay-back st-f-clear" title="Tüm filtreleri kaldır">Temizle</button>' +
      '<button class="overlay-back st-f-info" title="RSI ve MACD nedir?">ⓘ</button>' +
      '<span class="st-f-count"></span>' +
      '<div class="st-f-help hidden">' + defs.map((d) => "<p><b>" + d[1] + ":</b> " + esc(d[3].replace(/^[^:]+: /, "")) + "</p>").join("") +
      "<p>Hepsi bilgi amaçlıdır; tek başına al-sat kararı için yeterli değildir. Birden fazla filtre birlikte uygulanır (hepsine uyanlar gösterilir).</p></div>";
    const q = box.querySelector(".st-f-q");
    q.oninput = debounce(() => { const c = get(); c.q = q.value; set(c); onChange(); }, 150);
    box.querySelectorAll("select[data-f]").forEach((sel) => {
      sel.onchange = () => { const c = get(); c[sel.dataset.f] = sel.value; set(c); onChange(); };
    });
    box.querySelector(".st-f-clear").onclick = () => {
      set(Object.assign({}, FILTER_EMPTY));
      q.value = "";
      box.querySelectorAll("select[data-f]").forEach((sel) => (sel.value = ""));
      onChange();
    };
    box.querySelector(".st-f-info").onclick = () => box.querySelector(".st-f-help").classList.toggle("hidden");
  }

  function syncFilterBar(box, f) {
    if (!box || !box.dataset.built) return;
    const cur = f || {};
    const q = box.querySelector(".st-f-q");
    if (q && document.activeElement !== q) q.value = cur.q || "";
    box.querySelectorAll("select[data-f]").forEach((sel) => {
      sel.value = cur[sel.dataset.f] || "";
    });
  }

  function setFilterCount(box, shown, total, active) {
    const c = box && box.querySelector(".st-f-count");
    if (c) c.textContent = active ? shown + " / " + total + " eşleşti" : "";
  }

  function loadFilter(key) {
    const v = store(key);
    const f = Object.assign({}, FILTER_EMPTY);
    if (v && typeof v === "object") Object.keys(FILTER_EMPTY).forEach((k) => { if (typeof v[k] === "string") f[k] = v[k]; });
    return f;
  }

  function stocksOpen() {
    return !!el.stocksOverlay && !el.stocksOverlay.classList.contains("hidden");
  }

  async function stocksEnsureCodes(index) {
    if (index === "XU100" || index === "FAV" || stocks.codes[index]) return true;
    try {
      let list;
      if (useWorkerApi()) {
        list = await loadIndexCodes(index);
      } else {
        const r = await apiFetch(API + "/api/heatmap?index=" + index);
        if (!r.ok) throw new Error("HTTP " + r.status);
        list = ((await r.json()).items || []).map((i) => i.code);
      }
      stocks.codes[index] = new Set(list);
      stocks.codesError = "";
      return true;
    } catch (e) {
      stocks.codesError = e.message || "liste alınamadı";
      return false;
    }
  }

  // ---- Favoriler sekmesi: sol listedeki favoriler (hisse, endeks, döviz, kripto...) aynı tabloda ----
  function stocksFavKind(sym) {
    if (/-USD$/.test(sym)) return "crypto";
    // Endeksler (XU100.IS gibi) .IS ile biter ama hisse değildir: hacim anlamsız
    const ix = (state.groups.endeks || {}).items || [];
    if (ix.some((it) => it.s === sym)) return "other";
    if (/\.IS$/.test(sym)) return "stock";
    return "other";
  }

  function stocksFavOpts(sym) {
    const k = stocksFavKind(sym);
    if (k === "crypto") return CRYPTO_OPTS;
    if (k === "other") return { noVol: true };
    return undefined;
  }

  function stocksFavSymbols() {
    return (state.favorites || []).slice();
  }

  async function stocksFavLoad(force) {
    const f = stocks.fav;
    if (f.loading) return;
    const syms = stocksFavSymbols();
    const now = Date.now();
    // alınamayan sembol 10 dk boyunca tekrar denenmez (her 15 sn'de boşuna istek atma)
    const need = syms.filter((sym) => force || (!(f.fail[sym] && now - f.fail[sym] < STOCKS_BARS_MS) && (!f.bars[sym] || now - f.at > STOCKS_BARS_MS)));
    if (!need.length) return;
    f.loading = true;
    try {
      const fromScan = {};
      if (scanner.data && scanner.data.items) scanner.data.items.forEach((it) => { fromScan[it.code + ".IS"] = it.bars; });
      const fetchList = [];
      need.forEach((sym) => {
        if (!force && fromScan[sym] && stocksFavKind(sym) === "stock") f.bars[sym] = fromScan[sym];
        else fetchList.push(sym);
      });
      const got = await poolRun(fetchList, 6, async (sym) => {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const r = await apiFetch(barsUrl(sym, "1d", "1y") + "&nov7=1");
            if (!r.ok) throw new Error("HTTP " + r.status);
            const d = await r.json();
            const all = ((d && d.warmup) || []).concat((d && d.bars) || []);
            if (all.length) return all.slice(-CRYPTO_BARS_KEEP);
          } catch (e) { /* yeniden dene */ }
        }
        return null;
      });
      fetchList.forEach((sym, i) => { if (got[i]) { f.bars[sym] = got[i]; delete f.fail[sym]; } else f.fail[sym] = Date.now(); });
      f.at = Date.now();
    } finally {
      f.loading = false;
    }
    if (stocksOpen() && stocks.index === "FAV") renderStocks();
  }

  function stocksFavRows() {
    const f = stocks.fav;
    return stocksFavSymbols()
      .filter((sym) => f.bars[sym])
      .map((sym) => {
        const inf = state.symbolMap[sym] || {};
        const q = state.quotes[sym];
        return {
          code: inf.code || sym.replace(/\.IS$/, ""), name: inf.name || "", s: sym,
          m: withFund(stockMetrics(f.bars[sym], q ? { price: q.price, changePct: q.changePct } : null, stocksFavOpts(sym)), stocksFavKind(sym) === "stock" ? inf.code || sym.replace(/\.IS$/, "") : ""),
        };
      });
  }

  // Temel veriyi (Piy. Değ., F/K, PD/DD, EPS, temettü, 52H zirve, sektör) gösterge nesnesine ekler
  function withFund(m, code) {
    if (!m) return m;
    const up = String(code || "").toUpperCase();
    const it = stocks.fund.items && stocks.fund.items[up];
    const inf = state.symbolMap[up + ".IS"] || state.symbolMap[up] || {};
    m.mcap = it && typeof it.mcap === "number" ? it.mcap : null;
    m.pe = it && typeof it.pe === "number" ? it.pe : null;
    m.pb = it && typeof it.pb === "number" ? it.pb : null;
    m.eps = it && typeof it.eps === "number" ? it.eps : null;
    m.dy = it && typeof it.dy === "number" ? it.dy : null;
    m.h52 = it && typeof it.h52 === "number" ? it.h52 : (typeof m.h52Bar === "number" ? m.h52Bar : null);
    m.sector = inf.sector ? (SECTOR_TR[inf.sector] || inf.sector) : "";
    m.analystMark = it && typeof it.analystMark === "number" ? it.analystMark : null;
    m.analystLabel = it && typeof it.analyst === "string" ? it.analyst : null;
    m.analyst = m.analystMark !== null ? (6 - m.analystMark) : null;
    return m;
  }

  async function stocksFundSymbols() {
    const set = new Set();
    const items = scanner.data && scanner.data.items ? scanner.data.items : null;
    if (items && items.length) {
      items.forEach((it) => { if (it && it.code) set.add(it.code.toUpperCase() + ".IS"); });
    } else {
      try {
        const list = await loadIndexCodes("XU100");
        (list || []).forEach((c) => { if (c) set.add(String(c).toUpperCase() + ".IS"); });
      } catch (e) { /* yoksay */ }
    }
    stocksFavSymbols().forEach((sym) => {
      if (stocksFavKind(sym) === "stock") set.add(sym);
    });
    return Array.from(set).slice(0, 150);
  }

  async function stocksLoadFund(force) {
    const f = stocks.fund;
    const now = Date.now();
    if (f.loading || !useWorkerApi()) return;
    if (!force && f.items && now - f.at < FUND_TTL_MS) return;
    if (!force && !f.items && now - f.tried < FUND_RETRY_MS) return;
    f.loading = true;
    f.tried = now;
    try {
      const syms = await stocksFundSymbols();
      const qs = syms.length ? "?symbols=" + encodeURIComponent(syms.join(",")) : "";
      const r = await apiFetch(API + "/api/fundamentals" + qs);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.items) throw new Error(d.error || "HTTP " + r.status);
      f.items = d.items;
      f.source = d.source || "";
      f.at = Date.now();
      f.error = "";
    } catch (e) {
      f.error = String(e && e.message ? e.message : e).slice(0, 120);
    } finally {
      f.loading = false;
    }
    if (stocksOpen()) renderStocks();
  }

  // Endeks disi BIST hisselerini aramadan anlik sorgula (gunluk mum + canli fiyat + temel veri)
  function stocksFoldTr(s) {
    return String(s || "").toLocaleLowerCase("tr-TR")
      .replace(/ı/g, "i").replace(/ş/g, "s").replace(/ç/g, "c")
      .replace(/ğ/g, "g").replace(/ö/g, "o").replace(/ü/g, "u");
  }

  function stocksExtraCandidates(qRaw, existingCodes) {
    const q = String(qRaw || "").trim();
    if (q.length < 2) return [];
    const qUp = q.toUpperCase().replace(/\.IS$/, "");
    const qFold = stocksFoldTr(q);
    const pool = ((state.groups && state.groups.hisse && state.groups.hisse.items) || []);
    const exact = [];
    const pref = [];
    const sub = [];
    const seen = new Set(existingCodes || []);

    for (let i = 0; i < pool.length; i++) {
      const it = pool[i];
      if (!it || !it.code) continue;
      const code = String(it.code).toUpperCase();
      if (seen.has(code)) continue;
      const nameFold = stocksFoldTr(it.name || "");
      const codeFold = stocksFoldTr(code);
      if (code === qUp) {
        exact.push({ code, name: it.name || "", s: it.s || (code + ".IS") });
      } else if (codeFold.indexOf(qFold) === 0) {
        pref.push({ code, name: it.name || "", s: it.s || (code + ".IS") });
      } else if (codeFold.indexOf(qFold) >= 0 || nameFold.indexOf(qFold) >= 0) {
        sub.push({ code, name: it.name || "", s: it.s || (code + ".IS") });
      }
    }
    const out = exact.concat(pref, sub).slice(0, 8);
    if (!exact.length && /^[A-Z0-9]{3,6}$/.test(qUp) && !seen.has(qUp) && !out.some((x) => x.code === qUp)) {
      out.push({ code: qUp, name: "BIST hissesi olarak sorgula", s: qUp + ".IS", custom: true });
    }
    return out;
  }

  async function stocksLookupExtra(rawCode, nameHint) {
    const code = String(rawCode || "").trim().toUpperCase().replace(/\.IS$/, "").replace(/[^A-Z0-9]/g, "");
    if (!code || code.length < 2) return;
    const ex = stocks.extra;
    if (ex.loading[code]) return;
    const sym = code + ".IS";
    const inf = state.symbolMap[sym] || {};
    if (!ex.names[code]) ex.names[code] = inf.name || nameHint || "";
    ex.loading[code] = true;
    delete ex.error[code];
    if (stocksOpen()) renderStocks();

    try {
      const [rBars, rQuote, rFund] = await Promise.all([
        apiFetch(barsUrl(sym, "1d", "1y") + "&nov7=1").catch(() => null),
        apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(sym)).catch(() => null),
        useWorkerApi() ? apiFetch(API + "/api/fundamentals?symbols=" + encodeURIComponent(sym)).catch(() => null) : Promise.resolve(null),
      ]);

      let bars = null;
      if (rBars && rBars.ok) {
        const d = await rBars.json().catch(() => null);
        const all = ((d && d.warmup) || []).concat((d && d.bars) || []);
        if (all.length) bars = all.slice(-CRYPTO_BARS_KEEP);
      }
      if (!bars || !bars.length) throw new Error(code + " için veri bulunamadı");
      ex.bars[code] = bars;

      if (rQuote && rQuote.ok) {
        const dq = await rQuote.json().catch(() => null);
        const q = dq && dq.quotes && dq.quotes[0];
        if (q && q.s && !q.error && typeof q.price === "number") {
          stocks.quotes[code] = { price: q.price, changePct: q.changePct };
          state.quotes[q.s] = q;
        }
      }
      if (rFund && rFund.ok) {
        const df = await rFund.json().catch(() => null);
        const fItem = df && df.items && df.items[code];
        if (fItem) {
          if (!stocks.fund.items) stocks.fund.items = {};
          stocks.fund.items[code] = fItem;
        }
      }
    } catch (e) {
      ex.error[code] = String(e && e.message ? e.message : e).slice(0, 80);
    } finally {
      delete ex.loading[code];
    }
    if (stocksOpen()) renderStocks();
  }

  function stocksViewRows() {
    let base;
    if (stocks.index === "FAV") {
      base = stocksFavRows();
    } else {
      const items = scanner.data ? scanner.data.items || [] : [];
      const set = stocks.index === "XU100" ? null : stocks.codes[stocks.index];
      if (stocks.index !== "XU100" && !set) return null;
      base = items
        .filter((it) => !set || set.has(it.code))
        .map((it) => ({ code: it.code, name: it.name, m: withFund(stockMetrics(it.bars, stocks.quotes[it.code]), it.code) }));
    }
    // Arama kutusuna yazildiginda daha once sorgulanmis endeks disi hisseleri de tabloya kat
    if (stocks.filter && String(stocks.filter.q || "").trim()) {
      const present = new Set(base.map((r) => String(r.code || "").toUpperCase()));
      Object.keys(stocks.extra.bars).forEach((code) => {
        if (present.has(code)) return;
        const bars = stocks.extra.bars[code];
        if (!bars || !bars.length) return;
        const inf = state.symbolMap[code + ".IS"] || {};
        base.push({
          code: code,
          name: inf.name || stocks.extra.names[code] || "",
          s: code + ".IS",
          extra: true,
          m: withFund(stockMetrics(bars, stocks.quotes[code]), code),
        });
      });
    }
    return base;
  }

  async function stocksFetchQuotes(codes) {
    const chunks = chunkList(codes.map((c) => c + ".IS"), ONLINE_QUOTE_CHUNK);
    const parts = await poolRun(chunks, 3, async (list) => {
      try {
        const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(list.join(",")));
        if (!r.ok) return [];
        const d = await r.json();
        return d.quotes || [];
      } catch (e) {
        return [];
      }
    });
    const got = {};
    parts.forEach((arr) => arr.forEach((q) => {
      if (q && q.s && !q.error && typeof q.price === "number") { got[q.s.replace(/\.IS$/, "")] = { price: q.price, changePct: q.changePct }; state.quotes[q.s] = q; }
    }));
    return got;
  }

  async function stocksRefreshQuotes() {
    if (stocks.index === "FAV") {
      if (stocks.busy) return;
      stocks.busy = true;
      try {
        await loadQuotes();   // favoriler zaten ortak fiyat kaynağından (state.quotes) gelir
        stocks.quotesAt = Date.now();
      } finally {
        stocks.busy = false;
      }
      if (stocksOpen() && stocks.index === "FAV") renderStocks();
      return;
    }
    if (stocks.busy || !scanner.data) return;
    const rows = stocksViewRows();
    if (!rows || !rows.length) return;
    stocks.busy = true;
    try {
      const got = await stocksFetchQuotes(rows.map((r) => r.code));
      Object.keys(got).forEach((c) => {
        const old = stocks.quotes[c];
        stocks.ticks[c] = old && got[c].price !== old.price ? (got[c].price > old.price ? "up" : "down") : "";
        stocks.quotes[c] = got[c];
      });
      if (Object.keys(got).length) { stocks.quotesAt = Date.now(); syncChartQuote(); }
    } finally {
      stocks.busy = false;
    }
    if (stocksOpen()) renderStocks();
  }

  function stocksTick() {
    if (!stocksOpen() || document.visibilityState === "hidden") return;
    stocksRefreshQuotes();
    stocksLoadFund(false);
    if (stocks.index === "FAV") { stocksFavLoad(false); return; }
    if (!scanner.loading && Date.now() - scanner.at > STOCKS_BARS_MS) loadScanner();
  }

  async function openStocks() {
    closeOtherScreens("stocks");
    el.stocksOverlay.classList.remove("hidden");
    syncNavActive();
    syncStocksControls();
    renderStocks();
    if (!scanner.data || Date.now() - scanner.at > SCAN_STALE_MS) loadScanner();
    clearInterval(stocks.timer);
    stocks.timer = setInterval(stocksTick, STOCKS_QUOTE_MS);
    stocksLoadFund(false);
    await stocksEnsureCodes(stocks.index);
    if (stocks.index === "FAV") stocksFavLoad(false);
    if (stocksOpen()) {
      renderStocks();
      stocksRefreshQuotes();
    }
  }

  function closeStocks(silent) {
    el.stocksOverlay.classList.add("hidden");
    clearInterval(stocks.timer);
    stocks.timer = null;
    if (!silent) syncNavActive();
  }

  function syncStocksControls() {
    el.stocksTabs.querySelectorAll("[data-st-index]").forEach((b) => {
      b.classList.toggle("active", b.dataset.stIndex === stocks.index);
    });
  }

  async function setStocksIndex(index) {
    stocks.index = index;
    store("stocksIndex", index);
    syncStocksControls();
    renderStocks();
    await stocksEnsureCodes(index);
    if (index === "FAV") stocksFavLoad(false);
    if (stocksOpen() && stocks.index === index) {
      renderStocks();
      stocksRefreshQuotes();
    }
  }

  function stocksDir(v) {
    return v === null || v === undefined ? "flat" : dirClass(v);
  }

  function fundFootNote() {
    const f = stocks.fund;
    if (f.items) {
      const src = f.source === "yahoo" ? " (Yahoo)" : "";
      const tip = f.source === "yahoo" ? ' title="Yahoo Finance üzerinden alındı (ROE verisi Yahoo toplu sorgusunda bulunmaz)"' : "";
      return "<span" + tip + ">Temel veriler" + src + " " + new Date(f.at).toLocaleTimeString("tr-TR") + "</span>";
    }
    if (f.loading) return "<span>Temel veriler yükleniyor…</span>";
    if (f.error) return '<button type="button" id="btnFundRetry" class="st-fund-retry" title="' + esc(f.error) + '">Temel veriler alınamadı — Tekrar dene</button>';
    return "";
  }

  function fundCell(v, digits, suffix) {
    return typeof v === "number" && isFinite(v) ? v.toFixed(digits).replace(".", ",") + suffix : "—";
  }

  function fmtMcap(mcapMn) {
    if (typeof mcapMn !== "number" || !isFinite(mcapMn) || mcapMn <= 0) return "—";
    if (mcapMn >= 1e6) return (mcapMn / 1e6).toFixed(2).replace(".", ",") + " Tr";
    if (mcapMn >= 1e3) return (mcapMn / 1e3).toFixed(2).replace(".", ",") + " Mr";
    return mcapMn.toFixed(1).replace(".", ",") + " Mn";
  }

  function stocksPctCell(v) {
    return '<td class="' + stocksDir(v) + '">' + fmtPct(v) + "</td>";
  }

  function stocksViewCols() {
    const tab = STOCK_VIEW_TABS.find((t) => t[0] === stocks.view) || STOCK_VIEW_TABS[0];
    return tab[2].map((k) => STOCK_COL_MAP[k]).filter(Boolean);
  }

  function renderStocksToolbar() {
    if (!el.stocksToolbar) return;
    const tabsHtml = STOCK_VIEW_TABS.map((t) =>
      '<button type="button" class="st-vtab' + (stocks.view === t[0] ? " active" : "") + '" data-st-view="' + t[0] + '">' + esc(t[1]) + "</button>"
    ).join("");
    const presetsHtml = STOCK_PRESETS.map((p) =>
      '<button type="button" class="sc-chip st-preset' + (stocks.preset === p.id ? " active" : "") + '" data-st-preset="' + p.id + '">' + esc(p.label) + "</button>"
    ).join("");
    el.stocksToolbar.innerHTML =
      '<div class="st-vtabs">' + tabsHtml + '</div>' +
      '<div class="st-presets">' + presetsHtml + "</div>";
    el.stocksToolbar.querySelectorAll("[data-st-view]").forEach((b) => {
      b.onclick = () => {
        stocks.view = b.dataset.stView;
        store("stocksView", stocks.view);
        renderStocks();
      };
    });
    el.stocksToolbar.querySelectorAll("[data-st-preset]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.stPreset;
        if (stocks.preset === id) {
          stocks.preset = "";
          stocks.filter = Object.assign({}, FILTER_EMPTY);
          stocks.sort = { key: "code", dir: "asc" };
        } else {
          const p = STOCK_PRESETS.find((x) => x.id === id);
          if (!p) return;
          stocks.preset = id;
          stocks.filter = Object.assign({}, FILTER_EMPTY, p.filter);
          stocks.sort = { ...p.sort };
        }
        store("stocksFilter", stocks.filter);
        store("stocksSort", stocks.sort);
        syncFilterBar(el.stocksFilter, stocks.filter);
        renderStocks();
      };
    });
  }

  function stockCell(r, m, key, tick, usd) {
    switch (key) {
      case "price": return '<td class="' + stocksDir(m.day) + tick + '">' + fmtPrice(m.price) + "</td>";
      case "day": return stocksPctCell(m.day);
      case "vol": return "<td>" + (m.vol === null ? "—" : fmtCompact(m.vol) + usd) + "</td>";
      case "avgVol": return "<td>" + (m.avgVol === null ? "—" : fmtCompact(m.avgVol) + usd) + "</td>";
      case "relVol": {
        if (typeof m.relVol !== "number" || !isFinite(m.relVol)) return "<td>—</td>";
        const cls = m.relVol >= 1.5 ? ' class="up"' : "";
        return "<td" + cls + ">" + m.relVol.toFixed(2).replace(".", ",") + "x</td>";
      }
      case "mcap": return "<td>" + fmtMcap(m.mcap) + "</td>";
      case "pe": return "<td>" + fundCell(m.pe, 1, "") + "</td>";
      case "pb": return "<td>" + fundCell(m.pb, 2, "") + "</td>";
      case "eps": return "<td>" + fundCell(m.eps, 2, "") + "</td>";
      case "dy": return "<td>" + fundCell(m.dy, 1, "%") + "</td>";
      case "h52": return stocksPctCell(m.h52);
      case "sector": return '<td class="sc-left st-sec" title="' + esc(m.sector || "") + '">' + esc(m.sector || "—") + "</td>";
      case "w": case "m": case "m3": case "m6": case "y": return stocksPctCell(m[key]);
      case "rsi": return "<td>" + (m.rsi === null || m.rsi === undefined ? "—" : m.rsi.toFixed(0)) + "</td>";
      case "macd": return "<td>" + (m.macdSide
        ? '<span class="st-chip ' + (m.macdSide === "Al" ? "up" : m.macdSide === "Sat" ? "down" : "flat") + '" title="MACD − sinyal: ' + fmtPct(m.macd) + '">' + m.macdSide + "</span>"
        : "—") + "</td>";
      case "tech": {
        if (!m.techLabel) return "<td>—</td>";
        const techCls = m.techLabel === "Güçlü Al" || m.techLabel === "Al" ? "up" : m.techLabel === "Bekle" ? "flat" : "down";
        return '<td><span class="st-chip ' + techCls + '">' + m.techLabel + "</span></td>";
      }
      case "analyst": {
        if (!m.analystLabel) return "<td>—</td>";
        const aCls = m.analystLabel === "Güçlü Al" || m.analystLabel === "Al" ? "up" : m.analystLabel === "Tut" ? "flat" : "down";
        const aTip = m.analystMark !== null ? ' title="Analist puanı: ' + m.analystMark.toFixed(2).replace(".", ",") + ' / 5 (1 = Güçlü Al, 5 = Güçlü Sat)"' : "";
        return '<td><span class="st-chip ' + aCls + '"' + aTip + ">" + esc(m.analystLabel) + "</span></td>";
      }
      default: return "<td>—</td>";
    }
  }

  function renderStocks() {
    if (!el.stocksBody) return;
    renderStocksToolbar();
    const isFav = stocks.index === "FAV";
    if (isFav && !stocksFavSymbols().length) {
      el.stocksBody.innerHTML = '<div class="sc-empty">Favori listen boş. Sol listeden ya da grafik başlığından ★ ile ekle.</div>';
      el.stocksFoot.innerHTML = "";
      return;
    }
    if (isFav && !stocks.fav.at && !Object.keys(stocks.fav.bars).length) {
      el.stocksBody.innerHTML = '<div class="sc-empty">Yükleniyor… (favorilerin günlük verisi indirilir)</div>';
      el.stocksFoot.innerHTML = "";
      return;
    }
    if (!isFav && !scanner.data) {
      el.stocksBody.innerHTML = scanner.error
        ? '<div class="sc-empty">Hisseler yüklenemedi: ' + esc(scanner.error) + "</div>"
        : '<div class="sc-empty">Yükleniyor… ' + (scanner.progress ? scanner.progress + " " : "") + "(ilk seferde 100 hissenin günlük verisi indirilir)</div>";
      el.stocksFoot.innerHTML = "";
      return;
    }
    const rows = stocksViewRows();
    if (!rows) {
      el.stocksBody.innerHTML = '<div class="sc-empty">' + (stocks.codesError ? "BIST 30 listesi alınamadı: " + esc(stocks.codesError) : "Liste yükleniyor…") + "</div>";
      el.stocksFoot.innerHTML = "";
      return;
    }
    buildFilterBar(el.stocksFilter, () => stocks.filter, (f) => { stocks.preset = ""; stocks.filter = f; store("stocksFilter", f); }, renderStocks, FILTER_DEFS.concat(FUND_DEFS));
    const fActive = stockFilterActive(stocks.filter);
    const fRows = stockFilterRows(rows, stocks.filter);
    setFilterCount(el.stocksFilter, fRows.length, rows.length, fActive);
    const sorted = stockSort(fRows, stocks.sort.key, stocks.sort.dir);
    const top = el.stocksBody.scrollTop;
    const left = el.stocksBody.scrollLeft;
    const cols = stocksViewCols();
    const head = cols.map((c) => {
      const on = stocks.sort.key === c[0];
      return '<th class="st-th' + (c[3] ? " sc-left" : "") + (on ? " sorted sorted-" + stocks.sort.dir : "") + '" data-st-sort="' + c[0] + '" title="' + esc(c[2]) + '">' + esc(c[1]) + "</th>";
    }).join("");
    const body = sorted.map((r) => {
      const m = r.m;
      const first = '<td><span class="sc-code">' + esc(r.code) + '</span><span class="sc-name">' + esc(r.name) + "</span></td>";
      const key = r.s || r.code;
      if (!m) return '<tr data-st="' + esc(key) + '">' + first + '<td colspan="' + (cols.length - 1) + '" class="flat">Yeterli mum yok</td></tr>';
      if (isFav) {
        const prev = stocks.fav.last[r.s];
        stocks.ticks[r.s] = prev !== undefined && m.price !== prev ? (m.price > prev ? "up" : "down") : "";
        stocks.fav.last[r.s] = m.price;
      }
      const tick = stocks.ticks[key] ? " tick-" + stocks.ticks[key] : "";
      const usd = r.s && stocksFavKind(r.s) === "crypto" ? " $" : "";
      const cells = cols.slice(1).map((c) => stockCell(r, m, c[0], tick, usd)).join("");
      return '<tr data-st="' + esc(key) + '">' + first + cells + "</tr>";
    }).join("");
    const qRaw = String((stocks.filter && stocks.filter.q) || "").trim();
    const qUp = qRaw.toUpperCase().replace(/\.IS$/, "");
    const existingCodes = rows.map((r) => String(r.code || "").toUpperCase());
    const extraCands = qRaw.length >= 2 ? stocksExtraCandidates(qRaw, existingCodes) : [];
    // BIST sembol listesinde tam kod eslesmesi varsa (orn. HUNER) otomatik cek
    if (extraCands.length && extraCands[0].code === qUp && !extraCands[0].custom &&
        !stocks.extra.bars[qUp] && !stocks.extra.loading[qUp] && !stocks.extra.error[qUp]) {
      stocksLookupExtra(qUp, extraCands[0].name);
    }
    const loadingCands = extraCands.filter((c) => stocks.extra.loading[c.code]);
    const readyCands = extraCands.filter((c) => !stocks.extra.bars[c.code] && !stocks.extra.loading[c.code]);
    const errNotes = extraCands.filter((c) => stocks.extra.error[c.code]).map((c) => c.code + ": " + stocks.extra.error[c.code]);

    let extraHtml = "";
    if (loadingCands.length || readyCands.length || errNotes.length) {
      extraHtml = '<div class="st-extra-bar">' +
        (loadingCands.length ? '<span class="st-extra-info">⏳ ' + esc(loadingCands.map((c) => c.code).join(", ")) + " verileri indiriliyor…</span>" : "") +
        (readyCands.length
          ? '<span class="st-extra-lbl">Tüm BIST hisselerinde sorgula:</span>' +
            readyCands.map((c) =>
              '<button type="button" class="st-extra-btn" data-st-lookup="' + esc(c.code) + '" data-st-name="' + esc(c.name) + '">' +
              "<b>" + esc(c.code) + "</b>" + (c.name ? " <span>" + esc(c.name) + "</span>" : "") + "</button>"
            ).join("")
          : "") +
        (errNotes.length ? '<span class="st-extra-err">' + esc(errNotes.join(" · ")) + "</span>" : "") +
        "</div>";
    }

    el.stocksBody.innerHTML =
      (fRows.length
        ? '<table class="sc-table st-table"><thead><tr>' + head + "</tr></thead><tbody>" + body + "</tbody></table>" + extraHtml
        : (extraHtml
            ? '<div class="sc-empty">' + (loadingCands.length ? esc(loadingCands[0].code) + " verileri yükleniyor…" : "Seçili endeks listesinde yok; aşağıdan doğrudan sorgulayabilirsin.") + "</div>" + extraHtml
            : '<div class="sc-empty">Filtreye uyan sembol yok. "Temizle" ile filtreleri kaldırabilirsin.</div>'));
    el.stocksBody.scrollTop = top;
    el.stocksBody.scrollLeft = left;
    el.stocksBody.querySelectorAll("[data-st-lookup]").forEach((btn) => {
      btn.onclick = () => stocksLookupExtra(btn.dataset.stLookup, btn.dataset.stName);
    });
    el.stocksBody.querySelectorAll("[data-st-sort]").forEach((th) => {
      th.onclick = () => {
        stocks.sort = stockNextSort(stocks.sort, th.dataset.stSort);
        store("stocksSort", stocks.sort);
        renderStocks();
      };
    });
    el.stocksBody.querySelectorAll("[data-st]").forEach((tr) => {
      tr.onclick = () => {
        closeStocks();
        selectSymbolByCode(tr.dataset.st);
      };
    });
    stocks.ticks = {};

    if (isFav) {
      const miss = stocksFavSymbols().length - sorted.length;
      el.stocksFoot.innerHTML =
        "<span>Favoriler · " + sorted.length + " sembol</span>" +
        "<span>Fiyat " + (stocks.quotesAt ? new Date(stocks.quotesAt).toLocaleTimeString("tr-TR") : "—") + " · " + (REFRESH_MS / 1000) + " sn'de bir yenilenir</span>" +
        "<span>Mumlar " + (stocks.fav.at ? new Date(stocks.fav.at).toLocaleTimeString("tr-TR") : "—") + "</span>" +
        (miss > 0 ? "<span>" + miss + " sembol yükleniyor / alınamadı</span>" : "") +
        '<span class="sc-foot-note">Hacim yalnız hisse (₺) ve kriptoda (dolar) gösterilir. Yatırım tavsiyesi değildir.</span>';
      return;
    }
    const d = scanner.data;
    el.stocksFoot.innerHTML =
      "<span>" + (stocks.index === "XU100" ? "BIST 100" : "BIST 30") + " · " + sorted.length + " hisse</span>" +
      "<span>Fiyat " + (stocks.quotesAt ? new Date(stocks.quotesAt).toLocaleTimeString("tr-TR") : "—") + " · " + (REFRESH_MS / 1000) + " sn'de bir yenilenir</span>" +
      "<span>Mumlar " + new Date(d.updated * 1000).toLocaleTimeString("tr-TR") + "</span>" +
      (d.missing ? "<span>" + d.missing + " hisse alınamadı</span>" : "") +
      (scanner.loading ? "<span>Mumlar yenileniyor…</span>" : "") +
      fundFootNote() +
      '<span class="sc-foot-note">Günlük mum ve temel veriler (F/K, PD/DD, temettü): Yahoo Finance (gecikmeli). Göstergeler yatırım tavsiyesi değildir.</span>';
    const retryBtn = el.stocksFoot.querySelector("#btnFundRetry");
    if (retryBtn) retryBtn.onclick = () => stocksLoadFund(true);
  }

  // ============================================================
  // Kripto: 50 coin tablosu (Hisseler ile aynı mantık, 7/24 takvim günü)
  // ============================================================
  // Dönem değişimleri takvim günüyle (kripto her gün işlem görür); Yahoo mum hacmi zaten dolar cinsinden.
  const CRYPTO_PERIODS = [["w", 7], ["m", 30], ["m3", 90], ["m6", 180], ["y", 365]];
  const CRYPTO_OPTS = { periods: CRYPTO_PERIODS, volIsQuote: true };
  const CRYPTO_BARS_KEEP = 420;
  const CRYPTO_BARS_MS = 10 * 60 * 1000;
  const CRYPTO_COL_TEXT = {
    price: ["Fiyat $", "Canlı fiyat, dolar (Yahoo)"],
    day: ["24s %", "Önceki kapanışa göre değişim"],
    vol: ["Hacim $", "Bugünkü işlem hacmi, dolar"],
    avgVol: ["30 gün ort. $", "Önceki 30 günün ortalama dolar hacmi"],
    w: ["Hafta %", "7 gün önceki kapanışa göre"],
    m: ["Ay %", "30 gün önceki kapanışa göre"],
    m3: ["3 Ay %", "90 gün önceki kapanışa göre"],
    m6: ["6 Ay %", "180 gün önceki kapanışa göre"],
    y: ["Yıl %", "365 gün önceki kapanışa göre"],
  };
  const cryptoUi = { filter: Object.assign({}, FILTER_EMPTY), sort: { key: "code", dir: "asc" }, bars: {}, quotes: {}, ticks: {}, loading: false, progress: "", error: "", busy: false, quotesAt: 0, barsAt: 0, timer: null, missing: 0 };

  function cryptoOpen() {
    return !!el.cryptoOverlay && !el.cryptoOverlay.classList.contains("hidden");
  }

  function cryptoItems() {
    return ((state.groups.kripto || {}).items || []).slice();
  }

  async function cryptoLoadBars(force) {
    if (cryptoUi.loading) return;
    if (!force && cryptoUi.barsAt && Date.now() - cryptoUi.barsAt < CRYPTO_BARS_MS) return;
    const items = cryptoItems();
    if (!items.length) { cryptoUi.error = "Kripto listesi boş"; renderCrypto(); return; }
    cryptoUi.loading = true;
    cryptoUi.error = "";
    let done = 0;
    let lastError = "";
    try {
      const got = await poolRun(items, 6, async (it) => {
        let bars = null;
        for (let attempt = 0; attempt < 2 && !bars; attempt++) {
          try {
            const r = await apiFetch(barsUrl(it.s, "1d", "1y") + "&nov7=1");
            if (!r.ok) throw new Error("HTTP " + r.status);
            const d = await r.json();
            const all = ((d && d.warmup) || []).concat((d && d.bars) || []);
            if (all.length) bars = all.slice(-CRYPTO_BARS_KEEP);
          } catch (e) {
            lastError = String(e.message || e);
          }
        }
        done++;
        cryptoUi.progress = done + "/" + items.length;
        if (done % 10 === 0 && cryptoOpen() && !Object.keys(cryptoUi.bars).length) renderCrypto();
        return bars;
      });
      let ok = 0;
      items.forEach((it, i) => {
        if (got[i]) { cryptoUi.bars[it.s] = got[i]; ok++; }
      });
      cryptoUi.missing = items.length - ok;
      if (!ok) cryptoUi.error = "Yahoo'dan mum alınamadı: " + lastError;
      else cryptoUi.barsAt = Date.now();
    } finally {
      cryptoUi.loading = false;
      cryptoUi.progress = "";
    }
    if (cryptoOpen()) renderCrypto();
  }

  async function cryptoRefreshQuotes() {
    if (cryptoUi.busy) return;
    const items = cryptoItems();
    if (!items.length) return;
    cryptoUi.busy = true;
    try {
      const chunks = chunkList(items.map((it) => it.s), ONLINE_QUOTE_CHUNK);
      const parts = await poolRun(chunks, 3, async (list) => {
        try {
          const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(list.join(",")));
          if (!r.ok) return [];
          return (await r.json()).quotes || [];
        } catch (e) {
          return [];
        }
      });
      let any = false;
      parts.forEach((arr) => arr.forEach((q) => {
        if (!q || !q.s || q.error || typeof q.price !== "number") return;
        const old = cryptoUi.quotes[q.s];
        cryptoUi.ticks[q.s] = old && q.price !== old.price ? (q.price > old.price ? "up" : "down") : "";
        cryptoUi.quotes[q.s] = { price: q.price, changePct: q.changePct };
        state.quotes[q.s] = q;
        any = true;
      }));
      if (any) { cryptoUi.quotesAt = Date.now(); syncChartQuote(); }
    } finally {
      cryptoUi.busy = false;
    }
    if (cryptoOpen()) renderCrypto();
  }

  function cryptoTick() {
    if (!cryptoOpen() || document.visibilityState === "hidden") return;
    cryptoRefreshQuotes();
    cryptoLoadBars(false);
  }

  function openCrypto() {
    closeOtherScreens("crypto");
    el.cryptoOverlay.classList.remove("hidden");
    syncNavActive();
    renderCrypto();
    cryptoLoadBars(false);
    cryptoRefreshQuotes();
    clearInterval(cryptoUi.timer);
    cryptoUi.timer = setInterval(cryptoTick, REFRESH_MS);
  }

  function closeCrypto(silent) {
    el.cryptoOverlay.classList.add("hidden");
    clearInterval(cryptoUi.timer);
    cryptoUi.timer = null;
    if (!silent) syncNavActive();
  }

  function renderCrypto() {
    if (!el.cryptoBody) return;
    const items = cryptoItems();
    const have = items.filter((it) => cryptoUi.bars[it.s]);
    if (!have.length) {
      el.cryptoBody.innerHTML = cryptoUi.error
        ? '<div class="sc-empty">Kripto yüklenemedi: ' + esc(cryptoUi.error) + "</div>"
        : '<div class="sc-empty">Yükleniyor… ' + (cryptoUi.progress ? cryptoUi.progress + " " : "") + "(ilk seferde 50 coinin günlük verisi indirilir)</div>";
      el.cryptoFoot.innerHTML = "";
      return;
    }
    const rows = have.map((it) => ({ code: it.code, name: it.name, s: it.s, m: stockMetrics(cryptoUi.bars[it.s], cryptoUi.quotes[it.s], CRYPTO_OPTS) }));
    buildFilterBar(el.cryptoFilter, () => cryptoUi.filter, (f) => { cryptoUi.filter = f; store("cryptoFilter", f); }, renderCrypto);
    const fActive = stockFilterActive(cryptoUi.filter);
    const fRows = stockFilterRows(rows, cryptoUi.filter);
    setFilterCount(el.cryptoFilter, fRows.length, rows.length, fActive);
    const sorted = stockSort(fRows, cryptoUi.sort.key, cryptoUi.sort.dir);
    const top = el.cryptoBody.scrollTop;
    const left = el.cryptoBody.scrollLeft;
    const head = STOCK_COLS.map((c) => {
      const on = cryptoUi.sort.key === c[0];
      const t = CRYPTO_COL_TEXT[c[0]] || [c[1], c[2]];
      return '<th class="st-th' + (c[3] ? " sc-left" : "") + (on ? " sorted sorted-" + cryptoUi.sort.dir : "") + '" data-cr-sort="' + c[0] + '" title="' + esc(t[1]) + '">' + esc(t[0]) + "</th>";
    }).join("");
    const body = sorted.map((r) => {
      const m = r.m;
      const first = '<td><span class="sc-code">' + esc(r.code) + '</span><span class="sc-name">' + esc(r.name) + "</span></td>";
      if (!m) return '<tr data-cr="' + esc(r.s) + '">' + first + '<td colspan="12" class="flat">Yeterli mum yok</td></tr>';
      const tick = cryptoUi.ticks[r.s] ? " tick-" + cryptoUi.ticks[r.s] : "";
      const rs = m.rsi === null || m.rsi === undefined ? "—" : m.rsi.toFixed(0);
      const macdChip = m.macdSide
        ? '<span class="st-chip ' + (m.macdSide === "Al" ? "up" : m.macdSide === "Sat" ? "down" : "flat") + '" title="MACD − sinyal: ' + fmtPct(m.macd) + '">' + m.macdSide + "</span>"
        : "—";
      const techCls = m.techLabel === "Güçlü Al" || m.techLabel === "Al" ? "up" : m.techLabel === "Bekle" ? "flat" : "down";
      const techChip = m.techLabel ? '<span class="st-chip ' + techCls + '">' + m.techLabel + "</span>" : "—";
      return (
        '<tr data-cr="' + esc(r.s) + '">' + first +
        '<td class="' + stocksDir(m.day) + tick + '">' + fmtPrice(m.price) + "</td>" +
        stocksPctCell(m.day) +
        "<td>" + fmtCompact(m.vol) + "</td><td>" + fmtCompact(m.avgVol) + "</td>" +
        stocksPctCell(m.w) + stocksPctCell(m.m) + stocksPctCell(m.m3) + stocksPctCell(m.m6) + stocksPctCell(m.y) +
        "<td>" + rs + "</td><td>" + macdChip + "</td><td>" + techChip + "</td></tr>"
      );
    }).join("");
    el.cryptoBody.innerHTML = fRows.length
      ? '<table class="sc-table st-table"><thead><tr>' + head + "</tr></thead><tbody>" + body + "</tbody></table>"
      : '<div class="sc-empty">Filtreye uyan coin yok. "Temizle" ile filtreleri kaldırabilirsin.</div>';
    el.cryptoBody.scrollTop = top;
    el.cryptoBody.scrollLeft = left;
    el.cryptoBody.querySelectorAll("[data-cr-sort]").forEach((th) => {
      th.onclick = () => {
        cryptoUi.sort = stockNextSort(cryptoUi.sort, th.dataset.crSort);
        store("cryptoSort", cryptoUi.sort);
        renderCrypto();
      };
    });
    el.cryptoBody.querySelectorAll("[data-cr]").forEach((tr) => {
      tr.onclick = () => {
        closeCrypto();
        selectSymbolByCode(tr.dataset.cr);
      };
    });
    cryptoUi.ticks = {};
    el.cryptoFoot.innerHTML =
      "<span>Kripto · " + sorted.length + " coin</span>" +
      "<span>Fiyat " + (cryptoUi.quotesAt ? new Date(cryptoUi.quotesAt).toLocaleTimeString("tr-TR") : "—") + " · " + (REFRESH_MS / 1000) + " sn'de bir yenilenir</span>" +
      "<span>Mumlar " + (cryptoUi.barsAt ? new Date(cryptoUi.barsAt).toLocaleTimeString("tr-TR") : "—") + "</span>" +
      (cryptoUi.missing ? "<span>" + cryptoUi.missing + " coin alınamadı</span>" : "") +
      (cryptoUi.loading ? "<span>Mumlar yenileniyor…</span>" : "") +
      '<span class="sc-foot-note">Günlük mum (UTC), Yahoo. Dönem değişimleri takvim günüyle. Yatırım tavsiyesi değildir.</span>';
  }

  async function openScanner() {
    closeOtherScreens("scanner");
    el.scannerOverlay.classList.remove("hidden");
    syncNavActive();
    syncScannerControls();
    if (!scanner.data) renderScanner();
    if (!scanner.data || Date.now() - scanner.at > SCAN_STALE_MS) loadScanner();
  }

  function closeScanner(silent) {
    el.scannerOverlay.classList.add("hidden");
    if (!silent) syncNavActive();
  }

  function syncScannerControls() {
    el.scannerTabs.querySelectorAll("[data-sc-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.scTab === scanner.tab);
    });
    el.scannerHideRisen.checked = scanner.hideRisen;
  }

  function setScannerTab(tab) {
    scanner.tab = tab;
    store("scannerTab", tab);
    syncScannerControls();
    renderScanner();
  }

  async function loadScanner() {
    if (scanner.loading) return;
    scanner.loading = true;
    scanner.error = "";
    renderScanner();
    try {
      let data;
      if (useWorkerApi()) {
        data = await fetchScanOnline("XU100", (n, total) => {
          scanner.progress = n + "/" + total;
          if (!scanner.data) renderScanner();
        });
      } else {
        const r = await apiFetch(API + "/api/scan?index=XU100");
        if (!r.ok) {
          let msg = "HTTP " + r.status;
          try { msg = (await r.json()).error || msg; } catch (e2) { /* yoksay */ }
          throw new Error(msg);
        }
        data = await r.json();
      }
      scanner.data = data;
      scanner.rows = (data.items || []).map((it) => ({ code: it.code, name: it.name, sig: scanSignals(it.bars) }));
      scanner.at = Date.now();
    } catch (e) {
      scanner.error = e.message || "bilinmeyen hata";
    } finally {
      scanner.loading = false;
      scanner.progress = "";
    }
    renderScanner();
  }

  function renderScanner() {
    if (stocksOpen()) renderStocks();   // Hisseler ekranı Scanner verisini paylaşır
    if (!el.scannerBody) return;
    if (scanner.loading && !scanner.data) {
      el.scannerBody.innerHTML = '<div class="sc-empty">Taranıyor… ' + (scanner.progress ? scanner.progress + " " : "") + "(ilk seferde 100 hissenin günlük verisi indirilir)</div>";
      el.scannerFoot.innerHTML = "";
      return;
    }
    if (!scanner.data) {
      el.scannerBody.innerHTML = '<div class="sc-empty">Scanner yüklenemedi: ' + esc(scanner.error || "veri yok") + "</div>";
      el.scannerFoot.innerHTML = "";
      return;
    }

    const visible = scanVisible(scanner.rows, scanner.tab, scanner.hideRisen);
    const keys = scanner.tab === "hepsi" ? SCAN_GROUPS.map((g) => g[0]) : [scanner.tab];
    const label = {};
    SCAN_GROUPS.forEach((g) => (label[g[0]] = g[1]));

    if (!visible.length) {
      el.scannerBody.innerHTML = '<div class="sc-empty">Bu koşulları şu an sağlayan hisse yok.</div>';
    } else {
      el.scannerBody.innerHTML =
        '<table class="sc-table"><thead><tr>' +
        '<th class="sc-left">Sembol</th><th>Fiyat</th><th>Gün %</th><th class="sc-left">Sinyal</th>' +
        "<th>Sinyal yaşı</th><th>RSI</th><th>Hacim</th><th>Zirveden</th></tr></thead><tbody>" +
        visible.map((r) => {
          const s = r.sig;
          const shown = keys.filter((k) => s.groups[k]);
          const age = Math.min.apply(null, shown.map((k) => s.groups[k].age));
          return (
            '<tr data-sc="' + esc(r.code) + '">' +
            '<td><span class="sc-code">' + esc(r.code) + '</span><span class="sc-name">' + esc(r.name) + "</span></td>" +
            "<td>" + fmtPrice(s.close) + "</td>" +
            '<td class="' + dirClass(s.changePct) + '">' + fmtPct(s.changePct) + "</td>" +
            '<td class="sc-left">' + shown.map((k) => '<span class="sc-chip">' + esc(label[k]) + "</span>").join("") + "</td>" +
            "<td>" + scanAgeText(age) + "</td>" +
            "<td>" + (s.rsi === null || s.rsi === undefined ? "—" : s.rsi.toFixed(0)) + "</td>" +
            "<td>" + (s.volX === null ? "—" : s.volX.toFixed(1) + "x") + "</td>" +
            "<td>" + fmtPct(s.fromHigh) + "</td>" +
            "</tr>"
          );
        }).join("") +
        "</tbody></table>";
      el.scannerBody.querySelectorAll("[data-sc]").forEach((tr) => {
        tr.onclick = () => {
          closeScanner();
          selectSymbolByCode(tr.dataset.sc);
        };
      });
    }

    const d = scanner.data;
    const counts = SCAN_GROUPS.map((g) => g[1] + " " + scanVisible(scanner.rows, g[0], scanner.hideRisen).length);
    el.scannerFoot.innerHTML =
      "<span>BIST 100 · günlük · " + visible.length + " sonuç · " + d.count + " hisse tarandı</span>" +
      "<span>" + counts.join(" · ") + "</span>" +
      "<span>" + new Date(d.updated * 1000).toLocaleTimeString("tr-TR") + "</span>" +
      (d.missing ? "<span>" + d.missing + " hisse alınamadı</span>" : "") +
      (scanner.loading ? "<span>Yenileniyor…</span>" : "") +
      (scanner.error ? "<span>Yenilenemedi: " + esc(scanner.error) + "</span>" : "") +
      '<span class="sc-foot-note">Günlük mum, Yahoo (gecikmeli). Sinyal yatırım tavsiyesi değildir; eşikler başlangıç değeridir.</span>';
  }

  // ============================================================
  // Bar Replay (geçmişi adım adım oynatma)
  // ============================================================
  function replayMinPos() {
    return Math.min(20, Math.max(0, state.bars.length - 1));
  }

  function toggleReplay() {
    if (state.replay.on) {
      stopReplay();
      return;
    }
    if (state.bars.length < 2) {
      toast("Replay için en az 2 mum içeren bir grafik aç.", true);
      return;
    }
    state.replay.on = true;
    const minP = replayMinPos();
    state.replay.pos = Math.min(state.bars.length - 1, Math.max(minP, Math.floor(state.bars.length * 0.3)));
    state.replay.playing = false;
    el.replayBar.classList.remove("hidden");
    renderReplayBar();
    applyReplaySlice();
  }

  // Replay durumunu kapatir, grafigi yeniden boyamaz
  function endReplay() {
    state.replay.on = false;
    state.replay.playing = false;
    if (state.replay.timer) {
      clearInterval(state.replay.timer);
      state.replay.timer = null;
    }
    el.replayBar.classList.add("hidden");
    el.btnReplay.classList.remove("active");
  }

  function stopReplay() {
    endReplay();
    // Tam veriyi geri yükle
    applyData();
    renderQuotePrice();
  }

  // Replay etiketi: gunlukte "07.12.2026", gun iciinde "07.12.2026 09.55"
  function replayDateLabel(t) {
    if (t === null || t === undefined) return "-";
    const d = detailDate(t);
    const h = detailTime(t);
    return h ? d + " " + h : d;
  }

  function renderReplayBar() {
    const total = state.bars.length;
    if (!total) return;
    const minP = replayMinPos();
    const maxP = Math.max(minP, total - 1);
    const pos = Math.max(minP, Math.min(maxP, state.replay.pos));
    state.replay.pos = pos;
    const bar = state.bars[pos];
    const dateStr = replayDateLabel(bar ? bar[0] : null);
    const $id = (x) => document.getElementById(x);

    if (!el.replayBar.dataset.built) {
      el.replayBar.dataset.built = "1";
      el.replayBar.innerHTML =
        '<span class="rp-title" title="Geçmişi adım adım oynat">⏵ REPLAY</span>' +
        '<button class="rp-btn" id="rpPrev" title="Bir mum geri">◀</button>' +
        '<button class="rp-btn" id="rpPlay" title="Oynat / Duraklat">▶</button>' +
        '<button class="rp-btn" id="rpNext" title="Bir mum ileri">▶</button>' +
        '<div class="rp-sep"></div>' +
        '<input type="range" class="rp-slider" id="rpRange" min="0" max="1" value="0" title="İstediğin muma atla">' +
        '<span class="rp-label" id="rpLabel"></span>' +
        '<select class="rp-speed" id="rpSpeed" title="Oynatma hızı">' +
        [1, 2, 4, 8].map((s) => '<option value="' + s + '">' + s + "×</option>").join("") +
        "</select>" +
        '<div class="rp-sep"></div>' +
        '<button class="rp-btn rp-close-btn" id="rpClose" title="Replay\'i kapat, tam grafiğe dön (Esc)">✕ Kapat</button>';

      $id("rpPrev").onclick = () => stepReplay(-1);
      $id("rpNext").onclick = () => stepReplay(1);
      $id("rpPlay").onclick = toggleReplayPlay;
      $id("rpClose").onclick = stopReplay;

      const rangeEl = $id("rpRange");
      rangeEl.oninput = () => {
        state.replay.pos = parseInt(rangeEl.value, 10);
        applyReplaySlice();
        renderReplayBar();
      };

      $id("rpSpeed").onchange = function () {
        state.replay.speed = parseInt(this.value, 10) || 1;
        if (state.replay.playing) {
          startReplayTimer();
        }
      };
    }

    const playBtn = $id("rpPlay");
    if (playBtn) {
      playBtn.classList.toggle("playing", !!state.replay.playing);
      playBtn.textContent = state.replay.playing ? "❚❚" : "▶";
    }
    const range = $id("rpRange");
    if (range) {
      range.min = String(minP);
      range.max = String(maxP);
      if (document.activeElement !== range) range.value = String(pos);
    }
    const lbl = $id("rpLabel");
    if (lbl) lbl.textContent = dateStr + " · " + (pos + 1) + "/" + total;
    const spd = $id("rpSpeed");
    if (spd && document.activeElement !== spd) spd.value = String(state.replay.speed || 1);
  }

  function toggleReplayPlay() {
    state.replay.playing = !state.replay.playing;
    if (state.replay.playing) {
      // Sona geldiyse baştan başlat
      if (state.replay.pos >= state.bars.length - 1) state.replay.pos = replayMinPos();
      startReplayTimer();
    } else if (state.replay.timer) {
      clearInterval(state.replay.timer);
      state.replay.timer = null;
    }
    renderReplayBar();
  }

  function startReplayTimer() {
    if (state.replay.timer) clearInterval(state.replay.timer);
    const delay = Math.max(60, 600 / (state.replay.speed || 1));
    state.replay.timer = setInterval(() => {
      if (!state.replay.on) return;
      if (state.replay.pos >= state.bars.length - 1) {
        state.replay.playing = false;
        if (state.replay.timer) clearInterval(state.replay.timer);
        state.replay.timer = null;
        renderReplayBar();
        return;
      }
      state.replay.pos++;
      applyReplaySlice();
      renderReplayBar();
    }, delay);
  }

  function stepReplay(delta) {
    if (!state.replay.on) return;
    state.replay.pos = Math.max(replayMinPos(), Math.min(state.bars.length - 1, state.replay.pos + delta));
    applyReplaySlice();
    renderReplayBar();
  }

  // Replay: grafiği sadece pozisyona kadar olan mumlarla besle
  function applyReplaySlice() {
    if (!state.replay.on || !chart || !state.bars.length) return;

    updateToday();
    const upto = state.replay.pos + 1;
    const full = state.bars;
    state.bars = full.slice(0, upto);

    try {
      paintBars();          // sadece seri verilerini boya (fitView haric)
      renderLegend(state.bars[state.bars.length - 1]);
      setOHLC(state.bars[state.bars.length - 1]);
      renderDrawings();
      if (state.compare.length) drawCompare();
      renderQuotePrice();

      // Sağ kenarı sabitle
      chart.timeScale().scrollToRealTime();
    } finally {
      state.bars = full;
    }
  }

  // Sadece seri verilerini boya (applyData'nın fitView'siz hali)
  function paintBars() {
    const bars = state.bars;
    if (!chart || !bars.length || !sMain) return;

    if (state.chartType === "line" || state.chartType === "area") {
      sMain.setData(bars.map((b) => ({ time: b[0], value: b[4] })));
    } else {
      sMain.setData(bars.map((b) => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4] })));
    }

    if (state.indicators.volume && hasVolume(bars)) {
      sVolume.setData(bars.map((b) => ({
        time: b[0], value: b[5] || 0,
        color: b[4] >= b[1] ? COLORS.volUp : COLORS.volDown,
      })));
    } else {
      sVolume.setData([]);
    }

    const cache = {};
    legendMaps = {};
    lastCrosshairBar = null;
    overlayLines.forEach((ln) => {
      if (!cache[ln.id]) cache[ln.id] = visibleIndicator(ln.id, bars);
      const d = cache[ln.id][ln.lineIdx];
      if (d) {
        ln.series.setData(d);
        if (ln.lineIdx === 0) cacheLegendMap(ln.id, d);
      }
    });
    const pcache = {};
    overlayPanes.forEach((p) => {
      if (!pcache[p.id]) pcache[p.id] = visibleIndicator(p.id, bars);
      const sets = pcache[p.id];
      p.series.forEach((s, i) => { if (sets[i]) s.setData(sets[i]); });
    });
    applySignals();
    applySRZones();
  }

  // ============================================================
  // Çizim etkileşimi (tutamaçlar, sürükleme, seçim)
  // ============================================================
  let drawDrag = null;      // { id, pointIdx, startX, startY, origTime, origPrice }
  let drawSelId = null;     // seçili çizim

  function setDrawEditable(on) {
    if (!el.drawLayer) return;
    el.drawLayer.classList.toggle("editable", !!on);
  }

  // Fiyat -> Y pikseli
  function priceToY(price) {
    try {
      const ps = chart.priceScale("right");
      if (ps && ps.priceToCoordinate) {
        const y = ps.priceToCoordinate(price);
        if (y !== null && isFinite(y)) return y;
      }
      // yedek: ana serinin koordinatı
      if (sMain && sMain.priceToCoordinate) return sMain.priceToCoordinate(price);
    } catch (e) { /* yoksay */ }
    return null;
  }

  // Y pikseli -> fiyat
  function yToPrice(y) {
    try {
      const ps = chart.priceScale("right");
      if (ps && ps.coordinateToPrice) {
        const p = ps.coordinateToPrice(y);
        if (p !== null && isFinite(p)) return p;
      }
      if (sMain && sMain.coordinateToPrice) return sMain.coordinateToPrice(y);
    } catch (e) { /* yoksay */ }
    return null;
  }

  // Zaman -> X pikseli
  function timeToX(time) {
    try {
      if (chart.timeScale() && chart.timeScale().timeToCoordinate) {
        const x = chart.timeScale().timeToCoordinate(time);
        if (x !== null && isFinite(x)) return x;
      }
    } catch (e) { /* yoksay */ }
    return null;
  }

  // X pikseli -> zaman
  function xToTime(x) {
    try {
      if (chart.timeScale() && chart.timeScale().coordinateToTime) {
        const t = chart.timeScale().coordinateToTime(x);
        if (t !== null && t !== undefined) return t;
      }
    } catch (e) { /* yoksay */ }
    return null;
  }

  // SVG katmanını çizimlerle senkronize et
  function renderDrawHandles() {
    if (!el.drawLayer || !chart) return;

    const w = el.chartWrap.clientWidth;
    const h = el.chartWrap.clientHeight;
    el.drawLayer.setAttribute("width", w);
    el.drawLayer.setAttribute("height", h);
    el.drawLayer.setAttribute("viewBox", "0 0 " + w + " " + h);

    if (!state.showHandles) {
      el.drawLayer.innerHTML = "";
      return;
    }

    const parts = [];

    state.drawings.filter(isCurDrawing).forEach((d, di) => {
      const isSel = d.id === drawSelId;
      const color = isSel ? "#2962ff" : d.color;

      d.points.forEach((pt, pi) => {
        const x = timeToX(pt.time);
        const y = priceToY(pt.price);
        if (x === null || y === null) return;
        if (x < -20 || x > w + 20 || y < -20 || y > h + 20) return;

        parts.push(
          '<circle class="draw-handle draw-sel" cx="' + x + '" cy="' + y + '" r="9" ' +
          'fill="none" stroke="' + color + '" stroke-width="1.5" opacity="0.35"/>'
        );
        parts.push(
          '<circle class="draw-handle" data-handle-id="' + esc(d.id) + '" data-handle-pt="' + pi + '" ' +
          'cx="' + x + '" cy="' + y + '" r="5" ' +
          'fill="' + color + '" stroke="#fff" stroke-width="1.5"/>'
        );
      });

      // Silme düğmesi (ilk noktanın yanında)
      if (isSel && d.points.length) {
        const x0 = timeToX(d.points[0].time);
        const y0 = priceToY(d.points[0].price);
        if (x0 !== null && y0 !== null) {
          const bx = x0 + 14;
          const by = y0 - 14;
          parts.push(
            '<g class="draw-sel-group">' +
            '<circle class="draw-del" data-del-id="' + esc(d.id) + '" cx="' + bx + '" cy="' + by + '" r="8" ' +
            'fill="#ef5350" stroke="#fff" stroke-width="1.2"/>' +
            '<text class="draw-del" data-del-id="' + esc(d.id) + '" x="' + bx + '" y="' + (by + 3.5) + '" ' +
            'text-anchor="middle" font-size="10" fill="#fff" pointer-events="none">×</text>' +
            "</g>"
          );
        }
      }
      void di;
    });

    el.drawLayer.innerHTML = parts.join("");
    bindDrawHandles();
  }

  function bindDrawHandles() {
    if (!el.drawLayer) return;

    el.drawLayer.querySelectorAll("[data-handle-id]").forEach((node) => {
      node.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        startDrawDrag(ev, node.dataset.handleId, parseInt(node.dataset.handlePt, 10));
      });
    });

    el.drawLayer.querySelectorAll("[data-del-id]").forEach((node) => {
      node.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        deleteDrawing(node.dataset.delId);
      });
    });
  }

  function startDrawDrag(ev, id, pointIdx) {
    const d = state.drawings.find((x) => x.id === id);
    if (!d || !d.points[pointIdx]) return;

    const rect = el.chartWrap.getBoundingClientRect();
    drawSelId = id;
    drawDrag = {
      id: id,
      pointIdx: pointIdx,
      startX: ev.clientX,
      startY: ev.clientY,
      origTime: d.points[pointIdx].time,
      origPrice: d.points[pointIdx].price,
      rect: rect,
    };

    setDrawEditable(true);
    renderDrawHandles();

    window.addEventListener("pointermove", onDrawDragMove);
    window.addEventListener("pointerup", onDrawDragEnd);
    window.addEventListener("pointercancel", onDrawDragEnd);
  }

  function onDrawDragMove(ev) {
    if (!drawDrag) return;
    const d = state.drawings.find((x) => x.id === drawDrag.id);
    if (!d) return;

    const rect = drawDrag.rect;
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;

    const newTime = xToTime(x);
    const newPrice = yToPrice(y);

    if (newTime !== null && newTime !== undefined) d.points[drawDrag.pointIdx].time = newTime;
    if (newPrice !== null && isFinite(newPrice)) d.points[drawDrag.pointIdx].price = newPrice;

    renderDrawings();
    renderDrawHandles();
  }

  function onDrawDragEnd() {
    window.removeEventListener("pointermove", onDrawDragMove);
    window.removeEventListener("pointerup", onDrawDragEnd);
    window.removeEventListener("pointercancel", onDrawDragEnd);
    setDrawEditable(false);
    if (drawDrag) {
      store("drawings", state.drawings);
      drawDrag = null;
      renderDrawings();
      renderDrawHandles();
    }
  }

  function deleteDrawing(id) {
    const i = state.drawings.findIndex((x) => x.id === id);
    if (i < 0) return;
    state.drawings.splice(i, 1);
    if (drawSelId === id) drawSelId = null;
    store("drawings", state.drawings);
    renderDrawings();
    renderDrawHandles();
    toast("Çizim silindi.");
  }

  // Grafiğe tıklayınca bir çizime yakınsa seç (yoksa seçimi kaldır)
  function pickDrawingAt(param) {
    if (!param || !param.point || !state.drawings.length) return null;
    const x = param.point.x;
    const y = param.point.y;
    let best = null;
    let bestDist = 14; // piksel tolerans

    state.drawings.filter(isCurDrawing).forEach((d) => {
      d.points.forEach((pt) => {
        const px = timeToX(pt.time);
        const py = priceToY(pt.price);
        if (px === null || py === null) return;
        const dist = Math.hypot(px - x, py - y);
        if (dist < bestDist) {
          bestDist = dist;
          best = d.id;
        }
      });
    });
    return best;
  }

  // Sık kullanılanlar çubukta, kalanlar "Diğer" menüsünde
  function groupHtml(items, main, current, attr, menuId) {
    const btn = (i) => '<button class="tb-btn' + (i.id === current ? " active" : "") +
      '" ' + attr + '="' + i.id + '">' + i.label + "</button>";
    return items.filter((i) => main.indexOf(i.id) >= 0).map(btn).join("") +
      '<button class="tb-btn more-btn" title="Diğer seçenekler"></button>' +
      '<div class="dropdown more-menu hidden" id="' + menuId + '">' +
      items.filter((i) => main.indexOf(i.id) < 0).map(btn).join("") + "</div>";
  }

  // Seçili olan menüdeyse düğmede adı yazar
  function moreLabel(items, main, current) {
    const sel = items.find((i) => i.id === current);
    return sel && main.indexOf(current) < 0 ? sel.label : "Diğer";
  }

  function syncMoreButtons() {
    [[el.intervalGroup, INTERVALS, MAIN_INTERVALS, state.interval],
     [el.rangeGroup, RANGES, MAIN_RANGES, state.range]].forEach(([g, items, main, cur]) => {
      const b = g.querySelector(".more-btn");
      const label = moreLabel(items, main, cur);
      b.textContent = label + " ▾";
      b.classList.toggle("active", label !== "Diğer");
    });
  }

  function buildButtons() {
    el.intervalGroup.innerHTML =
      groupHtml(INTERVALS, MAIN_INTERVALS, state.interval, "data-interval", "moreIvMenu");
    el.rangeGroup.innerHTML =
      groupHtml(RANGES, MAIN_RANGES, state.range, "data-range", "moreRgMenu");
    [el.intervalGroup, el.rangeGroup].forEach((g) => {
      const menu = g.querySelector(".more-menu");
      g.querySelector(".more-btn").onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(menu);
        menu.classList.toggle("hidden");
      };
      menu.onclick = () => menu.classList.add("hidden");
    });
    syncMoreButtons();

    el.intervalGroup.querySelectorAll("[data-interval]").forEach((b) => {
      b.onclick = () => changeInterval(b.dataset.interval);
    });
    el.rangeGroup.querySelectorAll("[data-range]").forEach((b) => {
      b.onclick = () => changeRange(b.dataset.range);
    });
  }

  function buildIndicatorMenu() {
    let html = "";
    IND_GROUPS.forEach((g) => {
      html += '<div class="dd-section">' + esc(g.label) + "</div>";
      Object.keys(IND_DEFS).forEach((id) => {
        const def = IND_DEFS[id];
        if (def.grp !== g.id) return;
        const on = !!state.indicators[id];
        const hasParams = def.params && def.params.length > 0;

        html +=
          '<div class="dd-item' + (on ? " on" : "") + '" data-ind="' + id + '">' +
          '<span class="dd-check">' + (on ? "✓" : "") + "</span>" +
          '<span class="lg-swatch" style="background:' + def.color + '"></span>' +
          '<span style="flex:1">' + esc(indLabel(id)) + "</span>" +
          (hasParams
            ? '<button class="dd-gear" data-gear="' + id + '" title="Ayarlar">⚙</button>'
            : "") +
          "</div>";

        // Ayar paneli (gizli baslar, ⚙ ile acilir)
        if (hasParams) {
          html +=
            '<div class="dd-params hidden" data-params="' + id + '">' +
            def.params.map((prm) =>
              '<label class="dd-param">' +
              '<span>' + esc(prm.label) + "</span>" +
              '<input type="number" data-param-id="' + id + '" data-param-key="' + prm.key +
              '" value="' + indParams(id)[prm.key] +
              '" min="' + prm.min + '" max="' + prm.max + '" step="' + prm.step + '">' +
              "</label>"
            ).join("") +
            "</div>";
        }
      });
    });
    html += '<div class="dd-hint">Tıkla: aç/kapat · ⚙: periyot ayarı · Seçimler saklanır.</div>';
    el.indicatorMenu.innerHTML = html;

    // Aç/kapat
    el.indicatorMenu.querySelectorAll("[data-ind]").forEach((b) => {
      b.onclick = (ev) => {
        if (ev.target.closest("[data-gear]")) return;
        ev.stopPropagation();
        toggleIndicator(b.dataset.ind);
      };
    });

    // Ayarları aç/kapat
    el.indicatorMenu.querySelectorAll("[data-gear]").forEach((g) => {
      g.onclick = (ev) => {
        ev.stopPropagation();
        const panel = el.indicatorMenu.querySelector('[data-params="' + g.dataset.gear + '"]');
        if (panel) panel.classList.toggle("hidden");
      };
    });

    // Ayar değerleri değişince
    el.indicatorMenu.querySelectorAll("[data-param-key]").forEach((inp) => {
      const apply = () => {
        const id = inp.dataset.paramId;
        const key = inp.dataset.paramKey;
        const def = IND_DEFS[id];
        const prm = def && def.params ? def.params.find((x) => x.key === key) : null;
        let v = parseFloat(inp.value);
        if (!isFinite(v)) {
          if (prm) inp.value = String((state.indParams[id] && state.indParams[id][key]) !== undefined ? state.indParams[id][key] : prm.def);
          return;
        }
        if (prm) {
          if (typeof prm.min === "number" && v < prm.min) v = prm.min;
          if (typeof prm.max === "number" && v > prm.max) v = prm.max;
          inp.value = String(v);
        }
        if (!state.indParams[id]) state.indParams[id] = {};
        state.indParams[id][key] = v;
        store("indParams", state.indParams);
        setupIndicators();
        applyData();
        refreshIndicatorMenu();
      };
      inp.addEventListener("change", apply);
    });
  }

  function refreshIndicatorMenu() {
    el.indicatorMenu.querySelectorAll("[data-ind]").forEach((b) => {
      const id = b.dataset.ind;
      const on = !!state.indicators[id];
      b.classList.toggle("on", on);
      const chk = b.querySelector(".dd-check");
      if (chk) chk.textContent = on ? "✓" : "";
      // Etiketi guncelle (periyot degismis olabilir)
      const labelSpan = b.querySelector('span[style*="flex:1"]') ||
                        b.children[b.children.length - (b.querySelector("[data-gear]") ? 2 : 1)];
      if (labelSpan) labelSpan.textContent = indLabel(id);
    });
  }

  function toggleIndicator(id) {
    state.indicators[id] = !state.indicators[id];
    store("indicators", state.indicators);
    refreshIndicatorMenu();
    setupIndicators();
    applyData();
  }

  // ============================================================
  // Eylemler
  // ============================================================
  function changeInterval(id) {
    if (state.interval === id) return;
    state.interval = id;
    store("interval", id);
    el.intervalGroup.querySelectorAll("[data-interval]").forEach((b) => {
      b.classList.toggle("active", b.dataset.interval === id);
    });
    syncMoreButtons();
    loadBars();
  }

  function changeRange(id) {
    if (state.range === id) return;
    state.range = id;
    store("range", id);
    el.rangeGroup.querySelectorAll("[data-range]").forEach((b) => {
      b.classList.toggle("active", b.dataset.range === id);
    });
    syncMoreButtons();
    loadBars();
  }

  async function selectSymbol(item) {
    if (!item || !item.s) return;
    state.symbol = item.s;
    state.code = item.code || item.s;
    state.name = item.name || "";
    state.sector = item.sector || "";

    if (el.symCode) el.symCode.textContent = state.code;
    if (el.symName) el.symName.textContent = state.name;
    renderFavCurrent();

    state.recent = [item.s].concat((state.recent || []).filter((s) => s !== item.s)).slice(0, MAX_RECENT);
    store("recent", state.recent);
    store("lastSymbol", item.s);

    closeSearch();
    closeDropdowns();
    renderRows();
    await loadBars();
    loadQuotes();
  }

  async function selectSymbolByCode(code) {
    const q = String(code || "").trim().toUpperCase();
    if (!q) return;
    const found = state.symbolMap[q] ||
      state.symbols.find((x) => (x.code || "").toUpperCase() === q) ||
      state.symbols.find((x) => (x.s || "").toUpperCase() === q);
    if (found) { await selectSymbol(found); return; }
    const guess = q.indexOf(".") >= 0 || q.indexOf("=") >= 0 ? q : q + ".IS";
    await selectSymbol({ s: guess, code: q.replace(/\..*$/, ""), name: "", group: "hisse" });
  }

  // ============================================================
  // Favoriler
  // ============================================================
  function isFav(s) {
    return (state.favorites || []).indexOf(s) >= 0;
  }

  // Üst bardaki yıldızı güncelle
  function renderFavCurrent() {
    if (!el.btnFavCurrent) return;
    const on = isFav(state.symbol);
    el.btnFavCurrent.classList.toggle("on", on);
    el.favCurrentIcon.textContent = on ? "★" : "☆";
    el.btnFavCurrent.title = on
      ? "Favorilerden çıkar (" + state.code + ")"
      : "Favorilere ekle (" + state.code + ")";
  }

  function toggleFavorite(s) {
    if (!s) return;
    const i = state.favorites.indexOf(s);
    if (i >= 0) state.favorites.splice(i, 1);
    else state.favorites.push(s);
    store("favorites", state.favorites);
    renderRows();
    renderWlHeader();
    renderFavCurrent();
    loadQuotes();
  }

  // ============================================================
  // İzleme listesi (sağ panel)
  // ============================================================
  function currentList() {
    const mode = state.listMode;
    if (mode === "fav") {
      return state.favorites.map((s) => state.symbolMap[s] || { s: s, code: s.replace(/\..*$/, ""), name: "" });
    }
    if (mode === "recent") {
      return (state.recent || []).map((s) => state.symbolMap[s] || { s: s, code: s.replace(/\..*$/, ""), name: "" });
    }
    const g = state.groups[state.allGroup] || { items: [] };
    return (g.items || []).map((it) => ({ ...it, group: state.allGroup }));
  }

  function renderWlHeader() {
    const names = {
      fav: ["Favorilerim", "★"],
      recent: ["Son bakılanlar", "◷"],
      all: ["Tüm semboller", "☰"],
      portfolio: ["Portföyüm", "₺"],
    };
    const allNames = { hisse: "Hisseler", endeks: "Endeksler", doviz: "Döviz", emtia: "Emtia & Altın", kripto: "Kripto" };
    const entry = names[state.listMode] || ["Liste", "☰"];
    let label = entry[0];
    if (state.listMode === "all") label = allNames[state.allGroup] || label;
    el.wlSelectName.textContent = label;
    el.wlSelectStar.textContent = entry[1];
    el.wlSelectStar.style.color = state.listMode === "fav" ? "var(--warn)" : "var(--text-dim)";

    // sektör filtresi sadece hisse listesinde
    const showSector = state.listMode === "all" && state.allGroup === "hisse";
    el.sectorRow.classList.toggle("hidden", !showSector);

    // portföy özeti sadece portföy modunda
    el.sideFooterBar.classList.toggle("hidden", state.listMode !== "portfolio");

    // alt düğme metni
    const addBtn = el.btnFootAdd;
    if (addBtn) {
      const labelNode = addBtn.lastChild;
      if (state.listMode === "portfolio") {
        addBtn.title = "Portföye hisse ekle";
        if (labelNode) labelNode.nodeValue = " Hisse ekle";
      } else {
        addBtn.title = "Sembol ekle";
        if (labelNode) labelNode.nodeValue = " Sembol ekle";
      }
    }
  }

  function renderRows() {
    // Portföy modunda tamamen ayrı çizim
    if (state.listMode === "portfolio") {
      renderPortfolio();
      return;
    }

    let items = currentList();
    const q = (state.filter || "").trim().toUpperCase();
    if (q) {
      items = items.filter(
        (it) => (it.code || "").toUpperCase().indexOf(q) >= 0 || (it.name || "").toUpperCase().indexOf(q) >= 0
      );
    }

    // Sektör filtresi
    if (state.sectorFilter && state.listMode === "all" && state.allGroup === "hisse") {
      items = items.filter((it) => (it.sector || "") === state.sectorFilter);
    }

    // Sinir yok: 678 sembolun tamami listelenebilir.
    // (Onceden 400 siniri vardi ve THYAO gibi alfabetik olarak sonlarda olan
    //  hisseler listede hic gorunmuyordu.)
    const MAX = 1000;
    const shown = items.slice(0, MAX);

    if (!shown.length) {
      const isFavMode = state.listMode === "fav";
      el.watchRows.innerHTML =
        '<div class="tv-empty">' +
        (isFavMode
          ? '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 3l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.9 6.1 21l1.2-6.5L2.5 9.9 9.1 9z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><br>Liste boş.<br>Aşağıdaki <b>Sembol ekle</b> düğmesiyle<br>sık kullandığın hisseleri ekle.'
          : "Sonuç yok.") +
        "</div>";
      el.wlCount.textContent = "0";
      return;
    }

    const canDrag = state.listMode === "fav" && !q;
    el.watchRows.innerHTML = shown.map((it) => {
      const s = it.s;
      const fav = isFav(s);
      const active = s === state.symbol;
      const qq = state.quotes[s];
      const chgCls = qq ? dirClass(qq.changePct) : "flat";
      const showDel = state.listMode === "fav";

      return (
        '<div class="tv-row' + (active ? " active" : "") + (canDrag ? " draggable" : "") + '"' +
        (canDrag ? ' draggable="true"' : "") + ' data-s="' + esc(s) + '">' +
        '<span class="tv-row-sym">' +
        (canDrag ? '<span class="tv-row-grip" title="Sürükleyip sırala">⋮⋮</span>' : "") +
        '<span class="tv-row-star' + (fav ? " on" : "") + '" data-fav="' + esc(s) + '" title="' +
        (fav ? "Favorilerden çıkar" : "Favorilere ekle") + '">' + (fav ? "★" : "☆") + "</span>" +
        '<span class="tv-row-code">' + esc(it.code) + "</span>" +
        '<span class="tv-row-name">' + esc(it.name) + "</span>" +
        "</span>" +
        '<span class="tv-row-last">' + (qq ? fmtPrice(qq.price) : "—") + "</span>" +
        '<span class="tv-row-chg ' + chgCls + '">' + (qq ? fmtPct(qq.changePct) : "—") + "</span>" +
        (showDel ? '<span class="tv-row-del" data-del="' + esc(s) + '" title="Listeden çıkar">×</span>' : "") +
        "</div>"
      );
    }).join("");

    if (items.length > MAX) {
      el.watchRows.insertAdjacentHTML(
        "beforeend",
        '<div class="tv-empty">+' + NF0.format(items.length - MAX) + " sonuç daha (filtrele)</div>"
      );
    }

    el.wlCount.textContent = NF0.format(items.length);
    bindRows();
  }

  function bindRows() {
    let dragSym = null;
    const clearDragCls = () => {
      el.watchRows.querySelectorAll(".tv-row").forEach((r) => {
        r.classList.remove("dragging", "drag-over-top", "drag-over-bot");
      });
    };
    el.watchRows.querySelectorAll(".tv-row").forEach((n) => {
      n.onclick = (ev) => {
        if (ev.target.closest(".tv-row-grip")) { ev.stopPropagation(); return; }
        const star = ev.target.closest("[data-fav]");
        if (star) { ev.stopPropagation(); toggleFavorite(star.dataset.fav); return; }
        const del = ev.target.closest("[data-del]");
        if (del) { ev.stopPropagation(); toggleFavorite(del.dataset.del); return; }
        const s = n.dataset.s;
        const item = state.symbolMap[s] || { s: s, code: s.replace(/\..*$/, ""), name: "" };
        selectSymbol(item);
      };
      if (!n.classList.contains("draggable")) return;
      n.ondragstart = (ev) => {
        dragSym = n.dataset.s;
        n.classList.add("dragging");
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = "move";
          ev.dataTransfer.setData("text/plain", dragSym);
        }
      };
      n.ondragover = (ev) => {
        if (!dragSym || n.dataset.s === dragSym) return;
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
        const rect = n.getBoundingClientRect();
        const topHalf = ev.clientY < rect.top + rect.height / 2;
        n.classList.toggle("drag-over-top", topHalf);
        n.classList.toggle("drag-over-bot", !topHalf);
      };
      n.ondragleave = () => {
        n.classList.remove("drag-over-top", "drag-over-bot");
      };
      n.ondrop = (ev) => {
        ev.preventDefault();
        const targetSym = n.dataset.s;
        if (!dragSym || !targetSym || dragSym === targetSym) { clearDragCls(); return; }
        const rect = n.getBoundingClientRect();
        const after = ev.clientY >= rect.top + rect.height / 2;
        const favs = (state.favorites || []).slice();
        const fromIdx = favs.indexOf(dragSym);
        if (fromIdx < 0) { clearDragCls(); return; }
        favs.splice(fromIdx, 1);
        let toIdx = favs.indexOf(targetSym);
        if (toIdx < 0) { clearDragCls(); return; }
        if (after) toIdx += 1;
        favs.splice(toIdx, 0, dragSym);
        state.favorites = favs;
        store("favorites", favs);
        dragSym = null;
        renderRows();
      };
      n.ondragend = () => {
        dragSym = null;
        clearDragCls();
      };
    });
  }

  // ============================================================
  // Açılır menüler
  // ============================================================
  function renderWlDropdown() {
    const favCount = (state.favorites || []).length;
    const recCount = (state.recent || []).length;
    const gcount = (id) => ((state.groups[id] || {}).items || []).length;

    el.wlDropdown.innerHTML =
      '<div class="tv-dd-label">Listeler</div>' +
      ddItem("fav", "★", "Favorilerim", favCount) +
      ddItem("recent", "◷", "Son bakılanlar", recCount) +
      ddItem("portfolio", "₺", "Portföyüm", (state.portfolio || []).length) +
      '<div class="tv-dd-sep"></div>' +
      '<div class="tv-dd-label">Tüm semboller</div>' +
      ddItem("all:hisse", "☰", "Hisseler", gcount("hisse")) +
      ddItem("all:endeks", "☰", "Endeksler", gcount("endeks")) +
      ddItem("all:doviz", "☰", "Döviz", gcount("doviz")) +
      ddItem("all:emtia", "☰", "Emtia & Altın", gcount("emtia")) +
      ddItem("all:kripto", "☰", "Kripto", gcount("kripto"));

    el.wlDropdown.querySelectorAll("[data-list]").forEach((n) => {
      n.onclick = () => {
        const v = n.dataset.list;
        if (v.indexOf("all:") === 0) {
          state.listMode = "all";
          state.allGroup = v.substring(4);
        } else state.listMode = v;
        store("listMode", state.listMode);
        store("allGroup", state.allGroup);
        closeDropdowns();
        renderWlHeader();
        renderRows();
        loadListQuotes();
      };
    });
  }

  function ddItem(value, icon, label, count) {
    const current =
      (value.indexOf("all:") === 0 && state.listMode === "all" && state.allGroup === value.substring(4)) ||
      (value === state.listMode && value.indexOf("all:") !== 0);
    return (
      '<div class="tv-dd-item' + (current ? " on" : "") + '" data-list="' + value + '">' +
      '<span style="width:12px;text-align:center;opacity:.75">' + icon + "</span>" +
      "<span>" + esc(label) + "</span>" +
      '<span class="tv-dd-count">' + NF0.format(count) + "</span></div>"
    );
  }

  function renderWlMenu() {
    el.wlMenuDropdown.innerHTML =
      '<div class="tv-dd-item" data-act="add">＋  Sembol ekle</div>' +
      '<div class="tv-dd-item" data-act="clearFilter">Filtreyi temizle</div>' +
      '<div class="tv-dd-sep"></div>' +
      '<div class="tv-dd-item danger" data-act="clearList">Bu listeyi boşalt</div>';

    el.wlMenuDropdown.querySelectorAll("[data-act]").forEach((n) => {
      n.onclick = () => {
        const act = n.dataset.act;
        closeDropdowns();
        if (act === "add") focusSearch();
        else if (act === "clearFilter") {
          state.filter = "";
          el.sideFilter.value = "";
          el.btnFilterClear.classList.add("hidden");
          renderRows();
        } else if (act === "clearList") {
          clearCurrentList();
        }
      };
    });
  }

  function clearCurrentList() {
    if (state.listMode === "fav") {
      if (!state.favorites.length) return;
      if (!confirm("Tüm favoriler silinsin mi?")) return;
      state.favorites = [];
      store("favorites", []);
    } else if (state.listMode === "recent") {
      state.recent = [];
      store("recent", []);
    } else {
      return; // "Tüm semboller" silinemez
    }
    renderRows();
    renderWlHeader();
    renderFavCurrent();
  }

  function closeDropdowns() {
    hideFixedMenu(el.wlDropdown);
    hideFixedMenu(el.wlMenuDropdown);
  }

  function focusSearch() {
    el.searchInput.focus();
    el.searchInput.select();
    renderSearch(el.searchInput.value);
  }

  // ============================================================
  // Arama (üst bar)
  // ============================================================
  function searchSymbols(q) {
    q = (q || "").trim().toUpperCase();
    if (!q) return [];
    const starts = [];
    const contains = [];
    for (let i = 0; i < state.symbols.length; i++) {
      const it = state.symbols[i];
      const code = (it.code || "").toUpperCase();
      const name = (it.name || "").toUpperCase();
      if (code === q) starts.unshift(it);
      else if (code.startsWith(q)) starts.push(it);
      else if (name.indexOf(q) >= 0) contains.push(it);
      if (starts.length + contains.length > 120) break;
    }
    return starts.concat(contains).slice(0, 40);
  }

  function closeSearch() {
    el.searchResults.classList.add("hidden");
    el.searchResults.innerHTML = "";
    state.searchIdx = -1;
    state.searchList = [];
  }

  function renderSearch(q) {
    const list = searchSymbols(q);
    state.searchList = list;
    state.searchIdx = -1;

    if (!list.length) {
      if (!q || !q.trim()) { closeSearch(); return; }
      el.searchResults.innerHTML =
        '<div class="sr-empty">Sonuç yok. Enter ile “' + esc(q) + '” kodunu doğrudan dene.</div>';
      el.searchResults.classList.remove("hidden");
      return;
    }

    const tagOf = (g) =>
      g === "hisse" ? "hisse" : g === "endeks" ? "endeks" : g === "doviz" ? "döviz" : g === "emtia" ? "emtia" : "kripto";

    el.searchResults.innerHTML = list.map((it, i) => {
      const fav = isFav(it.s);
      return (
        '<div class="sr-item" data-idx="' + i + '">' +
        '<span class="sr-fav' + (fav ? " on" : "") + '" data-fav="' + esc(it.s) + '" title="Favorilere ekle/çıkar">' +
        (fav ? "★" : "☆") + "</span>" +
        '<span class="sr-code">' + esc(it.code) + "</span>" +
        '<span class="sr-name">' + esc(it.name) + "</span>" +
        '<span class="sr-tag">' + tagOf(it.group) + "</span></div>"
      );
    }).join("");

    el.searchResults.querySelectorAll(".sr-item").forEach((n) => {
      n.onclick = (ev) => {
        const star = ev.target.closest("[data-fav]");
        if (star) {
          ev.stopPropagation();
          toggleFavorite(star.dataset.fav);
          const on = isFav(star.dataset.fav);
          star.textContent = on ? "★" : "☆";
          star.classList.toggle("on", on);
          return;
        }
        selectSymbol(state.searchList[parseInt(n.dataset.idx, 10)]);
      };
    });

    el.searchResults.classList.remove("hidden");
  }

  function moveSearchSel(delta) {
    const items = el.searchResults.querySelectorAll(".sr-item");
    if (!items.length) return;
    state.searchIdx += delta;
    if (state.searchIdx < 0) state.searchIdx = items.length - 1;
    if (state.searchIdx >= items.length) state.searchIdx = 0;
    items.forEach((n, i) => n.classList.toggle("active", i === state.searchIdx));
    items[state.searchIdx].scrollIntoView({ block: "nearest" });
  }

  // ============================================================
  // Tema / ölçek / panel
  // ============================================================
  function applyTheme() {
    document.body.classList.toggle("theme-dark", isDark());
    document.body.classList.toggle("theme-light", !isDark());
    if (chart) chart.applyOptions(chartUpdateOptions());
    store("theme", state.theme);
  }

  function toggleScale() {
    state.logScale = !state.logScale;
    el.btnScale.classList.toggle("active", state.logScale);
    if (chart) chart.applyOptions(chartUpdateOptions());
    store("logScale", state.logScale);
  }

  function showPortfolio() {
    state.listMode = "portfolio";
    store("listMode", state.listMode);
    if (!state.sidebar) toggleSidebar();
    renderWlHeader();
    renderRows();
  }

  function toggleSidebar() {
    state.sidebar = !state.sidebar;
    el.sidebar.classList.toggle("collapsed", !state.sidebar);
    el.btnSidebar.classList.toggle("active", state.sidebar);
    store("sidebar", state.sidebar);
    requestAnimationFrame(sizeChart);
    setTimeout(sizeChart, 50);
    setTimeout(sizeChart, 220);
  }

  // ============================================================
  // Olaylar
  // ============================================================
  let searchTimer = null;

  function bindEvents() {
    el.searchInput.addEventListener("input", function () {
      clearTimeout(searchTimer);
      const v = this.value;
      searchTimer = setTimeout(() => renderSearch(v), 90);
    });

    el.searchInput.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); moveSearchSel(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); moveSearchSel(-1); }
      else if (e.key === "Enter") {
        e.preventDefault();
        if (state.searchIdx >= 0 && state.searchList[state.searchIdx]) {
          selectSymbol(state.searchList[state.searchIdx]);
        } else if (state.searchList.length) {
          selectSymbol(state.searchList[0]);
        } else if (this.value.trim()) {
          selectSymbolByCode(this.value.trim());
        }
        this.value = "";
      } else if (e.key === "Escape") {
        closeSearch();
        this.blur();
      }
    });

    el.searchInput.addEventListener("focus", function () {
      if (this.value.trim()) renderSearch(this.value);
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest("#searchBox")) closeSearch();
      if (!e.target.closest("#indicatorGroup")) el.indicatorMenu.classList.add("hidden");
      if (!e.target.closest(".tv-head")) closeDropdowns();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const ae = document.activeElement;
        const tag = ae ? ae.tagName : "";
        if (tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA" && !(ae && ae.isContentEditable)) {
          e.preventDefault();
          focusSearch();
        }
      }
      // Ctrl+Shift+S -> ekran görüntüsü
      if (e.ctrlKey && e.shiftKey && (e.key === "S" || e.key === "s")) {
        e.preventDefault();
        takeScreenshot();
      }
      // F -> tam ekran (input odakli degilse)
      if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.altKey) {
        const tag = document.activeElement ? document.activeElement.tagName : "";
        if (tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") {
          e.preventDefault();
          toggleFullscreen();
        }
      }
      // Esc -> üstteki katmanı kapat, sonra çizim/menü
      if (e.key === "Escape") {
        // 1) Izgara açıksa kapat
        if (el.gridOverlay && !el.gridOverlay.classList.contains("hidden")) {
          closeGrid();
          return;
        }
        // 2) Isı haritası açıksa kapat
        if (el.heatmapOverlay && !el.heatmapOverlay.classList.contains("hidden")) {
          closeHeatmap();
          return;
        }
        // 1b) Risk hesaplayıcı açıksa kapat
        if (el.riskOverlay && !el.riskOverlay.classList.contains("hidden")) {
          closeRisk();
          return;
        }
        // 2a) Mum detayı açıksa kapat
        if (detailOpen()) {
          closeDetail();
          return;
        }
        // 2a1) Veri raporu açıksa kapat
        if (dataOpen()) {
          closeData();
          return;
        }
        // 2a1b) Haberler açıksa kapat
        if (newsOpen()) {
          closeNews();
          return;
        }
        // 2a1c) Portföy sayfası / işlem modalı açıksa kapat
        if (el.pfTxModal && !el.pfTxModal.classList.contains("hidden")) {
          closePfTxModal();
          return;
        }
        if (portfolioOpen()) {
          closePortfolioPage();
          return;
        }
        // 2a3) Kripto açıksa kapat
        if (cryptoOpen()) {
          closeCrypto();
          return;
        }
        // 2a2) Hisseler açıksa kapat
        if (stocksOpen()) {
          closeStocks();
          return;
        }
        // 2b) Scanner açıksa kapat
        if (el.scannerOverlay && !el.scannerOverlay.classList.contains("hidden")) {
          closeScanner();
          return;
        }
        // 3) Replay açıksa kapat
        if (state.replay.on) {
          stopReplay();
          return;
        }
        // 4) Çizim aracı / taslak
        if (state.drawTool !== "none") {
          setDrawTool("none");
        } else if (state.drawDraft) {
          state.drawDraft = null;
          renderDrawings();
        }
        closeAllMenus(null);
      }
    });

    // üst çubuk
    el.btnIndicators.onclick = (e) => {
      e.stopPropagation();
      el.indicatorMenu.classList.toggle("hidden");
      refreshIndicatorMenu();
    };
    el.btnScale.onclick = toggleScale;

    // Temettü düzeltmesi aç/kapat
    if (el.btnAdjust) {
      el.btnAdjust.onclick = () => {
        state.adjust = !state.adjust;
        store("adjust", state.adjust);
        el.btnAdjust.classList.toggle("active", state.adjust);
        toast(state.adjust ? "Temettü düzeltmesi AÇIK (adjclose)" : "Temettü düzeltmesi KAPALI (ham fiyat)");
        loadBars();
      };
    }
    el.btnTheme.onclick = () => { state.theme = isDark() ? "light" : "dark"; applyTheme(); };
    el.btnRefresh.onclick = () => loadBars();
    if (el.btnShot) el.btnShot.onclick = takeScreenshot;

    // --- ısı haritası ---
    if (el.btnHeatmap) el.btnHeatmap.onclick = openHeatmap;
    document.querySelectorAll("[data-hm-index]").forEach((b) => {
      b.onclick = () => setHeatmapIndex(b.dataset.hmIndex);
    });
    if (el.btnHeatmapClose) el.btnHeatmapClose.onclick = closeHeatmap;
    if (el.btnHeatmapBack) el.btnHeatmapBack.onclick = closeHeatmap;
    if (el.backupFile) {
      el.backupFile.onchange = () => {
        const f = el.backupFile.files && el.backupFile.files[0];
        el.backupFile.value = "";
        importBackup(f);
      };
    }
    if (el.btnRisk) el.btnRisk.onclick = openRisk;
    if (el.btnRiskClose) el.btnRiskClose.onclick = closeRisk;
    if (el.btnRiskBack) el.btnRiskBack.onclick = closeRisk;
    ["riskCapital", "riskPct", "riskEntry", "riskStop", "riskTarget", "riskComm"].forEach((id) => {
      if (el[id]) el[id].oninput = renderRisk;
    });
    document.querySelectorAll("[data-risk-stop]").forEach((b) => {
      b.onclick = () => setRiskStopPct(parseFloat(b.dataset.riskStop));
    });
    if (el.btnDetail) el.btnDetail.onclick = openDetail;
    if (el.btnDetailClose) el.btnDetailClose.onclick = closeDetail;
    if (el.btnDetailBack) el.btnDetailBack.onclick = closeDetail;
    if (el.btnData) el.btnData.onclick = openData;
    if (el.btnDataClose) el.btnDataClose.onclick = closeData;
    if (el.btnDataBack) el.btnDataBack.onclick = closeData;
    if (el.btnDataRefresh) el.btnDataRefresh.onclick = () => loadDataReport(true);
    if (el.btnDataCopy) el.btnDataCopy.onclick = copyDataReport;
    if (el.btnNews) el.btnNews.onclick = openNews;
    if (el.btnNewsClose) el.btnNewsClose.onclick = closeNews;
    if (el.btnNewsBack) el.btnNewsBack.onclick = closeNews;
    if (el.btnNewsRefresh) el.btnNewsRefresh.onclick = () => loadNews(true);
    if (el.newsTabs) {
      el.newsTabs.querySelectorAll("[data-nw-tab]").forEach((b) => {
        b.onclick = () => {
          newsState.tab = b.dataset.nwTab;
          newsState.q = "";
          if (el.newsSearch) el.newsSearch.value = "";
          loadNews(false);
        };
      });
    }
    const runNewsSearch = () => {
      newsState.q = (el.newsSearch ? el.newsSearch.value : "").trim();
      loadNews(true);
    };
    if (el.btnNewsSearchGo) el.btnNewsSearchGo.onclick = runNewsSearch;
    if (el.newsSearch) {
      el.newsSearch.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); runNewsSearch(); } };
      el.newsSearch.oninput = () => syncNewsTabs();
    }
    if (el.btnNewsSearchClear) {
      el.btnNewsSearchClear.onclick = () => {
        newsState.q = "";
        if (el.newsSearch) el.newsSearch.value = "";
        loadNews(false);
      };
    }
    if (el.detailNewest) {
      el.detailNewest.onchange = () => {
        detailNewestFirst = el.detailNewest.checked;
        store("detailNewestFirst", detailNewestFirst);
        renderDetail();
      };
    }
    if (el.btnCrypto) el.btnCrypto.onclick = openCrypto;
    if (el.btnCryptoClose) el.btnCryptoClose.onclick = closeCrypto;
    if (el.btnCryptoBack) el.btnCryptoBack.onclick = closeCrypto;
    if (el.btnCryptoRefresh) el.btnCryptoRefresh.onclick = () => { cryptoLoadBars(true); cryptoRefreshQuotes(); };
    if (el.btnStocks) el.btnStocks.onclick = openStocks;
    if (el.btnStocksClose) el.btnStocksClose.onclick = closeStocks;
    if (el.btnStocksBack) el.btnStocksBack.onclick = closeStocks;
    if (el.btnStocksRefresh) {
      el.btnStocksRefresh.onclick = () => {
        if (stocks.index === "FAV") stocksFavLoad(true);
        else loadScanner();
        stocksRefreshQuotes();
      };
    }
    if (el.stocksTabs) {
      el.stocksTabs.querySelectorAll("[data-st-index]").forEach((b) => {
        b.onclick = () => setStocksIndex(b.dataset.stIndex);
      });
    }
    if (el.btnScanner) el.btnScanner.onclick = openScanner;
    if (el.btnScannerClose) el.btnScannerClose.onclick = closeScanner;
    if (el.btnScannerBack) el.btnScannerBack.onclick = closeScanner;
    if (el.btnScannerRefresh) el.btnScannerRefresh.onclick = loadScanner;
    if (el.scannerTabs) {
      el.scannerTabs.querySelectorAll("[data-sc-tab]").forEach((b) => {
        b.onclick = () => setScannerTab(b.dataset.scTab);
      });
    }
    if (el.scannerHideRisen) {
      el.scannerHideRisen.onchange = () => {
        scanner.hideRisen = el.scannerHideRisen.checked;
        store("scannerHideRisen", scanner.hideRisen);
        renderScanner();
      };
    }

    // --- çoklu grafik ızgarası ---
    if (el.btnGrid) el.btnGrid.onclick = openGrid;
    if (el.btnGridClose) el.btnGridClose.onclick = closeGrid;
    if (el.btnGridBack) el.btnGridBack.onclick = closeGrid;
    if (el.gridLayout) {
      el.gridLayout.addEventListener("change", function () {
        buildGrid(parseInt(this.value, 10) || 4);
      });
    }

    // --- bar replay ---
    if (el.btnReplay) {
      el.btnReplay.onclick = () => {
        closeOtherScreens(null);
        syncNavActive();
        toggleReplay();
        el.btnReplay.classList.toggle("active", state.replay.on);
      };
    }

    // --- grafik tipi ---
    if (el.btnChartType) {
      el.btnChartType.onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(el.typeMenu);
        renderTypeMenu();
        el.typeMenu.classList.toggle("hidden");
      };
    }
    if (el.btnSignal) {
      el.btnSignal.onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(el.signalMenu);
        renderSignalMenu();
        el.signalMenu.classList.toggle("hidden");
      };
    }

    // --- tam ekran ---
    if (el.btnFullscreen) el.btnFullscreen.onclick = toggleFullscreen;
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);

    // --- CSV dışa aktarma ---
    if (el.btnExport) {
      el.btnExport.onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(el.exportMenu);
        renderExportMenu();
        el.exportMenu.classList.toggle("hidden");
      };
    }

    // --- alarmlar ---
    if (el.btnAlerts) {
      el.btnAlerts.onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(el.alertsMenu);
        renderAlerts();
        el.alertsMenu.classList.toggle("hidden");
      };
    }

    // --- çizim araçları ---
    document.querySelectorAll(".draw-btn[data-tool]").forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        setDrawTool(b.dataset.tool);
      };
    });

    if (el.btnDrawUndo) el.btnDrawUndo.onclick = undoDrawing;
    if (el.btnDrawClear) el.btnDrawClear.onclick = clearDrawings;
    if (el.btnDrawToggle) {
      el.btnDrawToggle.onclick = () => {
        el.drawBar.classList.toggle("collapsed");
        store("drawCollapsed", el.drawBar.classList.contains("collapsed"));
        sizeChart();
      };
    }

    // --- sektör filtresi ---
    if (el.sectorSelect) {
      el.sectorSelect.addEventListener("change", function () {
        state.sectorFilter = this.value;
        renderRows();
      });
    }

    // üst bardaki "favorilere ekle" yıldızı
    if (el.btnFavCurrent) {
      el.btnFavCurrent.onclick = (e) => {
        e.stopPropagation();
        if (!state.symbol) return;
        toggleFavorite(state.symbol);
      };
    }

    // sağ panel
    el.btnSidebar.onclick = toggleSidebar;
    if (el.btnLogout) el.btnLogout.onclick = connLogout;
    if (el.btnChartView) {
      el.btnChartView.onclick = () => {
        closeOtherScreens(null);
        syncNavActive();
      };
    }
    el.btnPortfolio.onclick = openPortfolioPage;

    // --- özel portföy sayfası ---
    if (el.btnPfClose) el.btnPfClose.onclick = closePortfolioPage;
    if (el.btnPfBack) el.btnPfBack.onclick = closePortfolioPage;
    if (el.btnPfRefresh) {
      el.btnPfRefresh.onclick = () => {
        loadPortfolioPrices();
        loadPortfolioHistory(true);
      };
    }
    if (el.btnPfPrivacy) {
      el.btnPfPrivacy.onclick = () => {
        pfPage.hide = !pfPage.hide;
        store("pfHide", pfPage.hide);
        renderPortfolioPage();
      };
    }
    if (el.btnPfAddTx) el.btnPfAddTx.onclick = () => openPfTxModal("buy", "");
    if (el.pfTabs) {
      el.pfTabs.querySelectorAll("[data-pf-tab]").forEach((b) => {
        b.onclick = () => {
          pfPage.tab = b.dataset.pfTab;
          renderPortfolioPage();
        };
      });
    }
    if (el.btnPfTxClose) el.btnPfTxClose.onclick = closePfTxModal;
    if (el.btnPfTxCancel) el.btnPfTxCancel.onclick = closePfTxModal;
    if (el.pfTxModal) {
      el.pfTxModal.onclick = (ev) => { if (ev.target === el.pfTxModal) closePfTxModal(); };
    }
    if (el.pfTxModeSeg) {
      el.pfTxModeSeg.querySelectorAll("[data-tx-mode]").forEach((b) => {
        b.onclick = () => {
          pfPage.modalMode = b.dataset.txMode;
          syncPfTxModalMode();
        };
      });
    }
    if (el.pfTxSym) {
      el.pfTxSym.addEventListener("change", () => {
        if (pfPage.modalMode === "edit") return;
        const code = String(el.pfTxSym.value || "").trim().toUpperCase().replace(/\.IS$/, "");
        const item = state.symbolMap[code + ".IS"] || state.symbols.find((x) => (x.code || "").toUpperCase() === code);
        if (item) {
          const q = state.pfPrices[item.s] || state.quotes[item.s];
          if (q && typeof q.price === "number" && !el.pfTxPrice.value) el.pfTxPrice.value = String(q.price);
        }
      });
    }
    if (el.pfTxForm) el.pfTxForm.onsubmit = submitPfTxModal;
    window.addEventListener("resize", debounce(() => {
      if (portfolioOpen()) {
        const cv = document.getElementById("pfCanvas");
        if (cv) drawPortfolioChart(cv, document.getElementById("pfChartTip"));
      }
    }, 120));

    el.btnWlSelect.onclick = (e) => {
      e.stopPropagation();
      hideFixedMenu(el.wlMenuDropdown);
      renderWlDropdown();
      if (el.wlDropdown.classList.contains("hidden")) {
        placeFixedMenu(el.wlDropdown, el.btnWlSelect, false);
      } else {
        hideFixedMenu(el.wlDropdown);
      }
    };

    el.btnWlMenu.onclick = (e) => {
      e.stopPropagation();
      hideFixedMenu(el.wlDropdown);
      renderWlMenu();
      if (el.wlMenuDropdown.classList.contains("hidden")) {
        placeFixedMenu(el.wlMenuDropdown, el.btnWlMenu, true);
      } else {
        hideFixedMenu(el.wlMenuDropdown);
      }
    };

    el.btnAddSymbol.onclick = focusSearch;
    // Alt düğme: portföy modunda hisse ekler, diğerlerinde sembol arar
    if (el.btnFootAdd) {
      el.btnFootAdd.onclick = () => {
        if (state.listMode === "portfolio") openPortfolioAdd();
        else focusSearch();
      };
    }

    el.sideFilter.addEventListener("input", debounce(function () {
      state.filter = this.value;
      el.btnFilterClear.classList.toggle("hidden", !this.value);
      renderRows();
    }, 120));

    el.btnFilterClear.addEventListener("click", () => {
      state.filter = "";
      el.sideFilter.value = "";
      el.btnFilterClear.classList.add("hidden");
      renderRows();
    });

    // ---- otomatik yenileme ----
    // Ana grafik: 15 sn'lik dongu (bkz. autoRefresh)
    window.setInterval(autoRefresh, REFRESH_MS);

    // Ekranda acik olan diger bolumler: grafikle ayni sure (isi haritasi 2 turda bir = 30 sn)
    let visibleTick = 0;
    window.setInterval(() => refreshVisible(++visibleTick), REFRESH_MS);

    // Izleme listesi ve kripto listesi fiyatlari: grafikle ayni sure
    window.setInterval(() => {
      if (document.hidden) return;
      if (state.favorites.length || state.recent.length) loadQuotes();
      loadListQuotes();
    }, REFRESH_MS);

    // Sekmeye geri donuldugunde hemen tazele
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        refreshSilently();
        loadQuotes();
        loadListQuotes();
      }
    });
  }

  // Intraday: her 15 sn'de mum + fiyat.
  // Gunluk/haftalik/aylik: her 15 sn'de fiyat, her 30 sn'de son mum da.
  let refreshTick = 0;
  async function autoRefresh() {
    if (state.loading || document.hidden) return;
    refreshTick++;
    // Gün içi: her turda mum; gün/hafta/ay: iki turda bir mum. Fiyat HER turda /api/quotes'tan (liste ile aynı kaynak)
    const intraday = ["1d", "1wk", "1mo"].indexOf(state.interval) < 0;
    if (intraday || refreshTick % 2 === 0) await refreshSilently();
    await refreshQuoteOnly();
  }

  // Yalniz ekranda acik olan bolumleri tazele
  function refreshVisible(tick) {
    if (document.hidden) return;
    if (!el.heatmapOverlay.classList.contains("hidden") && tick % 2 === 0) loadHeatmap(true);
    if (el.detailOverlay && !el.detailOverlay.classList.contains("hidden")) renderDetail();
    if (!el.gridOverlay.classList.contains("hidden")) gridCharts.forEach((g) => loadGridChart(g, true));
    if (state.compare.length && !state.replay.on && !state.loading) loadCompareBars(true);
    if ((state.listMode === "portfolio" && state.sidebar) || portfolioOpen()) loadPortfolioPrices();
  }

  // Sadece fiyat/degisim tazele
  async function refreshQuoteOnly() {
    if (!state.symbol) return;
    const seq = state.reqSeq;
    try {
      const r = await apiFetch(API + "/api/quotes?symbols=" + encodeURIComponent(state.symbol));
      if (!r.ok) return;
      const d = await r.json();
      const q = (d.quotes || [])[0];
      if (!q || q.error || seq !== state.reqSeq) return;
      shareQuote(q);
      renderQuote();
      renderRows();
    } catch (e) {
      /* sessiz */
    }
  }

  async function refreshSilently() {
    // Replay sirasinda yenileme yok: gelecek mumlar gorunmemeli
    if (state.replay.on) return;
    const seq = state.reqSeq;
    try {
      const url =
        barsUrl(state.symbol, state.interval, state.range);
      const r = await apiFetch(url);
      if (!r.ok) return;
      const d = await r.json();
      if (!d.bars || !d.bars.length) return;
      // Beklerken sembol/aralik degistiyse veya Replay acildiysa yaniti at
      if (seq !== state.reqSeq || state.replay.on) return;
      state.bars = d.bars;
      state.warmup = d.warmup || [];
      state.quote = d.quote || {};
      state.meta = d.meta || {};
      applyData({ keepView: true });
      renderQuote();
    } catch (e) { /* sessiz */ }
  }

  // ============================================================
  // Başlat
  // ============================================================
  function migrateIndicators(saved) {
    const merged = { volume: true, sma50: true };
    const alias = { ma: "sma21", ema: "ema50" };
    // Bozuk veri (null, sayi, dizi) gelirse varsayilanlarla devam et
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return merged;
    Object.keys(saved).forEach((k) => {
      const key = alias[k] || k;
      if (IND_DEFS[key]) merged[key] = !!saved[k];
    });
    return merged;
  }

  async function boot() {
    cacheDom();
    await connInit();   // online: Worker adresi/parola + sunucudaki ayarlar (yerelde hicbir sey yapmaz)

    // --- kayitli tercihler ---
    // Her deger tip kontrolunden gecirilir: eski surum kalintisi veya bozuk
    // localStorage verisi uygulamanin cokmesine yol acmamali.
    if (store("indicators")) state.indicators = migrateIndicators(store("indicators"));

    // Gosterge parametreleri: { id: { key: sayi } } — sadece gecerli olanlari al
    const savedParams = store("indParams");
    state.indParams = {};
    if (savedParams && typeof savedParams === "object" && !Array.isArray(savedParams)) {
      Object.keys(savedParams).forEach((id) => {
        const def = IND_DEFS[id];
        const row = savedParams[id];
        if (!def || !def.params || !row || typeof row !== "object") return;
        const clean = {};
        def.params.forEach((prm) => {
          const v = row[prm.key];
          if (typeof v === "number" && isFinite(v) && v >= prm.min && v <= prm.max) clean[prm.key] = v;
        });
        if (Object.keys(clean).length) state.indParams[id] = clean;
      });
    }

    const IV_OK = INTERVALS.map((i) => i.id);
    const RG_OK = RANGES.map((r) => r.id);
    const savedIv = store("interval");
    if (typeof savedIv === "string" && IV_OK.indexOf(savedIv) >= 0) state.interval = savedIv;
    detailNewestFirst = store("detailNewestFirst") === true;
    const savedScTab = store("scannerTab");
    if (["hepsi", "yeni", "hacim", "sikisma", "dip"].indexOf(savedScTab) >= 0) scanner.tab = savedScTab;
    if (store("scannerHideRisen") === false) scanner.hideRisen = false;
    stocks.filter = loadFilter("stocksFilter");
    cryptoUi.filter = loadFilter("cryptoFilter");
    const savedCrSort = store("cryptoSort");
    if (savedCrSort && STOCK_COLS.some((c) => c[0] === savedCrSort.key) && ["asc", "desc"].indexOf(savedCrSort.dir) >= 0) cryptoUi.sort = savedCrSort;
    const savedStIdx = store("stocksIndex");
    if (["XU030", "XU100", "FAV"].indexOf(savedStIdx) >= 0) stocks.index = savedStIdx;
    const savedStView = store("stocksView");
    if (STOCK_VIEW_TABS.some((t) => t[0] === savedStView)) stocks.view = savedStView;
    const savedStSort = store("stocksSort");
    if (savedStSort && stockCols().some((c) => c[0] === savedStSort.key) && ["asc", "desc"].indexOf(savedStSort.dir) >= 0) stocks.sort = savedStSort;
    const savedHm = store("heatmapIndex");
    if (["XU030", "XU100"].indexOf(savedHm) >= 0) heatmapIndex = savedHm;

    const savedRg = store("range");
    if (typeof savedRg === "string" && RG_OK.indexOf(savedRg) >= 0) state.range = savedRg;

    const savedTheme = store("theme");
    if (savedTheme === "dark" || savedTheme === "light") state.theme = savedTheme;

    const LIST_OK = ["fav", "recent", "all", "portfolio"];
    const savedList = store("listMode");
    if (typeof savedList === "string" && LIST_OK.indexOf(savedList) >= 0) state.listMode = savedList;

    const savedGroup = store("allGroup");
    if (typeof savedGroup === "string" && ["hisse", "endeks", "doviz", "emtia", "kripto"].indexOf(savedGroup) >= 0) {
      state.allGroup = savedGroup;
    }

    const savedType = store("chartType");
    if (typeof savedType === "string" && CHART_TYPES.some((t) => t.id === savedType)) {
      state.chartType = savedType;
    }
    const savedSig = store("signalMode");
    if (typeof savedSig === "string" && SIGNAL_MODES.some((m) => m.id === savedSig)) {
      state.signalMode = savedSig;
    }

    const sl = store("logScale");
    if (sl !== null && sl !== undefined) state.logScale = !!sl;
    const sad = store("adjust");
    if (sad !== null && sad !== undefined) state.adjust = !!sad;
    const ss = store("sidebar");
    if (ss !== null && ss !== undefined) state.sidebar = !!ss;

    // Diziler: tip kontrolu + eleman temizligi
    state.favorites = cleanStrArray(store("favorites"));
    state.recent = cleanStrArray(store("recent"));
    state.drawings = asArray(store("drawings")).filter(function (d) {
      return d && typeof d === "object" && typeof d.type === "string" && Array.isArray(d.points);
    });
    state.alerts = asArray(store("alerts"))
      .filter(function (a) {
        return a && typeof a === "object" && typeof a.s === "string" &&
               typeof a.price === "number" && isFinite(a.price);
      })
      .map(function (a) {
        return { ...a, active: a.active !== false, triggered: !!a.triggered };
      });
    state.portfolio = asArray(store("portfolio")).filter(function (h) {
      return h && typeof h === "object" && typeof h.s === "string" &&
             typeof h.qty === "number" && h.qty > 0 &&
             typeof h.cost === "number" && h.cost > 0;
    });
    state.pfRealized = asArray(store("pfRealized")).filter(function (r) {
      return r && typeof r === "object" && typeof r.s === "string" &&
             typeof r.qty === "number" && r.qty > 0 && typeof r.sellPrice === "number";
    });
    state.pfTxs = asArray(store("pfTxs")).filter(function (t) {
      return t && typeof t === "object" && typeof t.s === "string" &&
             typeof t.qty === "number" && t.qty > 0 && typeof t.price === "number" && typeof t.date === "string";
    });
    pfPage.hide = store("pfHide") === true;

    applyTheme();
    el.btnScale.classList.toggle("active", state.logScale);
    el.sidebar.classList.toggle("collapsed", !state.sidebar);
    if (el.btnSidebar) el.btnSidebar.classList.toggle("active", state.sidebar);
    if (el.btnPanelClose) el.btnPanelClose.onclick = toggleSidebar;
    if (el.drawBar && store("drawCollapsed")) el.drawBar.classList.add("collapsed");

    buildChart();
    buildButtons();
    buildIndicatorMenu();
    renderTypeMenu();
    renderSignalMenu();
    bindEvents();

    // yeni ozelliklerin ust cubuk baglantilari
    if (el.btnCompare) {
      el.btnCompare.onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(el.compareMenu);
        renderCompareMenu();
        el.compareMenu.classList.toggle("hidden");
      };
    }

    // disari tiklayinca tum menuleri kapat
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#headNav") && !e.target.closest("#chartbar") &&
          !e.target.closest(".tv-head") && !e.target.closest("#compareChips")) {
        closeAllMenus(null);
      }
    });

    try {
      await loadSymbols();
    } catch (e) {
      showError("Sembol listesi yüklenemedi: " + e.message);
      return;
    }

    // sektor listesini doldur
    buildSectorOptions();
    populatePfSymList();

    const lastSym = store("lastSymbol");
    const start = (lastSym && state.symbolMap[lastSym]) ||
                  state.symbolMap["ASELS.IS"] ||
                  state.symbols[0];
    if (start) {
      state.symbol = start.s;
      state.code = start.code;
      state.name = start.name;
      state.sector = start.sector || "";
    }

    renderWlHeader();
    renderRows();
    renderFavCurrent();
    setupIndicators();
    await loadBars();
    loadQuotes();
    loadListQuotes();
    loadPortfolioPrices();
    loadTvRatings();       // TradingView derecelendirmesi (arka planda)
    renderAlerts();
    renderChips();

    // Alarm kontrolu: 15 sn'de bir
    window.setInterval(checkAlerts, 15000);

    setTimeout(sizeChart, 400);
    setTimeout(sizeChart, 1200);
    window.addEventListener("load", () => { sizeChart(); setTimeout(sizeChart, 150); });
  }

  // Sektor select seceneklerini doldur
  function buildSectorOptions() {
    if (!el.sectorSelect) return;
    const counts = {};
    ((state.groups["hisse"] || {}).items || []).forEach((it) => {
      const s = it.sector;
      if (s) counts[s] = (counts[s] || 0) + 1;
    });

    const items = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    el.sectorSelect.innerHTML =
      '<option value="">Tüm sektörler (' + (((state.groups["hisse"] || {}).items || []).length) + ")</option>" +
      items.map((s) => {
        const label = SECTOR_TR[s] || s;
        return '<option value="' + esc(s) + '">' + esc(label) + " (" + counts[s] + ")</option>";
      }).join("");
  }

  // ============================================================
  // Masaüstü MCP Köprüsü (window.BORSA_API — yalnız desktop sürümünde)
  // ============================================================
  if (isDesktop) {
    function closeAllOverlays() {
      try { closeGrid(); } catch (e) { /* yoksay */ }
      try { closeHeatmap(); } catch (e) { /* yoksay */ }
      try { closeRisk(); } catch (e) { /* yoksay */ }
      try { closeDetail(); } catch (e) { /* yoksay */ }
      try { closeData(); } catch (e) { /* yoksay */ }
      try { closeNews(); } catch (e) { /* yoksay */ }
      try { closeCrypto(); } catch (e) { /* yoksay */ }
      try { closeStocks(); } catch (e) { /* yoksay */ }
      try { closeScanner(); } catch (e) { /* yoksay */ }
      try { closePortfolioPage(); } catch (e) { /* yoksay */ }
    }

    function resolveBarTime(t) {
      const bars = state.bars || [];
      if (!bars.length) return t;
      if (t === undefined || t === null || t === "last") return bars[bars.length - 1][0];
      if (t === "first") return bars[0][0];
      if (typeof t === "number" && t < 0 && Math.abs(t) < bars.length) {
        return bars[Math.max(0, bars.length - 1 + Math.trunc(t))][0];
      }
      // Birebir eslesme varsa dogrudan don
      for (let i = 0; i < bars.length; i++) {
        if (bars[i][0] === t) return bars[i][0];
      }
      // Gunluk metin tarih ("YYYY-MM-DD") icin en yakin mum
      if (typeof t === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t) && typeof bars[0][0] === "string") {
        let best = bars[bars.length - 1][0];
        for (let i = 0; i < bars.length; i++) {
          if (bars[i][0] >= t) { best = bars[i][0]; break; }
        }
        return best;
      }
      return bars[bars.length - 1][0];
    }

    window.BORSA_API = {
      getState() {
        const bars = state.bars || [];
        const lastBar = bars.length ? bars[bars.length - 1] : null;
        return {
          symbol: state.symbol,
          code: state.code,
          name: state.name,
          sector: state.sector || "",
          interval: state.interval,
          range: state.range,
          chartType: state.chartType,
          signalMode: state.signalMode,
          indicators: Object.keys(state.indicators || {}).filter((k) => state.indicators[k]),
          drawings: state.drawings.filter(isCurDrawing),
          favorites: (state.favorites || []).slice(),
          portfolio: (state.portfolio || []).slice(),
          alerts: (state.alerts || []).slice(),
          quote: state.quote || null,
          barsCount: bars.length,
          firstBarTime: bars.length ? bars[0][0] : null,
          lastBar: lastBar,
        };
      },

      async openSymbol(codeOrSym, interval, range) {
        closeAllOverlays();
        const ivOk = INTERVALS.map((i) => i.id);
        const rgOk = RANGES.map((r) => r.id);
        if (interval && ivOk.indexOf(interval) >= 0 && interval !== state.interval) {
          state.interval = interval;
          store("interval", interval);
          el.intervalGroup.querySelectorAll("[data-interval]").forEach((b) => {
            b.classList.toggle("active", b.dataset.interval === interval);
          });
          syncMoreButtons();
        }
        if (range && rgOk.indexOf(range) >= 0 && range !== state.range) {
          state.range = range;
          store("range", range);
          el.rangeGroup.querySelectorAll("[data-range]").forEach((b) => {
            b.classList.toggle("active", b.dataset.range === range);
          });
          syncMoreButtons();
        }
        if (codeOrSym) {
          await selectSymbolByCode(codeOrSym);
        } else {
          await loadBars();
        }
        return {
          ok: true,
          symbol: state.symbol,
          code: state.code,
          name: state.name,
          interval: state.interval,
          range: state.range,
          quote: state.quote || null,
          barsCount: (state.bars || []).length,
        };
      },

      addDrawings(list, opts) {
        if (!Array.isArray(list)) return { ok: false, error: "drawings dizisi gerekli" };
        if (!state.bars || !state.bars.length) return { ok: false, error: "Acik grafikte mum yok" };
        if (opts && opts.clearFirst) {
          state.drawings = state.drawings.filter((d) => !isCurDrawing(d));
        }
        let added = 0;
        list.forEach((raw) => {
          if (!raw || typeof raw !== "object") return;
          const type = String(raw.type || "hline").toLowerCase();
          if (!DRAW_TOOLS[type]) return;
          const color = typeof raw.color === "string" && raw.color ? raw.color : (DRAW_COLORS[type] || "#2962ff");
          let pts = [];
          if (type === "hline") {
            const pr = Number(raw.price !== undefined ? raw.price : (raw.points && raw.points[0] && raw.points[0].price));
            if (!isFinite(pr) || pr <= 0) return;
            pts = [{ time: resolveBarTime("last"), price: pr }];
          } else {
            if (!Array.isArray(raw.points) || raw.points.length < 2) return;
            for (let i = 0; i < 2; i++) {
              const p = raw.points[i];
              const pr = Number(p && p.price);
              if (!isFinite(pr) || pr <= 0) return;
              pts.push({ time: resolveBarTime(p.time), price: pr });
            }
          }
          const item = {
            id: "d" + Date.now() + Math.random().toString(36).slice(2, 6),
            symbol: state.symbol,
            type: type,
            points: pts,
            color: color,
          };
          if (typeof raw.label === "string" && raw.label.trim()) item.label = raw.label.trim().slice(0, 40);
          if (typeof raw.lineWidth === "number" && raw.lineWidth >= 1 && raw.lineWidth <= 4) item.lineWidth = raw.lineWidth;
          if (raw.lineStyle === "solid" || raw.lineStyle === "dashed") item.lineStyle = raw.lineStyle;
          state.drawings.push(item);
          added++;
        });
        state.drawDraft = null;
        store("drawings", state.drawings);
        renderDrawings();
        return {
          ok: true,
          symbol: state.symbol,
          added: added,
          totalForSymbol: state.drawings.filter(isCurDrawing).length,
        };
      },

      clearDrawings() {
        const before = state.drawings.filter(isCurDrawing).length;
        state.drawings = state.drawings.filter((d) => !isCurDrawing(d));
        state.drawDraft = null;
        store("drawings", state.drawings);
        renderDrawings();
        return { ok: true, symbol: state.symbol, removed: before };
      },

      setIndicator(id, enabled, params) {
        const def = IND_DEFS[id];
        if (!def) return { ok: false, error: "Bilinmeyen gosterge: " + id, available: Object.keys(IND_DEFS) };
        if (enabled !== undefined && enabled !== null) state.indicators[id] = !!enabled;
        else state.indicators[id] = true;
        if (params && typeof params === "object" && def.params) {
          if (!state.indParams[id]) state.indParams[id] = {};
          def.params.forEach((prm) => {
            if (params[prm.key] !== undefined) {
              let v = Number(params[prm.key]);
              if (isFinite(v)) {
                if (typeof prm.min === "number" && v < prm.min) v = prm.min;
                if (typeof prm.max === "number" && v > prm.max) v = prm.max;
                state.indParams[id][prm.key] = v;
              }
            }
          });
          store("indParams", state.indParams);
        }
        store("indicators", state.indicators);
        refreshIndicatorMenu();
        setupIndicators();
        applyData();
        return { ok: true, id: id, enabled: !!state.indicators[id], params: indParams(id) };
      },

      setSignalMode(mode) {
        setSignalMode(mode || "off");
        return { ok: true, signalMode: state.signalMode };
      },

      async openPanel(panel) {
        const p = String(panel || "chart").toLowerCase();
        closeAllOverlays();
        if (p === "stocks") openStocks();
        else if (p === "heatmap") await openHeatmap();
        else if (p === "news") openNews();
        else if (p === "scanner") openScanner();
        else if (p === "data") openData();
        else if (p === "grid") await openGrid();
        else if (p === "portfolio") openPortfolioPage();
        return { ok: true, panel: p };
      },

      addAlert(codeOrSym, price, dir) {
        const pr = Number(price);
        if (!isFinite(pr) || pr <= 0) return { ok: false, error: "Gecersiz fiyat" };
        const q = String(codeOrSym || state.code || "").trim().toUpperCase();
        const item = state.symbolMap[q] || state.symbolMap[q + ".IS"] ||
          state.symbols.find((x) => (x.code || "").toUpperCase() === q) ||
          { s: q.indexOf(".") >= 0 || q.indexOf("=") >= 0 ? q : q + ".IS", code: q.replace(/\..*$/, "") };
        const cur = (state.quotes[item.s] && state.quotes[item.s].price) || (item.s === state.symbol && state.quote && state.quote.price) || pr;
        const d = dir === "above" || dir === "below" ? dir : (pr < cur ? "below" : "above");
        const alertObj = {
          id: "a" + Date.now() + Math.random().toString(36).slice(2, 6),
          s: item.s, code: item.code, price: pr, dir: d, active: true, triggered: false,
        };
        state.alerts.push(alertObj);
        store("alerts", state.alerts);
        renderAlerts();
        toast("Alarm eklendi: " + item.code + " " + (d === "above" ? "≥" : "≤") + " " + fmtPrice(pr));
        return { ok: true, alert: alertObj };
      },

      async getDataReport() {
        await loadDataReport(true);
        return { ok: true, symbol: state.symbol, text: dataState.text || "" };
      },
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
