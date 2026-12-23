// demo-data.js — simulated market data. The chain is Stage 0; this is the ONLY
// source of "market" numbers. When qxv-core RPC is live, replace these functions
// with RPC calls — the UI will not change.
(function () {
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const ASSETS = {
    QXV:  { price: 0.0421, chg: 6.4,  vol: 18400000,    icon: "Q",  color: "#7c3aed" },
    wQXV: { price: 0.0421, chg: 6.4,  vol: 4100000,     icon: "W",  color: "#a78bfa" },
    BTC:  { price: 97420,  chg: 1.2,  vol: 2100000000,  icon: "\u20BF", color: "#f7931a" },
    ETH:  { price: 3410,   chg: -0.8, vol: 980000000,   icon: "\u039E", color: "#627eea" },
    SOL:  { price: 142.6,  chg: 3.1,  vol: 410000000,   icon: "S",  color: "#14f195" },
    TON:  { price: 5.84,   chg: -2.3, vol: 96000000,    icon: "T",  color: "#0098ea" },
    USDT: { price: 1.0,    chg: 0.01, vol: 3400000000,  icon: "\u20AE", color: "#26a17b" },
    USDC: { price: 1.0,    chg: 0.0,  vol: 820000000,   icon: "$",  color: "#2775ca" },
  };
  const PORTFOLIO = { QXV: 12450, wQXV: 500, BTC: 0.0312, ETH: 0.48, SOL: 12.5, USDT: 320 };
  function spark(seed, n) { const r = mulberry32(seed); const pts = []; let v = 50; for (let i = 0; i < n; i++) { v += (r() - 0.48) * 8; v = Math.max(8, Math.min(92, v)); pts.push(v); } return pts; }
  function candles(seed, n) { const r = mulberry32(seed); const out = []; let p = 100; for (let i = 0; i < n; i++) { const o = p, c = p + (r() - 0.47) * 4, h = Math.max(o, c) + r() * 1.5, l = Math.min(o, c) - r() * 1.5; out.push({ o, h, l, c }); p = c; } return out; }
  function orderbook(mid, seed) { const r = mulberry32(seed); const bids = [], asks = []; let bp = mid * 0.999, ap = mid * 1.001; for (let i = 0; i < 10; i++) { bids.push({ price: bp, size: +(r() * 40 + 2).toFixed(2) }); asks.push({ price: ap, size: +(r() * 40 + 2).toFixed(2) }); bp *= 0.9985; ap *= 1.0015; } return { bids, asks }; }
  function fmtUsd(v) { return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 }); }
  function fmtNum(v) { return v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 2 }); }
  window.DEMO = { ASSETS, PORTFOLIO, spark, candles, orderbook, fmtUsd, fmtNum };
})();
