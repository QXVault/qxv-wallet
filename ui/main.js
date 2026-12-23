const inv = window.__TAURI__.core.invoke;
const $ = (id) => document.getElementById(id);
let pending = null;
let history = JSON.parse(localStorage.getItem("qxv_history") || "[]");
let hidden = new Set(JSON.parse(localStorage.getItem("qxv_hidden") || "[]"));
let custom = JSON.parse(localStorage.getItem("qxv_custom") || "[]");
let trSide = "buy";
let trPairSym = "QXV";

function toast(msg, kind) { const t = $("toast"); t.textContent = msg; t.className = "toast show " + (kind || ""); clearTimeout(t._h); t._h = setTimeout(() => { t.className = "toast"; }, 4000); }
async function copy(text) { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; t.className = "sr-only"; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); } toast("Скопировано", "ok"); }
function sparkSvg(seed, w, h, color) { const pts = DEMO.spark(seed, 24); const max = Math.max(...pts), min = Math.min(...pts); const d = pts.map((p, i) => (i ? "L" : "M") + (i * w / (pts.length - 1)).toFixed(1) + "," + (h - ((p - min) / (max - min || 1)) * h).toFixed(1)).join(" "); return `<svg class="asset-spark" viewBox="0 0 ${w} ${h}"><path d="${d}" stroke="${color}"/></svg>`; }
function chgSpan(v) { return `<span class="${v >= 0 ? "up" : "down"}">${v >= 0 ? "+" : ""}${v.toFixed(2)}%</span>`; }
function allTokens() { return Object.keys(DEMO.ASSETS).concat(custom.map((c) => c.sym)); }
function priceOf(sym) { return DEMO.ASSETS[sym] ? DEMO.ASSETS[sym].price : (custom.find((c) => c.sym === sym) || {}).price || 0; }
function iconOf(sym) { const a = DEMO.ASSETS[sym]; const c = custom.find((x) => x.sym === sym); return { icon: a ? a.icon : (c ? c.sym[0] : "?"), color: a ? a.color : "#64748b" }; }
function holdings() { const h = Object.assign({}, DEMO.PORTFOLIO); custom.forEach((c) => { if (c.own) h[c.sym] = c.own; }); return h; }

function renderTicker() {
  const items = Object.keys(DEMO.ASSETS).filter((s) => s !== "wQXV").map((s) => { const a = DEMO.ASSETS[s]; return `<span class="tk"><b>${s}/USDT</b> ${DEMO.fmtUsd(a.price)} ${chgSpan(a.chg)}</span>`; }).join("");
  $("ticker").innerHTML = items + items;
}

function renderPortfolio() {
  const hold = holdings();
  const rows = Object.keys(hold).filter((s) => !hidden.has(s));
  const total = rows.reduce((sum, s) => sum + hold[s] * priceOf(s), 0);
  $("totalUsd").textContent = DEMO.fmtUsd(total);
  $("totalQxv").textContent = "≈ " + DEMO.fmtNum(total / priceOf("QXV")) + " QXV";
  let acc = 0; const segs = [];
  rows.forEach((s) => { const share = (hold[s] * priceOf(s) / (total || 1)) * 360; segs.push(`${iconOf(s).color} ${acc}deg ${acc + share}deg`); acc += share; });
  $("donut").style.background = `conic-gradient(${segs.join(",")})`;
  $("assetList").innerHTML = rows.map((s, i) => { const ic = iconOf(s), p = priceOf(s), v = hold[s] * p; return `<div class="asset-row"><div class="asset-ico" style="background:${ic.color}">${ic.icon}</div><div class="asset-info"><strong>${s}</strong><span class="muted xs">${DEMO.fmtUsd(p)}</span></div>${sparkSvg(1000 + i * 7, 80, 28, ic.color)}<div class="asset-right"><span>${DEMO.fmtNum(v)}</span><span class="muted xs">${DEMO.fmtNum(hold[s])} ${s}</span></div><div class="asset-acts">${s === "wQXV" ? `<button class="btn ghost small" data-bridge="1">Мост</button>` : ""}<button class="icon-btn" data-hide="${s}" title="Скрыть">×</button></div></div>`; }).join("") || '<p class="muted xs">Все активы скрыты</p>';
  document.querySelectorAll("[data-hide]").forEach((b) => b.addEventListener("click", () => { hidden.add(b.dataset.hide); localStorage.setItem("qxv_hidden", JSON.stringify([...hidden])); renderPortfolio(); }));
  document.querySelectorAll("[data-bridge]").forEach((b) => b.addEventListener("click", openBridge));
}

function renderMarkets() {
  const q = $("mkSearch").value.toUpperCase();
  const syms = ["QXV", "BTC", "ETH", "SOL", "TON", "wQXV", "USDT", "USDC"].filter((s) => s.includes(q));
  $("mkBody").innerHTML = syms.map((s, i) => { const a = DEMO.ASSETS[s]; return `<div class="mk-row" data-pair="${s}"><span class="mk-pair"><div class="asset-ico" style="width:32px;height:32px;font-size:14px;background:${a.color}">${a.icon}</div>${s}/USDT</span><span>${DEMO.fmtUsd(a.price)}</span><span>${chgSpan(a.chg)}</span><span class="muted">${(a.vol / 1e6).toFixed(1)}M</span><span>${sparkSvg(2000 + i * 13, 100, 30, a.chg >= 0 ? "#10b981" : "#ef4444")}</span></div>`; }).join("");
  document.querySelectorAll(".mk-row").forEach((r) => r.addEventListener("click", () => { trPairSym = r.dataset.pair; showTab("trade"); }));
}

function drawCandles() {
  const cv = $("candles"), ctx = cv.getContext("2d");
  const cs = DEMO.candles(trPairSym.charCodeAt(0) * 97 + trPairSym.length, 60);
  const W = cv.width, H = cv.height, pad = 28;
  const hi = Math.max(...cs.map((c) => c.h)), lo = Math.min(...cs.map((c) => c.l));
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "#232b45"; ctx.fillStyle = "#5a6380"; ctx.font = "10px Consolas";
  for (let g = 0; g <= 4; g++) { const y = pad / 2 + (H - pad) * g / 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W - pad, y); ctx.stroke(); ctx.fillText((hi - (hi - lo) * g / 4).toFixed(2), W - pad + 4, y + 3); }
  const cw = (W - pad) / cs.length;
  cs.forEach((c, i) => { const x = i * cw + cw / 2, up = c.c >= c.o; ctx.strokeStyle = ctx.fillStyle = up ? "#10b981" : "#ef4444"; const y = (v) => pad / 2 + (hi - v) / (hi - lo) * (H - pad); ctx.beginPath(); ctx.moveTo(x, y(c.h)); ctx.lineTo(x, y(c.l)); ctx.stroke(); ctx.fillRect(x - cw * 0.32, Math.min(y(c.o), y(c.c)), cw * 0.64, Math.max(1, Math.abs(y(c.o) - y(c.c)))); });
}

function renderTrade() {
  const a = DEMO.ASSETS[trPairSym] || { price: 1, chg: 0 };
  $("trPrice").textContent = DEMO.fmtUsd(a.price);
  $("trChg").innerHTML = chgSpan(a.chg);
  $("trMid").textContent = DEMO.fmtUsd(a.price);
  $("trMid").className = "ob-mid " + (a.chg >= 0 ? "up" : "down");
  const ob = DEMO.orderbook(a.price, trPairSym.length * 31);
  const maxS = Math.max(...ob.bids.map((r) => r.size), ...ob.asks.map((r) => r.size));
  $("obAsks").innerHTML = ob.asks.slice().reverse().map((r) => `<div class="ob-row ask"><span class="bar" style="width:${r.size / maxS * 100}%"></span><span>${r.price.toFixed(4)}</span><span>${r.size}</span></div>`).join("");
  $("obBids").innerHTML = ob.bids.map((r) => `<div class="ob-row bid"><span class="bar" style="width:${r.size / maxS * 100}%"></span><span>${r.price.toFixed(4)}</span><span>${r.size}</span></div>`).join("");
  $("trPriceIn").value = a.price.toFixed(4);
  drawCandles();
}

function openBridge() {
  $("modal2Body").innerHTML = `<h3>Мост wQXV <span class="chip">демо</span></h3><p class="muted xs">QXV ↔ wQXV 1:1. На сети — lock/mint через qxv-bridge + STARK proof-of-reserves.</p><div class="row" style="margin-top:14px"><button class="btn primary flex1" data-wrap="1">Wrap QXV → wQXV</button><button class="btn ghost flex1" data-wrap="0">Unwrap</button></div><label>Количество</label><input id="brAmt" placeholder="0.00" /><div class="row end"><button class="btn ghost" id="brClose">Закрыть</button></div>`;
  $("modal2").hidden = false;
  $("brClose").addEventListener("click", () => { $("modal2").hidden = true; });
  document.querySelectorAll("[data-wrap]").forEach((b) => b.addEventListener("click", () => { const amt = parseFloat($("brAmt").value || 0); if (!(amt > 0)) { toast("Введи количество", "bad"); return; } toast((b.dataset.wrap === "1" ? "Wrap" : "Unwrap") + " " + amt + " — демо (мост на Stage 0)", "ok"); $("modal2").hidden = true; }));
}

function renderNft() {
  const arts = ["linear-gradient(135deg,#7c3aed,#06b6d4)", "linear-gradient(135deg,#f59e0b,#ef4444)", "linear-gradient(135deg,#10b981,#3b82f6)", "linear-gradient(135deg,#ec4899,#8b5cf6)", "linear-gradient(135deg,#06b6d4,#84cc16)", "linear-gradient(135deg,#f97316,#a855f7)"];
  $("nftGrid").innerHTML = arts.map((g, i) => `<div class="nft-card"><div class="nft-art" style="background:${g}"><span class="nft-badge">QRNG</span></div><div class="nft-body"><strong>Quantum Shard #${i + 1}</strong><p class="muted xs">Floor ${DEMO.fmtUsd((i + 1) * 12.5)}</p></div></div>`).join("");
}

function renderEarn() {
  const plans = [["Делегирование", "8–12%", "от 10 000 QXV"], ["Квантовый сейф", "12–15%", "от 1 000 000 QXV"], ["P2P-страж", "10–14%", "от 500 000 QXV"], ["Валидатор", "15–20%", "от 10 000 000 QXV"]];
  $("earnGrid").innerHTML = plans.map((p) => `<div class="earn-card"><p class="muted sm">${p[0]}</p><div class="apy">${p[1]}</div><p class="muted xs">${p[2]} · из токеномики docs/03</p><button class="btn ghost block small" disabled>Скоро</button></div>`).join("");
}

function renderSwap() {
  const syms = allTokens().filter((s) => s !== "wQXV");
  $("swFrom").innerHTML = syms.map((s) => `<option>${s}</option>`).join("");
  $("swTo").innerHTML = syms.map((s) => `<option>${s}</option>`).join("");
  $("swFrom").value = "QXV"; $("swTo").value = "USDT";
  recalcSwap();
}
function recalcSwap() {
  const fa = parseFloat($("swFromAmt").value || 0), from = $("swFrom").value, to = $("swTo").value;
  const rate = priceOf(from) / priceOf(to), fee = 0.003;
  const out = fa * rate * (1 - fee);
  $("swToAmt").value = out ? out.toFixed(4) : "";
  $("swFromUsd").textContent = DEMO.fmtUsd(fa * priceOf(from));
  $("swToUsd").textContent = out ? DEMO.fmtUsd(out * priceOf(to)) : "";
  $("swRate").textContent = "1 " + from + " = " + rate.toFixed(4) + " " + to;
  $("swFee").textContent = fa ? DEMO.fmtNum(fa * fee) + " " + from : "—";
}

function renderHistory() {
  const list = $("historyList");
  if (!history.length) { list.innerHTML = '<p class="muted xs">Пока нет операций</p>'; return; }
  list.innerHTML = history.slice().reverse().map((tx) => `<div class="tx-item"><div class="tx-ico"><svg class="ic"><use href="#i-${tx.kind === "trade" ? "trade" : "send"}"/></svg></div><div class="tx-info"><strong>${tx.title}</strong><span class="muted">${tx.sub || ""}</span></div><div class="tx-right"><span class="amount">${tx.amount}</span><span class="time">${new Date(tx.ts).toLocaleString("ru-RU")}</span></div></div>`).join("");
}
function pushHistory(tx) { history.push(tx); localStorage.setItem("qxv_history", JSON.stringify(history)); renderHistory(); }

function showTab(name) {
  for (const t of ["overview", "markets", "trade", "send", "receive", "swap", "nft", "fiat", "earn", "history", "settings"]) $("tab-" + t).hidden = t !== name;
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  if (name === "markets") renderMarkets();
  if (name === "trade") renderTrade();
  if (name === "swap") renderSwap();
  if (name === "nft") renderNft();
  if (name === "earn") renderEarn();
  if (name === "history") renderHistory();
}

async function refresh() {
  const has = await inv("has_wallet"), un = await inv("is_unlocked");
  $("view-auth").hidden = un; $("view-app").hidden = !un;
  if (!un) { $("auth-setup").hidden = has; $("auth-locked").hidden = !has; $("auth-verify").hidden = true; return; }
  $("addrText2").textContent = (await inv("get_address")) || "";
  renderTicker(); renderPortfolio(); showTab("overview");
}

document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.goto)));
$("mkSearch").addEventListener("input", renderMarkets);
$("trPair").addEventListener("change", () => { trPairSym = $("trPair").value; renderTrade(); });
["swFromAmt", "swFrom", "swTo"].forEach((id) => $(id).addEventListener("input", recalcSwap));
$("swFlip").addEventListener("click", () => { const t = $("swFrom").value; $("swFrom").value = $("swTo").value; $("swTo").value = t; recalcSwap(); });
$("swBtn").addEventListener("click", () => { const a = parseFloat($("swFromAmt").value || 0); if (!(a > 0)) { toast("Введи количество", "bad"); return; } pushHistory({ kind: "trade", title: "Своп (демо)", sub: $("swFrom").value + " → " + $("swTo").value, amount: DEMO.fmtNum(a) + " " + $("swFrom").value, ts: Date.now() }); toast("Демо-своп исполнен", "ok"); });
$("trSubmit").addEventListener("click", () => { const a = parseFloat($("trAmt").value || 0); if (!(a > 0)) { toast("Введи количество", "bad"); return; } pushHistory({ kind: "trade", title: (trSide === "buy" ? "Покупка" : "Продажа") + " (демо)", sub: trPairSym + "/USDT", amount: (trSide === "buy" ? "+" : "-") + a + " " + trPairSym, ts: Date.now() }); toast("Демо-ордер исполнен (mock)", "ok"); });
$("buyTab").addEventListener("click", () => { trSide = "buy"; $("buyTab").classList.add("active"); $("sellTab").classList.remove("active"); $("trSubmit").textContent = "Купить"; });
$("sellTab").addEventListener("click", () => { trSide = "sell"; $("sellTab").classList.add("active"); $("buyTab").classList.remove("active"); $("trSubmit").textContent = "Продать"; });
$("addTokenBtn").addEventListener("click", () => {
  $("modal2Body").innerHTML = `<h3>Добавить токен <span class="chip">демо</span></h3><label>Символ</label><input id="ctSym" placeholder="ABC" /><label>Цена, USD</label><input id="ctPrice" placeholder="1.50" /><label>Баланс (демо)</label><input id="ctOwn" placeholder="100" /><div class="row end"><button id="ctCancel" class="btn ghost">Отмена</button><button id="ctOk" class="btn primary">Добавить</button></div>`;
  $("modal2").hidden = false;
  $("ctCancel").addEventListener("click", () => { $("modal2").hidden = true; });
  $("ctOk").addEventListener("click", () => { const sym = ($("ctSym").value || "").toUpperCase().trim(); const pr = parseFloat($("ctPrice").value || 0), ow = parseFloat($("ctOwn").value || 0); if (!sym || !(pr > 0)) { toast("Заполни символ и цену", "bad"); return; } custom.push({ sym, price: pr, own: ow }); localStorage.setItem("qxv_custom", JSON.stringify(custom)); $("modal2").hidden = true; renderPortfolio(); toast(sym + " добавлен (демо)", "ok"); });
});

$("createBtn").addEventListener("click", async () => { try { if ($("pw1").value !== $("pw2").value) throw "Пароли не совпадают"; await inv("create_wallet", { password: $("pw1").value }); $("pw1").value = ""; $("pw2").value = ""; toast("Кошелёк создан", "ok"); await refresh(); } catch (e) { toast(String(e), "bad"); } });
$("unlockBtn").addEventListener("click", async () => { try { await inv("unlock_wallet", { password: $("pwUnlock").value }); $("pwUnlock").value = ""; toast("Разблокировано", "ok"); await refresh(); } catch (e) { toast(String(e), "bad"); } });
$("lockBtn").addEventListener("click", async () => { await inv("lock_wallet"); $("sendResult").hidden = true; await refresh(); });
$("authVerifyToggle").addEventListener("click", () => { $("auth-verify").hidden = !$("auth-verify").hidden; });
$("copyAddrBtn2").addEventListener("click", () => copy($("addrText2").textContent));
$("copyEnvBtn").addEventListener("click", () => copy($("envOut").value));
$("sendBtn").addEventListener("click", () => { try { const to = $("toInput").value.trim(), amount = $("amountInput").value.trim(); if (!/^[0-9a-fA-F]{64}$/.test(to)) throw "Адрес получателя — 64 hex-символа"; if (!/^\d+$/.test(amount)) throw "Сумма — целое число"; pending = { to, amount, body: $("memoInput").value }; $("l3To").textContent = to; $("l3Amount").textContent = amount + " QXV"; $("l3Memo").textContent = pending.body || "—"; $("l3").hidden = false; } catch (e) { toast(String(e), "bad"); } });
$("l3Cancel").addEventListener("click", () => { $("l3").hidden = true; pending = null; });
$("l3Confirm").addEventListener("click", async () => { try { const env = await inv("sign_tx", pending); $("envOut").value = env; $("sendResult").hidden = false; $("l3").hidden = true; pushHistory({ kind: "send", title: "Отправлено", sub: pending.to.slice(0, 16) + "…", amount: "-" + pending.amount + " QXV", ts: Date.now() }); toast("Подписано (настоящая ML-DSA+Ed25519)", "ok"); } catch (e) { toast(String(e), "bad"); $("l3").hidden = true; } });
function wireVerify(inputId, btnId, resultId) { $(btnId).addEventListener("click", async () => { try { const r = await inv("verify_tx", { envelope: $(inputId).value }); $(resultId).textContent = r; $(resultId).className = "pill " + (r === "VALID" ? "ok" : "bad"); } catch (e) { toast(String(e), "bad"); } }); }
wireVerify("avInput", "avBtn", "avResult");
$("l3").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) { $("l3").hidden = true; pending = null; } });
$("modal2").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) $("modal2").hidden = true; });
$("trPair").innerHTML = ["QXV", "BTC", "ETH", "SOL", "TON", "wQXV", "USDT"].map((s) => `<option>${s}</option>`).join("");
refresh().catch((e) => toast(String(e), "bad"));
