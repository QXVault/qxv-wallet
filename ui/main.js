const inv = window.__TAURI__.core.invoke;
const $ = (id) => document.getElementById(id);
let pending = null;
let history = JSON.parse(localStorage.getItem('qxv_history') || '[]');

function toast(msg, kind) {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast show " + (kind || "");
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.className = "toast"; }, 4000);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement("textarea");
    t.value = text; t.className = "sr-only";
    document.body.appendChild(t); t.select();
    document.execCommand("copy"); t.remove();
  }
  toast("Скопировано", "ok");
}

function showTab(name) {
  for (const t of ["overview","send","receive","swap","history","settings"]) $("tab-" + t).hidden = t !== name;
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  if (name === "receive") renderQR();
  if (name === "history") renderHistory();
}

function drawSpark() {
  const svg = $("spark");
  const pts = [10,15,12,18,14,16,20,22,18,25,23,28,26,24,30,32,28,35,33,38,36,34,40,42,38,45,43,48,46,44,50];
  const w = 200, h = 60, max = Math.max(...pts), min = Math.min(...pts);
  const norm = pts.map((p,i) => [i*(w/(pts.length-1)), h-((p-min)/(max-min||1))*h*0.9-5]);
  const path = norm.map((p,i) => (i?"L":"M")+p[0].toFixed(1)+","+p[1].toFixed(1)).join(" ");
  const area = path + ` L${w},${h} L0,${h} Z`;
  svg.innerHTML = `<defs><linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--acc3)" stop-opacity=".3"/><stop offset="100%" stop-color="var(--acc3)" stop-opacity="0"/></linearGradient></defs><path class="area" d="${area}"/><path d="${path}"/>`;
}

function renderHistory() {
  const list = $("historyList");
  if (!history.length) { list.innerHTML = '<p class="muted xs">Пока нет операций</p>'; return; }
  list.innerHTML = history.slice().reverse().map((tx) => `
    <div class="tx-item">
      <div class="tx-ico"><svg class="ic"><use href="#i-send"/></svg></div>
      <div class="tx-info"><strong>Отправлено</strong><span class="muted">${tx.to.slice(0,16)}…${tx.to.slice(-8)}</span></div>
      <div class="tx-right"><span class="amount">-${tx.amount} QXV</span><span class="time">${new Date(tx.ts).toLocaleString('ru-RU')}</span></div>
    </div>
  `).join("");
}

function renderRecent() {
  const list = $("recentList");
  if (!history.length) { list.innerHTML = '<p class="muted xs">Пока нет операций</p>'; return; }
  list.innerHTML = history.slice(-3).reverse().map((tx) => `
    <div class="tx-item">
      <div class="tx-ico"><svg class="ic"><use href="#i-send"/></svg></div>
      <div class="tx-info"><strong>Отправлено</strong><span class="muted">${tx.to.slice(0,12)}…</span></div>
      <div class="tx-right"><span class="amount">-${tx.amount}</span><span class="time">${new Date(tx.ts).toLocaleTimeString('ru-RU')}</span></div>
    </div>
  `).join("");
}

function renderQR() {
  const addr = $("addrText2").textContent;
  const box = $("qrBox");
  if (!addr) { box.innerHTML = "Адрес появится после разблокировки"; return; }
  box.innerHTML = `<div style="text-align:center"><div style="width:180px;height:180px;background:#fff;border-radius:12px;display:grid;place-items:center;margin:0 auto 12px"><svg width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" fill="#fff"/><g fill="#000">${generateQR(addr)}</g></svg></div><p class="muted xs">QR-код адреса (демо-версия)</p></div>`;
}

function generateQR(data) {
  const size = 21, cell = 160/size;
  let rects = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (isFinder(x,y,size) || isData(x,y,data)) {
        rects += `<rect x="${(x*cell).toFixed(1)}" y="${(y*cell).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}"/>`;
      }
    }
  }
  return rects;
}

function isFinder(x,y,s) {
  const inCorner = (x<7&&y<7)||(x>=s-7&&y<7)||(x<7&&y>=s-7);
  if (!inCorner) return false;
  const cx = x<7?x:x-(s-7), cy = y<7?y:y-(s-7);
  return cx===0||cx===6||cy===0||cy===6||(cx>=2&&cx<=4&&cy>=2&&cy<=4);
}

function isData(x,y,data) {
  if (isFinder(x,y,21)) return false;
  const idx = (y*21+x) % data.length;
  return data.charCodeAt(idx) % 3 === 0;
}

async function refresh() {
  const has = await inv("has_wallet");
  const un = await inv("is_unlocked");
  $("view-auth").hidden = un;
  $("view-app").hidden = !un;
  if (!un) {
    $("auth-setup").hidden = has;
    $("auth-locked").hidden = !has;
    $("auth-verify").hidden = true;
  } else {
    const addr = (await inv("get_address")) || "";
    $("addrText2").textContent = addr;
    drawSpark();
    renderRecent();
    showTab("overview");
  }
}

document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.goto)));

$("createBtn").addEventListener("click", async () => {
  try {
    if ($("pw1").value !== $("pw2").value) throw "Пароли не совпадают";
    await inv("create_wallet", { password: $("pw1").value });
    $("pw1").value = ""; $("pw2").value = "";
    toast("Кошелёк создан", "ok"); await refresh();
  } catch (e) { toast(String(e), "bad"); }
});

$("unlockBtn").addEventListener("click", async () => {
  try {
    await inv("unlock_wallet", { password: $("pwUnlock").value });
    $("pwUnlock").value = ""; toast("Разблокировано", "ok"); await refresh();
  } catch (e) { toast(String(e), "bad"); }
});

$("lockBtn").addEventListener("click", async () => {
  await inv("lock_wallet"); $("sendResult").hidden = true; await refresh();
});

$("authVerifyToggle").addEventListener("click", () => { $("auth-verify").hidden = !$("auth-verify").hidden; });
$("copyAddrBtn2").addEventListener("click", () => copy($("addrText2").textContent));
$("copyEnvBtn").addEventListener("click", () => copy($("envOut").value));

$("sendBtn").addEventListener("click", () => {
  try {
    const to = $("toInput").value.trim(), amount = $("amountInput").value.trim();
    if (!/^[0-9a-fA-F]{64}$/.test(to)) throw "Адрес получателя — 64 hex-символа";
    if (!/^\d+$/.test(amount)) throw "Сумма — целое число";
    pending = { to, amount, body: $("memoInput").value };
    $("l3To").textContent = to; $("l3Amount").textContent = amount + " QXV";
    $("l3Memo").textContent = pending.body || "—";
    $("l3").hidden = false;
  } catch (e) { toast(String(e), "bad"); }
});

$("l3Cancel").addEventListener("click", () => { $("l3").hidden = true; pending = null; });
$("l3Confirm").addEventListener("click", async () => {
  try {
    const env = await inv("sign_tx", pending);
    $("envOut").value = env; $("sendResult").hidden = false; $("l3").hidden = true;
    history.push({ to: pending.to, amount: pending.amount, body: pending.body, ts: Date.now() });
    localStorage.setItem('qxv_history', JSON.stringify(history));
    renderRecent();
    toast("Подписано и сохранено в историю", "ok");
  } catch (e) { toast(String(e), "bad"); $("l3").hidden = true; }
});

function wireVerify(inputId, btnId, resultId) {
  $(btnId).addEventListener("click", async () => {
    try {
      const r = await inv("verify_tx", { envelope: $(inputId).value });
      $(resultId).textContent = r;
      $(resultId).className = "pill " + (r === "VALID" ? "ok" : "bad");
    } catch (e) { toast(String(e), "bad"); }
  });
}
wireVerify("avInput", "avBtn", "avResult");

$("l3").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) { $("l3").hidden = true; pending = null; } });

refresh().catch((e) => toast(String(e), "bad"));
