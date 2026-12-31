import { DurableObject } from "cloudflare:workers";
// LimonTV - tek dosya (site + sunucu)
const FILES = {"/": ["text/html; charset=utf-8", "<!doctype html>\n<html lang=\"tr\"><head><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\">\n<title>LimonTV</title><meta name=\"theme-color\" content=\"#0f1210\">\n<link rel=\"manifest\" href=\"manifest.json\"><link rel=\"icon\" href=\"icon.png\"><link rel=\"apple-touch-icon\" href=\"icon.png\">\n<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n<link rel=\"stylesheet\" href=\"style.css\"></head>\n<body><div id=\"app\"></div><div id=\"toast\"></div><script src=\"app.js\"></script></body></html>\n"], "/app.js": ["text/javascript; charset=utf-8", "\"use strict\";\nconst app = document.getElementById(\"app\");\nlet token = store(\"limon_token\"), me = null, ws, rid = 0, unread = 0, alerts = 0, view = \"home\", chatWith = null;\nconst waiting = new Map();\nlet cast = null, watch = null, draft = null; // yayıncı / izleyici / yayın hazırlığı\nlet version = \"\", total = 0, homeTab = \"explore\", topTab = \"week\", noteTab = \"all\", lastLives = [];\n\nfunction store(k, v) { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} return v; }\n// Güvenli DOM yardımcı: kullanıcı metinleri asla HTML olarak işlenmez\nfunction h(tag, props, ...kids) {\n  const [name, ...cls] = tag.split(\".\");\n  const e = document.createElement(name || \"div\");\n  if (cls.length) e.className = cls.join(\" \");\n  Object.assign(e, props || {});\n  e.append(...kids.flat(4).filter((k) => k !== null && k !== undefined && k !== false && k !== 0 || k === \"0\"));\n  return e;\n}\nconst ICONS = {\n  compass: '<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M15.5 8.500l-2 5-5 2 2-5z\"/>',\n  bell: '<path d=\"M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4\"/>',\n  video: '<rect x=\"3\" y=\"7\" width=\"12\" height=\"11\" rx=\"3\"/><path d=\"M15 11l6-3v9l-6-3\"/>',\n  chat: '<path d=\"M4 20l1.500-4A8 8 0 1112 20a9 9 0 01-4-1z\"/>',\n  user: '<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M5 21c0-9 14-9 14 0\"/>',\n  search: '<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M20 20l-4-4\"/>',\n  cup: '<path d=\"M7 4h10v5a5 5 0 01-10 0zM7 6H4c0 4 2 4 3 4M17 6h3c0 4-2 4-3 4M12 14v4M8 21h8\"/>',\n  back: '<path d=\"M15 5l-7 7 7 7\"/>', x: '<path d=\"M6 6l12 12M18 6L6 18\"/>',\n  mic: '<rect x=\"9\" y=\"3\" width=\"6\" height=\"11\" rx=\"3\"/><path d=\"M5 11a7 7 0 0014 0M12 18v3\"/>',\n  flip: '<path d=\"M4 9a8 8 0 0114-3l2 2M20 4v4h-4M20 15a8 8 0 01-14 3l-2-2M4 20v-4h4\"/>',\n  gift: '<path d=\"M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C7 7 6 3 9 3s3 4 3 4 0-4 3-4 3 4-3 4\"/>',\n  heart: '<path d=\"M12 20C-3 10 6 0 12 7c6-7 15 3 0 13z\"/>',\n  send: '<path d=\"M4 12l17-8-6 17-3-7z\"/>',\n  reels: '<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"5\"/><path d=\"M10 8.500l6 3.500-6 3.500z\"/>',\n};\nfunction icon(n) { const s = h(\"span\"); s.style.display = \"flex\"; s.innerHTML = `<svg viewBox=\"0 0 24 24\">${ICONS[n]}</svg>`; return s; }\nconst btn = (text, onclick, cls = \"\") => h(\"button\" + cls, { type: \"button\", onclick }, text);\nconst ibtn = (n, onclick, label) => h(\"button.round\", { type: \"button\", onclick, title: label, ariaLabel: label }, icon(n));\nfunction av(u, cls = \"\") {\n  const e = h(\"div.av\" + cls);\n  if (u.avatar?.startsWith(\"data:image/jpeg\")) e.style.backgroundImage = `url(\"${u.avatar}\")`; else e.textContent = u.avatar || \"🍋\";\n  return e;\n}\nconst nick = (u) => u.disp || u.name;\nconst lv = (n) => h(\"span.lv\", null, \"Sv \" + n);\nfunction toast(t) { const box = document.getElementById(\"toast\"), d = h(\"div\", null, t); box.append(d); while (box.children.length > 2) box.firstChild.remove(); setTimeout(() => d.remove(), 2500); }\nconst CROWN = '<svg viewBox=\"0 0 24 24\"><path d=\"M2.5 7.5l5 4L12 3.5l4.500 8 5-4-2 11h-15z\" fill=\"#ffd23f\" stroke=\"#8a5a00\" stroke-width=\"1.200\"/><path d=\"M4.500 20.500h15\" stroke=\"#ffd23f\" stroke-width=\"2.200\"/><circle cx=\"12\" cy=\"13.500\" r=\"1.800\" fill=\"#ff4d67\" stroke=\"none\"/></svg>';\nconst SHIELD = '<svg viewBox=\"0 0 24 24\"><path d=\"M12 2.5l8 3v6c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10v-6z\" fill=\"#3aa0ff\" stroke=\"#0b3d73\" stroke-width=\"1.200\"/><path d=\"M8.500 12l2.500 2.500 4.500-5\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\"/></svg>';\nconst TICK = '<svg viewBox=\"0 0 24 24\"><path d=\"M12 1.500l2.600 2 3.300-.200 1 3.100 2.800 1.800-1.100 3.100 1.100 3.100-2.800 1.800-1 3.100-3.300-.200-2.600 2-2.600-2-3.300.200-1-3.100-2.800-1.800 1.100-3.100-1.100-3.100 2.800-1.800 1-3.100 3.300.200z\" fill=\"#1d9bf0\" stroke=\"none\"/><path d=\"M7.500 12.200l3 3 6-6.200\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.400\"/></svg>';\nconst POWER = { owner: 3, admin: 2, mod: 1 };\nconst power = (u) => POWER[u?.role] || 0;\nconst ROLE_NAME = { owner: \"OWNER\", admin: \"ADMİN\", mod: \"MOD\" };\nfunction roleTag(role) {\n  if (!role) return null;\n  const e = h(\"span.role.\" + role);\n  e.innerHTML = (role === \"owner\" ? CROWN : SHIELD) + ROLE_NAME[role]; // sabit metin\n  if (role !== \"owner\") return e;\n  const tick = h(\"span.tick\", { title: \"Onaylı hesap\" });\n  tick.innerHTML = TICK;\n  return h(\"span\", null, tick, e);\n  return e;\n}\nfunction medalCard(p) {\n  if (!p.medal) return null;\n  const pic = h(\"div.medal\");\n  pic.innerHTML = `<svg viewBox=\"0 0 100 120\"><path d=\"M32 70l-8 46 14-10 8 12 6-44zM68 70l8 46-14-10-8 12-6-44z\" fill=\"#2b4d22\"/><path d=\"M50 2l9 13 15-6 1 16 17 2-8 14 13 10-15 7 6 15-17-1-2 17-13-9-6 14-6-14-13 9-2-17-17 1 6-15L3 51l13-10L8 27l17-2 1-16 15 6z\" fill=\"#1c1a08\" stroke=\"#c9a227\" stroke-width=\"2\"/><circle cx=\"50\" cy=\"50\" r=\"25\" fill=\"#ffe135\" stroke=\"#8a6d00\" stroke-width=\"3\"/><path d=\"M50 34v32M34 50h32M39 39l22 22M61 39L39 61\" stroke=\"#fff6a8\" stroke-width=\"2.500\"/><circle cx=\"50\" cy=\"50\" r=\"7\" fill=\"#59d36b\"/></svg>`; // sabit çizim\n  return h(\"div.card.row\", null, pic, h(\"div.grow\", null, h(\"h3\", null, `Kurucu Üye · ${p.medal}.`),\n    h(\"div.mute\", null, new Date(p.created).toLocaleDateString(\"tr-TR\", { day: \"numeric\", month: \"long\", year: \"numeric\" }) + \" tarihinden beri\"),\n    h(\"div.mute\", null, \"1 Ocak'tan sonra kimseye verilmez\")));\n}\nfunction updateScreen(news) {\n  if (document.getElementById(\"update\")) return;\n  const box = h(\"div\", { id: \"update\" }, h(\"div.card.col\", null, h(\"div.center\", { style: \"font-size:56px\" }, \"🍋\"),\n    h(\"h1.center\", null, \"Güncelleme geldi!\"), h(\"div.center\", null, h(\"span.badge\", null, \"Sürüm \" + version)), h(\"b\", null, \"Neler eklendi:\"),\n    news.map((n) => h(\"div\", null, n)), btn(\"Tamam, anladım\", () => { fire(\"seen\"); box.remove(); }, \".main\")));\n  document.body.append(box);\n}\nfunction lockScreen(until) {\n  cast && stopTracks(cast.stream); draft && stopTracks(draft.stream); resetRtc();\n  cast = watch = draft = null;\n  if (ws) { ws.onclose = null; ws.close(); }\n  me = null;\n  const left = h(\"h1\", null);\n  const tick = () => {\n    if (!left.isConnected) return clearInterval(timer);\n    const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));\n    left.textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, \"0\")}`;\n    if (!s) { clearInterval(timer); connect(); }\n  };\n  app.replaceChildren(h(\"div.page\", null, h(\"div.auth.col\", null, h(\"div.big\", null, \"⛔\"), h(\"h1\", null, \"3 uyarı aldın\"), h(\"div.mute\", null, \"Siteye erişimin 1 saatliğine kapatıldı.\"), left)));\n  const timer = setInterval(tick, 1000); tick();\n}\nconst GIFTS = [[\"limon\", \"🍋\", \"Limon\", 1], [\"nane\", \"🌿\", \"Nane\", 1], [\"cekirdek\", \"🌻\", \"Çekirdek\", 2], [\"dondurma\", \"🍦\", \"Dondurma\", 5], [\"gul\", \"🌹\", \"Gül\", 10], [\"kalp\", \"💝\", \"Kalp kutusu\", 25], [\"roket\", \"🚀\", \"Roket\", 50], [\"tac\", \"👑\", \"Taç\", 100], [\"ejder\", \"🐉\", \"Ejderha\", 500], [\"yat\", \"🛥️\", \"Yat\", 5000], [\"saray\", \"🏰\", \"Saray\", 50000]];\nfunction ago(t) { const s = (Date.now() - t) / 1000; return s < 60 ? \"şimdi\" : s < 3600 ? (s / 60 | 0) + \" dk\" : s < 86400 ? (s / 3600 | 0) + \" sa\" : (s / 86400 | 0) + \" gün\"; }\nconst tabs = (list, cur, set, cls = \"\") => h(\"div.tabs\" + cls, null, list.map(([k, l]) => btn(l, () => set(k), k === cur ? \".on\" : \"\")));\n\n// ---------- bağlantı ----------\nfunction call(t, data = {}) {\n  return new Promise((ok, no) => {\n    if (!ws || ws.readyState !== 1) { toast(\"Bağlantı yok, bekle...\"); return no(new Error(\"offline\")); }\n    const id = ++rid;\n    waiting.set(id, { ok, no });\n    ws.send(JSON.stringify({ ...data, t, rid: id }));\n  });\n}\nconst fire = (t, data = {}) => ws?.readyState === 1 && ws.send(JSON.stringify({ ...data, t }));\nwindow.addEventListener(\"unhandledrejection\", (e) => e.preventDefault());\n\nfunction reconnect() {\n  if (ws) { ws.onclose = ws.onmessage = ws.onopen = null; ws.close(); }\n  waiting.forEach((w) => w.no(new Error(\"offline\"))); waiting.clear();\n  connect();\n}\nfunction connect() {\n  ws = new WebSocket(location.origin.replace(/^http/, \"ws\") + \"/ws\");\n  ws.onopen = async () => {\n    try {\n      const r = await call(\"auth\", { token });\n      if (r.locked) return lockScreen(r.locked);\n      total = r.total; version = r.version;\n      if (r.news && !cast && !watch) updateScreen(r.news);\n      me = r.me; unread = r.unread; alerts = r.alerts; r.notes.forEach(toast);\n      if (cast) await restartCast(); else if (watch) await rejoin(); else if (!draft) show(view);\n    } catch (e) { if (e.message === \"AUTH\") signOut(); }\n  };\n  ws.onmessage = (ev) => onMsg(JSON.parse(ev.data));\n  ws.onclose = () => { waiting.forEach((w) => w.no(new Error(\"offline\"))); waiting.clear(); if (token) setTimeout(connect, 2000); };\n}\nsetInterval(() => fire(\"ping\"), 25000);\nconst busy = () => cast || watch || draft;\n\nfunction onMsg(m) {\n  if (m.t === \"r\") {\n    const w = waiting.get(m.rid);\n    if (m.error && m.error !== \"AUTH\") toast(m.error);\n    if (w) { waiting.delete(m.rid); m.error ? w.no(new Error(m.error)) : w.ok(m.data); }\n  } else if (m.t === \"dm\") {\n    const peer = m.from.id === me.id ? m.to : m.from.id;\n    if (view === \"chat\" && chatWith === peer && !busy()) { addBubble(m.text, m.from.id === me.id); if (m.from.id !== me.id) call(\"history\", { uid: peer }); }\n    else if (m.from.id !== me.id) { unread++; toast(\"💬 \" + nick(m.from) + \": \" + m.text.slice(0, 60)); if (!busy()) { drawNav(); if (view === \"inbox\") show(\"inbox\"); } }\n  } else if (m.t === \"notif\") {\n    alerts++;\n    if (m.type === \"live\") toast(\"🔴 \" + nick(m.from) + \" yayında!\");\n    if (!busy()) view === \"alerts\" || view === \"home\" ? show(view) : drawNav();\n  } else if (m.t === \"lives\") { if (view === \"home\" && !busy()) show(\"home\"); }\n  else if (m.t === \"chat\") addChat(m);\n  else if (m.t === \"locked\") lockScreen(m.until);\n  else if (m.t === \"warned\") toast(`⚠️ Uyarı aldın (${m.n}/3). 3 olursa 1 saat giremezsin.`);\n  else if (m.t === \"closed\") { if (cast) { toast(\"Yayının bir yetkili tarafından kapatıldı.\"); closeStage(); } }\n  else if (m.t === \"role\") { toast(m.role ? \"Yeni rolün: \" + ROLE_NAME[m.role] : \"Rolün kaldırıldı.\"); me.role = m.role; if (!busy()) show(view, viewArg); }\n  else if (m.t === \"coins\") { if (me) me.coins = m.coins; }\n  else if (m.t === \"came\") addLine(h(\"div.came\", null, lv(m.user.level), \" \" + nick(m.user) + \" geldi 👋\"));\n  else if (m.t === \"heart\") heart();\n  else if (m.t === \"viewers\") { const e = document.getElementById(\"count\"); if (e) e.textContent = \"👁 \" + m.n; }\n  else if (m.t === \"join\") { const s = cast?.stream || guest?.stream; if (s) publish(m.cid, s); }\n  else if (m.t === \"ask\" && cast) askCard(m);\n  else if (m.t === \"invited\") invited(m.ok);\n  else if (m.t === \"kicked\") { toast(\"Yayıncı seni konukluktan çıkardı.\"); stopGuest(); }\n  else if (m.t === \"guest\") names.set(m.cid, m.user);\n  else if (m.t === \"guestgone\") { inc.get(m.cid)?.close(); inc.delete(m.cid); removeTile(m.cid); }\n  else if ((m.t === \"paused\" || m.t === \"resumed\") && watch?.uid === m.room) pausedNote(m.t === \"paused\");\n  else if (m.t === \"left\") { out.get(m.cid)?.close(); out.delete(m.cid); document.getElementById(\"ask-\" + m.cid)?.remove(); }\n  else if (m.t === \"signal\") signal(m);\n  else if (m.t === \"ended\" && watch?.uid === m.room) { toast(\"Yayın bitti.\"); closeStage(); }\n}\n\n// ---------- giriş ----------\nfunction authScreen() {\n  const name = h(\"input\", { placeholder: \"Kullanıcı adı\", autocomplete: \"username\", maxLength: 20 });\n  const pass = h(\"input\", { placeholder: \"Şifre (en az 6)\", type: \"password\", autocomplete: \"current-password\" });\n  const go = async (path) => {\n    try {\n      const r = await fetch(\"/api/\" + path, { method: \"POST\", headers: { \"Content-Type\": \"application/json\" }, body: JSON.stringify({ name: name.value, pass: pass.value }) });\n      const d = await r.json();\n      if (d.error) return toast(d.error);\n      token = d.token; store(\"limon_token\", token); view = \"home\"; app.replaceChildren(h(\"div.page\", null, \"Yükleniyor...\")); connect();\n    } catch { toast(\"Sunucuya ulaşılamadı.\"); }\n  };\n  app.replaceChildren(h(\"div.page\", null, h(\"form.auth.col\", { onsubmit: (e) => { e.preventDefault(); go(\"login\"); } },\n    h(\"div.big\", null, \"🍋\"), h(\"div.logo\", null, \"Limon\", h(\"b\", null, \"TV\")),\n    h(\"div.mute\", null, \"Yayın aç, izle, sohbet et. Kod yok, sadece isim ve şifre.\"),\n    name, pass, h(\"button.main\", { type: \"submit\" }, \"Giriş yap\"), btn(\"Yeni hesap oluştur\", () => go(\"register\")))));\n}\nfunction signOut() { document.getElementById(\"update\")?.remove(); token = null; store(\"limon_token\", null); me = null; cast = watch = draft = null; ws?.close(); authScreen(); }\n\n// ---------- sayfalar ----------\nfunction drawNav() {\n  document.querySelector(\"nav\")?.remove();\n  if (!me || busy()) return;\n  const item = (v, ic, label, n) => h(\"button\" + (view === v ? \".on\" : \"\"), { onclick: () => show(v) }, icon(ic), label, n ? h(\"i\", null, n) : null);\n  app.append(h(\"nav\", null, item(\"home\", \"compass\", \"Keşfet\"), item(\"reels\", \"reels\", \"Reels\"),\n    h(\"button.cam\", { onclick: prepare, ariaLabel: \"Yayın aç\" }, icon(\"video\")),\n    item(\"inbox\", \"chat\", \"Sohbet\", unread), item(\"me\", \"user\", \"Profil\")));\n}\nlet drawing = 0, viewArg;\nasync function show(v, arg) {\n  view = v; viewArg = arg; const turn = ++drawing;\n  const nodes = await PAGES[v](arg);\n  if (turn !== drawing || busy()) return; // eski istek\n  app.replaceChildren(h(\"div.page\", null, nodes));\n  drawNav();\n}\nconst liveDot = () => h(\"span.dot\", null, \"● Canlı\");\nconst userRow = (u, right, sub, onclick, extra) => h(\"div.item\", { onclick: onclick || (() => show(\"user\", u.id)) }, extra, av(u),\n  h(\"div.grow\", null, h(\"div.cut\", null, h(\"b\", null, nick(u)), roleTag(u.role), u.live ? liveDot() : null), sub ? h(\"div.mute.cut\", null, sub) : null), right);\nconst header = (title, back) => h(\"div.row\", null, back ? ibtn(\"back\", () => show(back), \"Geri\") : null, h(\"h1.grow\", null, title));\n\nconst PAGES = {\n  async home() {\n    lastLives = await call(\"lives\");\n    const list = homeTab === \"follow\" ? lastLives.filter((l) => l.followed) : lastLives;\n    return [h(\"div.row\", null, h(\"div.grow\", null, h(\"div.logo\", null, \"🍋 Limon\", h(\"b\", null, \"TV\")), h(\"div.mute\", null, `${nick(me)} · Sıran #${me.rank} · 👥 ${total} üye`)),\n      h(\"button.round\", { type: \"button\", ariaLabel: \"Bildirimler\", title: \"Bildirimler\", onclick: () => show(\"alerts\") }, icon(\"bell\"), alerts ? h(\"span.count\", null, alerts) : null), ibtn(\"search\", () => show(\"search\"), \"Ara\"), ibtn(\"cup\", () => show(\"top\"), \"Sıralama\")),\n      tabs([[\"explore\", \"Keşfet\"], [\"follow\", \"Takip\"]], homeTab, (k) => { homeTab = k; show(\"home\"); }, \".under\"),\n      list.length ? h(\"div.grid\", null, list.map((l) => h(\"div.live\", { onclick: () => startWatch(l.id) }, av(l), h(\"span.tag\", null, \"CANLI\"), h(\"span.eye\", null, \"👁 \" + l.viewers),\n        h(\"div.info\", null, h(\"div.cut\", null, h(\"b\", null, l.title)), h(\"div.mute.cut\", null, nick(l) + \" · \" + l.cat)))))\n        : h(\"div.center.mute\", { style: \"padding:60px 0\" }, homeTab === \"follow\" ? \"Takip ettiklerinden şu an yayında olan yok.\" : \"Şu an yayın yok. İlk yayını sen aç! 🎥\"),\n      h(\"div.center\", { style: \"margin-top:16px\" }, btn(\"↻ Yenile\", () => show(\"home\")))];\n  },\n  search() {\n    const results = h(\"div\");\n    const input = h(\"input\", { placeholder: \"Kullanıcı ara...\", oninput: async () => {\n      const q = input.value.trim();\n      const found = q ? await call(\"search\", { q }) : [];\n      if (input.value.trim() === q) results.replaceChildren(...found.map((u) => userRow(u)));\n    } });\n    return [header(\"Ara\", \"home\"), h(\"p\"), input, results];\n  },\n  async top() {\n    const d = await call(\"top\", { period: topTab });\n    return [header(\"🏆 Top Liste\", \"home\"),\n      tabs([[\"week\", \"Hafta\"], [\"day\", \"Bugün\"], [\"hour\", \"Saatlik\"]], topTab, (k) => { topTab = k; show(\"top\"); }),\n      h(\"div.mute\", null, d.myRank ? `Senin sıran: #${d.myRank} · ${d.total} üye` : \"Bu listede henüz yoksun · \" + d.total + \" üye\"),\n      d.list.map((u, i) => userRow(u, h(\"span\", { style: \"color:var(--leaf)\" }, \"▲\"), `${u.points} puan` + (u.live ? `, ${u.viewers} izleyici` : \"\"),\n        () => u.live && u.id !== me.id ? startWatch(u.id) : show(\"user\", u.id), h(\"div.num.n\" + (i + 1), null, i + 1)))];\n  },\n  async alerts() {\n    const all = await call(\"notifs\"); alerts = 0;\n    const list = all.filter((n) => noteTab === \"all\" || (noteTab === \"mention\" ? [\"mention\", \"reply\"].includes(n.type) : n.type === noteTab));\n    const text = { warn: \"sana uyarı verdi\", coins: \"sana jeton gönderdi\", rlike: \"videonu beğendi\", rcomment: \"videona yorum yaptı\", follow: \"seni takip etti\", live: \"yayın açtı\", gift: \"sana hediye gönderdi\", mention: \"senden bahsetti\", reply: \"sana cevap yazdı\" };\n    return [header(\"Bildirimler\", \"home\"),\n      tabs([[\"all\", \"Tümü\"], [\"follow\", \"Takipçiler\"], [\"mention\", \"Bahsetmeler\"], [\"gift\", \"Hediyeler\"], [\"live\", \"Yayınlar\"]], noteTab, (k) => { noteTab = k; show(\"alerts\"); }),\n      list.length ? list.map((n) => { const row = userRow(n, h(\"span.mute\", null, ago(n.time)), n.text, () => n.type === \"warn\" ? show(\"me\") : n.type === \"live\" ? startWatch(n.id) : n.type.startsWith(\"r\") && n.type !== \"reply\" ? show(\"reels\") : show(\"user\", n.id));\n        row.querySelector(\"b\").after(\" \" + text[n.type]); if (!n.seen) row.classList.add(\"new\"); return row; })\n        : h(\"div.center.mute\", { style: \"padding:50px\" }, \"Henüz bildirim yok.\")];\n  },\n  async reels() {\n    const list = await call(\"reels\");\n    const file = h(\"input\", { type: \"file\", accept: \"video/*\", hidden: true, onchange: () => uploadReel(file.files[0]) });\n    const feed = h(\"div.feed\", null, list.map(reelCard));\n    let loading = false;\n    feed.onscroll = async () => {\n      if (loading || !list.length || feed.scrollTop + feed.clientHeight * 3 < feed.scrollHeight) return;\n      loading = true;\n      const more = await call(\"reels\", { before: list[list.length - 1].time });\n      list.push(...more); feed.append(...more.map(reelCard));\n      loading = !more.length;\n    };\n    if (!list.length) feed.append(h(\"div.center.mute\", { style: \"padding:40vh 30px\" }, \"Henüz video yok. İlk videoyu sen paylaş!\"));\n    return [feed, h(\"div.feedtop\", null, h(\"b\", null, \"Reels\")), btn(\"＋ Video gönder\", () => file.click(), \".main.send\"), file];\n  },\n  async inbox() {\n    const list = await call(\"inbox\");\n    unread = list.reduce((n, x) => n + x.unread, 0);\n    return [h(\"h1\", null, \"Sohbet\"), list.length ? list.map((x) => userRow(x, x.unread ? h(\"span.badge\", null, x.unread) : h(\"span.mute\", null, ago(x.time)), x.text, () => show(\"chat\", x.id)))\n      : h(\"div.center.mute\", { style: \"padding:50px\" }, \"Henüz mesaj yok. Bir profile girip mesaj gönderebilirsin.\")];\n  },\n  async chat(uid) {\n    chatWith = uid;\n    const u = await call(\"profile\", { uid }), msgs = await call(\"history\", { uid });\n    const box = h(\"div.col\", { id: \"dmbox\" }, msgs.map((m) => h(\"div.bubble\" + (m.a === me.id ? \".me\" : \"\"), null, m.text)));\n    const input = h(\"input\", { placeholder: \"Mesaj yaz...\", maxLength: 500 });\n    setTimeout(() => scrollTo(0, 1e9), 50);\n    return [h(\"div.row\", null, ibtn(\"back\", () => show(\"inbox\"), \"Geri\"), av(u), h(\"b\", { onclick: () => show(\"user\", uid) }, nick(u))), h(\"p\"), box, h(\"p\"),\n      h(\"form.row\", { onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) fire(\"dm\", { uid, text: input.value }); input.value = \"\"; } }, h(\"div.grow\", null, input), h(\"button.main\", null, \"Gönder\"))];\n  },\n  async me() {\n    const p = await call(\"profile\"); me = p;\n    const out = [...profileHead(p),\n      h(\"div.row\", null, btn(\"Profili düzenle\", () => show(\"edit\"), \".grow\"), btn(\"Paylaş\", share)),\n      p.bio ? h(\"p.center\", { style: \"margin-top:14px\" }, p.bio) : null, socials(p), medalCard(p),\n      p.warns ? h(\"div.card\", null, `⚠️ Uyarın: ${p.warns}/3`) : null,\n      h(\"div.card\", null, h(\"div.mute\", null, p.last_time ? \"Son yayın: \" + ago(p.last_time) + \" · en çok \" + p.peak + \" izleyici\" : \"Henüz yayın açmadın\"),\n        h(\"h1\", null, p.last_title || \"İlk yayınını aç\"), h(\"p\"), btn(\"Yayın aç\", prepare, \".main\")),\n      levelCard(p), h(\"div.card\", null, h(\"b\", null, `Cüzdan: ${p.coins} 🍋`), h(\"div.mute\", null, \"Her gün girince +20 hediye limonu. Gerçek para yok.\")),\n      h(\"p\"), btn(\"Çıkış yap\", () => { fire(\"logout\", { token }); signOut(); }), h(\"p.mute.center\", null, \"LimonTV sürüm \" + version)];\n    if (power(p)) {\n      const reps = await call(\"reports\");\n      const found = h(\"div\");\n      const q = h(\"input\", { placeholder: \"Kullanıcı ara...\", oninput: async () => {\n        const text = q.value.trim(), list = text ? await call(\"search\", { q: text }) : [];\n        if (q.value.trim() === text) found.replaceChildren(...list.map((u) => userRow(u)));\n      } });\n      out.push(h(\"h2\", null, { owner: \"👑 Owner paneli\", admin: \"🛡 Admin paneli\", mod: \"🛡 Moderatör paneli\" }[p.role]), h(\"p.mute\", null, `Toplam üye: ${total}`), q, found, p.admin ? adminTools(p) : \"\", h(\"h2\", null, \"⚠ Şikayetler\"), reps.length ? reps.map((r) => userRow(r, null, r.reason)) : h(\"div.mute\", null, \"Şikayet yok.\"));\n      if (power(p) >= 2) {\n        const gone = await call(\"rhidden\");\n        out.push(h(\"h2\", null, \"🗑 Silinen videolar\"), gone.length ? gone.map((r) => userRow(r, btn(\"Geri yükle\", async (e) => { e.stopPropagation(); await call(\"rrestore\", { reel: r.reel }); toast(\"Video geri yüklendi\"); show(\"me\"); }), r.text || \"(açıklamasız)\")) : h(\"div.mute\", null, \"Silinen video yok.\"));\n      }\n    }\n    return out;\n  },\n  edit() {\n    let avatar = me.avatar;\n    const preview = h(\"div\", null, av(me, \".xl\"));\n    const set = (a) => { avatar = a; preview.replaceChildren(av({ avatar }, \".xl\")); };\n    const file = h(\"input\", { type: \"file\", accept: \"image/*\", hidden: true, onchange: () => shrink(file.files[0], set) });\n    const field = (label, value, max) => { const i = h(\"input\", { value: value || \"\", maxLength: max }); return [i, h(\"label\", null, h(\"div.mute\", null, label), i)]; };\n    const [disp, f1] = field(\"Görünen ad\", me.disp, 24), [bio, f2] = field(\"Biyografi\", me.bio, 160);\n    const [ig, f3] = field(\"Instagram kullanıcı adı\", me.social.instagram, 30), [tt, f4] = field(\"TikTok kullanıcı adı\", me.social.tiktok, 30), [yt, f5] = field(\"YouTube kullanıcı adı\", me.social.youtube, 30);\n    return [header(\"Profili düzenle\", \"me\"), preview, file,\n      h(\"div.center\", null, btn(\"📷 Fotoğrafı değiştir\", () => file.click())),\n      h(\"div.tabs\", null, [\"🍋\",\"😎\",\"🐱\",\"🦊\",\"🐼\",\"🐯\",\"🦁\",\"🐸\",\"🚀\",\"⚽\",\"🎮\",\"🎧\",\"🌸\",\"🔥\"].map((a) => btn(a, () => set(a)))),\n      h(\"div.col\", null, f1, f2, f3, f4, f5, btn(\"Kaydet\", async () => {\n        me = await call(\"edit\", { avatar, disp: disp.value, bio: bio.value, social: { instagram: ig.value, tiktok: tt.value, youtube: yt.value } });\n        toast(\"Kaydedildi\"); show(\"me\");\n      }, \".main\"))];\n  },\n  async user(uid) {\n    if (uid === me.id) return PAGES.me();\n    const p = await call(\"profile\", { uid });\n    const act = async (t, on) => { await call(t, { uid, on }); show(\"user\", uid); };\n    return [header(\"@\" + p.name, \"home\"), ...profileHead(p),\n      h(\"div.row\", null, btn(p.isFollowing ? \"Takibi bırak\" : \"Takip et\", () => act(\"follow\", !p.isFollowing), p.isFollowing ? \".grow\" : \".grow.main\"), btn(\"Mesaj\", () => show(\"chat\", uid), \".grow\")),\n      p.live ? h(\"p\", null, btn(\"🔴 Yayını izle\", () => startWatch(uid), \".red\")) : null,\n      p.bio ? h(\"p.center\", { style: \"margin-top:14px\" }, p.bio) : null, socials(p), medalCard(p), levelCard(p),\n      staffCard(p),\n      h(\"p\"), h(\"div.row\", null, btn(p.isBlocked ? \"Engeli kaldır\" : \"🚫 Engelle\", () => act(\"block\", !p.isBlocked), \".grow\"),\n        btn(\"⚠ Şikayet et\", async () => { const reason = prompt(\"Şikayet sebebi:\"); if (reason) { await call(\"report\", { uid, reason }); toast(\"Şikayet gönderildi\"); } }, \".grow\")),\n      me.admin ? [adminTools(p), h(\"p\", null, btn(p.banned ? \"Yasağı kaldır\" : \"⛔ Hesabı yasakla\", () => act(\"ban\", !p.banned), \".red\"))] : null];\n  },\n};\nfunction adminTools(p) {\n  const reload = () => (p.id === me.id ? show(\"me\") : show(\"user\", p.id));\n  return h(\"div.card.col\", { id: \"admin\" }, h(\"b\", null, `👑 @${p.name} · ${p.coins} 🍋`),\n    btn(\"💰 Jeton at\", async () => { const amount = Number(prompt(\"Kaç limon? (geri almak için eksi yaz)\", \"1000\")); if (!amount) return; const r = await call(\"give\", { uid: p.id, amount }); toast(\"Yeni bakiye: \" + r.coins); reload(); }),\n    btn(\"✏️ Kullanıcı adını değiştir\", async () => { const name = prompt(\"Yeni kullanıcı adı:\", p.name); if (!name || name === p.name) return; await call(\"rename\", { uid: p.id, name }); toast(\"İsim değişti\"); reload(); }));\n}\nfunction staffCard(p) {\n  if (power(me) <= power(p)) return null;\n  const uid = p.id, again = () => show(\"user\", uid), out = [h(\"b\", null, \"Yetkili işlemleri\")];\n  if (p.live) out.push(btn(\"⛔ Yayını kapat\", async () => { if (!confirm(p.name + \" yayını kapatılsın mı?\")) return; await call(\"closelive\", { uid }); toast(\"Yayın kapatıldı\"); again(); }, \".red\"));\n  if (power(me) >= 2) out.push(\n    h(\"div.mute\", null, `Uyarı: ${p.warns}/3`),\n    btn(\"⚠️ Uyar\", async () => { if (!confirm(p.name + \" uyarılsın mı?\")) return; const r = await call(\"warn\", { uid }); toast(r.until ? \"3. uyarı: 1 saat kapatıldı\" : `Uyarıldı (${r.n}/3)`); again(); }),\n    btn(\"🏷 Takma adı değiştir\", async () => { const name = prompt(\"Yeni takma ad (boş bırakırsan kullanıcı adı görünür):\", p.disp || \"\"); if (name === null) return; await call(\"nick\", { uid, name }); toast(\"Takma ad değişti\"); again(); }));\n  if (me.role === \"owner\") out.push(h(\"div.mute\", null, \"Rol ver\"), h(\"div.tabs\", null,\n    [[\"\", \"Üye\"], [\"mod\", \"Mod\"], [\"admin\", \"Admin\"]].map(([role, label]) => btn(label, async () => { if (!confirm(`${p.name}: ${label} yapılsın mı?`)) return; await call(\"setrole\", { uid, role }); toast(\"Rol güncellendi\"); again(); }, p.role === role ? \".on\" : \"\"))));\n  return out.length > 1 ? h(\"div.card.col\", null, out) : null;\n}\nfunction profileHead(p) {\n  return [av(p, \".xl\"), h(\"h1.center\", null, nick(p) + \" \", lv(p.level)), h(\"div.center\", null, roleTag(p.role)), h(\"div.mute.center\", null, `@${p.name} · Üye no ${p.id} · Sıra #${p.rank}`),\n    h(\"div.stats\", null, [[p.followers, \"Takipçi\"], [p.following, \"Takip\"], [p.friends, \"Arkadaş\"]].map(([a, b]) => h(\"span\", null, h(\"b\", null, String(a)), \" \" + b))),\n  ];\n}\nconst levelCard = (p) => { const bar = h(\"i\"); bar.style.width = (100 * (p.points - p.prev) / (p.next - p.prev)) + \"%\";\n  return h(\"div.card\", null, h(\"div.row\", null, lv(p.level), h(\"span.grow\", null, p.points + \" puan\"), h(\"span.mute\", null, `Sv ${p.level + 1} için ${p.next - p.points}`)), h(\"p\"), h(\"div.progress\", null, bar)); };\nfunction socials(p) {\n  const links = [[\"instagram\", \"Instagram\", \"https://instagram.com/\"], [\"tiktok\", \"TikTok\", \"https://tiktok.com/@\"], [\"youtube\", \"YouTube\", \"https://youtube.com/@\"]].filter(([k]) => p.social[k]);\n  return h(\"div.center\", null, links.map(([k, label, url]) => h(\"a.badge\", { href: url + encodeURIComponent(p.social[k]), target: \"_blank\", rel: \"noopener noreferrer\" }, label)));\n}\nasync function share() {\n  try { if (navigator.share) await navigator.share({ title: \"LimonTV\", text: \"LimonTV'de beni takip et: \" + me.name, url: location.origin }); else { await navigator.clipboard.writeText(location.origin); toast(\"Adres kopyalandı\"); } } catch {}\n}\n// profil fotoğrafını küçült (256px altı JPEG)\nfunction shrink(f, done) {\n  if (!f) return;\n  const img = new Image(), url = URL.createObjectURL(f);\n  img.onload = () => {\n    const c = h(\"canvas\", { width: 192, height: 192 }), s = Math.min(img.width, img.height);\n    c.getContext(\"2d\").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 192, 192);\n    URL.revokeObjectURL(url); done(c.toDataURL(\"image/jpeg\", 0.8));\n  };\n  img.onerror = () => toast(\"Fotoğraf okunamadı\");\n  img.src = url;\n}\nfunction addBubble(text, mine) { const b = document.getElementById(\"dmbox\"); if (b) { b.append(h(\"div.bubble\" + (mine ? \".me\" : \"\"), null, text)); scrollTo(0, 1e9); } }\n\n// ---------- reels ----------\nlet sound = false;\nconst watcher = new IntersectionObserver((entries) => entries.forEach((e) => {\n  const v = e.target;\n  if (e.isIntersecting) { if (!v.src) v.src = v.dataset.src; v.muted = !sound; v.play().catch(() => {}); } else v.pause();\n}), { threshold: 0.6 });\nfunction reelCard(r) {\n  const video = h(\"video\", { loop: true, muted: true, playsInline: true, preload: \"none\", onclick: () => { sound = !sound; video.muted = !sound; video.play().catch(() => {}); toast(sound ? \"🔊 Ses açık\" : \"🔇 Ses kapalı\"); } });\n  video.dataset.src = \"/api/video/\" + r.rid;\n  watcher.observe(video);\n  const likes = h(\"small\", null, String(r.likes));\n  const like = h(\"button.round\" + (r.liked ? \".off\" : \"\"), { ariaLabel: \"Beğen\", onclick: async () => { const x = await call(\"rlike\", { reel: r.rid }); likes.textContent = x.likes; like.classList.toggle(\"off\", x.liked); } }, icon(\"heart\"));\n  const count = h(\"small\", null, String(r.comments));\n  const card = h(\"div.reel\", null, video, h(\"div.shade\"),\n    h(\"div.who\", { onclick: () => show(\"user\", r.id) }, h(\"div.row\", null, av(r), h(\"b\", null, nick(r)), roleTag(r.role)), h(\"div\", null, r.text)),\n    h(\"div.acts\", null, like, likes, ibtn(\"chat\", () => comments(r, count), \"Yorumlar\"), count,\n      r.id === me.id || (power(me) >= 2 && power(me) > power(r)) ? ibtn(\"x\", async () => { if (confirm(\"Video silinsin mi?\")) { await call(\"rdelete\", { reel: r.rid }); card.remove(); } }, \"Sil\") : null));\n  return card;\n}\nasync function comments(r, count) {\n  document.querySelector(\".sheet\")?.remove();\n  const list = h(\"div\");\n  const load = async () => {\n    const all = await call(\"rcomments\", { reel: r.rid });\n    count.textContent = all.length;\n    list.replaceChildren(...(all.length ? all.map((c) => userRow(c, c.id === me.id || (power(me) >= 2 && power(me) > power(c)) ? btn(\"Sil\", async (e) => { e.stopPropagation(); if (!confirm(\"Yorum silinsin mi?\")) return; await call(\"cdel\", { cid: c.cid }); load(); }) : null, c.text)) : [h(\"p.mute.center\", null, \"İlk yorumu sen yaz.\")]));\n  };\n  const input = h(\"input\", { placeholder: \"Yorum yaz...\", maxLength: 200 });\n  const sheet = h(\"div.sheet.fixed\", null, h(\"div.row\", null, h(\"b.grow\", null, \"Yorumlar\"), ibtn(\"x\", () => sheet.remove(), \"Kapat\")), list,\n    h(\"form.bar\", { onsubmit: async (e) => { e.preventDefault(); if (!input.value.trim()) return; await call(\"rcomment\", { reel: r.rid, text: input.value }); input.value = \"\"; load(); } }, h(\"div.grow\", null, input), h(\"button.round\", { ariaLabel: \"Gönder\" }, icon(\"send\"))));\n  document.querySelector(\".page\").append(sheet);\n  await load();\n}\nasync function uploadReel(f) {\n  if (!f) return;\n  if (f.size > 15000000) return toast(\"Video en fazla 15 MB olabilir. Kısaltıp tekrar dene.\");\n  const text = prompt(\"Video açıklaması:\", \"\");\n  if (text === null) return;\n  toast(\"Yükleniyor, bekle...\");\n  try {\n    const res = await fetch(\"/api/reel?text=\" + encodeURIComponent(text), { method: \"POST\", headers: { Authorization: token, \"Content-Type\": f.type || \"video/mp4\" }, body: f });\n    const d = await res.json();\n    if (d.error) return toast(d.error);\n    toast(\"Video paylaşıldı 🎉\"); if (view === \"reels\" && !busy()) show(\"reels\");\n  } catch { toast(\"Yüklenemedi, internetini kontrol et.\"); }\n}\n\n// ---------- arka plandan dönüş ----------\n// iPhone ve Android arka planda kamerayı durdurur; dönünce yayını yeniden kurarız\nfunction pausedNote(on) {\n  document.getElementById(\"paused\")?.remove();\n  if (on) document.getElementById(\"screen\")?.append(h(\"div.play.badge\", { id: \"paused\" }, \"⏸ Yayıncı ara verdi, bekle...\"));\n}\nlet resuming = false;\ndocument.addEventListener(\"visibilitychange\", async () => {\n  if (document.hidden) { if (cast) fire(\"pause\"); return; }\n  if (!token || !me || resuming) return;\n  resuming = true;\n  try {\n    if (cast && !cast.screen) {\n      const c = cast, old = c.stream;\n      const off = old.getTracks().filter((t) => !t.enabled).map((t) => t.kind);\n      stopTracks(old);\n      const fresh = await getStream(false, c.facing);\n      if (cast !== c) return stopTracks(fresh);\n      fresh.getTracks().forEach((t) => { t.enabled = !off.includes(t.kind); });\n      c.stream = fresh;\n      const v = document.querySelector(\"#screen video\");\n      v.srcObject = fresh; v.play().catch(() => {});\n      keepAwake();\n    }\n  } catch { toast(\"Kamera geri açılamadı. Yayını bitirip yeniden aç.\"); }\n  finally { resuming = false; }\n  if (cast || watch) reconnect(); else if (ws?.readyState !== 1) reconnect();\n});\n\n// ---------- yayın hazırlığı ----------\nasync function getStream(screen, facing) {\n  if (!screen) return navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 960 } }, audio: true });\n  const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });\n  try { const mic = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getAudioTracks().forEach((t) => { t.stop(); s.removeTrack(t); }); s.addTrack(mic.getAudioTracks()[0]); } catch {}\n  return s;\n}\nconst stopTracks = (s) => s?.getTracks().forEach((t) => t.stop());\nasync function setSource(screen, facing) {\n  const d = draft;\n  let stream;\n  try {\n    if (!screen) stopTracks(d.stream); // telefonlar iki kamerayı birden açamaz\n    stream = await getStream(screen, facing);\n  } catch { toast(screen ? \"Ekran paylaşımı açılamadı.\" : \"Kamera/mikrofon izni verilmedi.\"); return false; }\n  if (draft !== d) { stopTracks(stream); return false; }\n  stopTracks(d.stream);\n  Object.assign(d, { stream, screen, facing });\n  d.video.srcObject = stream; d.video.className = !screen && facing === \"user\" ? \"mirror\" : \"\";\n  d.draw();\n  return true;\n}\nconst toggle = (s, kind, ic, label) => { const b = ibtn(ic, () => { const t = s().getTracks().find((x) => x.kind === kind); if (t) { t.enabled = !t.enabled; b.classList.toggle(\"off\", !t.enabled); } }, label); return b; };\nasync function prepare() {\n  if (!navigator.mediaDevices?.getUserMedia) return toast(\"Bu tarayıcı yayın açamıyor (HTTPS gerekli).\");\n  const title = h(\"input\", { placeholder: \"Yayın başlığı yaz ✏️\", maxLength: 60 });\n  const cat = h(\"select\", null, [\"Sohbet\", \"Oyun\", \"Müzik\", \"Ders\", \"Spor\", \"Diğer\"].map((c) => h(\"option\", null, c)));\n  const controls = h(\"div.col\");\n  const video = h(\"video\", { autoplay: true, muted: true, playsInline: true });\n  draft = { video, stream: null, screen: false, facing: \"user\" };\n  draft.draw = () => controls.replaceChildren(\n    h(\"div.row\", null, toggle(() => draft.stream, \"audio\", \"mic\", \"Mikrofon\"), toggle(() => draft.stream, \"video\", \"video\", \"Kamera\"),\n      draft.screen ? \"\" : ibtn(\"flip\", () => setSource(false, draft.facing === \"user\" ? \"environment\" : \"user\"), \"Kamerayı çevir\")),\n    navigator.mediaDevices.getDisplayMedia ? h(\"div.seg\", null, btn(\"Kamera\", () => draft.screen && setSource(false, \"user\"), draft.screen ? \"\" : \".on\"), btn(\"Ekran\", () => !draft.screen && setSource(true, \"user\"), draft.screen ? \".on\" : \"\")) : \"\",\n    btn(\"Yayına başla\", () => startCast(title.value, cat.value), \".main\"),\n    h(\"div.mute.center\", null, \"Adresini, numaranı ve okulunu yayında söyleme.\"));\n  app.replaceChildren(h(\"div.stage\", null, video, h(\"div.shade\"),\n    h(\"div.top\", null, h(\"div.chip\", null, av(me), h(\"b.cut\", null, nick(me))), h(\"span.grow\"), ibtn(\"x\", closeStage, \"Kapat\")),\n    h(\"div.bottom\", null, title, cat, controls)));\n  await setSource(false, \"user\");\n}\n\n// ---------- yayın sahnesi ----------\nlet replyTo = null;\nfunction stage(video, chip, buttons, extra) {\n  replyTo = null;\n  const input = h(\"input\", { placeholder: \"Yayına yaz...\", maxLength: 200, id: \"say\" });\n  const quote = h(\"div.quote\", { id: \"quote\", hidden: true, onclick: () => setReply(null) });\n  const form = h(\"form.bar\", { onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) fire(\"chat\", { text: input.value, reply: replyTo }); input.value = \"\"; setReply(null); } },\n    h(\"div.grow\", null, input), h(\"button.round\", { ariaLabel: \"Gönder\" }, icon(\"send\")), ibtn(\"heart\", () => fire(\"heart\"), \"Beğen\"), buttons);\n  app.replaceChildren(h(\"div.stage\", { id: \"screen\" }, video, h(\"div.shade\"), h(\"div\", { id: \"tiles\" }),\n    h(\"div.top\", null, chip, h(\"span.grow\"), h(\"span.tag\", null, \"CANLI\"), h(\"span\", { id: \"count\" }, \"👁 0\"), ibtn(\"x\", closeStage, \"Kapat\")),\n    h(\"div.bottom\", null, h(\"div\", { id: \"asks\" }), h(\"div.msgs\", { id: \"msgs\" }, h(\"div.came\", null, \"Sohbette saygılı ol. Kişisel bilgilerini paylaşma.\")), quote, extra, form)));\n}\nfunction setReply(r) { replyTo = r; const q = document.getElementById(\"quote\"); if (!q) return; q.hidden = !r; q.textContent = r ? `${r.name} kişisine cevap: ${r.text}  ✕` : \"\"; if (r) document.getElementById(\"say\").focus(); }\nfunction addLine(node) {\n  const box = document.getElementById(\"msgs\"); if (!box) return;\n  box.append(node);\n  while (box.children.length > 120) box.firstChild.remove();\n  box.scrollTop = box.scrollHeight;\n}\nfunction addChat(m) {\n  const name = h(\"b\", { onclick: (e) => { e.stopPropagation(); if (m.user.id !== me.id && confirm(m.user.name + \" engellensin mi?\")) call(\"block\", { uid: m.user.id, on: true }).then(() => toast(\"Engellendi\")); } },\n    nick(m.user) + \" \");\n  addLine(h(\"div\" + (m.gift ? \".gift\" : \"\"), { onclick: () => !m.gift && m.user.id !== me.id && setReply({ name: m.user.name, text: m.text.slice(0, 80) }) },\n    m.reply ? h(\"div.quote\", null, m.reply.name + \": \" + m.reply.text) : null, lv(m.user.level), roleTag(m.user.role), \" \", name, m.text));\n}\nfunction heart() { const s = document.getElementById(\"screen\"); if (!s) return; const e = h(\"div.heart\", null, [\"💛\", \"💚\", \"🍋\"][Math.random() * 3 | 0]); e.style.right = 10 + Math.random() * 60 + \"px\"; s.append(e); setTimeout(() => e.remove(), 1800); }\nfunction giftSheet() {\n  document.querySelector(\".sheet\")?.remove();\n  const coins = h(\"b\", null, me.coins + \" 🍋\");\n  const sheet = h(\"div.sheet\", null, h(\"div.row\", null, h(\"h1.grow\", null, \"Hediye\"), coins, ibtn(\"x\", () => sheet.remove(), \"Kapat\")),\n    h(\"div.gifts\", null, GIFTS.map(([g, e, label, price]) => h(\"button\", { onclick: async () => { const r = await call(\"gift\", { gift: g }); me.coins = r.coins; coins.textContent = r.coins + \" 🍋\"; } }, h(\"em\", null, e), label, h(\"span\", null, price + \" 🍋\")))));\n  document.getElementById(\"screen\")?.append(sheet);\n}\n\nconst rtc = () => new RTCPeerConnection({ iceServers: [{ urls: [\"stun:stun.cloudflare.com:3478\", \"stun:stun.l.google.com:19302\"] }] });\n\nasync function startCast(title, cat) {\n  const d = draft;\n  if (!d?.stream) return toast(\"Önce kamera izni ver.\");\n  draft = null;\n  resetRtc();\n  cast = { stream: d.stream, title: title.trim() || \"Canlı yayın\", cat, facing: d.facing, screen: d.screen };\n  const video = d.video;\n  stage(video, h(\"div.chip\", null, av(me), h(\"div.cut\", null, cast.title)), [cast.screen ? \"\" : ibtn(\"flip\", () => flip(video), \"Çevir\")],\n    h(\"div.row\", null, toggle(() => cast.stream, \"audio\", \"mic\", \"Mikrofon\"), toggle(() => cast.stream, \"video\", \"video\", \"Kamera\"), btn(\"Yayını bitir\", closeStage, \".red\")));\n  // hazırlıkta kapatılan mikrofon/kamera yayında da kapalı görünsün\n  const offs = document.querySelectorAll(\".bottom > .row .round\");\n  cast.stream.getTracks().forEach((t) => !t.enabled && offs[t.kind === \"audio\" ? 0 : 1].classList.add(\"off\"));\n  video.play().catch(() => {});\n  cast.stream.getVideoTracks()[0].onended = () => cast && closeStage();\n  try { await call(\"golive\", { title: cast.title, cat }); keepAwake(); } catch { closeStage(); }\n}\nasync function restartCast() {\n  if (resuming) return; resetRtc(); document.getElementById(\"asks\")?.replaceChildren(); await call(\"golive\", { title: cast.title, cat: cast.cat }); }\nasync function flip(video) {\n  const facing = cast.facing === \"user\" ? \"environment\" : \"user\";\n  const old = cast.stream.getVideoTracks()[0];\n  old.onended = null; old.stop();\n  let track;\n  try { track = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } })).getVideoTracks()[0]; cast.facing = facing; }\n  catch { track = (await navigator.mediaDevices.getUserMedia({ video: true })).getVideoTracks()[0]; toast(\"Diğer kamera açılamadı.\"); }\n  track.enabled = old.enabled;\n  cast.stream.removeTrack(old); cast.stream.addTrack(track);\n  out.forEach((p) => p.getSenders().find((s) => s.track?.kind === \"video\")?.replaceTrack(track));\n  video.srcObject = cast.stream; video.className = cast.facing === \"user\" ? \"mirror\" : \"\";\n}\n// out: benim görüntümü alanlar, inc: görüntüsünü aldıklarım\nconst out = new Map(), inc = new Map(), names = new Map();\nlet guest = null;\nfunction resetRtc() {\n  if (guest) { stopTracks(guest.stream); guest = null; }\n  out.forEach((p) => p.close()); inc.forEach((p) => p.close());\n  out.clear(); inc.clear(); names.clear();\n  document.getElementById(\"tiles\")?.replaceChildren();\n}\nasync function publish(cid, stream) {\n  out.get(cid)?.close();\n  const pc = rtc(); out.set(cid, pc);\n  stream.getTracks().forEach((t) => pc.addTrack(t, stream));\n  pc.onicecandidate = (e) => e.candidate && fire(\"signal\", { to: cid, pub: true, data: { ice: e.candidate } });\n  await pc.setLocalDescription(await pc.createOffer());\n  fire(\"signal\", { to: cid, pub: true, data: { sdp: pc.localDescription } });\n}\n// sinyaller sırayla işlenir\nlet queue = Promise.resolve();\nfunction signal(m) { queue = queue.then(() => handleSignal(m)).catch((e) => console.warn(e)); }\nasync function handleSignal({ from, pub, host, data }) {\n  if (!cast && !watch) return;\n  if (!pub) { // benim yayınıma gelen cevap\n    const pc = out.get(from); if (!pc) return;\n    if (data.sdp) await pc.setRemoteDescription(data.sdp); else if (data.ice) await pc.addIceCandidate(data.ice);\n    return;\n  }\n  if (!data.sdp) { if (data.ice) await inc.get(from)?.addIceCandidate(data.ice); return; }\n  inc.get(from)?.close();\n  const pc = rtc(); inc.set(from, pc);\n  pc.ontrack = (e) => {\n    const v = host ? watch?.video : tile(from, names.get(from));\n    if (!v) return;\n    if (v.srcObject !== e.streams[0]) v.srcObject = e.streams[0];\n    v.play().catch(() => showPlay(v));\n  };\n  pc.onicecandidate = (e) => e.candidate && fire(\"signal\", { to: from, pub: false, data: { ice: e.candidate } });\n  pc.onconnectionstatechange = () => pc.connectionState === \"failed\" && toast(\"Görüntü bağlanamadı. Başka bir internet dene.\");\n  await pc.setRemoteDescription(data.sdp);\n  await pc.setLocalDescription(await pc.createAnswer());\n  fire(\"signal\", { to: from, pub: false, data: { sdp: pc.localDescription } });\n}\n\n// ---------- konuk kutuları ----------\nfunction tile(cid, user, mine) {\n  const box = document.getElementById(\"tiles\"); if (!box) return null;\n  let t = document.getElementById(\"tile-\" + cid);\n  if (!t) {\n    t = h(\"div.tile\", { id: \"tile-\" + cid },\n      h(\"video\", { autoplay: true, playsInline: true, muted: !!mine, className: mine ? \"mirror\" : \"\" }),\n      h(\"span\", null, mine ? \"Sen\" : user ? nick(user) : \"Konuk\"),\n      cast ? h(\"button\", { title: \"Konuğu çıkar\", onclick: () => fire(\"kickguest\", { cid }) }, \"✕\") : null);\n    box.append(t);\n  }\n  return t.querySelector(\"video\");\n}\nconst removeTile = (cid) => document.getElementById(\"tile-\" + cid)?.remove();\nfunction guestButton() {\n  const bar = document.getElementById(\"guestbar\"); if (!bar) return;\n  if (!guest) return bar.replaceChildren(h(\"div.center\", null, btn(\"🎙 Konuk ol\", () => { fire(\"ask\"); toast(\"İstek gönderildi, yayıncıyı bekle.\"); })));\n  const g = guest;\n  bar.replaceChildren(h(\"div.row\", null, toggle(() => g.stream, \"audio\", \"mic\", \"Mikrofon\"),\n    g.stream.getVideoTracks().length ? toggle(() => g.stream, \"video\", \"video\", \"Kamera\") : \"\",\n    btn(\"Konukluktan çık\", () => { fire(\"unguest\"); stopGuest(); }, \".red\")));\n}\nfunction stopGuest() {\n  if (guest) { stopTracks(guest.stream); guest = null; }\n  out.forEach((p) => p.close()); out.clear();\n  removeTile(\"me\"); guestButton();\n}\nasync function invited(ok) {\n  if (!watch) return;\n  if (!ok) return toast(\"Yayıncı konuk isteğini kabul etmedi.\");\n  const w = watch;\n  let stream;\n  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: \"user\", width: { ideal: 480 } }, audio: true }); }\n  catch { try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { fire(\"unguest\"); return toast(\"Mikrofon izni verilmedi.\"); } }\n  if (watch !== w) return stopTracks(stream);\n  guest = { stream };\n  const v = tile(\"me\", me, true); v.srcObject = stream; v.play().catch(() => {});\n  guestButton();\n  const r = await call(\"guestready\");\n  if (guest?.stream === stream && r) r.peers.forEach((cid) => publish(cid, stream));\n}\nfunction askCard(m) {\n  names.set(m.cid, m.user);\n  const box = document.getElementById(\"asks\"); if (!box) return;\n  document.getElementById(\"ask-\" + m.cid)?.remove();\n  const card = h(\"div.ask\", { id: \"ask-\" + m.cid }, av(m.user), h(\"div.grow.cut\", null, h(\"b\", null, nick(m.user)), \" konuk olmak istiyor\"),\n    btn(\"Kabul\", () => { fire(\"invite\", { cid: m.cid, ok: true }); card.remove(); }, \".main\"), btn(\"✕\", () => { fire(\"invite\", { cid: m.cid, ok: false }); card.remove(); }));\n  box.append(card);\n}\nfunction showPlay(v) { if (document.querySelector(\".play\")) return; const b = btn(\"▶ Sesi açmak için dokun\", () => { v.play(); b.remove(); }, \".main.play\"); document.getElementById(\"screen\")?.append(b); }\nasync function startWatch(uid) {\n  if (uid === me.id) return;\n  if (watch) { resetRtc(); watch = null; }\n  const video = h(\"video\", { autoplay: true, playsInline: true });\n  watch = { uid, video };\n  const chip = h(\"div.chip\", { id: \"who\" });\n  stage(video, chip, ibtn(\"gift\", giftSheet, \"Hediye\"), h(\"div.col\", null, h(\"div.center\", { id: \"modbar\" }), h(\"div\", { id: \"guestbar\" }), h(\"div.mute.center\", null, \"Sıradaki yayın için yukarı kaydır\")));\n  guestButton();\n  // yukarı kaydırınca sıradaki yayın\n  let y = null;\n  video.ontouchstart = (e) => { y = e.touches[0].clientY; };\n  video.ontouchend = (e) => {\n    if (y === null || y - e.changedTouches[0].clientY < 80) return;\n    const i = lastLives.findIndex((l) => l.id === watch.uid), next = lastLives[(i + 1) % lastLives.length];\n    if (next && next.id !== watch.uid) startWatch(next.id);\n  };\n  await rejoin(); keepAwake();\n}\nasync function rejoin() {\n  const w = watch;\n  try {\n    resetRtc(); guestButton();\n    const l = await call(\"join\", { uid: w.uid });\n    if (watch !== w) return;\n    pausedNote(!!l.paused);\n    (l.guests || []).forEach((g) => names.set(g.cid, g.user));\n    document.getElementById(\"modbar\")?.replaceChildren(power(me) > power(l) ? btn(\"⛔ Yayını kapat (yetkili)\", async () => { if (confirm(\"Yayın kapatılsın mı?\")) await call(\"closelive\", { uid: w.uid }); }, \".red\") : \"\");\n    const follow = btn(\"Takip\", async () => { await call(\"follow\", { uid: w.uid, on: true }); follow.remove(); toast(\"Takip ediliyor\"); }, \".main\");\n    follow.style.padding = \"6px 12px\";\n    document.getElementById(\"who\")?.replaceChildren(av(l), h(\"div.grow\", null, h(\"div.cut\", null, h(\"b\", null, nick(l))), h(\"div.mute.cut\", { style: \"max-width:130px\" }, l.title)), l.followed ? \"\" : follow);\n  } catch { if (watch === w) closeStage(); }\n}\nfunction closeStage() {\n  if (cast) { fire(\"stop\"); resetRtc(); stopTracks(cast.stream); cast = null; }\n  if (draft) { stopTracks(draft.stream); draft = null; }\n  if (watch) { fire(\"leave\"); resetRtc(); watch = null; }\n  if (me) show(view, viewArg);\n}\nasync function keepAwake() { try { await navigator.wakeLock?.request(\"screen\"); } catch {} }\n// Android geri tuşu\nwindow.limonBack = () => { if (busy()) { closeStage(); return true; } if (me && view !== \"home\") { show(\"home\"); return true; } return false; };\n\ntoken ? (app.replaceChildren(h(\"div.page\", null, \"Yükleniyor...\")), connect()) : authScreen();\n"], "/style.css": ["text/css; charset=utf-8", ":root{--bg:#070908;--card:#141916;--card2:#1d2420;--line:#28312b;--text:#f4f7f0;--mute:#94a091;--lemon:#ffe135;--leaf:#5fe07a;--red:#ff4d67}\n*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}\nbody{background:var(--bg);color:var(--text);font:15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}\nbutton,input,textarea,select{font:inherit;color:inherit}\nbutton{cursor:pointer;border-radius:999px;padding:11px 18px;background:var(--card2);border:1px solid var(--line)}\nbutton.main{background:var(--lemon);color:#181700;border-color:var(--lemon);font-weight:800}\nbutton.red{background:var(--red);border-color:var(--red);font-weight:700}\nbutton.round{width:44px;height:44px;padding:0;display:inline-grid;place-items:center;flex:none;background:#0008}\nbutton.round.off{background:var(--red)}\ninput,textarea,select{width:100%;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:13px;outline:none}\ninput:focus,textarea:focus{border-color:var(--lemon)}\nsvg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}\n.page{max-width:720px;margin:0 auto;padding:calc(14px + env(safe-area-inset-top)) 16px 130px}\nh1{font-size:28px;font-weight:850}h2{font-size:14px;color:var(--mute);margin:22px 0 10px}\n.logo{font-weight:900;font-size:24px}.logo b{color:var(--lemon)}\n.col{display:flex;flex-direction:column;gap:10px}.row{display:flex;gap:10px;align-items:center}\n.grow{flex:1;min-width:0}.mute{color:var(--mute);font-size:13px}.center{text-align:center}\n.cut{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.auth{max-width:360px;margin:11vh auto 0;text-align:center}.auth .big{font-size:76px}\n.tabs{display:flex;gap:8px;overflow-x:auto;margin:14px 0}\n.tabs button{padding:9px 18px;color:var(--mute);white-space:nowrap}\n.tabs button.on{background:#2c2a08;border-color:var(--lemon);color:var(--lemon);font-weight:700}\n.tabs.under{justify-content:center;gap:28px}\n.tabs.under button{background:none;border:0;border-bottom:3px solid transparent;border-radius:0;padding:6px 2px;font-weight:700;font-size:16px}\n.tabs.under button.on{color:var(--text);border-color:var(--lemon)}\n.grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}\n.live{height:230px;border-radius:20px;position:relative;overflow:hidden;cursor:pointer;background:linear-gradient(160deg,#3b3a0e,#10180f);border:1px solid var(--line);display:grid;place-items:center}\n.live .av{width:86px;height:86px;font-size:46px}\n.live .info{position:absolute;left:0;right:0;bottom:0;padding:24px 12px 10px;background:linear-gradient(transparent,#000c)}\n.live .tag{position:absolute;top:10px;left:10px}.live .eye{position:absolute;top:10px;right:10px;background:#0009;border-radius:20px;padding:2px 9px;font-size:12px}\n.tag{background:var(--red);border-radius:6px;font-size:11px;font-weight:800;padding:2px 7px}\n.dot{color:var(--red);font-size:12px;font-weight:700;margin-left:6px}\n.item{display:flex;gap:12px;align-items:center;padding:12px 2px;border-bottom:1px solid var(--line);cursor:pointer}\n.item.new{background:linear-gradient(90deg,#2c2a0855,transparent)}\n.num{width:30px;text-align:center;font-weight:850;font-size:18px;color:var(--mute)}.num.n1{color:var(--lemon)}.num.n2{color:#dfe6ea}.num.n3{color:#e39a52}\n.av{width:48px;height:48px;border-radius:50%;background:#2a3222 center/cover;display:grid;place-items:center;font-size:25px;flex:none}\n.av.xl{width:120px;height:120px;font-size:62px;margin:14px auto 10px;box-shadow:0 0 0 3px var(--bg),0 0 0 6px var(--lemon)}\n.lv{display:inline-block;background:#3f7f4a;color:#fff;border-radius:7px;padding:0 6px;font-size:11px;font-weight:800;vertical-align:middle}\n.badge{display:inline-block;background:#2c2a08;color:var(--lemon);border-radius:20px;padding:4px 11px;font-size:13px;margin:3px}\n.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:16px;margin-top:16px}\n.stats{display:flex;justify-content:center;gap:22px;margin:8px 0}.stats b{font-size:17px}\n.progress{height:6px;background:var(--line);border-radius:9px;overflow:hidden}.progress i{display:block;height:100%;background:var(--lemon)}\nnav{position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));max-width:700px;margin:auto;display:flex;align-items:center;background:#161b18f2;border:1px solid var(--line);border-radius:30px;height:68px;z-index:5}\nnav button{flex:1;background:none;border:0;font-size:11px;color:var(--mute);padding:4px 0;position:relative;display:flex;flex-direction:column;align-items:center;gap:2px}\nnav button.on{color:var(--lemon);font-weight:700}\nnav button.cam{flex:none;width:66px;height:66px;margin-top:-28px;background:var(--lemon);color:#181700;justify-content:center;border:5px solid var(--bg);border-radius:50%}\nnav i{position:absolute;top:0;left:56%;background:var(--red);color:#fff;border-radius:9px;font-style:normal;font-size:10px;padding:0 5px}\n.stage{position:fixed;inset:0;background:#000;z-index:10;overflow:hidden;height:100dvh;max-width:560px;margin:auto}\n.stage video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}\n.stage video.mirror{transform:scaleX(-1)}\n.shade{position:absolute;inset:0;background:linear-gradient(#000a,transparent 25%,transparent 50%,#000d);pointer-events:none}\n.top{position:absolute;top:calc(10px + env(safe-area-inset-top));left:10px;right:10px;display:flex;gap:8px;align-items:center;text-shadow:0 1px 3px #000}\n.chip{display:flex;gap:8px;align-items:center;background:#0008;border-radius:40px;padding:4px 14px 4px 4px;min-width:0}\n.chip .av{width:36px;height:36px;font-size:19px}\n.bottom{position:absolute;left:0;right:0;bottom:0;padding:10px 10px calc(10px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px}\n.msgs{max-height:36vh;overflow-y:auto;display:flex;flex-direction:column;align-items:flex-start;gap:5px;word-break:break-word;mask-image:linear-gradient(transparent,#000 18%)}\n.msgs>div{background:#0007;border-radius:14px;padding:6px 11px;max-width:88%}\n.msgs>:first-child{margin-top:auto}\n.msgs .gift{background:#5a4d00cc;border:1px solid var(--lemon)}\n.msgs .came{color:var(--mute);font-size:13px}\n.msgs b{color:var(--leaf);cursor:pointer}\n.quote{border-left:3px solid var(--lemon);padding-left:7px;font-size:12px;color:var(--mute)}\n.bar{display:flex;gap:7px;align-items:center}.bar input{border-radius:40px;background:#0009}\n.heart{position:absolute;bottom:80px;right:20px;font-size:30px;animation:up 1.8s ease-out forwards;pointer-events:none}\n@keyframes up{to{transform:translateY(-300px);opacity:0}}\n.sheet{position:absolute;left:0;right:0;bottom:0;background:#141916f7;border-radius:26px 26px 0 0;border-top:1px solid var(--line);padding:16px 14px calc(16px + env(safe-area-inset-bottom));z-index:3;max-height:75%;overflow-y:auto}\n.gifts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}\n.gifts button{border-radius:18px;padding:10px 4px;display:flex;flex-direction:column;align-items:center}\n.gifts em{font-size:34px;font-style:normal}\n.gifts span{background:var(--lemon);color:#181700;border-radius:20px;padding:0 10px;font-size:12px;font-weight:800}\n.bubble{max-width:80%;padding:10px 14px;border-radius:18px;background:var(--card2);align-self:flex-start;white-space:pre-wrap;word-break:break-word}\n.bubble.me{background:var(--lemon);color:#181700;align-self:flex-end}\n.play{position:absolute;inset:0;margin:auto;width:max-content;height:max-content;z-index:2}\n.seg{display:flex;background:#0009;border-radius:40px;padding:4px}.seg button{flex:1;background:none;border:0}.seg button.on{background:var(--text);color:#000;font-weight:700}\n#toast{position:fixed;top:calc(68px + env(safe-area-inset-top));left:12px;right:12px;z-index:30;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}\n#toast div{background:var(--lemon);color:#181700;font-weight:700;padding:10px 16px;border-radius:14px;max-width:420px}\n.feed{position:fixed;inset:0;overflow-y:scroll;scroll-snap-type:y mandatory;background:#000;max-width:560px;margin:auto}\n.reel{position:relative;height:100%;scroll-snap-align:start;scroll-snap-stop:always}\n.reel video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}\n.who{position:absolute;left:14px;right:70px;bottom:150px;text-shadow:0 1px 3px #000;display:flex;flex-direction:column;gap:6px}\n.acts{position:absolute;right:10px;bottom:150px;display:flex;flex-direction:column;align-items:center;gap:4px}\n.feedtop{position:fixed;top:calc(10px + env(safe-area-inset-top));left:14px;right:14px;max-width:530px;margin:auto;display:flex;align-items:center;font-size:20px}\n.sheet.fixed{position:fixed;max-width:560px;margin:auto;z-index:8;height:65%}\n.count{position:absolute;top:-2px;right:-2px;background:var(--red);border-radius:9px;font-size:10px;padding:0 5px}\nbutton.round{position:relative}\n#paused{z-index:2;pointer-events:none}\n.send{position:fixed;left:0;right:0;margin:auto;width:max-content;bottom:calc(92px + env(safe-area-inset-bottom));z-index:4}\n.role{display:inline-flex;align-items:center;gap:3px;border-radius:20px;padding:1px 8px 1px 4px;font-size:11px;font-weight:900;margin-left:6px;vertical-align:middle;letter-spacing:.5px}\n.role svg{width:16px;height:16px}\n.role.owner{background:linear-gradient(90deg,#5a3d00,#2c2a08);color:#ffd23f;border:1px solid #ffd23f}\n.role.mod{background:#0c2744;color:#8cc8ff;border:1px solid #3aa0ff}\n.medal svg{width:74px;height:90px;fill:initial;stroke:none}\n#tiles{position:absolute;right:8px;top:calc(64px + env(safe-area-inset-top));display:flex;flex-direction:column;gap:6px;z-index:2}\n.tile{position:relative;width:96px;height:128px;border-radius:14px;overflow:hidden;background:#1d2420;border:1px solid var(--lemon)}\n.stage .tile video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\n.tile span{position:absolute;left:0;right:0;bottom:0;background:#000a;font-size:11px;text-align:center;overflow:hidden;white-space:nowrap}\n.tile button{position:absolute;top:2px;right:2px;width:24px;height:24px;padding:0;font-size:11px;background:#000c}\n.ask{display:flex;gap:8px;align-items:center;background:#000c;border:1px solid var(--lemon);border-radius:18px;padding:8px;margin-bottom:6px}\n.ask button{padding:7px 12px}\n.tick svg{width:18px;height:18px;vertical-align:middle;margin-left:4px}\n.role.mod{background:#0f2c17;color:#8cf0a0;border-color:#3fbf63}\n.role.mod svg path:first-child{fill:#3fbf63;stroke:#0f3d1c}\n.role.admin{background:#32103a;color:#e7a4ff;border:1px solid #c45cf0}\n.role.admin svg path:first-child{fill:#c45cf0;stroke:#3d0b50}\n#update{position:fixed;inset:0;z-index:25;background:#000d;display:flex;align-items:center;justify-content:center;padding:18px}\n#update .card{width:100%;max-width:380px;max-height:100%;overflow-y:auto;margin:0;border-color:var(--lemon)}\n"], "/manifest.json": ["application/manifest+json", "{\"name\":\"LimonTV\",\"short_name\":\"LimonTV\",\"start_url\":\"/\",\"display\":\"standalone\",\"background_color\":\"#0f1210\",\"theme_color\":\"#0f1210\",\"icons\":[{\"src\":\"icon.png\",\"sizes\":\"512x512\",\"type\":\"image/png\"}]}\n"]};
const ICON = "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";

export default {
  fetch(req, env) {
    const p = new URL(req.url).pathname;
    if (p === "/ws" || p.startsWith("/api/")) return env.HUB.get(env.HUB.idFromName("main")).fetch(req);
    if (p === "/icon.png") return new Response(Uint8Array.from(atob(ICON), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/png" } });
    const f = FILES[p === "/index.html" ? "/" : p];
    return f ? new Response(f[1], { headers: { "Content-Type": f[0], "Cache-Control": "no-cache" } }) : new Response("Bulunamadı", { status: 404 });
  },
};

const GIFTS = {
  limon: ["🍋", 1], nane: ["🌿", 1], cekirdek: ["🌻", 2], dondurma: ["🍦", 5], gul: ["🌹", 10],
  kalp: ["💝", 25], roket: ["🚀", 50], tac: ["👑", 100], ejder: ["🐉", 500], yat: ["🛥️", 5000], saray: ["🏰", 50000],
};
// HER GÜNCELLEMEDE: sürüm numarasını artır ve yenilikleri yaz
const VERSION = "1.5";
const NEWS = [
  "🎬 Reels: video gönder, izle, beğen, yorum yap",
  "🎙 Yayına konuk ekleme",
  "👑 Owner, Admin ve Mod rolleri, mavi tik",
  "🎖 Kurucu Üye madalyası (1 Ocak gece 23:59'a kadar)",
  "🍋 Hediye jetonlar",
  "⚠️ Uyarı sistemi: 3 uyarı = 1 saat ara",
  "⏸ Uygulamadan kısa süre çıkınca yayın kapanmaz",
  "📢 Güncelleme ekranı ve sürüm numarası",
];
const POWER = { owner: 3, admin: 2, mod: 1 };
const level = (points) => Math.floor(Math.sqrt(Math.max(0, points) / 10)) + 1;
const CHUNK = 1000000, MAX_REEL = 15 * CHUNK, GRACE = 180000, BONUS = 200000, HEDIYE = 20000, MAX_GUEST = 3;
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
async function hash(pass, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, k, 256));
}
const clean = (s, n) => String(s ?? "").trim().slice(0, n);
const today = () => new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
class Fail extends Error {}

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.limits = new Map();
    this.sql = ctx.storage.sql;
    for (const q of [
      "CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,key TEXT UNIQUE,pass TEXT,salt TEXT,avatar TEXT DEFAULT '🍋',bio TEXT DEFAULT '',points INTEGER DEFAULT 10,coins INTEGER DEFAULT 50,day TEXT,disp TEXT DEFAULT '',social TEXT DEFAULT '{}',last_title TEXT,last_time INTEGER,peak INTEGER DEFAULT 0,banned INTEGER DEFAULT 0,created INTEGER)",
      "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER)",
      "CREATE TABLE IF NOT EXISTS badges(uid INTEGER,code TEXT,PRIMARY KEY(uid,code))",
      "CREATE TABLE IF NOT EXISTS follows(a INTEGER,b INTEGER,PRIMARY KEY(a,b))",
      "CREATE TABLE IF NOT EXISTS blocks(a INTEGER,b INTEGER,PRIMARY KEY(a,b))",
      "CREATE TABLE IF NOT EXISTS dms(id INTEGER PRIMARY KEY AUTOINCREMENT,a INTEGER,b INTEGER,text TEXT,time INTEGER,seen INTEGER DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT,a INTEGER,b INTEGER,reason TEXT,time INTEGER)",
      "CREATE TABLE IF NOT EXISTS scores(uid INTEGER,pts INTEGER,time INTEGER)",
      "CREATE INDEX IF NOT EXISTS scores_time ON scores(time)",
      "CREATE TABLE IF NOT EXISTS notifs(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER,sender INTEGER,type TEXT,text TEXT,time INTEGER,seen INTEGER DEFAULT 0)",
      "CREATE TABLE IF NOT EXISTS admins(uid INTEGER PRIMARY KEY)",
      "CREATE TABLE IF NOT EXISTS mods(uid INTEGER PRIMARY KEY)",
      "CREATE TABLE IF NOT EXISTS releases(ver TEXT PRIMARY KEY,time INTEGER)",
      "CREATE TABLE IF NOT EXISTS seenver(uid INTEGER,ver TEXT,PRIMARY KEY(uid,ver))",
      "CREATE TABLE IF NOT EXISTS staff(uid INTEGER PRIMARY KEY,role TEXT)",
      "CREATE TABLE IF NOT EXISTS hidden(rid TEXT PRIMARY KEY,by INTEGER,time INTEGER)",
      "CREATE TABLE IF NOT EXISTS warns(uid INTEGER PRIMARY KEY,n INTEGER,until INTEGER)",
      "CREATE TABLE IF NOT EXISTS welcome(uid INTEGER PRIMARY KEY)",
      "CREATE TABLE IF NOT EXISTS grants(key TEXT PRIMARY KEY)",
      "CREATE TABLE IF NOT EXISTS paused(uid INTEGER PRIMARY KEY,title TEXT,cat TEXT,until INTEGER)",
      "CREATE TABLE IF NOT EXISTS reels(id TEXT PRIMARY KEY,uid INTEGER,text TEXT,type TEXT,size INTEGER,time INTEGER)",
      "CREATE TABLE IF NOT EXISTS chunks(rid TEXT,n INTEGER,data BLOB,PRIMARY KEY(rid,n))",
      "CREATE TABLE IF NOT EXISTS rlikes(rid TEXT,uid INTEGER,PRIMARY KEY(rid,uid))",
      "CREATE TABLE IF NOT EXISTS rcomments(id INTEGER PRIMARY KEY AUTOINCREMENT,rid TEXT,uid INTEGER,text TEXT,time INTEGER)",
    ]) this.sql.exec(q);
    this.sql.exec("INSERT OR IGNORE INTO releases VALUES(?,?)", VERSION, Date.now());
    // eski moderatör listesi yeni rol tablosuna taşınır
    if (this.one("SELECT 1 x FROM mods")) {
      this.sql.exec("INSERT OR IGNORE INTO staff SELECT uid,'mod' FROM mods");
      this.sql.exec("DELETE FROM mods");
      this.sql.exec("INSERT OR IGNORE INTO grants VALUES('#mod')");
    }
    // mevcut herkese bir kereye mahsus ikinci 20.000 limon
    if (!this.one("SELECT 1 x FROM grants WHERE key='#gift2'")) {
      this.sql.exec("UPDATE users SET coins=coins+?", HEDIYE);
      this.sql.exec("INSERT INTO grants VALUES('#gift2')");
    }
  }

  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  one(q, ...a) { return this.all(q, ...a)[0]; }
  limit(key, max, ms) {
    const now = Date.now();
    const list = (this.limits.get(key) || []).filter((t) => now - t < ms);
    if (list.length >= max) throw new Fail("Çok hızlısın, biraz bekle.");
    list.push(now);
    this.limits.set(key, list);
  }

  isAdmin(uid) { return !!this.one("SELECT 1 x FROM admins WHERE uid=?", uid); }
  badge(uid, code) { this.sql.exec("INSERT OR IGNORE INTO badges VALUES(?,?)", uid, code); }
  badges(uid) { return this.all("SELECT code FROM badges WHERE uid=? AND code='oncu'", uid).map((r) => r.code); }
  role(uid) { return this.isAdmin(uid) ? "owner" : this.one("SELECT role FROM staff WHERE uid=?", uid)?.role || ""; }
  power(uid) { return POWER[this.role(uid)] || 0; }
  // yetki kontrolü: en az "min" seviyesi, hedef varsa ondan üstün olmalı
  need(me, min, target) {
    if (this.power(me) < min) throw new Fail("Yetkin yok.");
    if (target !== undefined) {
      this.brief(target) || this.fail("Kullanıcı yok.");
      if (target === me || this.power(me) <= this.power(target)) throw new Fail("Bu kişiye bunu yapamazsın.");
    }
  }
  total() { return this.one("SELECT COUNT(*) n FROM users").n; }
  // Kurucu Üye madalyası: kaçıncı sırada aldığı
  medal(uid) { return this.badges(uid).length ? this.one("SELECT COUNT(*) n FROM badges WHERE code='oncu' AND uid<=?", uid).n : 0; }
  locked(uid) { const w = this.one("SELECT until FROM warns WHERE uid=?", uid); return w && w.until > Date.now() ? w.until : 0; }
  lockText(until) { return `3 uyarı aldın. Siteye ${Math.ceil((until - Date.now()) / 60000)} dakika sonra girebilirsin.`; }
  rank(u) { return this.one("SELECT COUNT(*) n FROM users WHERE banned=0 AND (points>? OR (points=? AND id<?))", u.points, u.points, u.id).n + 1; }
  brief(uid) {
    const u = this.one("SELECT id,name,disp,avatar,points FROM users WHERE id=?", uid);
    if (u) { u.level = level(u.points); u.role = this.role(u.id); delete u.points; }
    return u;
  }
  // Puan ekler; haftalık/günlük/saatlik sıralama için kaydeder
  score(uid, pts) {
    this.sql.exec("UPDATE users SET points=points+? WHERE id=?", pts, uid);
    this.sql.exec("INSERT INTO scores VALUES(?,?,?)", uid, pts, Date.now());
  }
  notify(uid, sender, type, text = "") {
    if (uid === sender || this.blocked(uid, sender)) return;
    this.sql.exec("INSERT INTO notifs(uid,sender,type,text,time) VALUES(?,?,?,?,?)", uid, sender, type, text, Date.now());
    this.sql.exec("DELETE FROM notifs WHERE uid=? AND id NOT IN (SELECT id FROM notifs WHERE uid=? ORDER BY id DESC LIMIT 100)", uid, uid);
    this.send(this.socks((x) => x.uid === uid), { t: "notif", from: this.brief(sender), type });
  }
  profile(uid, viewer) {
    const u = this.one("SELECT id,name,disp,avatar,bio,social,last_title,last_time,peak,points,coins,created,banned FROM users WHERE id=?", uid);
    if (!u) throw new Fail("Kullanıcı yok.");
    const n = (q, ...a) => this.one(q, ...a).n;
    const p = {
      ...u, social: JSON.parse(u.social || "{}"), level: level(u.points), next: 10 * level(u.points) ** 2, prev: 10 * (level(u.points) - 1) ** 2,
      friends: n("SELECT COUNT(*) n FROM follows x JOIN follows y ON x.a=y.b AND x.b=y.a WHERE x.a=?", uid),
      live: !!this.host(uid), rank: this.rank(u), medal: this.medal(uid), role: this.role(uid), admin: this.isAdmin(uid), warns: uid === viewer || this.power(viewer) >= 2 ? this.one("SELECT n FROM warns WHERE uid=?", uid)?.n || 0 : 0,
      followers: n("SELECT COUNT(*) n FROM follows WHERE b=?", uid),
      following: n("SELECT COUNT(*) n FROM follows WHERE a=?", uid),
      isFollowing: !!n("SELECT COUNT(*) n FROM follows WHERE a=? AND b=?", viewer, uid),
      isBlocked: !!n("SELECT COUNT(*) n FROM blocks WHERE a=? AND b=?", viewer, uid),
    };
    if (uid !== viewer) { if (!this.isAdmin(viewer)) delete p.coins; delete p.peak; }
    return p;
  }
  blocked(a, b) { return !!this.one("SELECT 1 x FROM blocks WHERE (a=? AND b=?) OR (a=? AND b=?)", a, b, b, a); }

  // güncellemeden önce (veya en geç 1 saat sonra) kayıt olanlar bir kez görür
  news(uid) {
    if (this.one("SELECT 1 x FROM seenver WHERE uid=? AND ver=?", uid, VERSION)) return null;
    const out = this.one("SELECT time FROM releases WHERE ver=?", VERSION).time;
    return this.one("SELECT created FROM users WHERE id=?", uid).created <= out + 3600e3 ? NEWS : null;
  }

  // Günlük bonus ve 1 Ocak rozeti: her girişte çalışır
  visit(uid) {
    const u = this.one("SELECT day,key FROM users WHERE id=?", uid);
    const notes = [];
    // yönetici: "limon" adlı hesap (bir kere atanır, ad değişse de kalır)
    if (u.key === String(this.env.YONETICI ?? "limon") && !this.one("SELECT 1 x FROM admins")) this.sql.exec("INSERT INTO admins VALUES(?)", uid);
    // herkese bir kereye mahsus 20.000 limon
    if (!this.one("SELECT 1 x FROM welcome WHERE uid=?", uid)) {
      this.sql.exec("INSERT INTO welcome VALUES(?)", uid);
      this.sql.exec("UPDATE users SET coins=coins+? WHERE id=?", HEDIYE, uid);
      notes.push("🎁 Sana 20.000 limon hediye!");
    }
    // moderatör: ".v1qx" (yalnızca bir kere atanır; sonra Owner değiştirebilir)
    if (u.key === String(this.env.MODERATOR ?? ".v1qx") && !this.one("SELECT 1 x FROM grants WHERE key='#mod'")) {
      this.sql.exec("INSERT OR IGNORE INTO staff VALUES(?,'mod')", uid);
      this.sql.exec("INSERT INTO grants VALUES('#mod')");
    }
    // özel hesaplara bir kereye mahsus jeton
    const rich = String(this.env.ZENGIN ?? "limon,.v1qx").split(",").map((x) => x.trim());
    if (rich.includes(u.key) && !this.one("SELECT 1 x FROM grants WHERE key=?", u.key)) {
      this.sql.exec("INSERT INTO grants VALUES(?)", u.key);
      this.sql.exec("UPDATE users SET coins=coins+? WHERE id=?", BONUS, uid);
      notes.push("💰 Hesabına 200.000 limon eklendi!");
    }
    if (u.day !== today()) {
      this.sql.exec("UPDATE users SET day=?, coins=coins+20 WHERE id=?", today(), uid);
      this.score(uid, 5);
      notes.push("Günlük hediye: +5 puan, +20 🍋");
    }
    if (Date.now() <= Date.parse(this.env.ROZET_BITIS) && !this.badges(uid).includes("oncu")) {
      this.badge(uid, "oncu");
      notes.push("🎖 Kurucu Üye madalyasını kazandın!");
    }
    return notes;
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/ws") {
      if (req.headers.get("Upgrade") !== "websocket") return new Response("ws", { status: 426 });
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ cid: rand(8) });
      return new Response(null, { status: 101, webSocket: client });
    }
    try {
      if (url.pathname.startsWith("/api/video/")) return this.video(req, url.pathname.slice(11));
      if (req.method !== "POST") throw new Fail("POST gerekli.");
      if (url.pathname === "/api/reel") return await this.upload(req, url);
      const body = await req.json();
      const ip = req.headers.get("CF-Connecting-IP") || "local";
      const name = clean(body.name, 20);
      const key = name.toLocaleLowerCase("tr");
      const pass = String(body.pass ?? "").slice(0, 100);
      let uid;
      if (url.pathname === "/api/register") {
        if (!/^[\p{L}\p{N}_.]{3,20}$/u.test(name)) throw new Fail("İsim 3-20 karakter olmalı (harf, rakam, _ .).");
        if (pass.length < 6) throw new Fail("Şifre en az 6 karakter olmalı.");
        this.limit("reg" + ip, 5, 3600e3);
        const salt = rand(16);
        const h = await hash(pass, salt);
        if (this.one("SELECT 1 x FROM users WHERE key=?", key)) throw new Fail("Bu isim alınmış.");
        this.sql.exec("INSERT INTO users(name,key,pass,salt,created) VALUES(?,?,?,?,?)", name, key, h, salt, Date.now());
        uid = this.one("SELECT id FROM users WHERE key=?", key).id;
      } else if (url.pathname === "/api/login") {
        this.limit("log" + ip + key, 8, 300e3);
        const u = this.one("SELECT * FROM users WHERE key=?", key);
        if (!u || (await hash(pass, u.salt)) !== u.pass) throw new Fail("İsim veya şifre yanlış.");
        if (u.banned) throw new Fail("Bu hesap engellendi.");
        uid = u.id;
      } else throw new Fail("Bilinmeyen istek.");
      const token = rand(32);
      this.sql.exec("INSERT INTO sessions VALUES(?,?)", token, uid);
      return Response.json({ token });
    } catch (e) {
      if (!(e instanceof Fail)) console.error(e);
      return Response.json({ error: e instanceof Fail ? e.message : "Sunucu hatası." }, { status: 400 });
    }
  }

  // ---------- reels ----------
  async upload(req, url) {
    const s = this.one("SELECT s.uid FROM sessions s JOIN users u ON u.id=s.uid WHERE token=? AND banned=0", req.headers.get("Authorization") || "");
    if (!s) throw new Fail("Önce giriş yap.");
    if (this.locked(s.uid)) throw new Fail(this.lockText(this.locked(s.uid)));
    const type = req.headers.get("Content-Type") || "";
    if (!["video/mp4", "video/quicktime", "video/webm"].includes(type)) throw new Fail("Sadece video yükleyebilirsin.");
    if (Number(req.headers.get("Content-Length")) > MAX_REEL) throw new Fail("Video en fazla 15 MB olabilir.");
    this.limit("up" + s.uid, 3, 600e3);
    const data = new Uint8Array(await req.arrayBuffer());
    if (!data.length || data.length > MAX_REEL) throw new Fail("Video en fazla 15 MB olabilir.");
    if (this.one("SELECT COUNT(*) n FROM reels WHERE uid=?", s.uid).n >= 20) throw new Fail("En fazla 20 video. Eskilerden sil.");
    if (this.one("SELECT COALESCE(SUM(size),0) n FROM reels").n + data.length > 3e9) throw new Fail("Sitede video alanı doldu.");
    const id = rand(12);
    for (let i = 0; i * CHUNK < data.length; i++) this.sql.exec("INSERT INTO chunks VALUES(?,?,?)", id, i, data.slice(i * CHUNK, (i + 1) * CHUNK).buffer);
    this.sql.exec("INSERT INTO reels VALUES(?,?,?,?,?,?)", id, s.uid, clean(url.searchParams.get("text"), 120), type === "video/webm" ? type : "video/mp4", data.length, Date.now());
    return Response.json({ id });
  }
  video(req, id) {
    const r = this.one("SELECT r.type,r.size FROM reels r JOIN users u ON u.id=r.uid WHERE r.id=? AND u.banned=0 AND r.id NOT IN (SELECT rid FROM hidden)", id);
    if (!r) return new Response("Yok", { status: 404 });
    let start = 0, end = r.size - 1, status = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("Range") || "");
    if (m && (m[1] || m[2])) {
      if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); }
      else start = Math.max(0, r.size - Number(m[2]));
      if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + r.size } });
      status = 206;
    }
    const out = new Uint8Array(end - start + 1);
    for (let i = Math.floor(start / CHUNK); i * CHUNK <= end; i++) {
      const part = new Uint8Array(this.one("SELECT data FROM chunks WHERE rid=? AND n=?", id, i).data);
      const from = Math.max(0, start - i * CHUNK);
      out.set(part.subarray(from, Math.min(part.length, end - i * CHUNK + 1)), i * CHUNK + from - start);
    }
    const headers = { "Content-Type": r.type, "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff" };
    if (status === 206) headers["Content-Range"] = `bytes ${start}-${end}/${r.size}`;
    return new Response(out, { status, headers });
  }
  reel(id) {
    const r = this.one("SELECT uid FROM reels WHERE id=? AND id NOT IN (SELECT rid FROM hidden)", String(id));
    if (!r) throw new Fail("Video silinmiş.");
    return r;
  }

  // ---------- yayın arası ----------
  viewers(room) { return this.socks((x) => x.room === room); }
  endRoom(room) {
    this.sql.exec("DELETE FROM paused WHERE uid=?", room);
    const list = this.viewers(room);
    this.send(list, { t: "ended", room });
    for (const v of list) this.set(v, { room: null, guest: null, ok: null, asked: null });
    this.send(this.socks(() => true), { t: "lives" });
  }
  // bağlantı koparsa yayın hemen bitmez, 3 dakika beklenir
  async hold(ws) {
    const a = ws.deserializeAttachment();
    if (!a?.live) return;
    this.set(ws, { live: null });
    this.sql.exec("INSERT OR REPLACE INTO paused VALUES(?,?,?,?)", a.uid, a.live.title, a.live.cat, Date.now() + GRACE);
    this.send(this.viewers(a.uid), { t: "paused", room: a.uid });
    this.send(this.socks(() => true), { t: "lives" });
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + GRACE);
  }
  async alarm() {
    for (const p of this.all("SELECT uid FROM paused WHERE until<=?", Date.now())) this.endRoom(p.uid);
    const next = this.one("SELECT MIN(until) t FROM paused").t;
    if (next) await this.ctx.storage.setAlarm(next);
  }

  // ---------- canlı bağlantılar ----------
  socks(filter) {
    return this.ctx.getWebSockets().filter((ws) => { const a = ws.deserializeAttachment(); return a && a.uid && filter(a); });
  }
  send(list, msg) { const s = JSON.stringify(msg); for (const ws of list) try { ws.send(s); } catch {} }
  host(room) { return this.socks((a) => a.live && a.uid === room)[0]; }
  room(room) { return this.socks((a) => a.room === room || (a.live && a.uid === room)); }
  count(room) { this.send(this.room(room), { t: "viewers", room, n: this.socks((a) => a.room === room).length }); }
  set(ws, patch) { const a = { ...ws.deserializeAttachment(), ...patch }; ws.serializeAttachment(a); return a; }

  unguest(ws) {
    const a = ws.deserializeAttachment();
    if (!a?.guest && !a?.ok) return;
    this.set(ws, { guest: null, ok: null, asked: null });
    if (a.guest) this.send(this.room(a.room), { t: "guestgone", cid: a.cid });
  }
  guests(room) { return this.socks((x) => x.room === room && x.guest); }
  leave(ws) {
    const a = ws.deserializeAttachment();
    if (!a?.room) return;
    this.unguest(ws);
    this.set(ws, { room: null, ok: null, asked: null });
    const h = this.host(a.room);
    if (h) this.send([h], { t: "left", cid: a.cid });
    this.count(a.room);
  }
  stop(ws) {
    const a = ws.deserializeAttachment();
    if (!a?.live) return;
    this.set(ws, { live: null });
    this.endRoom(a.uid);
  }
  async webSocketClose(ws) { this.leave(ws); await this.hold(ws); ws.serializeAttachment(null); try { ws.close(); } catch {} }
  async webSocketError(ws) { await this.webSocketClose(ws); }

  async webSocketMessage(ws, raw) {
    let m;
    try { if (typeof raw !== "string" || raw.length > 60000) return; m = JSON.parse(raw); } catch { return; }
    try {
      const data = this.handle(ws, m);
      if (m.rid) this.send([ws], { t: "r", rid: m.rid, data: data ?? null });
    } catch (e) {
      if (!(e instanceof Fail)) console.error(e);
      this.send([ws], { t: "r", rid: m.rid, error: e instanceof Fail ? e.message : "Sunucu hatası." });
    }
  }

  handle(ws, m) {
    let a = ws.deserializeAttachment() || {};
    if (m.t === "auth") {
      const s = this.one("SELECT s.uid FROM sessions s JOIN users u ON u.id=s.uid WHERE token=? AND banned=0", String(m.token));
      if (!s) throw new Fail("AUTH");
      const until = this.locked(s.uid);
      if (until) return { locked: until };
      this.set(ws, { uid: s.uid });
      const notes = this.visit(s.uid);
      return {
        me: this.profile(s.uid, s.uid), notes, total: this.total(), version: VERSION, news: this.news(s.uid),
        unread: this.one("SELECT COUNT(*) n FROM dms WHERE b=? AND seen=0", s.uid).n,
        alerts: this.one("SELECT COUNT(*) n FROM notifs WHERE uid=? AND seen=0", s.uid).n,
      };
    }
    const me = a.uid;
    if (!me) throw new Fail("AUTH");
    const other = Number(m.uid) || 0;
    if (this.locked(me) && m.t !== "logout") throw new Fail(this.lockText(this.locked(me)));

    switch (m.t) {
      case "ping": return;
      case "seen": this.sql.exec("INSERT OR IGNORE INTO seenver VALUES(?,?)", me, VERSION); return;
      case "lives":
        return this.socks((x) => x.live).filter((s) => !this.blocked(me, s.deserializeAttachment().uid)).map((s) => {
          const x = s.deserializeAttachment();
          return { ...this.brief(x.uid), ...x.live, viewers: this.socks((v) => v.room === x.uid).length,
            followed: !!this.one("SELECT 1 x FROM follows WHERE a=? AND b=?", me, x.uid) };
        }).sort((p, q) => q.viewers - p.viewers);
      case "profile": return this.profile(other || me, me);
      case "edit": {
        let avatar = String(m.avatar ?? "");
        // ya küçük bir JPEG fotoğraf ya da tek bir emoji
        if (!(avatar.length < 30000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(avatar)))
          avatar = [...clean(avatar.startsWith("data:") ? "" : avatar, 8)].slice(0, 4).join("") || "🍋";
        const social = {};
        for (const k of ["instagram", "tiktok", "youtube"]) social[k] = clean(m.social?.[k], 30).replace(/[^\p{L}\p{N}_.\-]/gu, "");
        this.sql.exec("UPDATE users SET disp=?, bio=?, avatar=?, social=? WHERE id=?", clean(m.disp, 24), clean(m.bio, 160), avatar, JSON.stringify(social), me);
        return this.profile(me, me);
      }
      case "search": {
        const q = clean(m.q, 20).toLocaleLowerCase("tr").replace(/[%_]/g, "");
        return this.all("SELECT id,name,avatar FROM users WHERE banned=0 AND key LIKE ? LIMIT 20", q + "%").map((u) => ({ ...u, role: this.role(u.id) }));
      }
      case "top": {
        const day = Date.parse(today() + "T00:00:00+04:00");
        const since = m.period === "hour" ? Date.now() - 3600e3 : m.period === "day" ? day : Date.now() - 7 * 86400e3;
        this.sql.exec("DELETE FROM scores WHERE time<?", Date.now() - 8 * 86400e3);
        const all = this.all("SELECT u.id,u.name,u.disp,u.avatar,SUM(s.pts) points FROM scores s JOIN users u ON u.id=s.uid WHERE s.time>=? AND u.banned=0 GROUP BY u.id ORDER BY points DESC,u.id", since);
        const list = all.slice(0, 50).map((u) => ({ ...u, role: this.role(u.id), live: !!this.host(u.id), viewers: this.socks((v) => v.room === u.id).length }));
        return { list, myRank: all.findIndex((u) => u.id === me) + 1, total: this.one("SELECT COUNT(*) n FROM users").n };
      }
      case "notifs": {
        const list = this.all("SELECT n.type,n.text,n.time,n.seen,u.id,u.name,u.disp,u.avatar FROM notifs n JOIN users u ON u.id=n.sender WHERE n.uid=? ORDER BY n.id DESC LIMIT 60", me);
        this.sql.exec("UPDATE notifs SET seen=1 WHERE uid=?", me);
        return list;
      }
      case "follow": {
        if (other === me) return;
        this.brief(other) || this.fail("Kullanıcı yok.");
        if (m.on) {
          if (!this.one("SELECT 1 x FROM follows WHERE a=? AND b=?", me, other)) {
            this.sql.exec("INSERT INTO follows VALUES(?,?)", me, other);
            this.limit("fol" + me, 30, 600e3);
            this.notify(other, me, "follow");
          }
        }
        else this.sql.exec("DELETE FROM follows WHERE a=? AND b=?", me, other);
        return this.profile(other, me);
      }
      case "block": {
        if (other === me) return;
        if (m.on) {
          this.sql.exec("INSERT OR IGNORE INTO blocks VALUES(?,?)", me, other);
          for (const v of this.socks((x) => x.uid === other && x.room === me)) { this.send([v], { t: "ended", room: me }); this.leave(v); }
        } else this.sql.exec("DELETE FROM blocks WHERE a=? AND b=?", me, other);
        return this.profile(other, me);
      }
      case "report":
        this.limit("rep" + me, 5, 3600e3);
        this.sql.exec("INSERT INTO reports(a,b,reason,time) VALUES(?,?,?,?)", me, other, clean(m.reason, 200), Date.now());
        return;

      // ---------- özel mesaj ----------
      case "inbox":
        return this.all(
          "SELECT u.id,u.name,u.disp,u.avatar,d.text,d.time,(SELECT COUNT(*) FROM dms x WHERE x.a=u.id AND x.b=?1 AND seen=0) unread FROM dms d JOIN users u ON u.id=CASE WHEN d.a=?1 THEN d.b ELSE d.a END WHERE d.id IN (SELECT MAX(id) FROM dms WHERE a=?1 OR b=?1 GROUP BY CASE WHEN a=?1 THEN b ELSE a END) ORDER BY d.id DESC LIMIT 50", me);
      case "history": {
        this.sql.exec("UPDATE dms SET seen=1 WHERE a=? AND b=?", other, me);
        return this.all("SELECT a,text,time FROM dms WHERE (a=? AND b=?) OR (a=? AND b=?) ORDER BY id DESC LIMIT 100", me, other, other, me).reverse();
      }
      case "dm": {
        const text = clean(m.text, 500);
        if (!text || other === me || !this.brief(other)) return;
        if (this.blocked(me, other)) throw new Fail("Bu kişiye mesaj gönderemezsin.");
        this.limit("dm" + me, 10, 10e3);
        this.sql.exec("INSERT INTO dms(a,b,text,time) VALUES(?,?,?,?)", me, other, text, Date.now());
        this.send(this.socks((x) => x.uid === me || x.uid === other), { t: "dm", from: this.brief(me), to: other, text, time: Date.now() });
        return;
      }

      // ---------- yayın ----------
      case "golive": {
        const resume = !!this.one("SELECT 1 x FROM paused WHERE uid=?", me) || this.socks((x) => x.uid === me && x.live).length > 0;
        for (const s of this.socks((x) => x.uid === me && x.live)) if (s !== ws) { this.set(s, { live: null }); try { s.close(); } catch {} }
        this.sql.exec("DELETE FROM paused WHERE uid=?", me);
        this.leave(ws);
        const live = { title: clean(m.title, 60) || "Canlı yayın", cat: clean(m.cat, 20), start: Date.now() };
        this.set(ws, { live });
        const prev = this.one("SELECT last_time FROM users WHERE id=?", me).last_time || 0;
        if (!resume) this.sql.exec("UPDATE users SET last_title=?, last_time=?, peak=0 WHERE id=?", live.title, Date.now(), me);
        // takipçilere bildirim (10 dakikada bir en fazla)
        if (!resume && Date.now() - prev > 600e3) for (const f of this.all("SELECT a FROM follows WHERE b=? LIMIT 500", me)) this.notify(f.a, me, "live", live.title);
        this.send(this.socks(() => true), { t: "lives" });
        // bekleyen izleyicileri yeniden bağla
        for (const v of this.viewers(me)) {
          this.unguest(v); // konuklar yeniden istek gönderir
          const x = v.deserializeAttachment();
          this.send([ws], { t: "join", cid: x.cid, user: this.brief(x.uid) });
          this.send([v], { t: "resumed", room: me });
        }
        this.count(me);
        return { max: Number(this.env.MAX_IZLEYICI) };
      }
      case "stop": return this.stop(ws);
      case "pause": case "unpause":
        if (a.live) this.send(this.viewers(me), { t: m.t === "pause" ? "paused" : "resumed", room: me });
        return;
      case "join": {
        this.leave(ws);
        const h = this.host(other);
        const wait = !h && this.one("SELECT title,cat FROM paused WHERE uid=?", other);
        if (!h && !wait) throw new Fail("Yayın bitmiş.");
        if (this.blocked(me, other)) throw new Fail("Bu yayını izleyemezsin.");
        if (this.socks((x) => x.room === other).length >= Number(this.env.MAX_IZLEYICI)) throw new Fail("Yayın dolu, sonra tekrar dene.");
        a = this.set(ws, { room: other });
        if (wait) return { ...this.brief(other), ...wait, paused: true, followed: true };
        this.send([h, ...this.guests(other)], { t: "join", cid: a.cid, user: this.brief(me) });
        this.count(other);
        this.sql.exec("UPDATE users SET peak=MAX(peak,?) WHERE id=?", this.socks((x) => x.room === other).length, other);
        this.send(this.room(other), { t: "came", user: this.brief(me) });
        return { guests: this.guests(other).map((g) => { const x = g.deserializeAttachment(); return { cid: x.cid, user: this.brief(x.uid) }; }), ...this.brief(other), ...h.deserializeAttachment().live, followed: !!this.one("SELECT 1 x FROM follows WHERE a=? AND b=?", me, other) };
      }
      case "leave": return this.leave(ws);
      case "signal": {
        // yalnızca aynı odadakiler; bir taraf yayıncı ya da konuk olmalı
        const room = a.live ? me : a.room;
        const to = room && this.socks((x) => x.cid === m.to && (x.room === room || (x.live && x.uid === room)) && (m.pub ? a.live || a.guest : x.live || x.guest));
        if (to) this.send(to, { t: "signal", from: a.cid, pub: !!m.pub, host: !!a.live, data: m.data });
        return;
      }
      // ---------- konuk ----------
      case "ask": {
        const h = a.room && this.host(a.room);
        if (!h || a.guest || a.ok) return;
        this.limit("ask" + me, 3, 60e3);
        this.set(ws, { asked: true });
        this.send([h], { t: "ask", cid: a.cid, user: this.brief(me) });
        return;
      }
      case "invite": {
        if (!a.live) return;
        const v = this.socks((x) => x.cid === m.cid && x.room === me && x.asked)[0];
        if (!v) return;
        if (m.ok && this.socks((x) => x.room === me && (x.guest || x.ok)).length >= MAX_GUEST) throw new Fail(`En fazla ${MAX_GUEST} konuk olabilir.`);
        this.set(v, { asked: null, ok: m.ok ? true : null });
        this.send([v], { t: "invited", ok: !!m.ok });
        return;
      }
      case "guestready": {
        const h = a.room && a.ok && this.host(a.room);
        if (!h) return;
        this.set(ws, { ok: null, guest: true });
        this.send(this.room(a.room), { t: "guest", cid: a.cid, user: this.brief(me) });
        return { peers: this.room(a.room).map((s) => s.deserializeAttachment().cid).filter((c) => c !== a.cid) };
      }
      case "unguest": return this.unguest(ws);
      case "kickguest": {
        if (!a.live) return;
        for (const v of this.socks((x) => x.cid === m.cid && x.room === me)) { this.send([v], { t: "kicked" }); this.unguest(v); }
        return;
      }
      case "chat": case "heart": case "gift": {
        const room = a.live ? me : a.room;
        if (!room) return;
        const user = this.brief(me);
        if (m.t === "chat") {
          const text = clean(m.text, 200);
          if (!text) return;
          this.limit("chat" + me, 5, 5e3);
          const re = m.reply ? { name: clean(m.reply.name, 20), text: clean(m.reply.text, 80) } : null;
          this.send(this.room(room), { t: "chat", user, text, reply: re });
          // yalnızca yayındaki kişilere bahsetme/cevap bildirimi
          const names = new Set((text.match(/@[\p{L}\p{N}_.]{3,20}/gu) || []).slice(0, 3).map((x) => x.slice(1).toLocaleLowerCase("tr")));
          if (re) names.add(re.name.toLocaleLowerCase("tr"));
          const here = new Set(this.room(room).map((w) => w.deserializeAttachment().uid));
          for (const k of names) {
            const t = this.one("SELECT id FROM users WHERE key=?", k);
            if (t && here.has(t.id)) this.notify(t.id, me, re && k === re.name.toLocaleLowerCase("tr") ? "reply" : "mention", text);
          }
        } else if (m.t === "heart") {
          this.limit("heart" + me, 5, 3e3);
          if (room !== me) {
            // saatte en fazla 30 puan: puan kasmayı önler
            try { this.limit("hp" + me, 30, 3600e3); this.score(room, 1); } catch {}
          }
          this.send(this.room(room), { t: "heart" });
        } else {
          const g = Object.hasOwn(GIFTS, m.gift) && GIFTS[m.gift];
          if (!g || room === me) return;
          if (this.one("SELECT coins FROM users WHERE id=?", me).coins < g[1]) throw new Fail("Yeterli limonun yok. Yarın yine gel!");
          this.sql.exec("UPDATE users SET coins=coins-? WHERE id=?", g[1], me);
          this.score(room, g[1]);
          this.notify(room, me, "gift", g[0]);
          this.send(this.room(room), { t: "chat", user, text: g[0] + " hediye gönderdi!", gift: g[0] });
          return { coins: this.one("SELECT coins FROM users WHERE id=?", me).coins };
        }
        return;
      }

      // ---------- reels ----------
      case "reels":
        return this.all(
          "SELECT r.id rid,r.text,r.time,u.id,u.name,u.disp,u.avatar,(SELECT COUNT(*) FROM rlikes l WHERE l.rid=r.id) likes,(SELECT COUNT(*) FROM rlikes l WHERE l.rid=r.id AND l.uid=?1) liked,(SELECT COUNT(*) FROM rcomments c WHERE c.rid=r.id) comments FROM reels r JOIN users u ON u.id=r.uid WHERE u.banned=0 AND r.time<?2 AND r.id NOT IN (SELECT rid FROM hidden) AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.a=?1 AND b.b=u.id) OR (b.a=u.id AND b.b=?1)) ORDER BY r.time DESC LIMIT 10",
          me, Number(m.before) || Date.now() + 1).map((r) => ({ ...r, role: this.role(r.id) }));
      case "rlike": {
        const r = this.reel(m.reel);
        if (this.one("SELECT 1 x FROM rlikes WHERE rid=? AND uid=?", m.reel, me)) this.sql.exec("DELETE FROM rlikes WHERE rid=? AND uid=?", m.reel, me);
        else {
          this.limit("rl" + me, 30, 60e3);
          this.sql.exec("INSERT INTO rlikes VALUES(?,?)", String(m.reel), me);
          this.notify(r.uid, me, "rlike");
        }
        return { likes: this.one("SELECT COUNT(*) n FROM rlikes WHERE rid=?", m.reel).n, liked: !!this.one("SELECT 1 x FROM rlikes WHERE rid=? AND uid=?", m.reel, me) };
      }
      case "rcomment": {
        const r = this.reel(m.reel), text = clean(m.text, 200);
        if (!text || this.blocked(me, r.uid)) return;
        this.limit("rc" + me, 5, 20e3);
        this.sql.exec("INSERT INTO rcomments(rid,uid,text,time) VALUES(?,?,?,?)", String(m.reel), me, text, Date.now());
        this.notify(r.uid, me, "rcomment", text);
        return;
      }
      case "rcomments":
        return this.all("SELECT c.id cid,c.text,u.id,u.name,u.disp,u.avatar FROM rcomments c JOIN users u ON u.id=c.uid WHERE c.rid=? AND u.banned=0 ORDER BY c.id DESC LIMIT 60", String(m.reel)).map((c) => ({ ...c, role: this.role(c.id) }));
      case "rdelete": {
        const r = this.reel(m.reel), id = String(m.reel);
        if (r.uid === me) { // kendi videon kalıcı silinir
          for (const q of ["DELETE FROM reels WHERE id=?", "DELETE FROM chunks WHERE rid=?", "DELETE FROM rlikes WHERE rid=?", "DELETE FROM rcomments WHERE rid=?"]) this.sql.exec(q, id);
          return;
        }
        this.need(me, 2, r.uid); // yetkili silerse geri yüklenebilir
        this.sql.exec("INSERT OR IGNORE INTO hidden VALUES(?,?,?)", id, me, Date.now());
        return;
      }
      case "rhidden":
        this.need(me, 2);
        return this.all("SELECT h.rid reel,r.text,u.id,u.name,u.disp,u.avatar FROM hidden h JOIN reels r ON r.id=h.rid JOIN users u ON u.id=r.uid ORDER BY h.time DESC LIMIT 50");
      case "rrestore":
        this.need(me, 2);
        this.sql.exec("DELETE FROM hidden WHERE rid=?", String(m.reel));
        return;
      case "cdel": {
        const c = this.one("SELECT uid FROM rcomments WHERE id=?", Number(m.cid) || 0);
        if (!c) return;
        if (c.uid !== me) this.need(me, 2, c.uid);
        this.sql.exec("DELETE FROM rcomments WHERE id=?", Number(m.cid));
        return;
      }
      case "nick": {
        this.need(me, 2, other);
        this.sql.exec("UPDATE users SET disp=? WHERE id=?", clean(m.name, 24), other);
        return;
      }
      case "closelive": {
        this.need(me, 1, other);
        const hosts = this.socks((x) => x.uid === other && x.live);
        if (!hosts.length && !this.one("SELECT 1 x FROM paused WHERE uid=?", other)) throw new Fail("Şu an yayında değil.");
        this.send(this.socks((x) => x.uid === other), { t: "closed" });
        for (const s of hosts) this.stop(s);
        this.endRoom(other);
        return;
      }
      case "setrole": {
        if (!this.isAdmin(me)) throw new Fail("Yetkin yok.");
        this.need(me, 3, other);
        const role = ["admin", "mod"].includes(m.role) ? m.role : "";
        if (role) this.sql.exec("INSERT OR REPLACE INTO staff VALUES(?,?)", other, role);
        else this.sql.exec("DELETE FROM staff WHERE uid=?", other);
        this.send(this.socks((x) => x.uid === other), { t: "role", role });
        return;
      }

      // ---------- yönetici ----------
      case "warn": {
        this.need(me, 2, other);
        if (this.locked(other)) throw new Fail("Zaten 1 saatlik cezada.");
        const n = (this.one("SELECT n FROM warns WHERE uid=?", other)?.n || 0) + 1;
        const until = n >= 3 ? Date.now() + 3600e3 : 0;
        this.sql.exec("INSERT OR REPLACE INTO warns VALUES(?,?,?)", other, until ? 0 : n, until);
        this.sql.exec("INSERT INTO notifs(uid,sender,type,text,time) VALUES(?,?,?,?,?)", other, me, "warn", `${n}/3`, Date.now());
        const socks = this.socks((x) => x.uid === other);
        if (until) {
          this.send(socks, { t: "locked", until });
          for (const s of socks) { this.leave(s); this.stop(s); }
          this.endRoom(other);
        } else this.send(socks, { t: "warned", n });
        return { n, until };
      }
      case "reports":
        this.need(me, 1);
        return this.all("SELECT r.reason,r.time,u.id,u.name,u.avatar FROM reports r JOIN users u ON u.id=r.b ORDER BY r.id DESC LIMIT 50");
      case "ban": {
        if (!this.isAdmin(me) || other === me) return;
        this.sql.exec("UPDATE users SET banned=? WHERE id=?", m.on ? 1 : 0, other);
        if (m.on) {
          this.sql.exec("DELETE FROM sessions WHERE uid=?", other);
          for (const s of this.socks((x) => x.uid === other)) { this.leave(s); this.stop(s); s.serializeAttachment(null); try { s.close(); } catch {} }
          this.endRoom(other);
        }
        return this.profile(other, me);
      }
      case "give": {
        if (!this.isAdmin(me)) throw new Fail("Yetkin yok.");
        const amount = Math.trunc(Number(m.amount));
        if (!amount || Math.abs(amount) > 1e9) throw new Fail("Geçerli bir miktar yaz.");
        this.brief(other) || this.fail("Kullanıcı yok.");
        this.sql.exec("UPDATE users SET coins=MAX(0,coins+?) WHERE id=?", amount, other);
        if (amount > 0) this.notify(other, me, "coins", amount + " 🍋");
        const coins = this.one("SELECT coins FROM users WHERE id=?", other).coins;
        this.send(this.socks((x) => x.uid === other), { t: "coins", coins });
        return { coins };
      }
      case "rename": {
        if (!this.isAdmin(me)) throw new Fail("Yetkin yok.");
        const name = clean(m.name, 20), key = name.toLocaleLowerCase("tr");
        if (!/^[\p{L}\p{N}_.]{3,20}$/u.test(name)) throw new Fail("İsim 3-20 karakter olmalı (harf, rakam, _ .).");
        if (this.one("SELECT 1 x FROM users WHERE key=? AND id<>?", key, other)) throw new Fail("Bu isim alınmış.");
        this.brief(other) || this.fail("Kullanıcı yok.");
        this.sql.exec("UPDATE users SET name=?, key=?, disp='' WHERE id=?", name, key, other);
        return this.profile(other, me);
      }
      case "logout": this.sql.exec("DELETE FROM sessions WHERE token=?", String(m.token)); return;
    }
  }
  fail(msg) { throw new Fail(msg); }
}
