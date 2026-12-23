(function () {
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const ASSETS = {
    QXV:  { price: 0.0421, chg: 6.4,  vol: 18400000,    icon: "Q",  color: "#7c3aed", net: "QXV" },
    wQXV: { price: 0.0421, chg: 6.4,  vol: 4100000,     icon: "W",  color: "#a78bfa", net: "QXV-wrapped" },
    BTC:  { price: 97420,  chg: 1.2,  vol: 2100000000,  icon: "\u20BF", color: "#f7931a", net: "Bitcoin" },
    ETH:  { price: 3410,   chg: -0.8, vol: 980000000,   icon: "\u039E", color: "#627eea", net: "Ethereum" },
    SOL:  { price: 142.6,  chg: 3.1,  vol: 410000000,   icon: "S",  color: "#14f195", net: "Solana" },
    TON:  { price: 5.84,   chg: -2.3, vol: 96000000,    icon: "T",  color: "#0098ea", net: "TON" },
    ADA:  { price: 0.78,   chg: 2.1,  vol: 240000000,   icon: "A",  color: "#0033ad", net: "Cardano" },
    DOT:  { price: 7.42,   chg: -1.4, vol: 180000000,   icon: "D",  color: "#e6007a", net: "Polkadot" },
    AVAX: { price: 38.9,   chg: 4.7,  vol: 320000000,   icon: "V",  color: "#e84142", net: "Avalanche" },
    MATIC:{ price: 0.92,   chg: 1.8,  vol: 290000000,   icon: "M",  color: "#8247e5", net: "Polygon" },
    BNB:  { price: 612,    chg: 0.4,  vol: 1400000000,  icon: "B",  color: "#f3ba2f", net: "BNB Chain" },
    TRX:  { price: 0.142,  chg: -0.6, vol: 410000000,   icon: "T",  color: "#ff0013", net: "TRON" },
    NEAR: { price: 5.21,   chg: 3.8,  vol: 210000000,   icon: "N",  color: "#000",    net: "NEAR" },
    APT:  { price: 9.84,   chg: 5.2,  vol: 180000000,   icon: "A",  color: "#3b66f0", net: "Aptos" },
    USDT: { price: 1.0,    chg: 0.01, vol: 3400000000,  icon: "\u20AE", color: "#26a17b", net: "Tether" },
    USDC: { price: 1.0,    chg: 0.0,  vol: 820000000,   icon: "$",  color: "#2775ca", net: "USD Coin" },
  };
  const PORTFOLIO = { QXV: 12450, wQXV: 500, BTC: 0.0312, ETH: 0.48, SOL: 12.5, TON: 180, ADA: 420, DOT: 55, AVAX: 8.2, MATIC: 340, BNB: 0.18, USDT: 320, USDC: 180 };
  function spark(seed, n) { const r = mulberry32(seed); const pts = []; let v = 50; for (let i = 0; i < n; i++) { v += (r() - 0.48) * 8; v = Math.max(8, Math.min(92, v)); pts.push(v); } return pts; }
  function candles(seed, n) { const r = mulberry32(seed); const out = []; let p = 100; for (let i = 0; i < n; i++) { const o = p, c = p + (r() - 0.47) * 4, h = Math.max(o, c) + r() * 1.5, l = Math.min(o, c) - r() * 1.5; out.push({ o, h, l, c }); p = c; } return out; }
  function orderbook(mid, seed) { const r = mulberry32(seed); const bids = [], asks = []; let bp = mid * 0.999, ap = mid * 1.001; for (let i = 0; i < 10; i++) { bids.push({ price: bp, size: +(r() * 40 + 2).toFixed(2) }); asks.push({ price: ap, size: +(r() * 40 + 2).toFixed(2) }); bp *= 0.9985; ap *= 1.0015; } return { bids, asks }; }
  function fmtUsd(v) { return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 }); }
  function fmtNum(v) { return v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 2 }); }
  const HEIRS = [{ name: "@мама", share: 40, verified: true }, { name: "@брат", share: 30, verified: true }, { name: "@друг_алекс", share: 30, verified: false }];
  const CAPSULES = [{ to: "@дочь", amount: 10000, date: "2035-09-01", note: "На 18-летие", status: "locked" }, { to: "@жена", amount: 5000, date: "2027-02-14", note: "Годовщина", status: "locked" }];
  const TRUSTED = [{ name: "@брат", key: "a1b2…c3d4", added: "2026-11-15" }, { name: "@друг_алекс", key: "e5f6…g7h8", added: "2026-12-01" }];
  window.DEMO = { ASSETS, PORTFOLIO, spark, candles, orderbook, fmtUsd, fmtNum, HEIRS, CAPSULES, TRUSTED };
})();
