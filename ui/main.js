const inv = window.__TAURI__.core.invoke;
const $ = (id) => document.getElementById(id);
let pending = null, l3Cb = null;
let history = JSON.parse(localStorage.getItem("qxv_history") || "[]");
let hidden = new Set(JSON.parse(localStorage.getItem("qxv_hidden") || "[]"));
let tokens = JSON.parse(localStorage.getItem("qxv_tokens") || "[]");
let nfts = JSON.parse(localStorage.getItem("qxv_nfts") || "[]");
let capsules = JSON.parse(localStorage.getItem("qxv_capsules") || "null") || DEMO.CAPSULES;
let heirs = JSON.parse(localStorage.getItem("qxv_heirs") || "null") || DEMO.HEIRS;
let trusted = JSON.parse(localStorage.getItem("qxv_trusted") || "null") || DEMO.TRUSTED;
let wallets = [], curName = null, selectedWallet = null;
let trSide = "buy", trPairSym = "QXV";

function toast(m, k) { const t = $("toast"); if (!t) return; t.textContent = m; t.className = "toast show " + (k || ""); clearTimeout(t._h); t._h = setTimeout(() => (t.className = "toast"), 4000); }
async function copy(text) { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; t.className = "sr-only"; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); } toast("Скопировано", "ok"); }
function sparkSvg(seed, w, h, color) { const pts = DEMO.spark(seed, 24); const mx = Math.max(...pts), mn = Math.min(...pts); const d = pts.map((p, i) => (i ? "L" : "M") + (i * w / (pts.length - 1)).toFixed(1) + "," + (h - ((p - mn) / (mx - mn || 1)) * h).toFixed(1)).join(" "); return `<svg class="asset-spark" viewBox="0 0 ${w} ${h}"><path d="${d}" stroke="${color}"/></svg>`; }
function chgSpan(v) { return `<span class="${v >= 0 ? "up" : "down"}">${v >= 0 ? "+" : ""}${v.toFixed(2)}%</span>`; }
function priceOf(s) { return DEMO.ASSETS[s] ? DEMO.ASSETS[s].price : (tokens.find((t) => t.symbol === s) || {}).price || 0; }
function iconOf(s) { const a = DEMO.ASSETS[s]; return { icon: a ? a.icon : (s[0] || "?"), color: a ? a.color : "#64748b" }; }
function holdings() { return Object.assign({}, DEMO.PORTFOLIO); }
function genContract() { return Array.from({ length: 40 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join(""); }

function showL3(desc, body, onConfirm) { if ($("l3Desc")) $("l3Desc").textContent = desc; if ($("l3Body")) $("l3Body").innerHTML = body; if ($("l3")) $("l3").hidden = false; l3Cb = onConfirm; }
function openModal(html) { if ($("modal2Body")) $("modal2Body").innerHTML = html; if ($("modal2")) $("modal2").hidden = false; }
function closeModal() { if ($("modal2")) $("modal2").hidden = true; }

function renderTicker() { if (!$("ticker")) return; const it = Object.keys(DEMO.ASSETS).filter((s) => s !== "wQXV").map((s) => { const a = DEMO.ASSETS[s]; return `<span class="tk"><b>${s}/USDT</b> ${DEMO.fmtUsd(a.price)} ${chgSpan(a.chg)}</span>`; }).join(""); $("ticker").innerHTML = it + it; }

function renderPortfolio() {
  const hold = holdings(); const rows = Object.keys(hold).filter((s) => !hidden.has(s));
  const total = rows.reduce((sum, s) => sum + hold[s] * priceOf(s), 0);
  if ($("totalUsd")) $("totalUsd").textContent = DEMO.fmtUsd(total);
  if ($("totalQxv")) $("totalQxv").textContent = "≈ " + DEMO.fmtNum(total / priceOf("QXV")) + " QXV";
  let acc = 0; const segs = []; rows.forEach((s) => { const sh = (hold[s] * priceOf(s) / (total || 1)) * 360; segs.push(`${iconOf(s).color} ${acc}deg ${acc + sh}deg`); acc += sh; });
  if ($("donut")) $("donut").style.background = `conic-gradient(${segs.join(",")})`;
  if ($("assetList")) {
    $("assetList").innerHTML = rows.map((s, i) => { const ic = iconOf(s), p = priceOf(s), v = hold[s] * p; return `<div class="asset-row"><div class="asset-ico" style="background:${ic.color}">${ic.icon}</div><div class="asset-info"><strong>${s}</strong><span class="muted xs">${DEMO.fmtUsd(p)}</span></div>${sparkSvg(1000 + i * 7, 80, 28, ic.color)}<div class="asset-right"><span>${DEMO.fmtNum(v)}</span><span class="muted xs">${DEMO.fmtNum(hold[s])} ${s}</span></div><div class="asset-acts">${s === "wQXV" ? `<button class="btn ghost small" data-goto="wrap">Мост</button>` : ""}<button class="icon-btn" data-hide="${s}">×</button></div></div>`; }).join("") || '<p class="muted xs">Все скрыты</p>';
    $("assetList").querySelectorAll("[data-hide]").forEach((b) => b.addEventListener("click", () => { hidden.add(b.dataset.hide); localStorage.setItem("qxv_hidden", JSON.stringify([...hidden])); renderPortfolio(); }));
    $("assetList").querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.goto)));
  }
}

function renderMarkets() {
  if (!$("mkBody")) return; const q = ($("mkSearch") ? $("mkSearch").value : "").toUpperCase();
  const syms = ["QXV","BTC","ETH","SOL","TON","ADA","DOT","AVAX","MATIC","BNB","TRX","NEAR","APT","wQXV","USDT","USDC"].filter((s) => s.includes(q));
  $("mkBody").innerHTML = syms.map((s, i) => { const a = DEMO.ASSETS[s]; return `<div class="mk-row" data-pair="${s}"><span class="mk-pair"><div class="asset-ico" style="width:32px;height:32px;font-size:14px;background:${a.color}">${a.icon}</div>${s}/USDT</span><span>${DEMO.fmtUsd(a.price)}</span><span>${chgSpan(a.chg)}</span><span class="muted">${(a.vol / 1e6).toFixed(1)}M</span><span>${sparkSvg(2000 + i * 13, 100, 30, a.chg >= 0 ? "#10b981" : "#ef4444")}</span></div>`; }).join("");
  $("mkBody").querySelectorAll(".mk-row").forEach((r) => r.addEventListener("click", () => { trPairSym = r.dataset.pair; showTab("trade"); }));
}

function drawCandles() {
  if (!$("candles")) return; const cv = $("candles"), ctx = cv.getContext("2d");
  const cs = DEMO.candles(trPairSym.charCodeAt(0) * 97 + trPairSym.length, 60); const W = cv.width, H = cv.height, pad = 28;
  const hi = Math.max(...cs.map((c) => c.h)), lo = Math.min(...cs.map((c) => c.l)); ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "#232b45"; ctx.fillStyle = "#5a6380"; ctx.font = "10px Consolas";
  for (let g = 0; g <= 4; g++) { const y = pad / 2 + (H - pad) * g / 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W - pad, y); ctx.stroke(); ctx.fillText((hi - (hi - lo) * g / 4).toFixed(2), W - pad + 4, y + 3); }
  const cw = (W - pad) / cs.length; const yy = (v) => pad / 2 + (hi - v) / (hi - lo) * (H - pad);
  cs.forEach((c, i) => { const x = i * cw + cw / 2, up = c.c >= c.o; ctx.strokeStyle = ctx.fillStyle = up ? "#10b981" : "#ef4444"; ctx.beginPath(); ctx.moveTo(x, yy(c.h)); ctx.lineTo(x, yy(c.l)); ctx.stroke(); ctx.fillRect(x - cw * 0.32, Math.min(yy(c.o), yy(c.c)), cw * 0.64, Math.max(1, Math.abs(yy(c.o) - yy(c.c)))); });
}

function renderTrade() {
  if (!$("trPrice")) return; const a = DEMO.ASSETS[trPairSym] || { price: 1, chg: 0 };
  $("trPrice").textContent = DEMO.fmtUsd(a.price); if ($("trChg")) $("trChg").innerHTML = chgSpan(a.chg);
  if ($("trMid")) { $("trMid").textContent = DEMO.fmtUsd(a.price); $("trMid").className = "ob-mid " + (a.chg >= 0 ? "up" : "down"); }
  const ob = DEMO.orderbook(a.price, trPairSym.length * 31); const maxS = Math.max(...ob.bids.map((r) => r.size), ...ob.asks.map((r) => r.size));
  if ($("obAsks")) $("obAsks").innerHTML = ob.asks.slice().reverse().map((r) => `<div class="ob-row ask"><span class="bar" style="width:${r.size / maxS * 100}%"></span><span>${r.price.toFixed(4)}</span><span>${r.size}</span></div>`).join("");
  if ($("obBids")) $("obBids").innerHTML = ob.bids.map((r) => `<div class="ob-row bid"><span class="bar" style="width:${r.size / maxS * 100}%"></span><span>${r.price.toFixed(4)}</span><span>${r.size}</span></div>`).join("");
  if ($("trPriceIn")) $("trPriceIn").value = a.price.toFixed(4); drawCandles();
}

function renderTokens() { if (!$("tkList")) return; $("tkCount").textContent = tokens.length; if (!tokens.length) { $("tkList").innerHTML = '<p class="muted xs">Пока нет</p>'; return; }
  $("tkList").innerHTML = tokens.map((t, i) => `<div class="tk-card"><div class="tk-header"><div class="tk-ico">${t.icon}</div><div><strong>${t.name}</strong><span class="muted">${t.symbol} · ${t.type}</span></div></div><div class="tk-meta"><span><span>Supply</span><span>${DEMO.fmtNum(t.supply)}</span></span><span><span>Decimals</span><span>${t.decimals}</span></span><span><span>Burn</span><span>${t.burn}%</span></span><span><span>Контракт</span><span style="font-family:Consolas,monospace;font-size:10px">0x${t.contract.slice(0,12)}…</span></span></div><p class="muted xs">${t.desc || ""}</p><div class="tk-actions"><button class="btn ghost small" data-tk-copy="${i}">Копировать</button><button class="btn ghost small" data-tk-del="${i}">Удалить</button></div></div>`).join("");
  $("tkList").querySelectorAll("[data-tk-del]").forEach((b) => b.addEventListener("click", () => { tokens.splice(+b.dataset.tkDel, 1); localStorage.setItem("qxv_tokens", JSON.stringify(tokens)); renderTokens(); toast("Удалён", "ok"); }));
  $("tkList").querySelectorAll("[data-tk-copy]").forEach((b) => b.addEventListener("click", () => copy("0x" + tokens[+b.dataset.tkCopy].contract)));
}

function renderNfts() { if (!$("nftList")) return; $("nftCount").textContent = nfts.length; if (!nfts.length) { $("nftList").innerHTML = '<p class="muted xs">Пока нет</p>'; return; }
  $("nftList").innerHTML = nfts.map((n, i) => `<div class="tk-card"><div class="tk-header"><div class="tk-ico" style="background:${n.bg}">${n.image}</div><div><strong>${n.name}</strong><span class="muted">${n.collection}</span></div></div><div class="tk-meta"><span><span>Supply</span><span>${n.supply}</span></span><span><span>Royalty</span><span>${n.royalty}%</span></span><span><span>Контракт</span><span style="font-family:Consolas,monospace;font-size:10px">0x${n.contract.slice(0,12)}…</span></span></div>${n.traits.length ? `<div class="nft-preview-traits">${n.traits.map((t) => `<span class="trait-chip"><strong>${t.type}:</strong> ${t.value}</span>`).join("")}</div>` : ""}<div class="tk-actions"><button class="btn ghost small" data-nft-del="${i}">Удалить</button></div></div>`).join("");
  $("nftList").querySelectorAll("[data-nft-del]").forEach((b) => b.addEventListener("click", () => { nfts.splice(+b.dataset.nftDel, 1); localStorage.setItem("qxv_nfts", JSON.stringify(nfts)); renderNfts(); toast("Удалён", "ok"); }));
}

function addTraitRow() { if (!$("nftTraits")) return; const div = document.createElement("div"); div.className = "trait-row"; div.innerHTML = `<input placeholder="Тип (Rarity)" /><input placeholder="Значение (Legendary)" /><button class="btn ghost small">×</button>`; $("nftTraits").appendChild(div); div.querySelector("button").addEventListener("click", () => div.remove()); }
function getTraits() { return [...$("nftTraits").querySelectorAll(".trait-row")].map((r) => { const i = r.querySelectorAll("input"); return { type: i[0].value.trim(), value: i[1].value.trim() }; }).filter((t) => t.type && t.value); }

function renderCapsules() { if (!$("capsuleList")) return; $("capsuleList").innerHTML = capsules.map((c) => `<div class="cap-item"><div class="cap-ico">📦</div><div><strong>${c.note}</strong><span class="muted">Кому: ${c.to} · ${c.amount.toLocaleString()} QXV · ${c.date}</span></div><span class="cap-status ${c.status}">${c.status === "locked" ? "Запечатано" : "Открыто"}</span></div>`).join("") || '<p class="muted xs">Нет капсул</p>'; }
function renderHeirs() { if (!$("heirList")) return; const tot = heirs.reduce((s, h) => s + h.share, 0); $("heirList").innerHTML = heirs.map((h) => `<div class="cap-item"><div class="cap-ico">👤</div><div><strong>${h.name}</strong><span class="muted">${h.verified ? "подтверждён" : "ожидает"}</span></div><div><span class="heir-share">${h.share}%</span><br><span class="heir-verified ${h.verified ? "yes" : "no"}">${h.verified ? "✓" : "⏳"}</span></div></div>`).join("") + `<div class="muted xs">Всего: ${tot}%${tot < 100 ? " → остаток казне" : ""}</div>`; }
function renderTrusted() { if (!$("trustedList")) return; $("trustedList").innerHTML = trusted.map((t, i) => `<div class="cap-item"><div class="cap-ico">🔑</div><div><strong>${t.name}</strong><span class="muted">${t.key} · ${t.added}</span></div><button class="icon-btn" data-rm-trust="${i}">×</button></div>`).join("") || '<p class="muted xs">Нет контактов</p>';
  $("trustedList").querySelectorAll("[data-rm-trust]").forEach((b) => b.addEventListener("click", () => { trusted.splice(+b.dataset.rmTrust, 1); localStorage.setItem("qxv_trusted", JSON.stringify(trusted)); renderTrusted(); toast("Удалён", "ok"); })); }
function renderWrap() { if (!$("wbQxv")) return; const h = holdings(); $("wbQxv").textContent = DEMO.fmtNum(h.QXV || 0) + " QXV"; $("wbWqxv").textContent = DEMO.fmtNum(h.wQXV || 0) + " wQXV"; }
function renderNft() { if (!$("nftGrid")) return; const arts = ["linear-gradient(135deg,#7c3aed,#06b6d4)","linear-gradient(135deg,#f59e0b,#ef4444)","linear-gradient(135deg,#10b981,#3b82f6)","linear-gradient(135deg,#ec4899,#8b5cf6)","linear-gradient(135deg,#06b6d4,#84cc16)","linear-gradient(135deg,#f97316,#a855f7)"]; $("nftGrid").innerHTML = arts.map((g, i) => `<div class="nft-card"><div class="nft-art" style="background:${g}"><span class="nft-badge">QRNG</span></div><div class="nft-body"><strong>Quantum Shard #${i + 1}</strong><p class="muted xs">Floor ${DEMO.fmtUsd((i + 1) * 12.5)}</p></div></div>`).join(""); }
function renderEarn() { if (!$("earnGrid")) return; const p = [["Делегирование","8–12%","от 10 000 QXV"],["Квантовый сейф","12–15%","от 1 000 000 QXV"],["P2P-страж","10–14%","от 500 000 QXV"],["Валидатор","15–20%","от 10 000 000 QXV"]]; $("earnGrid").innerHTML = p.map((x) => `<div class="earn-card"><p class="muted sm">${x[0]}</p><div class="apy">${x[1]}</div><p class="muted xs">${x[2]} · docs/03</p><button class="btn ghost block small" disabled>Скоро</button></div>`).join(""); }
function renderSwap() { if (!$("swFrom")) return; const syms = Object.keys(DEMO.ASSETS).filter((s) => s !== "wQXV"); $("swFrom").innerHTML = syms.map((s) => `<option>${s}</option>`).join(""); $("swTo").innerHTML = syms.map((s) => `<option>${s}</option>`).join(""); $("swFrom").value = "QXV"; $("swTo").value = "USDT"; recalcSwap(); }
function recalcSwap() { if (!$("swFromAmt")) return; const fa = parseFloat($("swFromAmt").value || 0), from = $("swFrom").value, to = $("swTo").value; const rate = priceOf(from) / priceOf(to), out = fa * rate * 0.997; if ($("swToAmt")) $("swToAmt").value = out ? out.toFixed(4) : ""; if ($("swFromUsd")) $("swFromUsd").textContent = DEMO.fmtUsd(fa * priceOf(from)); if ($("swToUsd")) $("swToUsd").textContent = out ? DEMO.fmtUsd(out * priceOf(to)) : ""; if ($("swRate")) $("swRate").textContent = "1 " + from + " = " + rate.toFixed(4) + " " + to; if ($("swFee")) $("swFee").textContent = fa ? DEMO.fmtNum(fa * 0.003) + " " + from : "—"; }
function renderHistory() { if (!$("historyList")) return; $("historyList").innerHTML = history.length ? history.slice().reverse().map((tx) => `<div class="tx-item"><div class="tx-ico"><svg class="ic"><use href="#i-${tx.kind === "trade" ? "trade" : tx.kind === "wrap" ? "wrap" : "send"}"/></svg></div><div class="tx-info"><strong>${tx.title}</strong><span class="muted">${tx.sub || ""}</span></div><div class="tx-right"><span class="amount">${tx.amount}</span><span class="time">${new Date(tx.ts).toLocaleString("ru-RU")}</span></div></div>`).join("") : '<p class="muted xs">Пока нет операций</p>'; }
function pushHistory(tx) { history.push(tx); localStorage.setItem("qxv_history", JSON.stringify(history)); renderHistory(); }

function showTab(name) {
  ["overview","send","receive","vault","markets","trade","swap","wrap","create-token","create-nft","bunker","canary","agents","capsules","heirs","recover","nft","fiat","earn","history","settings"].forEach((t) => { const el = $("tab-" + t); if (el) el.hidden = t !== name; });
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  if (name === "markets") renderMarkets(); if (name === "trade") renderTrade(); if (name === "swap") renderSwap();
  if (name === "nft") renderNft(); if (name === "earn") renderEarn(); if (name === "history") renderHistory();
  if (name === "capsules") renderCapsules(); if (name === "heirs") renderHeirs(); if (name === "recover") renderTrusted();
  if (name === "wrap") renderWrap(); if (name === "create-token") renderTokens(); if (name === "create-nft") renderNfts();
}

function renderAcctSwitch() { const w = wallets.find((x) => x.name === curName); if ($("acctName")) $("acctName").textContent = curName || "—"; if ($("acctAddr")) $("acctAddr").textContent = w ? w.address.slice(0, 14) + "…" : "—"; if ($("acctAva")) $("acctAva").textContent = curName ? curName[0].toUpperCase() : "Q"; }
function renderAcctList() {
  const box = $("acctList"); if (!box) return;
  box.innerHTML = wallets.map((w) => `<div class="acct-row ${w.name === selectedWallet ? "current" : ""}" data-unlock="${w.name}"><div class="acct-ava">${w.name[0].toUpperCase()}</div><div><strong>${w.name}</strong><span class="muted">${w.address.slice(0, 18)}…</span></div><span class="muted">→</span></div>`).join("");
  box.querySelectorAll("[data-unlock]").forEach((r) => r.addEventListener("click", () => { selectedWallet = r.dataset.unlock; box.querySelectorAll(".acct-row").forEach((x) => x.classList.toggle("current", x.dataset.unlock === selectedWallet)); }));
}
async function loadWallets() { wallets = await inv("list_wallets"); curName = await inv("current_wallet"); if (!selectedWallet) selectedWallet = wallets[0] ? wallets[0].name : null; }

async function refresh() {
  const has = await inv("has_wallet"), un = await inv("is_unlocked");
  if ($("view-auth")) $("view-auth").hidden = un; if ($("view-app")) $("view-app").hidden = !un;
  await loadWallets();
  if (!un) {
    if ($("auth-setup")) $("auth-setup").hidden = has; if ($("auth-locked")) $("auth-locked").hidden = !has;
    if ($("auth-verify")) $("auth-verify").hidden = true;
    if (has) renderAcctList();
    return;
  }
  if ($("addrText2")) $("addrText2").textContent = (await inv("get_address")) || "";
  renderAcctSwitch(); renderTicker(); renderPortfolio(); showTab("overview");
}

// auth
if ($("createBtn")) $("createBtn").addEventListener("click", async () => { try { if ($("pw1").value !== $("pw2").value) throw "Пароли не совпадают"; await inv("create_wallet", { name: ($("accNameInput").value.trim() || "main"), password: $("pw1").value }); $("pw1").value = ""; $("pw2").value = ""; toast("Кошелёк создан", "ok"); await refresh(); } catch (e) { toast(String(e), "bad"); } });
if ($("unlockBtn")) $("unlockBtn").addEventListener("click", async () => { try { await inv("unlock_wallet", { name: selectedWallet, password: $("pwUnlock").value }); $("pwUnlock").value = ""; toast("Разблокировано", "ok"); await refresh(); } catch (e) { toast(String(e), "bad"); } });
if ($("lockBtn")) $("lockBtn").addEventListener("click", async () => { await inv("lock_wallet"); if ($("sendResult")) $("sendResult").hidden = true; await refresh(); });
if ($("authVerifyToggle")) $("authVerifyToggle").addEventListener("click", () => { if ($("auth-verify")) $("auth-verify").hidden = !$("auth-verify").hidden; });
if ($("acctSwitch")) $("acctSwitch").addEventListener("click", () => { openModal(`<h3>Кошельки</h3><div class="acct-list">` + wallets.map((w) => `<div class="acct-row ${w.name === curName ? "current" : ""}" data-sel="${w.name}"><div class="acct-ava">${w.name[0].toUpperCase()}</div><div><strong>${w.name}</strong><span class="muted">${w.address.slice(0,18)}…</span></div>${w.name === curName ? '<span class="pill ok">✓</span>' : ""}</div>`).join("") + `</div><label>Новый кошелёк</label><div class="row"><input id="newAccName" placeholder="trading" /><button id="newAccBtn" class="btn primary">+</button></div>`);
  $("modal2Body").querySelectorAll("[data-sel]").forEach((r) => r.addEventListener("click", async () => { await inv("lock_wallet"); selectedWallet = r.dataset.sel; await refresh(); closeModal(); }));
  $("newAccBtn").addEventListener("click", () => { closeModal(); if ($("auth-setup")) $("auth-setup").hidden = false; if ($("auth-locked")) $("auth-locked").hidden = true; if ($("view-auth")) $("view-auth").hidden = false; if ($("view-app")) $("view-app").hidden = true; if ($("accNameInput")) $("accNameInput").value = ($("newAccName") ? $("newAccName").value.trim() : "") || "main"; }));
});

// nav + send
document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.goto)));
if ($("mkSearch")) $("mkSearch").addEventListener("input", renderMarkets);
if ($("trPair")) $("trPair").addEventListener("change", () => { trPairSym = $("trPair").value; renderTrade(); });
if ($("trSubmit")) $("trSubmit").addEventListener("click", () => { const a = parseFloat($("trAmt").value || 0); if (!(a > 0)) { toast("Введи количество", "bad"); return; } pushHistory({ kind: "trade", title: (trSide === "buy" ? "Покупка" : "Продажа") + " (демо)", sub: trPairSym + "/USDT", amount: (trSide === "buy" ? "+" : "-") + a + " " + trPairSym, ts: Date.now() }); toast("Демо-ордер исполнен", "ok"); });
if ($("buyTab")) $("buyTab").addEventListener("click", () => { trSide = "buy"; $("buyTab").classList.add("active"); $("sellTab").classList.remove("active"); $("trSubmit").textContent = "Купить"; });
if ($("sellTab")) $("sellTab").addEventListener("click", () => { trSide = "sell"; $("sellTab").classList.add("active"); $("buyTab").classList.remove("active"); $("trSubmit").textContent = "Продать"; });
if ($("swFlip")) $("swFlip").addEventListener("click", () => { const t = $("swFrom").value; $("swFrom").value = $("swTo").value; $("swTo").value = t; recalcSwap(); });
["swFromAmt","swFrom","swTo"].forEach((id) => { if ($(id)) $(id).addEventListener("input", recalcSwap); });
if ($("swBtn")) $("swBtn").addEventListener("click", () => { const a = parseFloat($("swFromAmt").value || 0); if (!(a > 0)) { toast("Введи количество", "bad"); return; } pushHistory({ kind: "trade", title: "Своп (демо)", sub: $("swFrom").value + " → " + $("swTo").value, amount: DEMO.fmtNum(a) + " " + $("swFrom").value, ts: Date.now() }); toast("Демо-своп", "ok"); });
if ($("wrapBtn")) $("wrapBtn").addEventListener("click", () => { const a = parseFloat($("wrapAmt").value || 0); if (!(a > 0)) { toast("Введи количество", "bad"); return; } showL3("Wrap QXV → wQXV", `<div class="kv"><span>Количество</span><strong>${a} QXV</strong></div><div class="kv"><span>Получишь</span><strong>${a} wQXV</strong></div>`, () => { pushHistory({ kind: "wrap", title: "Wrap (демо)", sub: "QXV → wQXV", amount: a + " QXV", ts: Date.now() }); if ($("wrapResult")) $("wrapResult").textContent = "✅ " + a + " QXV → " + a + " wQXV (демо)"; toast("Wrap (демо)", "ok"); renderWrap(); }); });
if ($("unwrapBtn")) $("unwrapBtn").addEventListener("click", () => { const a = parseFloat($("wrapAmt").value || 0); if (!(a > 0)) { toast("Введи количество", "bad"); return; } showL3("Unwrap wQXV → QXV", `<div class="kv"><span>Количество</span><strong>${a} wQXV</strong></div>`, () => { pushHistory({ kind: "wrap", title: "Unwrap (демо)", sub: "wQXV → QXV", amount: a + " wQXV", ts: Date.now() }); if ($("wrapResult")) $("wrapResult").textContent = "✅ " + a + " wQXV → " + a + " QXV (демо)"; toast("Unwrap (демо)", "ok"); renderWrap(); }); });
if ($("sendBtn")) $("sendBtn").addEventListener("click", () => { try { const to = $("toInput").value.trim(), amount = $("amountInput").value.trim(); if (!/^[0-9a-fA-F]{64}$/.test(to)) throw "Адрес — 64 hex"; if (!/^\d+$/.test(amount)) throw "Сумма — целое"; pending = { to, amount, body: $("memoInput").value }; showL3("Подтверждение отправки", `<div class="kv"><span>Кому</span><code>${to}</code></div><div class="kv"><span>Сумма</span><strong>${amount} QXV</strong></div><div class="kv"><span>Сообщение</span><span>${pending.body || "—"}</span></div>`, async () => { try { const env = await inv("sign_tx", pending); if ($("envOut")) $("envOut").value = env; if ($("sendResult")) $("sendResult").hidden = false; pushHistory({ kind: "send", title: "Отправлено", sub: to.slice(0, 16) + "…", amount: "-" + amount + " QXV", ts: Date.now() }); toast("Подписано (ML-DSA+Ed25519)", "ok"); } catch (e) { toast(String(e), "bad"); } }); } catch (e) { toast(String(e), "bad"); } });
if ($("copyAddrBtn2")) $("copyAddrBtn2").addEventListener("click", () => copy($("addrText2").textContent));
if ($("copyEnvBtn")) $("copyEnvBtn").addEventListener("click", () => copy($("envOut").value));

// capsule/heir/trusted add
if ($("newCapsuleBtn")) $("newCapsuleBtn").addEventListener("click", () => { openModal(`<h3>Новая капсула <span class="chip">демо</span></h3><label>Кому</label><input id="capTo" placeholder="@мама" /><label>Сумма QXV</label><input id="capAmt" placeholder="1000" /><label>Дата</label><input id="capDate" type="date" /><label>Сообщение</label><input id="capNote" placeholder="На 18-летие" /><div class="row end"><button id="capCancel" class="btn ghost">Отмена</button><button id="capOk" class="btn primary">Запечатать</button></div>`);
  $("capCancel").addEventListener("click", closeModal);
  $("capOk").addEventListener("click", () => { const to = $("capTo").value.trim(), amt = parseFloat($("capAmt").value || 0), date = $("capDate").value, note = $("capNote").value; if (!to || !(amt > 0) || !date) { toast("Заполни поля", "bad"); return; } capsules.push({ to, amount: amt, date, note, status: "locked" }); localStorage.setItem("qxv_capsules", JSON.stringify(capsules)); closeModal(); renderCapsules(); pushHistory({ kind: "capsule", title: "Капсула", sub: to + " · " + date, amount: amt + " QXV", ts: Date.now() }); toast("Капсула запечатана (демо)", "ok"); }); });
if ($("addHeirBtn")) $("addHeirBtn").addEventListener("click", () => { openModal(`<h3>Наследник <span class="chip">демо</span></h3><label>@name</label><input id="hName" placeholder="@брат" /><label>Доля %</label><input id="hShare" type="number" placeholder="30" /><div class="row end"><button id="hCancel" class="btn ghost">Отмена</button><button id="hOk" class="btn primary">Добавить</button></div>`);
  $("hCancel").addEventListener("click", closeModal); $("hOk").addEventListener("click", () => { const name = $("hName").value.trim(), share = parseInt($("hShare").value || 0); if (!name || !(share > 0)) { toast("Заполни поля", "bad"); return; } heirs.push({ name, share, verified: false }); localStorage.setItem("qxv_heirs", JSON.stringify(heirs)); closeModal(); renderHeirs(); toast("Добавлен (демо)", "ok"); }); });
if ($("addTrustedBtn")) $("addTrustedBtn").addEventListener("click", () => { openModal(`<h3>Доверенный контакт <span class="chip">демо</span></h3><label>@name</label><input id="tName" placeholder="@друг" /><div class="row end"><button id="tCancel" class="btn ghost">Отмена</button><button id="tOk" class="btn primary">Добавить</button></div>`);
  $("tCancel").addEventListener("click", closeModal); $("tOk").addEventListener("click", () => { const name = $("tName").value.trim(); if (!name) { toast("Введи @name", "bad"); return; } trusted.push({ name, key: "xxxx…yyyy", added: new Date().toISOString().slice(0, 10) }); localStorage.setItem("qxv_trusted", JSON.stringify(trusted)); closeModal(); renderTrusted(); toast("Добавлен (демо)", "ok"); }); });

// token create
if ($("tkCreateBtn")) $("tkCreateBtn").addEventListener("click", () => { const name = $("tkName").value.trim(), symbol = $("tkSymbol").value.trim().toUpperCase(); const supply = parseFloat($("tkSupply").value || 0), decimals = parseInt($("tkDecimals").value || 18); if (!name || !symbol || !(supply > 0)) { toast("Заполни название, символ, supply", "bad"); return; } if (symbol.length < 3 || symbol.length > 5) { toast("Символ 3-5 букв", "bad"); return; } const total = ["tkTeam","tkLiquidity","tkStaking","tkMarketing"].reduce((s, id) => s + parseInt($(id).value || 0), 0); if (total !== 100) { toast("Токеномика = 100% (сейчас " + total + "%)", "bad"); return; } tokens.push({ name, symbol, supply, decimals, price: 0.05, desc: $("tkDesc").value.trim(), icon: $("tkIcon").value || "🪙", type: $("tkType").value, burn: parseFloat($("tkBurn").value || 0), contract: genContract(), created: Date.now() }); localStorage.setItem("qxv_tokens", JSON.stringify(tokens)); renderTokens(); toast(symbol + " создан (демо)", "ok"); $("tkName").value = ""; $("tkSymbol").value = ""; $("tkSupply").value = ""; $("tkDesc").value = ""; });
if ($("tkPreviewBtn")) $("tkPreviewBtn").addEventListener("click", () => { openModal(`<h3>Превью токена</h3><div class="tk-card" style="margin-top:14px"><div class="tk-header"><div class="tk-ico">${$("tkIcon").value || "🪙"}</div><div><strong>${$("tkName").value || "Token"}</strong><span class="muted">${$("tkSymbol").value || "TKN"} · ${$("tkType").value}</span></div></div><div class="tk-meta"><span><span>Supply</span><span>${$("tkSupply").value || 0}</span></span><span><span>Decimals</span><span>${$("tkDecimals").value}</span></span><span><span>Burn</span><span>${$("tkBurn").value}%</span></span></div><p class="muted xs">${$("tkDesc").value || "—"}</p></div><div class="row end"><button id="tkPrevClose" class="btn ghost">Закрыть</button></div>`); $("tkPrevClose").addEventListener("click", closeModal); });

// nft create
if ($("nftAddTraitBtn")) $("nftAddTraitBtn").addEventListener("click", addTraitRow);
if ($("nftCreateBtn")) $("nftCreateBtn").addEventListener("click", () => { const collection = $("nftCollection").value.trim(), name = $("nftName").value.trim(); if (!collection || !name) { toast("Заполни коллекцию и название", "bad"); return; } nfts.push({ collection, name, desc: $("nftDesc").value.trim(), image: $("nftImage").value || "🎨", bg: $("nftBg").value, supply: parseInt($("nftSupply").value || 1), royalty: parseInt($("nftRoyalty").value || 0), traits: getTraits(), contract: genContract(), created: Date.now() }); localStorage.setItem("qxv_nfts", JSON.stringify(nfts)); renderNfts(); toast(name + " создан (демо)", "ok"); $("nftName").value = ""; $("nftDesc").value = ""; $("nftTraits").innerHTML = ""; });
if ($("nftPreviewBtn")) $("nftPreviewBtn").addEventListener("click", () => { const traits = getTraits(); openModal(`<h3>Превью NFT</h3><div class="nft-preview"><div class="nft-preview-img" style="background:${$("nftBg").value}">${$("nftImage").value || "🎨"}</div><div class="nft-preview-body"><strong>${$("nftName").value || "NFT"}</strong><span class="muted">${$("nftCollection").value || "Collection"}</span><p class="muted xs">${$("nftDesc").value || "—"}</p>${traits.length ? `<div class="nft-preview-traits">${traits.map((t) => `<span class="trait-chip"><strong>${t.type}:</strong> ${t.value}</span>`).join("")}</div>` : ""}</div></div><div class="row end"><button id="nftPrevClose" class="btn ghost">Закрыть</button></div>`); $("nftPrevClose").addEventListener("click", closeModal); });

// settings
if ($("exportSeedBtn")) $("exportSeedBtn").addEventListener("click", () => { showL3("Экспорт сид-фразы", `<div class="seed-warn">⚠️ Никогда не передавай сид. Кто увидит 64 hex — получит полный доступ.</div><div class="seed-display" id="seedOut">[введи пароль ниже]</div><label>Пароль кошелька</label><input id="seedPw" type="password" /><div class="row end"><button id="seedShow" class="btn primary">Показать и скопировать</button></div>`, () => {});
  $("seedShow").addEventListener("click", async () => { try { const seed = await inv("export_seed", { name: curName, password: $("seedPw").value }); $("seedOut").textContent = seed; copy(seed); } catch (e) { toast(String(e), "bad"); } }); });
if ($("importSeedBtn")) $("importSeedBtn").addEventListener("click", () => { openModal(`<h3>Импорт кошелька</h3><label>Имя</label><input id="impName" value="restored" /><label>64 hex-сида</label><input id="impSeed" placeholder="abcdef…" /><label>Новый пароль</label><input id="impPw" type="password" /><div class="row end"><button id="impCancel" class="btn ghost">Отмена</button><button id="impOk" class="btn primary">Импортировать</button></div>`);
  $("impCancel").addEventListener("click", closeModal); $("impOk").addEventListener("click", async () => { const seed = $("impSeed").value.trim(), pw = $("impPw").value; if (!/^[0-9a-f]{64}$/i.test(seed)) { toast("Сид — 64 hex", "bad"); return; } if (pw.length < 8) { toast("Пароль от 8", "bad"); return; } try { await inv("import_seed", { name: $("impName").value.trim() || "restored", seed, password: pw }); closeModal(); toast("Импортирован", "ok"); await refresh(); } catch (e) { toast(String(e), "bad"); } }); });
if ($("changePwBtn")) $("changePwBtn").addEventListener("click", () => { openModal(`<h3>Сменить пароль</h3><label>Текущий</label><input id="cpOld" type="password" /><label>Новый (от 8)</label><input id="cpNew" type="password" /><div class="row end"><button id="cpCancel" class="btn ghost">Отмена</button><button id="cpOk" class="btn primary">Сменить</button></div>`);
  $("cpCancel").addEventListener("click", closeModal); $("cpOk").addEventListener("click", async () => { const nw = $("cpNew").value; if (nw.length < 8) { toast("Новый от 8", "bad"); return; } try { await inv("change_password", { name: curName, old_password: $("cpOld").value, new_password: nw }); closeModal(); toast("Пароль изменён", "ok"); } catch (e) { toast(String(e), "bad"); } }); });
if ($("exportFileBtn")) $("exportFileBtn").addEventListener("click", () => { showL3("Скачать keystore", `<div class="seed-warn">⚠️ Файл зашифрован паролем. Храни безопасно.</div>`, async () => { try { const blob = await inv("export_keystore_file", { name: curName }); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([new Uint8Array(blob)], { type: "application/octet-stream" })); a.download = "qxv-" + curName + "-backup.qxv"; a.click(); toast("Файл скачан", "ok"); } catch (e) { toast(String(e), "bad"); } }); });

// verify
function wireVerify(inputId, btnId, resultId) { if ($(btnId)) $(btnId).addEventListener("click", async () => { try { const r = await inv("verify_tx", { envelope: $(inputId).value }); $(resultId).textContent = r; $(resultId).className = "pill " + (r === "VALID" ? "ok" : "bad"); } catch (e) { toast(String(e), "bad"); } }); }
wireVerify("avInput", "avBtn", "avResult");

if ($("l3Cancel")) $("l3Cancel").addEventListener("click", () => { if ($("l3")) $("l3").hidden = true; l3Cb = null; });
if ($("l3ConfirmBtn")) $("l3ConfirmBtn").addEventListener("click", () => { if (l3Cb) l3Cb(); if ($("l3")) $("l3").hidden = true; l3Cb = null; });
if ($("l3")) $("l3").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) { $("l3").hidden = true; l3Cb = null; } });
if ($("modal2")) $("modal2").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) closeModal(); });
if ($("trPair")) $("trPair").innerHTML = ["QXV","BTC","ETH","SOL","TON","ADA","DOT","AVAX","MATIC","BNB","TRX","NEAR","APT","wQXV","USDT","USDC"].map((s) => `<option>${s}</option>`).join("");

refresh().catch((e) => toast(String(e), "bad"));
