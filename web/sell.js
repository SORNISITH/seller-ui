const S = JSON.parse(document.getElementById("settings").textContent)
const $ = (id) => document.getElementById(id)
const t = (text, vars = {}) => Object.entries(vars).reduce((out, [k, v]) => out.replaceAll(`{${k}}`, v), S.texts[text] || text)
for (const e of document.querySelectorAll("[data-t]")) e.textContent = t(e.textContent)
for (const e of document.querySelectorAll("[placeholder],[aria-label]")) for (const a of ["placeholder", "aria-label"]) if (e.hasAttribute(a)) e.setAttribute(a, t(e.getAttribute(a)))
const make = (tag, text, name) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (name) e.className = name; return e }
const say = (message) => { (document.querySelector("dialog[open] .error") || $("error")).textContent = message ? t(message) : "" }
const done = (message) => { $("said").textContent = t(message) }

async function api(method, path, body, from = S.api) {
  let r
  try { r = await fetch(from + path, { method, headers: { "Content-Type": "application/json", Accept: "application/json" }, body: body && JSON.stringify(body) }) } catch { throw new Error("No connection, try again.") }
  const data = r.status == 204 ? null : await r.json().catch(() => ({}))
  if (r.status == 401) { location.href = S.login; throw new Error("Please sign in.") }
  if (!r.ok) throw Object.assign(new Error(data.error || "Something went wrong, try again."), { status: r.status })
  if (method != "GET") document.dispatchEvent(new Event("nz-saved")) // for the bell of notify-api
  return data
}

// press: one click, one request; errors go to the page.
const press = (e, fn) => e?.addEventListener(e.tagName == "FORM" ? "submit" : "click", async (event) => {
  event.preventDefault()
  const button = e.tagName == "FORM" ? e.querySelector(".main") : e
  if (button.disabled) return
  button.disabled = true
  say(""); $("said").textContent = ""
  try { await fn() } catch (error) { say(error.message) }
  button.disabled = false
})

const whole = ["KHR", "VND", "JPY", "KRW"].includes(S.currency) ? 1 : 100
const format = new Intl.NumberFormat(S.lang, { style: "currency", currency: S.currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: whole == 1 ? 0 : 2, maximumFractionDigits: whole == 1 ? 0 : 2 })
const money = (cents) => format.format(cents / whole)
const cents = (id) => Math.round(Number($(id).value) * whole)
const percent = (fee) => `${fee / 100}\u00a0%`
const kinds = { fee: "Fee", back: "Fee given back", topup: "You added money", coupon: "Coupon paid by us", split: "Fee taken from the payment", change: "Changed by us" }
const lines = (list) => list.map((e) => {
  const tr = make("tr"), what = make("td", t(kinds[e.kind] || e.kind), "wrap")
  what.append(make("small", [e.ref && t("Order") + " " + e.ref.slice(0, 8).toUpperCase(), e.note].filter(Boolean).join(", ")))
  tr.append(make("td", new Date(e.created_at).toLocaleDateString(S.lang, { dateStyle: "medium" })), what, make("td", money(e.cents), "num " + (e.cents < 0 ? "neg" : "pos")))
  return tr
})
const states = { waiting: ["Waiting", "warn"], open: ["Open", "ok"], blocked: ["Blocked", "bad"] }

async function seller() {
  const texts = ["name", "phone", "about", "province", "address", "account", "pay_name", "payout"].filter($), prices = ["near_cents", "far_cents", "free_cents"]
  let payout = "", pictures = { image: "", cover: "" }
  const shot = (id) => { if (S.files) $(id + "_shot").style.backgroundImage = pictures[id] ? `url("${pictures[id].startsWith(S.files + "/") ? pictures[id] + "?w=800" : pictures[id]}")` : "" }
  const pays = () => { if (S.khqr) $("pays").textContent = $("account").value ? "✓ " + t("Buyers pay to {name}", { name: $("pay_name").value || $("account").value }) : "" }
  const choose = (value) => {
    if (value && $("province").options && ![...$("province").options].some((o) => o.value == value)) $("province").add(new Option(value, value))
    $("province").value = value
  }
  // start: a new shop begins with what we know about the person.
  const start = async () => {
    const [me, [home] = []] = await Promise.all([S.me && api("GET", "", undefined, S.me).catch(() => null), S.addresses ? api("GET", "", undefined, S.addresses).catch(() => []) : []])
    const name = me ? [me.first_name, me.last_name].filter(Boolean).join(" ") : ""
    $("phone").value = me?.phone || home?.phone || ""
    if (/^[ -~]{1,25}$/.test(name)) $("pay_name").value = name.toUpperCase()
    if (!home) return
    choose(home.province)
    $("address").value = [home.line, home.village, home.commune, home.district].filter(Boolean).join(", ")
  }
  // steps: what a shop needs before it sells, gone when it is open.
  let check = null
  const steps = (shop) => {
    $("seal").hidden = !shop || check?.status != "passed"
    $("seal").title = $("seal").ariaLabel = t("Verified")
    const id = check?.status, list = [
      ...(S.id_check ? [["ID card", id == "passed" ? "Verified" : id == "waiting" ? "We look at it" : "Send it first", id == "passed"]] : []),
      ["Name, phone and address", shop ? "Saved" : "Not yet", !!shop],
      ...(S.need_khqr ? [["KHQR", shop?.account || shop?.payout ? "Saved" : "Not yet", !!(shop?.account || shop?.payout)]] : []),
      ["We open your shop", shop?.status == "open" ? "Open" : "After the other steps", shop?.status == "open"]]
    $("setup").hidden = shop?.status == "blocked" || list.every(([, , ok]) => ok)
    $("steps").replaceChildren(...list.map(([name, state, ok], i) => {
      const li = make("li", null, ok ? "done" : "")
      li.append(make("i", ok ? "✓" : i + 1), make("b", t(name)), make("small", t(state)))
      return li
    }))
  }
  const paint = async (shop) => {
    steps(shop)
    payout = shop?.payout || ""
    for (const e of document.querySelectorAll("[data-own]")) e.hidden = !shop
    $("title").textContent = shop ? shop.name : t("Set up your shop")
    $("save").textContent = t(shop ? "Save" : "Open my shop")
    $("cost").textContent = t("We take {fee} of the price of the goods from your balance when a buyer orders with cash or pays. A cancelled order gives it back.", { fee: percent(shop ? shop.fee : S.fee) })
    $("limit").textContent = S.credit ? t("Your products are hidden when the balance is at {limit}. Add money and they come back.", { limit: money(-S.credit) }) : t("Your products are hidden while the balance is empty. Add money and they come back.")
    $("badge").hidden = !shop
    $("cash").checked = !shop?.no_cash
    if (!shop) return start()
    for (const id of texts) $(id).value = shop[id]
    choose(shop.province); pays()
    for (const id of prices) $(id).value = shop[id] / whole
    for (const id in pictures) { pictures[id] = shop[id]; shot(id) }
    if (S.shop) $("page").href = S.shop + encodeURIComponent(shop.slug)
    const [text, look] = states[shop.status]
    $("badge").textContent = t(text); $("badge").className = "badge " + look
    $("balance").textContent = money(shop.balance)
    $("tell").textContent = shop.status == "waiting" ? t("We look at your shop first. You can add products already.") : shop.status == "blocked" ? t("Your shop is blocked.") + " " + shop.reason : !shop.sells ? t("Your products are hidden: the balance is too low. Add money.") : ""
    $("tell").hidden = !$("tell").textContent
    const list = await api("GET", "/me/money")
    $("money").replaceChildren(...lines(list))
    $("empty").hidden = list.length > 0
  }
  if (S.id_check) check = await api("GET", "", undefined, S.id_check)
  await paint(await api("GET", "/me").catch((e) => { if (e.status == 404) return null; throw e }))
  if (S.id_check) {
    const { status, reason, keep } = check, [page, place] = $("verify").getAttribute("href").split("#")
    const ok = status == "waiting" || status == "passed"
    $("send").href = page + "?back=" + encodeURIComponent(location.pathname) + (place ? "#" + place : "")
    $("safe").textContent = t(keep ? "Only our staff sees the pictures. We keep them encrypted until you delete your account." : "Only our staff sees the pictures. They are encrypted, and deleted after we have looked at them.")
    $("why").textContent = reason; $("need").hidden = ok
    if (!ok) $("shop").parentNode.hidden = true
  }
  $("main").hidden = false
  press($("shop"), async () => {
    if (S.need_khqr && !$("account").value.trim() && !$("payout")?.value.trim()) throw new Error("Choose the picture of your KHQR first, buyers pay to it.")
    const body = { payout, ...pictures, no_cash: !$("cash").checked }
    for (const id of texts) body[id] = $(id).value
    for (const id of prices) body[id] = cents(id)
    await paint(await api("PUT", "/me", body))
    done("Saved")
  })
  if (S.khqr) $("khqr").addEventListener("change", async () => {
    const file = $("khqr").files[0]
    if (!file) return
    $("khqr").value = ""; $("save").disabled = true; say("")
    try {
      // Smaller and always JPEG, a photo of a phone is too big to send.
      const photo = await createImageBitmap(file).catch(() => { throw new Error("This file is not a picture.") }), canvas = make("canvas"), size = Math.min(1, 1800 / Math.max(photo.width, photo.height))
      canvas.width = photo.width * size; canvas.height = photo.height * size
      const pen = canvas.getContext("2d")
      pen.fillStyle = "#fff"; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(photo, 0, 0, canvas.width, canvas.height)
      const r = await fetch(S.khqr, { method: "POST", headers: { Accept: "application/json", "Content-Type": "image/jpeg" }, body: await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.85)) }), out = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(out.error || "Something went wrong, try again.")
      $("account").value = out.account; $("pay_name").value = out.name
      pays(); done("Is this your name? Then press Save.")
    } catch (error) { say(error.message) }
    $("save").disabled = false
  })
  if (S.khqr) for (const id of ["account", "pay_name"]) $(id).addEventListener("input", pays)
  if (S.files) for (const id in pictures) $(id).addEventListener("change", async () => {
    const file = $(id).files[0], body = new FormData()
    if (!file) return
    body.append("file", file)
    $(id).value = ""; $("save").disabled = true; say("")
    try {
      const r = await fetch(S.files + "?public=1", { method: "POST", headers: { Accept: "application/json" }, body }), out = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(out.error || "Something went wrong, try again.")
      pictures[id] = out.url; shot(id); done("Press Save to keep the picture.")
    } catch (error) { say(error.message) }
    $("save").disabled = false
  })
  press($("topup"), async () => { location.href = (await api("POST", "/me/topup", { cents: cents("amount") })).url })
  if (S.notify) {
    const state = async () => {
      const { telegram } = await api("GET", "", undefined, S.notify)
      $("telegram").hidden = telegram == "off"
      $("t_state").textContent = t(telegram == "connected" ? "Every new order comes to your Telegram." : "Get every new order on Telegram: open the link and press Start.")
      $("connect").textContent = t(telegram == "connected" ? "Stop" : "Connect Telegram")
      return telegram
    }
    let now = await state().catch(() => "off")
    press($("connect"), async () => {
      if (now == "connected") await api("DELETE", "/telegram", undefined, S.notify)
      else location.href = (await api("POST", "/telegram", undefined, S.notify)).link
      now = await state()
    })
  }
}

async function admin() {
  let page = 1, open
  $("fee").textContent = percent(S.fee)
  const load = async () => {
    const { shops, income } = await api("GET", "/admin?" + new URLSearchParams({ status: $("status").value, q: $("q").value.trim(), page }))
    $("income").textContent = money(income)
    $("empty").hidden = shops.length > 0
    $("more").hidden = shops.length < 50
    $("rows").replaceChildren(...shops.map((s) => {
      const tr = make("tr"), name = make("td"), state = make("td"), act = make("td")
      const look = make("button", s.name, "link"); look.type = "button"
      press(look, () => show(s))
      const shown = make("td"), on = make("input", null, "switch")
      if (s.status != "waiting") {
        Object.assign(on, { type: "checkbox", checked: s.status == "open", ariaLabel: t("Shown to buyers") + ": " + s.name })
        // Off: the page, the products and the auctions of the shop are gone for buyers.
        on.onchange = async () => {
          on.disabled = true; say("")
          try { await api("PUT", "/admin/" + encodeURIComponent(s.id), { status: on.checked ? "open" : "blocked", reason: s.reason, fee: s.fee }); await load() } catch (error) { on.checked = !on.checked; on.disabled = false; say(error.message) }
        }
        shown.append(on)
      }
      name.append(look, make("small", s.province), ...(s.own ? [make("small", t("Market maker"))] : []), ...(s.verified ? [make("small", "✓ " + t("ID checked"), "pos")] : []))
      state.append(make("span", t(states[s.status][0]), "badge " + states[s.status][1]))
      if (s.status == "open" && !s.sells) state.append(make("small", t("hidden, no balance")))
      const lost = make("td", s.orders ? t("{n} of {all}", { n: `${s.cancelled} (${Math.round(s.cancelled * 100 / s.orders)}\u00a0%)`, all: s.orders }) : "", "num")
      if (s.got) lost.append(make("small", t("Buyers got it anyway: {n}", { n: s.got }), "neg"))
      if (s.status == "waiting") { const yes = make("button", t("Open the shop"), "go"); yes.type = "button"; press(yes, async () => { await api("PUT", "/admin/" + encodeURIComponent(s.id), { status: "open", fee: s.fee }); await load() }); act.append(yes) }
      tr.append(name, make("td", s.phone), state, shown, make("td", percent(s.fee < 0 ? S.fee : s.fee), "num"), make("td", money(s.balance), "num " + (s.balance < 0 ? "neg" : "")), lost, act)
      return tr
    }))
  }
  const show = async (s) => {
    open = s
    $("o_name").textContent = s.name
    $("facts").replaceChildren(...[["Phone", s.phone], ["Address", [s.address, s.province].filter(Boolean).join(", ")], ["Account for KHQR", s.account], ["Name of the account", s.pay_name], ["ABA account", s.payout], ["About the shop", s.about], ["Balance", money(s.balance)]].filter(([, v]) => v).flatMap(([k, v]) => [make("dt", t(k)), make("dd", v)]))
    $("o_status").value = s.status; $("o_reason").value = s.reason; $("o_fee").value = s.fee < 0 ? "" : s.fee / 100
    if (!$("one").open) $("one").showModal()
    $("money").replaceChildren(...lines(await api("GET", `/admin/${encodeURIComponent(s.id)}/money`)))
  }
  const save = async (method, path, body) => { const s = await api(method, `/admin/${encodeURIComponent(open.id)}${path}`, body); await Promise.all([show(s), load()]) }
  press($("set"), () => save("PUT", "", { status: $("o_status").value, reason: $("o_reason").value, fee: $("o_fee").value === "" ? -1 : Math.round(Number($("o_fee").value) * 100) }))
  press($("add"), async () => { await save("POST", "/money", { cents: cents("a_amount"), note: $("a_note").value }); $("add").reset() })
  press($("close"), async () => $("one").close())
  press($("find"), async () => { page = 1; await load() })
  press($("more"), async () => { page++; await load() })
  await load()
  $("main").hidden = false
}

(S.admin ? admin : seller)().catch((error) => say(error.message))
