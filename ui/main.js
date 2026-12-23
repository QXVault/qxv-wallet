const inv = window.__TAURI__.core.invoke;
const $ = (id) => document.getElementById(id);
let pending = null;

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
  for (const t of ["overview", "send", "verify"]) $("tab-" + t).hidden = t !== name;
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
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
    $("addrText").textContent = (await inv("get_address")) || "";
    showTab("overview");
  }
}

document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));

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
$("copyAddrBtn").addEventListener("click", () => copy($("addrText").textContent));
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
    toast("Подписано", "ok");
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
wireVerify("vInput", "vBtn", "vResult");
wireVerify("avInput", "avBtn", "avResult");

refresh().catch((e) => toast(String(e), "bad"));

l3.addEventListener('click', (e) => { if (e.target.classList.contains('modal-back')) { l3.hidden = true; pending = null; } });
