const inv = window.__TAURI__.core.invoke;
const $ = (id) => document.getElementById(id);
let pending = null, l3Cb = null;
let history = JSON.parse(localStorage.getItem("qxv_history") || "[]");
let hidden = new Set(JSON.parse(localStorage.getItem("qxv_hidden") || "[]"));
let custom = JSON.parse(localStorage.getItem("qxv_custom") || "[]");
let trSide = "buy", trPairSym = "QXV";
let capsules = JSON.parse(localStorage.getItem("qxv_capsules") || "null") || DEMO.CAPSULES;
let heirs = JSON.parse(localStorage.getItem("qxv_heirs") || "null") || DEMO.HEIRS;
let trusted = JSON.parse(localStorage.getItem("qxv_trusted") || "null") || DEMO.TRUSTED;

function toast(msg, kind) { const t = $("toast"); if (!t) return; t.textContent = msg; t.className = "toast show " + (kind || ""); clearTimeout(t._h); t._h = setTimeout(() => { t.className = "toast"; }, 4000); }
async function copy(text) { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; t.className = "sr-only"; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); } toast("Скопировано", "ok"); }
function sparkSvg(seed, w, h, color) { const pts = DEMO.spark(seed, 24); const max = Math.max(...pts), min = Math.min(...pts); const d = pts.map((p, i) => (i ? "L" : "M") + (i * w / (pts.length - 1)).toFixed(1) + "," + (h - ((p - min) / (max - min || 1)) * h).toFixed(1)).join(" "); return `<svg class="asset-spark" viewBox="0 0 ${w} ${h}"><path d="${d}" stroke="${color}"/></svg>`; }
function chgSpan(v) { return `<span class="${v >= 0 ? "up" : "down"}">${v >= 0 ? "+" : ""}${v.toFixed(2)}%</span>`; }
function allTokens() { return Object.keys(DEMO.ASSETS).concat(custom.map((c) => c.sym)); }
function priceOf(sym) { return DEMO.ASSETS[sym] ? DEMO.ASSETS[sym].price : (custom.find((c) => c.sym === sym) || {}).price || 0; }
function iconOf(sym) { const a = DEMO.ASSETS[sym]; const c = custom.find((x) => x.sym === sym); return { icon: a ? a.icon : (c ? c.sym[0] : "?"), color: a ? a.color : "#64748b" }; }
function holdings() { const h = Object.assign({}, DEMO.PORTFOLIO); custom.forEach((c) => { if (c.own) h[c.sym] = c.own; }); return h; }

function showL3(desc, bodyHtml, onConfirm) {
  if ($("l3Desc")) $("l3Desc").textContent = desc;
  if ($("l3Body")) $("l3Body").innerHTML = bodyHtml;
  if ($("l3")) $("l3").hidden = false;
  l3Cb = onConfirm;
}
if ($("l3Cancel")) $("l3Cancel").addEventListener("click", () => { if ($("l3")) $("l3").hidden = true; l3Cb = null; });
if ($("l3ConfirmBtn")) $("l3ConfirmBtn").addEventListener("click", () => { if (l3Cb) l3Cb(); if ($("l3")) $("l3").hidden = true; l3Cb = null; });
if ($("l3")) $("l3").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) { $("l3").hidden = true; l3Cb = null; } });
if ($("modal2")) $("modal2").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) $("modal2").hidden = true; });

function renderTicker() {
  if (!$("ticker")) return;
  const items = Object.keys(DEMO.ASSETS).filter((s) => s !== "wQXV").map((s) => { const a = DEMO.ASSETS[s]; return `<span class="tk"><b>${s}/USDT</b> ${DEMO.fmtUsd(a.price)} ${chgSpan(a.chg)}</span>`; }).join("");
  $("ticker").innerHTML = items + items;
}

function renderPortfolio() {
  const hold = holdings();
  const rows = Object.keys(hold).filter((s) => !hidden.has(s));
  const total = rows.reduce((sum, s) => sum + hold[s] * priceOf(s), 0);
  if ($("totalUsd")) $("totalUsd").textContent = DEMO.fmtUsd(total);
  if ($("totalQxv")) $("totalQxv").textContent = "≈ " + DEMO.fmtNum(total / priceOf("QXV")) + " QXV";
  let acc = 0; const segs = [];
  rows.forEach((s) => { const share = (hold[s] * priceOf(s) / (total || 1)) * 360; segs.push(`${iconOf(s).color} ${acc}deg ${acc + share}deg`); acc += share; });
  if ($("donut")) $("donut").style.background = `conic-gradient(${segs.join(",")})`;
  if ($("assetList")) {
    $("assetList").innerHTML = rows.map((s, i) => { const ic = iconOf(s), p = priceOf(s), v = hold[s] * p; return `<div class="asset-row"><div class="asset-ico" style="background:${ic.color}">${ic.icon}</div><div class="asset-info"><strong>${s}</strong><span class="muted xs">${DEMO.fmtUsd(p)}</span></div>${sparkSvg(1000 + i * 7, 80, 28, ic.color)}<div class="asset-right"><span>${DEMO.fmtNum(v)}</span><span class="muted xs">${DEMO.fmtNum(hold[s])} ${s}</span></div><div class="asset-acts">${s === "wQXV" ? `<button class="btn ghost small" data-goto="wrap">Мост</button>` : ""}<button class="icon-btn" data-hide="${s}" title="Скрыть">×</button></div></div>`; }).join("") || '<p class="muted xs">Все активы скрыты</p>';
    document.querySelectorAll("[data-hide]").forEach((b) => b.addEventListener("click", () => { hidden.add(b.dataset.hide); localStorage.setItem("qxv_hidden", JSON.stringify([...hidden])); renderPortfolio(); }));
  }
}

function renderMarkets() {
  if (!$("mkBody")) return;
  const q = $("mkSearch") ? $("mkSearch").value.toUpperCase() : "";
  const syms = ["QXV", "BTC", "ETH", "SOL", "TON", "ADA", "DOT", "AVAX", "MATIC", "BNB", "TRX", "NEAR", "APT", "wQXV", "USDT", "USDC"].filter((s) => s.includes(q));
  $("mkBody").innerHTML = syms.map((s, i) => { const a = DEMO.ASSETS[s]; return `<div class="mk-row" data-pair="${s}"><span class="mk-pair"><div class="asset-ico" style="width:32px;height:32px;font-size:14px;background:${a.color}">${a.icon}</div>${s}/USDT</span><span>${DEMO.fmtUsd(a.price)}</span><span>${chgSpan(a.chg)}</span><span class="muted">${(a.vol / 1e6).toFixed(1)}M</span><span>${sparkSvg(2000 + i * 13, 100, 30, a.chg >= 0 ? "#10b981" : "#ef4444")}</span></div>`; }).join("");
  document.querySelectorAll(".mk-row").forEach((r) => r.addEventListener("click", () => { trPairSym = r.dataset.pair; showTab("trade"); }));
}

function drawCandles() {
  if (!$("candles")) return;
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
  if (!$("trPrice")) return;
  const a = DEMO.ASSETS[trPairSym] || { price: 1, chg: 0 };
  $("trPrice").textContent = DEMO.fmtUsd(a.price);
  if ($("trChg")) $("trChg").innerHTML = chgSpan(a.chg);
  if ($("trMid")) { $("trMid").textContent = DEMO.fmtUsd(a.price); $("trMid").className = "ob-mid " + (a.chg >= 0 ? "up" : "down"); }
  const ob = DEMO.orderbook(a.price, trPairSym.length * 31);
  const maxS = Math.max(...ob.bids.map((r) => r.size), ...ob.asks.map((r) => r.size));
  if ($("obAsks")) $("obAsks").innerHTML = ob.asks.slice().reverse().map((r) => `<div class="ob-row ask"><span class="bar" style="width:${r.size / maxS * 100}%"></span><span>${r.price.toFixed(4)}</span><span>${r.size}</span></div>`).join("");
  if ($("obBids")) $("obBids").innerHTML = ob.bids.map((r) => `<div class="ob-row bid"><span class="bar" style="width:${r.size / maxS * 100}%"></span><span>${r.price.toFixed(4)}</span><span>${r.size}</span></div>`).join("");
  if ($("trPriceIn")) $("trPriceIn").value = a.price.toFixed(4);
  drawCandles();
}

function renderCapsules() {
  if (!$("capsuleList")) return;
  $("capsuleList").innerHTML = capsules.map((c, i) => `<div class="cap-item"><div class="cap-ico">📦</div><div><strong>${c.note}</strong><span class="muted">Кому: ${c.to} · ${c.amount.toLocaleString()} QXV · разблокировка ${c.date}</span></div><span class="cap-status ${c.status}">${c.status === "locked" ? "Запечатано" : "Открыто"}</span></div>`).join("") || '<p class="muted xs">Нет капсул</p>';
}

function renderHeirs() {
  if (!$("heirList")) return;
  const total = heirs.reduce((s, h) => s + h.share, 0);
  $("heirList").innerHTML = heirs.map((h, i) => `<div class="heir-item"><div class="heir-ico">👤</div><div><strong>${h.name}</strong><span class="muted">Доля: ${h.share}% · ${h.verified ? "подтверждён" : "ожидает подтверждения"}</span></div><div><span class="heir-share">${h.share}%</span><br><span class="heir-verified ${h.verified ? "yes" : "no"}">${h.verified ? "✓" : "⏳"}</span></div></div>`).join("") + `<div class="muted xs" style="margin-top:10px">Всего распределено: ${total}%${total < 100 ? " (остаток → казна)" : ""}</div>`;
}

function renderTrusted() {
  if (!$("trustedList")) return;
  $("trustedList").innerHTML = trusted.map((t, i) => `<div class="trust-item"><div class="trust-ico">🔑</div><div><strong>${t.name}</strong><span class="muted">Ключ: ${t.key} · добавлен ${t.added}</span></div><button class="icon-btn" data-rm-trust="${i}" title="Удалить">×</button></div>`).join("") || '<p class="muted xs">Нет доверенных контактов</p>';
  document.querySelectorAll("[data-rm-trust]").forEach((b) => b.addEventListener("click", () => { trusted.splice(+b.dataset.rmTrust, 1); localStorage.setItem("qxv_trusted", JSON.stringify(trusted)); renderTrusted(); toast("Контакт удалён", "ok"); }));
}

function renderWrap() {
  if (!$("wbQxv")) return;
  const hold = holdings();
  $("wbQxv").textContent = DEMO.fmtNum(hold.QXV || 0) + " QXV";
  $("wbWqxv").textContent = DEMO.fmtNum(hold.wQXV || 0) + " wQXV";
}

function renderNft() {
  if (!$("nftGrid")) return;
  const arts = ["linear-gradient(135deg,#7c3aed,#06b6d4)", "linear-gradient(135deg,#f59e0b,#ef4444)", "linear-gradient(135deg,#10b981,#3b82f6)", "linear-gradient(135deg,#ec4899,#8b5cf6)", "linear-gradient(135deg,#06b6d4,#84cc16)", "linear-gradient(135deg,#f97316,#a855f7)"];
  $("nftGrid").innerHTML = arts.map((g, i) => `<div class="nft-card"><div class="nft-art" style="background:${g}"><span class="nft-badge">QRNG</span></div><div class="nft-body"><strong>Quantum Shard #${i + 1}</strong><p class="muted xs">Floor ${DEMO.fmtUsd((i + 1) * 12.5)}</p></div></div>`).join("");
}

function renderEarn() {
  if (!$("earnGrid")) return;
  const plans = [["Делегирование", "8–12%", "от 10 000 QXV"], ["Квантовый сейф", "12–15%", "от 1 000 000 QXV"], ["P2P-страж", "10–14%", "от 500 000 QXV"], ["Валидатор", "15–20%", "от 10 000 000 QXV"]];
  $("earnGrid").innerHTML = plans.map((p) => `<div class="earn-card"><p class="muted sm">${p[0]}</p><div class="apy">${p[1]}</div><p class="muted xs">${p[2]} · из токеномики docs/03</p><button class="btn ghost block small" disabled>Скоро</button></div>`).join("");
}

function renderSwap() {
  if (!$("swFrom")) return;
  const syms = allTokens().filter((s) => s !== "wQXV");
  $("swFrom").innerHTML = syms.map((s) => `<option>${s}</option>`).join("");
  $("swTo").innerHTML = syms.map((s) => `<option>${s}</option>`).join("");
  $("swFrom").value = "QXV"; $("swTo").value = "USDT";
  recalcSwap();
}
function recalcSwap() {
  if (!$("swFromAmt")) return;
  const fa = parseFloat($("swFromAmt").value || 0), from = $("swFrom").value, to = $("swTo").value;
  const rate = priceOf(from) / priceOf(to), fee = 0.003;
  const out = fa * rate * (1 - fee);
  $("swToAmt").value = out ? out.toFixed(4) : "";
  if ($("swFromUsd")) $("swFromUsd").textContent = DEMO.fmtUsd(fa * priceOf(from));
  if ($("swToUsd")) $("swToUsd").textContent = out ? DEMO.fmtUsd(out * priceOf(to)) : "";
  if ($("swRate")) $("swRate").textContent = "1 " + from + " = " + rate.toFixed(4) + " " + to;
  if ($("swFee")) $("swFee").textContent = fa ? DEMO.fmtNum(fa * fee) + " " + from : "—";
}

function renderHistory() {
  if (!$("historyList")) return;
  const list = $("historyList");
  if (!history.length) { list.innerHTML = '<p class="muted xs">Пока нет операций</p>'; return; }
  list.innerHTML = history.slice().reverse().map((tx) => `<div class="tx-item"><div class="tx-ico"><svg class="ic"><use href="#i-${tx.kind === "trade" ? "trade" : "send"}"/></svg></div><div class="tx-info"><strong>${tx.title}</strong><span class="muted">${tx.sub || ""}</span></div><div class="tx-right"><span class="amount">${tx.amount}</span><span class="time">${new Date(tx.ts).toLocaleString("ru-RU")}</span></div></div>`).join("");
}
function pushHistory(tx) { history.push(tx); localStorage.setItem("qxv_history", JSON.stringify(history)); renderHistory(); }

function showTab(name) {
  const tabs = ["overview", "markets", "trade", "send", "receive", "swap", "create-token", "create-nft", "nft", "fiat", "earn", "history", "settings", "vault", "capsules", "heirs", "recover", "wrap", "bunker", "canary", "agents"];
  tabs.forEach((t) => { const el = $("tab-" + t); if (el) el.hidden = t !== name; });
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  if (name === "markets") renderMarkets();
  if (name === "trade") renderTrade();
  if (name === "swap") renderSwap();
  if (name === "create-token") renderTokens(); if (name === "create-nft") renderNfts(); if (name === "nft") renderNft();
  if (name === "earn") renderEarn();
  if (name === "history") renderHistory();
  if (name === "capsules") renderCapsules();
  if (name === "heirs") renderHeirs();
  if (name === "recover") renderTrusted();
  if (name === "wrap") renderWrap();
}

async function refresh() {
  const has = await inv("has_wallet"), un = await inv("is_unlocked");
  if ($("view-auth")) $("view-auth").hidden = un;
  if ($("view-app")) $("view-app").hidden = !un;
  if (!un) {
    if ($("auth-setup")) $("auth-setup").hidden = has;
    if ($("auth-locked")) $("auth-locked").hidden = !has;
    if ($("auth-verify")) $("auth-verify").hidden = true;
    return;
  }
  if ($("addrText2")) $("addrText2").textContent = (await inv("get_address")) || "";
  renderTicker(); renderPortfolio(); showTab("overview");
}

if ($("createBtn")) $("createBtn").addEventListener("click", async () => { try { if ($("pw1").value !== $("pw2").value) throw "Пароли не совпадают"; await inv("create_wallet", { name: ($("accNameInput").value.trim() || "main"), password: $("pw1").value }); $("pw1").value = ""; $("pw2").value = ""; toast("Кошелёк создан", "ok"); await refresh(); } catch (e) { toast(String(e), "bad"); } });
if ($("unlockBtn")) $("unlockBtn").addEventListener("click", async () => { try { await inv("unlock_wallet", { password: $("pwUnlock").value }); $("pwUnlock").value = ""; toast("Разблокировано", "ok"); await refresh(); } catch (e) { toast(String(e), "bad"); } });
if ($("lockBtn")) $("lockBtn").addEventListener("click", async () => { await inv("lock_wallet"); if ($("sendResult")) $("sendResult").hidden = true; await refresh(); });
if ($("authVerifyToggle")) $("authVerifyToggle").addEventListener("click", () => { if ($("auth-verify")) $("auth-verify").hidden = !$("auth-verify").hidden; });
if ($("copyAddrBtn2")) $("copyAddrBtn2").addEventListener("click", () => copy($("addrText2").textContent));
if ($("copyEnvBtn")) $("copyEnvBtn").addEventListener("click", () => copy($("envOut").value));
if ($("sendBtn")) $("sendBtn").addEventListener("click", () => { try { const to = $("toInput").value.trim(), amount = $("amountInput").value.trim(); if (!/^[0-9a-fA-F]{64}$/.test(to)) throw "Адрес получателя — 64 hex-символа"; if (!/^\d+$/.test(amount)) throw "Сумма — целое число"; pending = { to, amount, body: $("memoInput").value }; showL3("Подтверждение отправки", `<div class="kv"><span>Кому</span><code>${to}</code></div><div class="kv"><span>Сумма</span><strong>${amount} QXV</strong></div><div class="kv"><span>Сообщение</span><span>${pending.body || "—"}</span></div>`, async () => { try { const env = await inv("sign_tx", pending); if ($("envOut")) $("envOut").value = env; if ($("sendResult")) $("sendResult").hidden = false; pushHistory({ kind: "send", title: "Отправлено", sub: to.slice(0, 16) + "…", amount: "-" + amount + " QXV", ts: Date.now() }); toast("Подписано (настоящая ML-DSA+Ed25519)", "ok"); } catch (e) { toast(String(e), "bad"); } }); } catch (e) { toast(String(e), "bad"); } });
function wireVerify(inputId, btnId, resultId) { if ($(btnId)) $(btnId).addEventListener("click", async () => { try { const r = await inv("verify_tx", { envelope: $(inputId).value }); $(resultId).textContent = r; $(resultId).className = "pill " + (r === "VALID" ? "ok" : "bad"); } catch (e) { toast(String(e), "bad"); } }); }
wireVerify("avInput", "avBtn", "avResult");
if ($("trPair")) $("trPair").innerHTML = ["QXV", "BTC", "ETH", "SOL", "TON", "ADA", "DOT", "AVAX", "MATIC", "BNB", "TRX", "NEAR", "APT", "wQXV", "USDT", "USDC"].map((s) => `<option>${s}</option>`).join("");
document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.goto)));
if ($("mkSearch")) $("mkSearch").addEventListener("input", renderMarkets);
if ($("trPair")) $("trPair").addEventListener("change", () => { trPairSym = $("trPair").value; renderTrade(); });
["swFromAmt", "swFrom", "swTo"].forEach((id) => { if ($(id)) $(id).addEventListener("input", recalcSwap); });
if ($("swFlip")) $("swFlip").addEventListener("click", () => { const t = $("swFrom").value; $("swFrom").value = $("swTo").value; $("swTo").value = t; recalcSwap(); });
if ($("swBtn")) $("swBtn").addEventListener("click", () => { const a = parseFloat($("swFromAmt").value || 0); if (!(a > 0)) { toast("Введи количество", "bad"); return; } pushHistory({ kind: "trade", title: "Своп (демо)", sub: $("swFrom").value + " → " + $("swTo").value, amount: DEMO.fmtNum(a) + " " + $("swFrom").value, ts: Date.now() }); toast("Демо-своп исполнен", "ok"); });
if ($("trSubmit")) $("trSubmit").addEventListener("click", () => { const a = parseFloat($("trAmt").value || 0); if (!(a > 0)) { toast("Введи количество", "bad"); return; } pushHistory({ kind: "trade", title: (trSide === "buy" ? "Покупка" : "Продажа") + " (демо)", sub: trPairSym + "/USDT", amount: (trSide === "buy" ? "+" : "-") + a + " " + trPairSym, ts: Date.now() }); toast("Демо-ордер исполнен (mock)", "ok"); });
if ($("buyTab")) $("buyTab").addEventListener("click", () => { trSide = "buy"; $("buyTab").classList.add("active"); $("sellTab").classList.remove("active"); $("trSubmit").textContent = "Купить"; });
if ($("sellTab")) $("sellTab").addEventListener("click", () => { trSide = "sell"; $("sellTab").classList.add("active"); $("buyTab").classList.remove("active"); $("trSubmit").textContent = "Продать"; });
// Убрано: пользовательское добавление токенов запрещено моделью
  $("modal2Body").innerHTML = `<h3>Добавить токен <span class="chip">демо</span></h3><label>Символ</label><input id="ctSym" placeholder="ABC" /><label>Цена, USD</label><input id="ctPrice" placeholder="1.50" /><label>Баланс (демо)</label><input id="ctOwn" placeholder="100" /><div class="row end"><button id="ctCancel" class="btn ghost">Отмена</button><button id="ctOk" class="btn primary">Добавить</button></div>`;
  $("modal2").hidden = false;
  $("ctCancel").addEventListener("click", () => { $("modal2").hidden = true; });
  $("ctOk").addEventListener("click", () => { const sym = ($("ctSym").value || "").toUpperCase().trim(); const pr = parseFloat($("ctPrice").value || 0), ow = parseFloat($("ctOwn").value || 0); if (!sym || !(pr > 0)) { toast("Заполни символ и цену", "bad"); return; } custom.push({ sym, price: pr, own: ow }); localStorage.setItem("qxv_custom", JSON.stringify(custom)); $("modal2").hidden = true; renderPortfolio(); toast(sym + " добавлен (демо)", "ok"); });
});
if ($("newCapsuleBtn")) $("newCapsuleBtn").addEventListener("click", () => {
  $("modal2Body").innerHTML = `<h3>Новая капсула <span class="chip">демо</span></h3><label>Кому (@name)</label><input id="capTo" placeholder="@мама" /><label>Сумма, QXV</label><input id="capAmt" placeholder="1000" /><label>Дата разблокировки</label><input id="capDate" type="date" /><label>Сообщение</label><input id="capNote" placeholder="На день рождения" /><div class="row end"><button id="capCancel" class="btn ghost">Отмена</button><button id="capOk" class="btn primary">Запечатать</button></div>`;
  $("modal2").hidden = false;
  $("capCancel").addEventListener("click", () => { $("modal2").hidden = true; });
  $("capOk").addEventListener("click", () => { const to = $("capTo").value.trim(), amt = parseFloat($("capAmt").value || 0), date = $("capDate").value, note = $("capNote").value; if (!to || !(amt > 0) || !date) { toast("Заполни все поля", "bad"); return; } capsules.push({ to, amount: amt, date, note, status: "locked" }); localStorage.setItem("qxv_capsules", JSON.stringify(capsules)); $("modal2").hidden = true; renderCapsules(); toast("Капсула запечатана (демо)", "ok"); pushHistory({ kind: "capsule", title: "Капсула создана", sub: to + " · " + date, amount: amt + " QXV", ts: Date.now() }); });
});
if ($("addHeirBtn")) $("addHeirBtn").addEventListener("click", () => {
  $("modal2Body").innerHTML = `<h3>Добавить наследника <span class="chip">демо</span></h3><label>@name</label><input id="hName" placeholder="@брат" /><label>Доля, %</label><input id="hShare" type="number" placeholder="30" /><div class="row end"><button id="hCancel" class="btn ghost">Отмена</button><button id="hOk" class="btn primary">Добавить</button></div>`;
  $("modal2").hidden = false;
  $("hCancel").addEventListener("click", () => { $("modal2").hidden = true; });
  $("hOk").addEventListener("click", () => { const name = $("hName").value.trim(), share = parseInt($("hShare").value || 0); if (!name || !(share > 0)) { toast("Заполни имя и долю", "bad"); return; } heirs.push({ name, share, verified: false }); localStorage.setItem("qxv_heirs", JSON.stringify(heirs)); $("modal2").hidden = true; renderHeirs(); toast("Наследник добавлен (демо)", "ok"); });
});
if ($("addTrustedBtn")) $("addTrustedBtn").addEventListener("click", () => {
  $("modal2Body").innerHTML = `<h3>Добавить доверенный контакт <span class="chip">демо</span></h3><label>@name</label><input id="tName" placeholder="@друг" /><div class="row end"><button id="tCancel" class="btn ghost">Отмена</button><button id="tOk" class="btn primary">Добавить</button></div>`;
  $("modal2").hidden = false;
  $("tCancel").addEventListener("click", () => { $("modal2").hidden = true; });
  $("tOk").addEventListener("click", () => { const name = $("tName").value.trim(); if (!name) { toast("Введи @name", "bad"); return; } trusted.push({ name, key: "xxxx…yyyy", added: new Date().toISOString().slice(0, 10) }); localStorage.setItem("qxv_trusted", JSON.stringify(trusted)); $("modal2").hidden = true; renderTrusted(); toast("Контакт добавлен (демо)", "ok"); });
});
if ($("wrapBtn")) $("wrapBtn").addEventListener("click", () => {
  const amt = parseFloat($("wrapAmt").value || 0);
  if (!(amt > 0)) { toast("Введи количество", "bad"); return; }
  showL3("Wrap QXV → wQXV", `<div class="kv"><span>Количество</span><strong>${amt} QXV</strong></div><div class="kv"><span>Получишь</span><strong>${amt} wQXV</strong></div><div class="kv"><span>Комиссия</span><span>0%</span></div>`, () => { pushHistory({ kind: "wrap", title: "Wrap QXV → wQXV", sub: "демо", amount: amt + " QXV", ts: Date.now() }); if ($("wrapResult")) $("wrapResult").textContent = `✅ ${amt} QXV → ${amt} wQXV (демо)`; toast("Wrap исполнен (демо)", "ok"); renderWrap(); });
});
if ($("unwrapBtn")) $("unwrapBtn").addEventListener("click", () => {
  const amt = parseFloat($("wrapAmt").value || 0);
  if (!(amt > 0)) { toast("Введи количество", "bad"); return; }
  showL3("Unwrap wQXV → QXV", `<div class="kv"><span>Количество</span><strong>${amt} wQXV</strong></div><div class="kv"><span>Получишь</span><strong>${amt} QXV</strong></div>`, () => { pushHistory({ kind: "wrap", title: "Unwrap wQXV → QXV", sub: "демо", amount: amt + " wQXV", ts: Date.now() }); if ($("wrapResult")) $("wrapResult").textContent = `✅ ${amt} wQXV → ${amt} QXV (демо)`; toast("Unwrap исполнен (демо)", "ok"); renderWrap(); });
});
if ($("exportSeedBtn")) $("exportSeedBtn").addEventListener("click", () => {
  showL3("Экспорт сид-фразы", `<div class="seed-warn">⚠️ Покажи это только себе. Никогда не передавай сид.</div><div class="seed-display" id="seedOut">[загрузка…]</div>`, async () => { try { const seed = await inv("export_seed"); if ($("seedOut")) $("seedOut").textContent = seed; copy(seed); } catch (e) { toast("Нужна новая версия CLI", "bad"); } });
});
if ($("importSeedBtn")) $("importSeedBtn").addEventListener("click", () => {
  $("modal2Body").innerHTML = `<h3>Импорт кошелька</h3><label>64 hex-сида</label><input id="impSeed" placeholder="abcdef…" /><label>Новый пароль</label><input id="impPw" type="password" placeholder="••••••••" /><div class="row end"><button id="impCancel" class="btn ghost">Отмена</button><button id="impOk" class="btn primary">Импортировать</button></div>`;
  $("modal2").hidden = false;
  $("impCancel").addEventListener("click", () => { $("modal2").hidden = true; });
  $("impOk").addEventListener("click", async () => { const seed = $("impSeed").value.trim(), pw = $("impPw").value; if (!/^[0-9a-f]{64}$/i.test(seed)) { toast("Сид — 64 hex-символа", "bad"); return; } if (pw.length < 8) { toast("Пароль от 8 символов", "bad"); return; } try { await inv("import_seed", { seed, password: pw }); $("modal2").hidden = true; toast("Кошелёк импортирован", "ok"); await refresh(); } catch (e) { toast(String(e), "bad"); } });
});
if ($("changePwBtn")) $("changePwBtn").addEventListener("click", () => {
  $("modal2Body").innerHTML = `<h3>Сменить пароль</h3><label>Текущий пароль</label><input id="cpOld" type="password" /><label>Новый пароль</label><input id="cpNew" type="password" placeholder="от 8 символов" /><div class="row end"><button id="cpCancel" class="btn ghost">Отмена</button><button id="cpOk" class="btn primary">Сменить</button></div>`;
  $("modal2").hidden = false;
  $("cpCancel").addEventListener("click", () => { $("modal2").hidden = true; });
  $("cpOk").addEventListener("click", async () => { const old = $("cpOld").value, nw = $("cpNew").value; if (nw.length < 8) { toast("Новый пароль от 8 символов", "bad"); return; } try { await inv("change_password", { old_password: old, new_password: nw }); $("modal2").hidden = true; toast("Пароль изменён", "ok"); } catch (e) { toast(String(e), "bad"); } });
});
if ($("exportFileBtn")) $("exportFileBtn").addEventListener("click", () => {
  showL3("Экспорт keystore-файла", `<div class="seed-warn">⚠️ Файл зашифрован паролем. Храни в безопасном месте.</div>`, async () => { try { const blob = await inv("export_keystore_file"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([new Uint8Array(blob)], { type: "application/octet-stream" })); a.download = "qxv-wallet-backup.qxv"; a.click(); toast("Файл скачан", "ok"); } catch (e) { toast("Нужна новая версия CLI", "bad"); } });
});
refresh().catch((e) => toast(String(e), "bad"));
// --- multi-account ---
let wallets = [];
let curName = null;

async function loadWallets() {
  wallets = await inv("list_wallets");
  curName = await inv("current_wallet");
}

function renderAcctSwitch() {
  const w = wallets.find((x) => x.name === curName);
  $("acctName").textContent = curName || "—";
  $("acctAddr").textContent = w ? w.address.slice(0, 14) + "…" : "—";
  $("acctAva").textContent = curName ? curName[0].toUpperCase() : "Q";
}

function renderAuthLock() {
  const box = $("auth-locked");
  if (!box) return;
  box.innerHTML = '<h2>Выбери кошелёк</h2><div class="acct-list">' +
    wallets.map((w) => `<div class="acct-row" data-unlock="${w.name}"><div class="acct-ava">${w.name[0].toUpperCase()}</div><div><strong>${w.name}</strong><span class="muted">${w.address.slice(0, 18)}…</span></div><span class="muted">→</span></div>`).join("") +
    '</div><label>Пароль<input id="pwUnlock" type="password" placeholder="••••••••" /></label><button id="unlockBtn" class="btn primary block">Разблокировать</button>';
  let selected = wallets[0] ? wallets[0].name : null;
  box.querySelectorAll("[data-unlock]").forEach((r) => r.addEventListener("click", () => {
    selected = r.dataset.unlock;
    box.querySelectorAll(".acct-row").forEach((x) => x.classList.toggle("current", x.dataset.unlock === selected));
  }));
  if (box.querySelector(".acct-row")) box.querySelector(".acct-row").classList.add("current");
  $("unlockBtn").addEventListener("click", async () => {
    try {
      await inv("unlock_wallet", { name: selected, password: $("pwUnlock").value });
      toast("Разблокировано", "ok"); await refresh();
    } catch (e) { toast(String(e), "bad"); }
  });
}

$("acctSwitch").addEventListener("click", () => {
  $("modal2Body").innerHTML = `<h3>Кошельки</h3><div class="acct-list">` +
    wallets.map((w) => `<div class="acct-row ${w.name === curName ? "current" : ""}" data-sel="${w.name}"><div class="acct-ava">${w.name[0].toUpperCase()}</div><div><strong>${w.name}</strong><span class="muted">${w.address.slice(0, 18)}…</span></div>${w.name === curName ? '<span class="pill ok">✓</span>' : ""}</div>`).join("") +
    `</div><label>Новый кошелёк</label><div class="row"><input id="newAccName" placeholder="trading" /><button id="newAccBtn" class="btn primary">+</button></div>`;
  $("modal2").hidden = false;
  $("modal2Body").querySelectorAll("[data-sel]").forEach((r) => r.addEventListener("click", async () => {
    try { await inv("switch_wallet", { name: r.dataset.sel }); } catch (e) {}
    curName = r.dataset.sel; renderAcctSwitch(); renderAuthLock();
    $("modal2").hidden = true;
    $("view-app").hidden = true; $("view-auth").hidden = false;
    $("auth-setup").hidden = true; $("auth-locked").hidden = false;
  }));
  $("newAccBtn").addEventListener("click", async () => {
    const n = $("newAccName").value.trim();
    if (!n) { toast("Имя обязательно", "bad"); return; }
    $("modal2").hidden = true;
    $("auth-setup").hidden = false; $("auth-locked").hidden = true;
    $("view-app").hidden = true; $("view-auth").hidden = false;
    if ($("accNameInput")) $("accNameInput").value = n;
  });
});
