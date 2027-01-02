const S = JSON.parse(document.getElementById("settings").textContent)
const $ = (id) => document.getElementById(id)
const t = (text, vars = {}) => Object.entries(vars).reduce((out, [k, v]) => out.replaceAll(`{${k}}`, v), S.texts[text] || text)
for (const e of document.querySelectorAll("[data-t]")) e.textContent = t(e.textContent)
for (const e of document.querySelectorAll("[data-i]")) e.title = e.textContent // some show only the icon
for (const e of document.querySelectorAll("[placeholder],[aria-label]")) for (const a of ["placeholder", "aria-label"]) if (e.hasAttribute(a)) e.setAttribute(a, t(e.getAttribute(a)))
const make = (tag, text, name) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (name) e.className = name; return e }
const say = (message) => { (document.querySelector("dialog[open] .error") || $("error")).textContent = message ? t(message) : "" }
const done = (message) => { $("said").textContent = t(message) }

// which: the shop of this page, for people with many shops; another tab can show another one.
let which = ""
async function api(method, path, body, from = S.api) {
  let r
  if (which && (from == S.api && path.startsWith("/me") || from == S.products)) path += (path.includes("?") ? "&" : "?") + "shop=" + encodeURIComponent(which)
  const form = body instanceof FormData
  try { r = await fetch(from + path, { method, headers: { ...(!form && { "Content-Type": "application/json" }), Accept: "application/json" }, body: form ? body : body && JSON.stringify(body) }) } catch { throw new Error("No connection, try again.") }
  const data = r.status == 204 ? null : await r.json().catch(() => ({}))
  if (r.status == 401) { navigator.userActivation?.isActive ? location.href = S.login : location.replace(S.login); // without a click: "back" must not come here again
    throw new Error("Please sign in.") }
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
const states = { draft: ["Not public yet", "warn"], waiting: ["Waiting", "warn"], open: ["Online", "ok"], blocked: ["Blocked", "bad"] }

// small: a JPEG of a picture, a photo of a phone is too big to send.
const small = async (file) => {
  const photo = await createImageBitmap(file).catch(() => { throw new Error("This file is not a picture.") }), canvas = make("canvas"), size = Math.min(1, 1800 / Math.max(photo.width, photo.height))
  canvas.width = photo.width * size; canvas.height = photo.height * size
  const pen = canvas.getContext("2d")
  pen.fillStyle = "#fff"; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(photo, 0, 0, canvas.width, canvas.height)
  return new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.85))
}

const papers = { id_card: "ID card", passport: "Passport", business: "Business license" }
const shots = { id_card: ["Front of the card", "Back of the card", "Photo of you, holding the document"], passport: ["Page with your photo", "Photo of you, holding the document"] }
const genders = { male: "Male", female: "Female" }

// papersForm: the first step, sends the ID document; sent runs after it.
function papersForm(check, sent) {
  const form = $("doc").elements, nameOf = (p) => [p?.last_name, p?.first_name].filter(Boolean).join(" ")
  let person = null, typed = false, turn = 0
  // scan: reads the card, so the seller writes less; it is never needed.
  const scan = async (file) => {
    if (!file || person) return
    const mine = ++turn
    $("found").textContent = t("We read your document…")
    try {
      const r = await fetch(S.read_id, { method: "POST", headers: { Accept: "application/json", "Content-Type": "image/jpeg" }, body: await small(file) })
      if (!r.ok) throw new Error()
      const found = await r.json()
      if (mine != turn) return
      person = found
      if (!typed) form.name.value = nameOf(person)
      $("found").textContent = "✓ " + [nameOf(person), person.birthday && new Date(person.birthday + "T00:00").toLocaleDateString(S.lang, { dateStyle: "medium" }), t(genders[person.sex] || "")].filter(Boolean).join(", ") + ". " + t("Is it right? If not, change the name.")
    } catch { if (mine == turn) $("found").textContent = t("We cannot read this picture. You can still send it: write your name below.") }
  }
  const draw = () => $("shots").replaceChildren(...(shots[form.kind.value] || ["Document"]).map((text, i, all) => {
    const label = make("label", null, "drop"), room = make("span", null, "room"), input = make("input")
    Object.assign(input, { type: "file", name: "file", required: true, accept: "image/jpeg,image/png,image/webp" })
    room.append(make("small", t("Drop a picture here, or press to choose")))
    label.append(make("span", t(text)), room, input)
    // The last picture is the face, there is nothing to read.
    if (S.read_id && i < all.length - 1) input.onchange = () => { if (!i) person = null; scan(input.files[0]) }
    return label
  }))
  // keep: empty details of the profile get what is on the card.
  const keep = async (wrote) => {
    if (!S.me || !person || wrote != nameOf(person)) return
    const me = await api("GET", "", undefined, S.me)
    const more = { ...(!me.first_name && !me.last_name && { first_name: person.first_name, last_name: person.last_name }), ...(!me.birthday && person.birthday && { birthday: person.birthday }), ...(!me.gender && person.sex && { gender: genders[person.sex] }) }
    if (Object.keys(more).length) await api("PUT", "", more, S.me)
  }
  form.kind.replaceChildren(...check.kinds.map((k) => new Option(t(papers[k] || k), k)))
  form.kind.onchange = () => { person = null; $("found").textContent = ""; draw() }
  form.name.oninput = () => { typed = true }
  draw()
  press($("doc"), async () => {
    const wrote = form.name.value.trim(), next = await api("POST", "", new FormData($("doc")), S.id_check)
    await keep(wrote).catch(() => {}) // the documents are sent already
    await sent(next, wrote)
  })
}

// link: the address of a small picture.
const look = (url, wide) => url ? `url("${S.files && url.startsWith(S.files + "/") ? url + "?w=" + wide : url}")` : ""

// cut: a file field of a picture, people move and zoom it before take(file); null = cancelled.
const cropper = S.files ? import(S.files + "/crop.js").catch(() => null) : null
const cut = async (field, ratio, now, take) => {
  const tool = await cropper
  if (tool) tool.field(field, { ratio }, now, take)
  else field.addEventListener("change", () => { const file = field.files[0]; field.value = ""; take(file) })
}

// front: the shop as buyers see it, with what the owner can do.
function front(changed) {
  let shop, cursor = ""
  const rename = (s, me) => s ? s.name : me?.display_name || t("My shop")
  const add = async () => { await keepShop(); await api("POST", "/me/start", { name: rename(shop, mine) }); location.href = S.product + "new" }
  // tile: a product, or an order or auction with its own url, note, badge and kind.
  const tile = (p) => {
    const box = make("div", null, "good"), a = make("a", null, "in"), pic = make("span", null, "pic"), badges = []
    a.href = p.url || S.product + encodeURIComponent(p.id)
    pic.style.backgroundImage = look((p.images || [])[0], 400)
    if (p.badge) badges.push([p.badge, p.kind])
    else if (p.check == "rejected" || p.check == "banned") badges.push([p.check == "banned" ? "Banned" : "Please change it", "bad"])
    else if (p.hidden) badges.push(["Hidden", "warn"])
    else if (!p.stock) badges.push(["Sold out", "warn"])
    if (pic.style.backgroundImage) a.append(pic)
    a.append(make("span", p.name, "name"), make("b", p.price_cents ? money(p.price_cents) : t("No price yet")))
    if (p.sold) a.append(make("span", t("{n} sold", { n: p.sold }), "muted"))
    if (p.created) a.append(make("span", new Date(p.created).toLocaleDateString(S.lang, { dateStyle: "medium" }), "muted"))
    if (p.reason) a.append(make("span", p.reason, "muted"))
    a.append(...badges.map(([text, kind]) => make("span", t(text), "badge " + kind)))
    box.append(a)
    if (S.stock && !p.url && !p.stock && p.check != "banned") { const more = make("button", t("Add stock"), "again"); more.type = "button"; press(more, () => restock(p)); box.append(more) }
    return box
  }
  // restock: every version of the product with a field for new pieces.
  let adding
  const restock = async (p) => {
    const { variants } = await api("GET", "/products/" + encodeURIComponent(p.id), undefined, S.stock)
    adding = p
    $("s_name").textContent = p.name
    $("s_rows").replaceChildren(...variants.map((v) => {
      const row = make("label"), field = make("input")
      Object.assign(field, { type: "number", min: 0, max: 1000000, step: 1, name: v.id, value: variants.length == 1 ? 10 : "" })
      row.append(make("span", [v.name || v.sku, t("{n} left", { n: v.stock })].filter(Boolean).join(": ")), field)
      return row
    }))
    say(""); $("stock").showModal()
  }
  press($("s_close"), () => $("stock").close())
  press($("s_form"), async () => {
    const fields = [...$("s_rows").querySelectorAll("input")].filter((f) => f.value > 0)
    if (!fields.length) throw new Error("Write how many pieces are new.")
    for (const f of fields) { await api("POST", "/variants/" + encodeURIComponent(f.name) + "/stock", { add: Number(f.value) }, S.stock); f.value = "" }
    $("stock").close(); done("Saved")
    await open()
  })
  // tabs: one for each number of the server.
  const names = { all: "All", new: "New", orders: "Orders", sold: "Sold", "sold-out": "Out of stock", hidden: "Hidden", refused: "Please change it", auctions: "Auctions" }
  let tab = new URLSearchParams(location.search).get("tab") || "all", turn = 0
  const bar = (counts) => {
    const keys = Object.keys(names).filter((key) => counts[key] != null && (key != "refused" || counts[key]))
    if (!keys.includes(tab)) tab = "all"
    $("tabs").hidden = !keys.length; $("goods_title").hidden = !!keys.length
    $("tabs").replaceChildren(...keys.map((key) => {
      const b = make("button", t(names[key])); b.type = "button"
      b.ariaCurrent = key == tab ? "true" : "false"
      if (counts[key]) b.append(" ", make("i", counts[key], ["orders", "sold-out", "refused"].includes(key) ? "hot" : ""))
      for (const kind of ["pointerenter", "pointerdown", "focus"]) b.addEventListener(kind, () => ahead(key), { passive: true })
      press(b, async () => { tab = key; const url = new URL(location); key == "all" ? url.searchParams.delete("tab") : url.searchParams.set("tab", key); history.replaceState(null, "", url); await open() })
      return b
    }))
  }
  // early: the products of a tab are loaded when somebody points at it, kept for 10 seconds.
  const early = new Map(), list = (tab, cursor) => api("GET", "?" + new URLSearchParams({ tab, cursor }), undefined, S.products)
  const ahead = (key) => {
    if (!shop || key == tab || early.get(key)?.until > Date.now()) return
    const page = list(key, ""); page.catch(() => early.delete(key))
    early.set(key, { page, until: Date.now() + 10000 })
  }
  const load = async () => {
    const now = ++turn, page = shop ? await (early.get(tab)?.until > Date.now() && !cursor ? early.get(tab).page : list(tab, cursor)) : { items: [], next: "" }
    early.clear()
    if (now != turn) return
    $("goods").append(...page.items.map(tile))
    cursor = page.next; $("next").hidden = !cursor
    $("nothing").hidden = tab == "all" || $("goods").children.length > 0
  }
  // open: the numbers and the first page of the tab.
  const open = async () => {
    if (shop) bar(await api("GET", "?counts=1", undefined, S.products))
    const plus = make("button", null, "good add"); plus.type = "button"
    plus.append(make("i", "+"), make("span", t("Add a product"))); press(plus, add)
    $("goods").replaceChildren(...["all", "new"].includes(tab) ? [plus] : []); cursor = ""
    await load()
  }
  // The logo and the cover change on the page.
  for (const field of document.querySelectorAll("[data-photo]")) cut(field, field.dataset.photo == "cover" ? 4 : 1, () => shop?.[field.dataset.photo], async (file) => {
    const body = new FormData(), key = field.dataset.photo
    if (!file) return
    body.append("file", file); field.disabled = true; say("")
    try {
      const { url } = await api("POST", "?public=1", body, S.files), now = await api("PUT", "/me/pictures", { [key]: url })
      shop = now; faces(); changed(key, url); done("Saved")
    } catch (error) { say(error.message) }
    field.disabled = false
  })
  const faces = () => {
    $("f_cover").style.backgroundImage = look(shop?.cover, 1600)
    $("f_face").style.backgroundImage = look(shop?.image, 200)
    $("f_letter").textContent = shop?.image ? "" : [...rename(shop, mine)][0].toUpperCase()
    for (const key of ["cover", "image"]) if ($("pen_" + key)) $("pen_" + key).hidden = !shop
  }
  let mine = null
  const link = () => new URL(S.shop + encodeURIComponent(shop.slug), location.href).href
  press($("l_copy"), async () => {
    try { await navigator.clipboard.writeText(link()) } catch { // no clipboard without https, or not allowed
      const field = make("input"); field.value = link(); document.body.append(field); field.select()
      const copied = document.execCommand("copy"); field.remove()
      if (!copied) { prompt(t("Copy link"), link()); return }
    }
    done("Link copied")
  })
  // The QR code as a PNG, for a print or a message.
  press($("l_save"), async () => {
    const paper = make("canvas"), a = make("a")
    await $("l_qr").decode()
    paper.width = 1200; paper.height = 1520
    paper.getContext("2d").drawImage($("l_qr"), 0, 0, 1200, 1520)
    a.href = paper.toDataURL("image/png"); a.download = shop.slug + ".png"; a.click()
  })
  press($("new"), add)
  press($("next"), load)
  return async (now, me, missing, reason) => {
    shop = now; mine = me
    const state = shop?.status || "draft", note = $("public")
    $("f_name").textContent = rename(shop, me)
    faces()
    $("f_state").textContent = t(states[state][0]); $("f_state").className = "badge " + states[state][1]
    $("f_place").textContent = [shop?.address, shop?.province && t(shop.province)].filter(Boolean).join(", ")
    $("f_map").hidden = !shop?.map_url
    if (shop?.map_url) $("f_map").href = shop.map_url
    for (const id of ["l_copy", "l_code"]) if ($(id)) $(id).hidden = state != "open"
    if (S.qr && state == "open") $("l_qr").src = link() + S.qr
    $("f_about").textContent = shop?.about || ""; $("f_about").hidden = !shop?.about
    // title, text, button, where it goes
    const [title, text, button, to] = state == "blocked" ? ["Your shop is blocked.", shop.reason || "Buyers cannot see your products.", "", ""]
      : state == "waiting" && !missing.length ? ["We look at your shop now", "Buyers see your products as soon as we open it. You can add more products.", "Look at my details", "#settings"]
      : state == "open" && !shop.sells ? ["Buyers cannot see your products", "Your balance is too low. Add money and they come back.", "Add money", "#money_box"]
      : state == "open" ? [""] : ["Your shop is not public yet", "Add your products now. Buyers see them after you apply and we open your shop.", "Apply to open my shop", "#settings"]
    note.hidden = !title; note.classList.toggle("bad", state == "blocked")
    if (title) {
      $("p_title").textContent = t(title)
      $("p_text").textContent = [text && t(text), state != "blocked" && reason].filter(Boolean).join("\n")
      $("p_left").textContent = missing.length && ["draft", "waiting"].includes(state) ? t("Missing: {list}", { list: missing.join(" · ") }) : ""
      $("p_go").hidden = !button; $("p_go").href = to; $("p_go").textContent = t(button)
    }
    await open()
  }
}

// keepShop: the other pages of the seller work on the shop of this page.
const keepShop = async () => { if (which) await api("PUT", "/me/shop", { id: which }) }

// shopList: the own shops with a link to each, and one more.
async function shopList() {
  const { shops, now, most } = await api("GET", "/me/shops").catch((e) => { if (e.status == 404) return { shops: [], most: 1 }; throw e })
  const asked = new URLSearchParams(location.search).get("shop"), mine = shops.find((s) => s.id == asked) || shops.find((s) => s.id == now)
  if (most < 2 || !mine) return
  which = mine.id
  await keepShop()
  document.addEventListener("visibilitychange", () => { if (!document.hidden) keepShop().catch(() => {}) })
  $("shops").hidden = false
  $("shops").prepend(...shops.map((s) => {
    const a = make("a"), face = make("i", s.image ? "" : [...s.name][0].toUpperCase())
    a.href = "?shop=" + encodeURIComponent(s.id)
    if (s == mine) a.ariaCurrent = "page"
    face.style.backgroundImage = look(s.image, 200)
    a.append(face, make("span", s.name), make("small", t(states[s.status][0]), states[s.status][1]))
    return a
  }))
  $("more_shops").hidden = shops.length >= most || shops.some((s) => s.status == "blocked")
  press($("add_shop"), async () => { location.href = "?shop=" + encodeURIComponent((await api("POST", "/me/shops", { name: $("shop_name").value.trim() })).id) })
}

async function seller() {
  await shopList()
  const texts = ["name", "phone", "about", "province", "address", "map_link", "account", "pay_name", "payout"].filter($), prices = ["near_cents", "far_cents", "free_cents"]
  const show = S.products ? front((id, url) => { pictures[id] = url; shot(id) }) : null
  let me = null, missing = [], payout = "", pictures = { image: "", cover: "" }
  const shot = (id) => { if (S.files) { $(id + "_shot").style.backgroundImage = look(pictures[id], 800); $(id + "_shot").classList.toggle("full", !!pictures[id]) } }
  const pays = () => { if (S.khqr) $("pays").textContent = $("account").value ? "✓ " + t("Buyers pay to {name}", { name: $("pay_name").value || $("account").value }) : "" }
  const choose = (value) => {
    if (value && $("province").options && ![...$("province").options].some((o) => o.value == value)) $("province").add(new Option(value, value))
    $("province").value = value
  }
  // start: a new shop begins with what we know about the person, and with the KHQR of the first shop.
  const start = async (person = "", shop = null) => {
    const [home] = await (S.addresses ? api("GET", "", undefined, S.addresses).catch(() => []) : [])
    const name = person || (me ? [me.first_name, me.last_name].filter(Boolean).join(" ") : "")
    $("phone").value = me?.phone || home?.phone || ""
    if (/^[ -~]{1,25}$/.test(name)) $("pay_name").value = name.toUpperCase()
    if (shop?.account) { $("account").value = shop.account; $("pay_name").value = shop.pay_name; pays() }
    if (shop?.payout && $("payout")) $("payout").value = shop.payout
    if (!home) return
    choose(home.province)
    $("address").value = [home.line, home.village, home.commune, home.district].filter(Boolean).join(", ")
  }
  // steps: what is done and what is missing before a shop sells; closed when all is done.
  let check = null
  const steps = (shop) => {
    $("seal").hidden = !shop || check?.status != "passed"
    $("seal").title = $("seal").ariaLabel = t("This shop is verified")
    const sent = !S.id_check || ["waiting", "passed"].includes(check?.status), paid = shop?.account || shop?.payout
    // name, done, text when it is not "Missing", where to do it
    const list = [
      ...(S.id_check ? [["ID card", check?.status == "passed", check?.status == "waiting" && "We look at it", "#at_id"]] : []),
      ...(S.need_khqr ? [["KHQR", !!paid, "", sent && "#at_khqr"]] : []),
      ["Contact info", !!(shop?.name && shop.phone && shop.province && shop.address), "", sent && "#at_contact"]]
    for (const e of document.querySelectorAll(".stage")) { const n = list.findIndex(([name]) => name == { at_id: "ID card", at_khqr: "KHQR", at_contact: "Contact info" }[e.id]); e.querySelector("i").textContent = n + 1 || ""; e.querySelector("i").hidden = n < 0 }
    missing = list.filter(([, ok, state]) => !ok && !state).map(([name]) => t(name))
    const open = shop?.status == "open"
    list.push(["We open your shop", open, shop?.status == "blocked" ? "Blocked" : missing.length ? "After the other steps" : "We look at it"])
    const ready = list.filter(([, ok]) => ok).length
    $("setup").open = ready < list.length
    $("count").textContent = t("{n} of {all} steps done", { n: ready, all: list.length })
    $("count").className = "badge " + (ready == list.length ? "ok" : "warn")
    $("left").textContent = missing.length ? t("Missing: {list}", { list: missing.join(" · ") }) : shop?.status == "waiting" ? t("You did everything. We look at your shop now.") : ""
    $("left").hidden = !$("left").textContent
    $("steps").replaceChildren(...list.map(([name, ok, state, at], i) => {
      const lost = !ok && !state, li = make("li", null, ok ? "done" : lost ? "lost" : ""), title = make("b")
      if (lost && at) { const a = make("a", t(name)); a.href = at; title.append(a) } else title.textContent = t(name)
      li.append(make("i", ok ? "✓" : lost ? "!" : i + 1), title, make("small", t(ok ? "Done" : state || "Missing")))
      return li
    }))
  }
  const paint = async (shop, person) => {
    steps(shop)
    const fresh = !shop || shop.status == "draft"
    payout = shop?.payout || ""
    for (const e of document.querySelectorAll("[data-own]")) e.hidden = !shop
    $("title").textContent = fresh ? t("Set up your shop") : shop.name
    $("save").textContent = t(!fresh ? "Save" : show ? "Apply to open my shop" : "Open my shop")
    $("fee_short").textContent = t("Our fee: {fee}", { fee: percent(shop ? shop.fee : S.fee) })
    $("cost").textContent = t("We take {fee} of the price of the goods from your balance when a buyer orders with cash or pays. A cancelled order gives it back.", { fee: percent(shop ? shop.fee : S.fee) })
    $("limit").textContent = S.credit ? t("Your products are hidden when the balance is at {limit}. Add money and they come back.", { limit: money(-S.credit) }) : t("Your products are hidden while the balance is empty. Add money and they come back.")
    $("badge").hidden = !shop
    $("cash").checked = !shop?.no_cash
    await Promise.all([show?.(shop, me, missing, check?.reason), khqr(shop)])
    if (S.shop && shop) { $("page").href = S.shop + encodeURIComponent(shop.slug); $("page").hidden = shop.status != "open" }
    if (fresh) { if (shop && ![t("My shop"), "My shop"].includes(shop.name)) $("name").value = shop.name; return start(person, shop) }
    for (const id of texts) $(id).value = shop[id]
    choose(shop.province); pays()
    for (const id of prices) $(id).value = shop[id] / whole
    for (const id in pictures) { pictures[id] = shop[id]; shot(id) }
    const [text, look] = states[shop.status]
    $("badge").textContent = t(text); $("badge").className = "badge " + look
    $("balance").textContent = money(shop.balance)
    $("tell").textContent = shop.status == "waiting" ? t("We look at your shop first. You can add products already.") : shop.status == "blocked" ? t("Your shop is blocked.") + " " + shop.reason : !shop.sells ? t("Your products are hidden: the balance is too low. Add money.") : ""
    $("tell").hidden = !$("tell").textContent
    const list = await api("GET", "/me/money")
    $("money").replaceChildren(...lines(list))
    $("empty").hidden = list.length > 0
  }
  // gate: the form of the shop opens after the ID document is sent.
  const gate = () => {
    const ok = !S.id_check || ["waiting", "passed"].includes(check.status)
    if (S.id_check) { $("need").hidden = ok; $("why").textContent = check.reason }
    $("shop").parentNode.hidden = !ok
  }
  if (S.id_check) check = await api("GET", "", undefined, S.id_check)
  // The KHQR of the shop below its profile, with the saved ones.
  const khqr = async (shop) => {
    if (!$("k_now")) return
    const list = shop ? await api("GET", "/me/accounts") : [], now = list.find((a) => a.now)
    const picture = (a) => S.khqr + "/" + encodeURIComponent(a.id) + ".png", name = (a) => a.pay_name || part(a.account, "59") || "KHQR"
    $("k_now").hidden = !shop
    $("k_change").textContent = t(now ? "Change" : "Add a KHQR")
    $("k_see").hidden = !now
    const see = (a) => { $("k_big_pic").src = picture(a); $("k_big_name").textContent = name(a); $("k_big_account").textContent = short(a.account); $("k_big").showModal() }
    $("k_see").onclick = () => see(now)
    if (now) { $("k_pic").onerror = () => { $("k_see").hidden = true }; $("k_pic").src = picture(now) }
    $("k_name").textContent = now ? name(now) : ""
    $("k_account").textContent = now ? short(now.account) : t("Buyers cannot pay online yet.")
    $("k_list").replaceChildren(...list.map((a) => {
      const li = make("li", null, a.now ? "on" : ""), img = make("img"), zoom = make("button", null, "see"), text = make("span"), use = make("button", t(a.now ? "In use" : "Use this")), drop = make("button", "×")
      Object.assign(img, { src: picture(a), alt: "", width: 64, height: 64, loading: "lazy" }); img.onerror = () => { zoom.style.visibility = "hidden" }
      zoom.type = "button"; zoom.ariaLabel = zoom.title = t("Show it bigger"); zoom.append(img); zoom.onclick = () => see(a)
      text.append(make("b", name(a)), make("small", short(a.account), "muted"))
      use.type = drop.type = "button"; use.disabled = a.now
      press(use, () => change({ id: a.id }))
      drop.ariaLabel = drop.title = t("Delete")
      press(drop, async () => { if (!confirm(t("Delete this KHQR?"))) return; await api("DELETE", "/me/accounts/" + encodeURIComponent(a.id)); await khqr(shop) })
      li.append(zoom, text, use); if (!a.used) li.append(drop)
      return li
    }))
  }
  // part: one field of the text of a KHQR; short: an account as people know it.
  const part = (text, tag) => { for (let i = 0; i < text.length;) { const n = Number(text.slice(i + 2, i + 4)); if (text.slice(i, i + 2) == tag) return text.slice(i + 4, i + 4 + n); i += 4 + n } return "" }
  const short = (account) => account.startsWith("000201") ? part(part(account, "29") || part(account, "30"), "00") || t("KHQR of your bank") : account
  const change = async (to) => { const shop = await api("PUT", "/me/account", to); $("k_box").close(); await paint(shop); done("Saved") }
  // readKHQR: the account in the picture of a KHQR.
  const readKHQR = async (file) => {
    const r = await fetch(S.khqr, { method: "POST", headers: { Accept: "application/json", "Content-Type": "image/jpeg" }, body: await small(file) }), out = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(out.error || "Something went wrong, try again.")
    return out
  }
  const mine = () => api("GET", "/me").catch((e) => { if (e.status == 404) return null; throw e })
  me = S.me ? await api("GET", "", undefined, S.me).catch(() => null) : null
  gate()
  await paint(await mine())
  if (S.id_check) {
    $("safe").textContent = t(check.keep ? "Only our staff sees the pictures. We keep them encrypted until you delete your account." : "Only our staff sees the pictures. They are encrypted, and deleted after we have looked at them.")
    papersForm(check, async (now, person) => {
      check = now; gate()
      await paint(await mine(), person)
      done("We have your documents. Now fill in your shop.")
      const next = $("khqr") || $("account")
      next.focus({ preventScroll: true }); $("setup").scrollIntoView()
    })
  }
  // view: the shop first, its settings at #settings.
  const view = () => {
    const at = location.hash.slice(1)
    if (show) { $("home").hidden = !!at; $("work").hidden = !at }
    if (show && at == "settings") scrollTo(0, 0)
    else if (at) ($(at) || $("work")).scrollIntoView()
    else if (show) scrollTo(0, 0)
  }
  addEventListener("hashchange", view)
  $("main").hidden = false
  view()
  if (new URLSearchParams(location.search).has("add") && !$("shops").hidden && !$("more_shops").hidden) $("add_box").showPopover()
  press($("shop"), async () => {
    if (S.need_khqr && !$("account").value.trim() && !$("payout")?.value.trim()) throw new Error("Choose the picture of your KHQR first, buyers pay to it.")
    const body = { payout, ...pictures, no_cash: !$("cash").checked }
    for (const id of texts) body[id] = $(id).value
    for (const id of prices) body[id] = cents(id)
    const before = $("save").textContent
    await paint(await api("PUT", "/me", body))
    done("Saved")
    if (show && before != $("save").textContent) location.hash = ""
  })
  if (S.khqr) $("khqr").addEventListener("change", async () => {
    const file = $("khqr").files[0]
    if (!file) return
    $("khqr").value = ""; $("save").disabled = true; say("")
    try {
      const out = await readKHQR(file)
      $("account").value = out.account; $("pay_name").value = out.name
      pays(); done("Is this your name? Then press Save.")
    } catch (error) { say(error.message) }
    $("save").disabled = false
  })
  if ($("k_now")) {
    press($("k_change"), () => { say(""); $("k_box").showModal() })
    press($("k_close"), () => $("k_box").close())
    press($("k_big_close"), () => $("k_big").close())
    $("k_big").onclick = (e) => { if (e.target == $("k_big")) $("k_big").close() }
    $("k_new").addEventListener("change", async () => {
      const file = $("k_new").files[0]
      if (!file) return
      $("k_new").value = ""; $("k_new").disabled = true; say("")
      try {
        const out = await readKHQR(file)
        if (confirm(t("Is this your name? {name}", { name: out.name }))) await change({ account: out.account, pay_name: out.name })
      } catch (error) { say(error.message) }
      $("k_new").disabled = false
    })
  }
  if (S.khqr) for (const id of ["account", "pay_name"]) $(id).addEventListener("input", pays)
  if (S.files) for (const id in pictures) cut($(id), id == "cover" ? 4 : 1, () => pictures[id], async (file) => {
    const body = new FormData()
    if (!file) { shot(id); return }
    body.append("file", file)
    $("save").disabled = true; say("")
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
  const asked = new URLSearchParams(location.search)
  $("q").value = asked.get("q") || ""; $("status").value = asked.get("status") || ""
  const load = async () => {
    const { shops, income } = await api("GET", "/admin?" + new URLSearchParams({ status: $("status").value, q: $("q").value.trim(), page }))
    $("income").textContent = money(income)
    $("empty").hidden = shops.length > 0
    $("more").hidden = shops.length < 50
    $("rows").replaceChildren(...shops.map((s) => {
      const tr = make("tr"), name = make("td"), state = make("td"), act = make("td")
      const look = make("button", s.name, "link"); look.type = "button"
      press(look, () => show(s))
      const papers = S.checks && make("a", t("ID documents")); if (papers) papers.href = S.checks + "?q=" + encodeURIComponent(s.id)
      const shown = make("td"), on = make("input", null, "switch")
      if (s.status == "open" || s.status == "blocked") {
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
      if (papers) act.append(papers)
      tr.append(name, make("td", s.phone), state, shown, make("td", percent(s.fee < 0 ? S.fee : s.fee), "num"), make("td", money(s.balance), "num " + (s.balance < 0 ? "neg" : "")), lost, act)
      return tr
    }))
  }
  const show = async (s) => {
    open = s
    $("o_name").textContent = s.name
    $("facts").replaceChildren(...[["Phone", s.phone], ["Address", [s.address, s.province].filter(Boolean).join(", ")], ["Account for KHQR", s.account], ["Name of the account", s.pay_name], ["ABA account", s.payout], ["ID", s.id], ["About the shop", s.about], ["Balance", money(s.balance)]].filter(([, v]) => v).flatMap(([k, v]) => [make("dt", t(k)), make("dd", v)]))
    $("o_status").value = s.status == "draft" ? "waiting" : s.status; $("o_reason").value = s.reason; $("o_fee").value = s.fee < 0 ? "" : s.fee / 100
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

// The chosen picture shows at once in its field.
document.addEventListener("change", e => {
  const room = e.target.files && e.target.closest(".drop")?.querySelector(".room"), file = e.target.files?.[0]
  if (room) { room.style.backgroundImage = file ? `url("${URL.createObjectURL(file)}")` : ""; room.classList.toggle("full", !!file) }
}, true)

// Every upload field takes files that are dropped on it; a file next to it does not open and close the page.
const fits = (field, file) => !field.accept || field.accept.split(",").some(a => a.trim().startsWith(".") ? file.name.toLowerCase().endsWith(a.trim()) : new RegExp("^" + a.trim().replace("*", ".*") + "$").test(file.type))
for (const kind of ["dragover", "dragleave", "drop"]) document.addEventListener(kind, e => {
  if (!e.dataTransfer?.types.includes("Files") || !document.querySelector("[type=file]")) return
  e.preventDefault()
  const from = e.target.closest ? e.target : e.target.parentElement
  const place = from?.closest(":is(label,.cover,.face,.pic):has([type=file]:not(:disabled))"), field = place?.querySelector("[type=file]")
  if (!field || field.closest("[hidden]")) return
  place.classList.toggle("over", kind === "dragover")
  const files = kind === "drop" ? [...e.dataTransfer.files].filter(file => fits(field, file)).slice(0, field.multiple ? 99 : 1) : []
  if (!files.length) return
  const all = new DataTransfer()
  for (const file of files) all.items.add(file)
  field.files = all.files
  field.dispatchEvent(new Event("change", { bubbles: true }))
})
