import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import vm from "node:vm";

globalThis.crypto ??= webcrypto;
const worker = await readFile(new URL("../worker/worker.js", import.meta.url), "utf8");
const { __test: t } = await import("data:text/javascript;base64," + Buffer.from(worker).toString("base64"));
const records = new Map();
const env = { GRAFIK_KV: {
  async get(k) { return records.get(k) ?? null; },
  async put(k, v) { records.set(k, v); },
} };

await t.statePut(env, { baseRev: 0, data: {
  favorites: ["ASELS.IS", "BTC-USD"],
  portfolio: [{ id: "p1", s: "ASELS.IS", qty: 10, cost: 100 }, { id: "p2", s: "BTC-USD", qty: 1, cost: 20 }],
} });
assert.equal((await t.mobilKvGet(env, "portfolio"))[0].qty, 10);
assert.equal((await t.mobilTrade(env, { mode: "sell", symbol: "ASELS", qty: 4, price: 120 })).status, 200);
assert.equal((await t.mobilKvGet(env, "portfolio"))[0].qty, 6);
assert.equal((await t.mobilKvGet(env, "realized"))[0].realizedPnL, 80);
assert.equal((await t.mobilTrade(env, { mode: "sell", symbol: "ASELS", qty: 7, price: 120 })).status, 400);
assert.equal((await t.mobilKvGet(env, "realized")).length, 1);
await t.mobilTrade(env, { mode: "buy", symbol: "ASELS", qty: 2, price: 140 });
assert.equal((await t.mobilKvGet(env, "portfolio"))[0].cost, 110);
await t.mobilKvPost(env, "watchlist", { items: [{ symbol: "ASELS", note: "test" }] });
assert.equal((await t.mobilKvGet(env, "watchlist"))[0].note, "test");
await t.mobilKvPost(env, "portfolio", { positions: [{ symbol: "ASELS", qty: 5, cost: 100 }] });
assert.ok((await t.stateGet(env)).data.portfolio.some((p) => p.s === "BTC-USD"));

const mobile = await readFile(new URL("../mobil/mobil.js", import.meta.url), "utf8");
const rsi = vm.runInNewContext(mobile.slice(mobile.indexOf("function calcRSI("), mobile.indexOf("function calcMACD(")) + ";calcRSI");
assert.equal(rsi(Array(30).fill(10)).at(-1), 50);
assert.equal(rsi(Array.from({ length: 30 }, (_, i) => i)).at(-1), 100);
assert.equal(rsi(Array.from({ length: 30 }, (_, i) => 30 - i)).at(-1), 0);
const cmpSource = mobile.slice(mobile.indexOf("function cmpSVG("), mobile.indexOf("const trendTxt"));
const cmp = vm.runInNewContext(cmpSource + ";cmpSVG", {
  trDay: (t) => new Date(t * 1000).toISOString().slice(0, 10),
  CH: 190, CW: 358, CMP_COL: ["blue", "red"], pct: String,
});
const candle = (day, close) => ({ time: Date.parse("2026-01-" + day + "T12:00:00Z") / 1000, close });
const compared = cmp(
  { d: { candles: [candle("01", 10), candle("02", 20), candle("03", 30)] } },
  { d: { candles: [candle("01", 20), candle("03", 40)] } }, 10
);
assert.equal(compared.m, 2);
assert.equal(compared.ra[1], 200);
assert.equal(compared.rb[1], 100);
console.log("Portföy, satış, takip, RSI ve tarih eşleştirme kontrolleri başarılı.");
