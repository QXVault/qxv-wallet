const inv = window.__TAURI__.core.invoke;
const $ = (id) => document.getElementById(id);

function toast(msg, kind) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "toast show " + (kind || "");
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.className = "toast"; }, 4000);
}

async function refresh() {
  const has = await inv("has_wallet");
  const un = await inv("is_unlocked");
  if ($("view-auth")) $("view-auth").hidden = un;
  if ($("view-app")) $("view-app").hidden = !un;
  if (!un) {
    if ($("auth-setup")) $("auth-setup").hidden = has;
    if ($("auth-locked")) $("auth-locked").hidden = !has;
    return;
  }
  if ($("addrText2")) {
    const addr = await inv("get_address");
    $("addrText2").textContent = addr || "";
  }
}

if ($("createBtn")) {
  $("createBtn").addEventListener("click", async () => {
    const name = ($("accNameInput").value.trim() || "main");
    const pw1 = $("pw1").value;
    const pw2 = $("pw2").value;
    if (pw1 !== pw2) {
      toast("Пароли не совпадают", "bad");
      return;
    }
    if (pw1.length < 8) {
      toast("Пароль от 8 символов", "bad");
      return;
    }
    try {
      const addr = await inv("create_wallet", { name: name, password: pw1 });
      toast("Кошелёк создан: " + addr.slice(0, 16) + "…", "ok");
      $("pw1").value = "";
      $("pw2").value = "";
      await refresh();
    } catch (e) {
      toast(String(e), "bad");
    }
  });
}

if ($("unlockBtn")) {
  $("unlockBtn").addEventListener("click", async () => {
    const pw = $("pwUnlock").value;
    try {
      await inv("unlock_wallet", { name: "wallet", password: pw });
      toast("Разблокировано", "ok");
      $("pwUnlock").value = "";
      await refresh();
    } catch (e) {
      toast(String(e), "bad");
    }
  });
}

if ($("lockBtn")) {
  $("lockBtn").addEventListener("click", async () => {
    await inv("lock_wallet");
    await refresh();
  });
}

refresh().catch((e) => toast(String(e), "bad"));
