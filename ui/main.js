const inv = window.__TAURI__.core.invoke;
const $ = (id) => document.getElementById(id);
let pending = null;

function err(e) { $("error").textContent = String(e); }

async function refresh() {
  const has = await inv("has_wallet");
  const unlocked = await inv("is_unlocked");
  $("setup").hidden = has;
  $("locked").hidden = !has || unlocked;
  $("unlocked").hidden = !unlocked;
  $("lockBtn").hidden = !unlocked;
  $("status").textContent = unlocked ? "Разблокирован" : has ? "Заблокирован" : "Нет кошелька";
  const a = await inv("get_address");
  if (a) $("addr").textContent = a;
}

$("createBtn").addEventListener("click", async () => {
  try {
    if ($("pw1").value !== $("pw2").value) throw "Пароли не совпадают";
    await inv("create_wallet", { password: $("pw1").value });
    $("pw1").value = ""; $("pw2").value = "";
    await refresh();
  } catch (e) { err(e); }
});

$("unlockBtn").addEventListener("click", async () => {
  try {
    await inv("unlock_wallet", { password: $("pwUnlock").value });
    $("pwUnlock").value = "";
    await refresh();
  } catch (e) { err(e); }
});

$("lockBtn").addEventListener("click", async () => {
  await inv("lock_wallet");
  $("signed").hidden = true; $("confirm").hidden = true;
  await refresh();
});

$("sendBtn").addEventListener("click", () => {
  try {
    const to = $("to").value.trim();
    const amount = $("amount").value.trim();
    if (!/^[0-9a-fA-F]{64}$/.test(to)) throw "Адрес получателя — 64 hex-символа";
    if (!/^\d+$/.test(amount)) throw "Сумма — целое число";
    pending = { to, amount, body: $("memo").value };
    $("confirmText").textContent = "Кому: " + to.slice(0, 16) + "… | Сумма: " + amount + " | Сообщение: " + (pending.body || "—");
    $("confirm").hidden = false;
    $("signed").hidden = true;
  } catch (e) { err(e); }
});

$("confirmBtn").addEventListener("click", async () => {
  try {
    const env = await inv("sign_tx", pending);
    $("envelope").value = env;
    $("signed").hidden = false;
    $("confirm").hidden = true;
  } catch (e) { err(e); }
});

$("cancelBtn").addEventListener("click", () => { $("confirm").hidden = true; pending = null; });

$("verifyBtn").addEventListener("click", async () => {
  try {
    const r = await inv("verify_tx", { envelope: $("verifyInput").value });
    $("verifyResult").textContent = r;
    $("verifyResult").className = r === "VALID" ? "badge ok" : "badge bad";
  } catch (e) { err(e); }
});

refresh().catch(err);
