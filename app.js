"use strict";
/* The Shelf — Direction D build. Icons: Hugeicons only. */
const $app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function icon(name, size = 22) {
  const nodes = (window.HUGEICONS || {})[name] || [];
  const inner = nodes.map(([tag, attrs]) => {
    const a = Object.entries(attrs).filter(([k]) => k !== "key")
      .map(([k, v]) => ` ${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}="${v}"`).join("");
    return `<${tag}${a}/>`;
  }).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
const PALETTE = ["#c8553d", "#d9a441", "#2e5e4e", "#7fb3b0", "#3d405b", "#e07a5f", "#81b29a", "#5e548e", "#9f86c0", "#bc6c25", "#606c38", "#457b9d", "#90a955", "#e63946", "#a3b18a", "#9d4edd"];
function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function spine(title, scale = 1) {
  const h = hash(title || "x");
  const height = Math.round((104 + (h % 28)) * scale);
  const width = Math.round((20 + (h % 11)) * (scale === 1 ? 1 : 0.78));
  const color = PALETTE[h % PALETTE.length];
  const light = ["#7fb3b0", "#81b29a", "#a3b18a", "#90a955", "#d9a441"].includes(color);
  const label = title && width >= 18 ? `<i style="color:${light ? "#22392e" : "rgba(255,255,255,.94)"}">${esc(title.slice(0, 18))}</i>` : "";
  return `<span class="spine" style="background:${color};height:${height}px;width:${width}px" title="${esc(title)}">${label}</span>`;
}
const shelfHTML = (label, titles, tag, max = 9) => `
  <div class="shelf-block">
    <div class="shelf-label"><span>${esc(label)}</span>${tag ? `<b>${esc(tag)}</b>` : ""}</div>
    <div class="spines">${titles.slice(0, max).map((t) => spine(t)).join("")}${Array.from({length: Math.max(0, max - titles.length)}, (_, i) => spine("", 1)).join("")}</div>
    <div class="plank"></div>
  </div>`;

const PLATFORMS = [
  { id: "letterboxd", name: "Letterboxd", sub: "Films", badge: "Username or full export", kind: "userfile", sample: ["Past Lives", "Dune", "Spirited Away", "Amélie", "Oldboy", "Parasite", "Whiplash", "Portrait"] },
  { id: "goodreads", name: "Goodreads", sub: "Books", badge: "Upload export", kind: "file", sample: ["Left Hand of Darkness", "Poems", "Dune", "Sula", "Beloved", "Piranesi", "Exhalation"] },
  { id: "anilist", name: "AniList", sub: "Anime + manga", badge: "Username", kind: "user", sample: ["Frieren", "Vinland Saga", "Cowboy Bebop", "Pluto", "Mob Psycho", "Ping Pong", "Monster"] },
  { id: "lastfm", name: "Last.fm", sub: "Music", badge: "Username or export", kind: "userfile", sample: ["Bon Iver", "Frank Ocean", "SZA"] },
  { id: "chess", name: "Chess.com", sub: "Games", badge: "Username", kind: "user", sample: ["Rapid", "Blitz", "Bullet"] },
  { id: "storygraph", name: "StoryGraph", sub: "Books", badge: "Upload export", kind: "file", sample: ["Piranesi", "Beloved", "Exhalation", "Sula"] },
  { id: "listenbrainz", name: "ListenBrainz", sub: "Music, no key needed", badge: "Username", kind: "user", sample: ["Bon Iver", "Radiohead", "SZA"] },
  { id: "lichess", name: "Lichess", sub: "Chess games", badge: "Username", kind: "user", sample: ["Blitz", "Rapid", "Classical"] },
  { id: "github", name: "GitHub", sub: "Code", badge: "Username", kind: "user", sample: ["JavaScript", "TypeScript", "Python"] },
  { id: "spotify", name: "Spotify", sub: "Music history", badge: "Upload export", kind: "file", sample: ["Bon Iver", "Frank Ocean", "SZA"] },
];
const state = {
  screen: "home",
  selected: new Set(["letterboxd", "goodreads", "anilist", "lastfm"]),
  inputs: {}, files: {}, year: new Date().getFullYear(),
  results: {}, errors: [], slide: 0, building: [],
};

/* Native Android bridge (window.AndroidHTTP / AndroidShare) when running as the app. */
const _httpPending = {};
const STATIC_HOST = /github\.io$/.test(location.hostname);
let _httpSeq = 0;
window.__httpDone = (id, ok, status, body) => {
  const p = _httpPending[id]; if (!p) return; delete _httpPending[id];
  p({ ok, status, text: body, json: () => { try { return JSON.parse(body); } catch { return {}; } } });
};
function nativeFetch(url, options = {}) {
  if (!window.AndroidHTTP) return fetch(url, options).then(async (r) => {
    const text = await r.text();
    return { ok: r.ok, status: r.status, text, json: () => { try { return JSON.parse(text); } catch { return {}; } } };
  });
  return new Promise((resolve) => {
    const id = "h" + (++_httpSeq);
    _httpPending[id] = resolve;
    if ((options.method || "GET") === "POST") window.AndroidHTTP.post(url, options.body || "", id);
    else window.AndroidHTTP.get(url, id);
  });
}
window.__androidBack = () => {
  if (state.screen === "player" && state.slide > 0) { state.slide--; render(); return true; }
  if (state.screen === "player") { state.screen = "pick"; render(); return true; }
  if (state.screen === "card") { state.screen = "pick"; render(); return true; }
  if (state.screen === "pick") { state.screen = "home"; render(); return true; }
  return false;
};

const fmt = (n) => Math.round(n).toLocaleString("en-US");


/* ---------- in-app update banner ---------- */
const APP_VERSION = "1.3.0";
const UPDATE_MANIFEST_URL = "https://selahzain.github.io/the-shelf-updates/version.json";
const updateState = { info: null, phase: "idle", progress: 0, error: "" };
function cmpVersion(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i]||0) !== (pb[i]||0)) return (pa[i]||0) - (pb[i]||0); }
  return 0;
}
function updateBannerHTML() {
  const u = updateState.info;
  if (!u || localStorage.getItem("shelfUpdateDismissed") === u.version) return "";
  let body = "";
  if (updateState.phase === "downloading") body = `<p class="upd-note">Downloading… ${Math.round(updateState.progress)}%</p><div class="upd-bar"><i style="width:${updateState.progress}%"></i></div>`;
  else if (updateState.phase === "ready") body = `<p class="upd-note">Downloaded. Tap Install and confirm — your shelf stays.</p><div class="upd-btns"><button class="upd-main" id="upd-install">Install</button><button class="upd-later" id="upd-later">Later</button></div>`;
  else if (updateState.phase === "needs-permission") body = `<p class="upd-note">Android needs permission to install updates from The Shelf. Tap Allow, turn on "Allow from this source", come back and tap again.</p><div class="upd-btns"><button class="upd-main" id="upd-allow">Allow installs</button><button class="upd-later" id="upd-later">Later</button></div>`;
  else body = `${updateState.error ? `<p class="upd-note err">${esc(updateState.error)}</p>` : ""}<div class="upd-btns"><button class="upd-main" id="upd-now">${updateState.phase === "error" ? "Retry download" : "Download & install"}</button><button class="upd-later" id="upd-later">Later</button></div>`;
  return `<div class="updatebar" role="status"><div class="upd-head">${icon("Download01Icon", 22)}<div><b>Update ${esc(u.version)} available</b><span>${esc(u.whatsNew || "Tap to update inside the app. Nothing to reinstall.")}</span></div></div>${body}</div>`;
}
function bindUpdateBanner() {
  const later = document.getElementById("upd-later");
  if (later) later.onclick = () => { localStorage.setItem("shelfUpdateDismissed", updateState.info.version); render(); };
  const now = document.getElementById("upd-now");
  if (now) now.onclick = () => {
    if (!window.AndroidUpdate) { updateState.error = "Updates install inside the Android app."; updateState.phase = "error"; render(); return; }
    if (!window.AndroidUpdate.canInstallPackages()) { updateState.phase = "needs-permission"; render(); return; }
    updateState.phase = "downloading"; updateState.progress = 0; updateState.error = ""; render();
    window.AndroidUpdate.downloadUpdate(updateState.info.apkUrl);
  };
  const allow = document.getElementById("upd-allow");
  if (allow) allow.onclick = () => window.AndroidUpdate && window.AndroidUpdate.openInstallSettings();
  const install = document.getElementById("upd-install");
  if (install) install.onclick = () => window.AndroidUpdate && window.AndroidUpdate.installUpdate();
}
function checkForUpdate(manual) {
  nativeFetch(UPDATE_MANIFEST_URL).then((r) => {
    const m = r.json();
    if (r.ok && m.version && m.apkUrl && cmpVersion(m.version, APP_VERSION) > 0) {
      updateState.info = { version: String(m.version), apkUrl: String(m.apkUrl), whatsNew: String(m.whatsNew || "") };
      if (manual) localStorage.removeItem("shelfUpdateDismissed");
      if (state.screen === "home") render();
      if (manual) alert("Update " + m.version + " is ready above");
    } else if (manual) alert("You are on the latest version (" + APP_VERSION + ")");
  }).catch(() => { if (manual) alert("Could not check for updates — connection?"); });
}
window.__updateProgress = (pct) => { updateState.progress = pct; if (state.screen === "home") render(); };
window.__updateDownloaded = () => { updateState.phase = "ready"; if (state.screen === "home") render(); };
window.__updateError = (msg) => { updateState.phase = "error"; updateState.error = msg || "Download failed — check your connection and retry."; if (state.screen === "home") render(); };

/* ---------- screens ---------- */
function render(keepScroll) {
  const _y = window.scrollY;
  ({ home: renderHome, pick: renderPick, card: renderCard, building: renderBuilding, player: renderPlayer })[state.screen]();
  window.scrollTo(0, keepScroll ? _y : 0);
}
function renderHome() {
  $app.innerHTML = `<section class="screen">
    <header class="brand"><span class="logo">${icon("Book02Icon", 19)}</span>The Shelf<span class="year">${state.year}</span></header>
    <h1>Your year,<br>on a shelf.</h1>
    <p class="lede">Every film, book, episode and song you loved — lined up where you can see it.</p>
    ${updateBannerHTML()}
    <div class="unit">
      ${shelfHTML("FILMS · LETTERBOXD", PLATFORMS[0].sample, "143 FILMS")}
      ${shelfHTML("BOOKS · GOODREADS", PLATFORMS[1].sample, "18 BOOKS")}
      ${shelfHTML("ANIME · ANILIST", PLATFORMS[2].sample, "412 EPISODES")}
    </div>
    <button class="cta" id="start">Build my shelf ${icon("ArrowRight02Icon", 20)}</button>
    <button class="ghost" id="demo" style="margin-top:12px">See a sample shelf first</button>
    <p class="fine">No account needed · Public usernames and exports only · Sample shelf above</p>
    <button class="text-link" id="upd-check">Check for updates · v${APP_VERSION}</button>
  </section>`;
  document.getElementById("start").onclick = () => { state.screen = "pick"; render(); };
  bindUpdateBanner();
  document.getElementById("upd-check").onclick = () => checkForUpdate(true);
  document.getElementById("demo").onclick = () => { loadDemo(); state.screen = "player"; state.slide = 0; render(); };
}
function renderPick() {
  $app.innerHTML = `<section class="screen">
    <header class="topbar"><button class="icon-btn" id="back" aria-label="Back">${icon("ArrowLeft01Icon", 20)}</button><span class="step">Step 1 of 2</span><span class="spacer"></span></header>
    <h2>Pick your<br>shelves</h2>
    <p class="sub">Each app becomes one shelf in your year.</p>
    <div class="grid">
      ${PLATFORMS.map((p) => `
        <button class="compartment ${state.selected.has(p.id) ? "selected" : ""}" data-id="${p.id}" aria-pressed="${state.selected.has(p.id)}">
          <span class="comp-check">${state.selected.has(p.id) ? icon("CheckmarkCircle02Icon", 24) : icon("PlusSignIcon", 19)}</span>
          <span class="mini-spines">${p.sample.map((t) => spine(t, 0.55)).join("")}</span>
          <span class="mini-plank"></span>
          <strong>${p.name}</strong><small>${p.sub}</small><span class="badge">${p.badge}</span>
        </button>`).join("")}
      <div class="compartment empty"><span class="plus">${icon("PlusSignIcon", 26)}</span><strong>No limits</strong><small>Every shelf counts</small></div>
    </div>
    <div class="sticky-bar"><button class="cta" id="next" ${state.selected.size ? "" : "disabled"}>Continue · ${state.selected.size} ${state.selected.size === 1 ? "shelf" : "shelves"} ${icon("ArrowRight02Icon", 20)}</button></div>
  </section>`;
  document.getElementById("back").onclick = () => { state.screen = "home"; render(); };
  $app.querySelectorAll(".compartment[data-id]").forEach((el) => el.onclick = () => {
    const id = el.dataset.id;
    state.selected.has(id) ? state.selected.delete(id) : state.selected.add(id);
    render(true);
  });
  document.getElementById("next").onclick = () => { state.screen = "card"; render(); };
}
function fieldHTML(p) {
  const val = esc(state.inputs[p.id] || "");
  if (p.kind === "file") return `<div class="field"><label>${p.name} export (CSV)</label>
    <label class="file-line">${icon("Upload01Icon", 18)}<span>${state.files[p.id] ? esc(state.files[p.id].name) : "Choose your export file"}</span>
    <input type="file" accept=".csv,text/csv" data-file="${p.id}"></label></div>`;
  if (p.kind === "userfile") return `<div class="field"><label>${p.name} username</label>
    <div class="line"><input type="text" data-input="${p.id}" value="${val}" placeholder="username" autocomplete="off"></div>
    <label class="file-line" style="border-bottom:0;padding-bottom:2px">${icon("Upload01Icon", 16)}<span>${state.files[p.id] ? esc(state.files[p.id].name) : "…or upload the full export CSV"}</span>
    <input type="file" accept=".csv,text/csv" data-file="${p.id}"></label></div>`;
  return `<div class="field"><label>${p.name} username</label>
    <div class="line"><input type="text" data-input="${p.id}" value="${val}" placeholder="username" autocomplete="off"></div></div>`;
}
function renderCard() {
  const years = [0, 1, 2].map((d) => new Date().getFullYear() - d);
  $app.innerHTML = `<section class="screen">
    <header class="topbar"><button class="icon-btn" id="back" aria-label="Back">${icon("ArrowLeft01Icon", 20)}</button><span class="step">Step 2 of 2</span><span class="spacer"></span></header>
    <h2>Your library<br>card</h2>
    <p class="sub">Public usernames only. Never your password.</p>
    ${state.errors.length ? `<div class="error">${state.errors.map(esc).join("<br>")}</div>` : ""}
    <div class="card">
      <div class="card-head"><span>THE SHELF</span><span>MEMBER CARD</span></div>
      ${PLATFORMS.filter((p) => state.selected.has(p.id)).map(fieldHTML).join("")}
    </div>
    <div class="year-row"><span>${icon("Calendar03Icon", 20)} Shelf year</span>
      <select id="year">${years.map((y) => `<option ${y === state.year ? "selected" : ""}>${y}</option>`).join("")}</select></div>
    <div class="sticky-bar"><button class="cta" id="build">${icon("SparklesIcon", 20)} Build my shelf</button></div>
    <p class="fine">Exports are read in your browser and never uploaded.<br>Username is instant. Upload the full export for your complete history, any year.</p>
  </section>`;
  document.getElementById("back").onclick = () => { state.screen = "pick"; render(); };
  $app.querySelectorAll("[data-input]").forEach((el) => el.oninput = () => state.inputs[el.dataset.input] = el.value.trim());
  $app.querySelectorAll("[data-file]").forEach((el) => el.onchange = () => { state.files[el.dataset.file] = el.files[0]; render(); });
  document.getElementById("year").onchange = (e) => state.year = Number(e.target.value);
  document.getElementById("build").onclick = build;
}
function renderBuilding() {
  $app.innerHTML = `<section class="screen">
    <h2>Building your<br>shelf…</h2>
    <p class="sub">Pulling your year from each app.</p>
    <div class="building">
      ${state.building.map((b) => `<div class="build-row">
        ${b.status === "run" ? `<span class="spin">${icon("RefreshIcon", 21)}</span>` : b.status === "ok" ? `<span class="ok">${icon("CheckmarkCircle02Icon", 22)}</span>` : `<span style="color:#c8553d;display:grid;place-items:center;transform:rotate(45deg)">${icon("PlusSignIcon", 20)}</span>`}
        ${esc(b.name)}<small>${esc(b.note || "")}</small></div>`).join("")}
    </div>
  </section>`;
}

/* ---------- data ---------- */
function parseCSV(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (quoted) {
      if (c === '"' && n === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && n === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()])));
}
async function fetchJSON(url) {
  const r = await fetch(url);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || ("Request failed (" + r.status + ")"));
  return data;
}
const inYear = (date, year) => date && String(date).startsWith(String(year));

async function getLetterboxd() {
  if (state.files.letterboxd) {
    const rows = parseCSV(await state.files.letterboxd.text());
    const items = rows.map((r) => ({
      title: r.name || r.title, date: r["watched date"] || r.date,
      rating: Number(r.rating) || null, rewatch: (r.rewatch || "").toLowerCase() === "yes",
      like: false,
    })).filter((i) => i.title && inYear(i.date, state.year));
    if (!items.length) throw new Error(`Letterboxd export: no ${state.year} diary entries. Upload diary.csv from your Letterboxd data export.`);
    return { titles: items.map((i) => i.title), count: items.length, unit: "films",
      hours: items.length * 2, hoursNote: "estimated at 2h a film",
      ratings: items.map((i) => i.rating).filter(Boolean), dates: items.map((i) => i.date),
      top: [...items].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 3).map((i) => ({ name: i.title, detail: i.rating ? i.rating + " stars" : "" })),
      extra: `full diary · ${items.filter((i) => i.rewatch).length} rewatches` };
  }
  const user = state.inputs.letterboxd;
  if (!user) throw new Error("Letterboxd: add your username.");
  let all;
  if (window.AndroidHTTP || STATIC_HOST) {
    let r;
    try { r = await nativeFetch("https://letterboxd.com/" + encodeURIComponent(user) + "/rss/"); }
    catch { throw new Error("Letterboxd: could not reach Letterboxd from here — upload your diary.csv export for the full shelf."); }
    if (!r.ok) throw new Error("Letterboxd: could not load that username (" + r.status + ").");
    const doc = new DOMParser().parseFromString(r.text, "text/xml");
    const gt = (el, name) => { const n = el.getElementsByTagName(name)[0]; return n ? n.textContent.trim() : ""; };
    all = [...doc.getElementsByTagName("item")].map((el) => ({
      title: gt(el, "letterboxd:filmTitle"), date: gt(el, "letterboxd:watchedDate"),
      rating: Number(gt(el, "letterboxd:memberRating")) || null,
      rewatch: gt(el, "letterboxd:rewatch") === "Yes", like: gt(el, "letterboxd:memberLike") === "Yes",
    })).filter((i) => i.title);
  } else {
    all = (await fetchJSON("/api/letterboxd?u=" + encodeURIComponent(user))).items;
  }
  const items = all.filter((i) => inYear(i.date, state.year));
  if (!items.length) throw new Error(`Letterboxd: no ${state.year} diary entries in your recent RSS (it only shows the latest entries). Try the current year.`);
  return { titles: items.map((i) => i.title), count: items.length, unit: "films",
    hours: items.length * 2, hoursNote: "estimated at 2h a film",
    ratings: items.map((i) => i.rating).filter(Boolean),
    dates: items.map((i) => i.date),
    top: [...items].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 3).map((i) => ({ name: i.title, detail: i.rating ? i.rating + " stars" : "" })),
    extra: `${items.filter((i) => i.like).length} liked · ${items.filter((i) => i.rewatch).length} rewatches` };
}
async function getGoodreads() {
  const file = state.files.goodreads;
  if (!file) throw new Error("Goodreads: choose your export CSV (Goodreads → My Books → Import and export).");
  const rows = parseCSV(await file.text());
  const items = rows.filter((r) => inYear(r["date read"], state.year) || (r["exclusive shelf"] === "read" && inYear(r["date read"], state.year)));
  if (!items.length) throw new Error(`Goodreads: no books with a ${state.year} read date in that export.`);
  const pages = items.reduce((s, r) => s + (Number(r["number of pages"]) || 0), 0);
  return { titles: items.map((r) => r.title), count: items.length, unit: "books",
    hours: pages / 35, hoursNote: fmt(pages) + " pages",
    ratings: items.map((r) => Number(r["my rating"])).filter(Boolean),
    dates: items.map((r) => r["date read"]),
    top: [...items].sort((a, b) => (Number(b["my rating"]) || 0) - (Number(a["my rating"]) || 0)).slice(0, 3)
      .map((r) => ({ name: r.title, detail: r.author || "" })),
    extra: fmt(pages) + " pages read" };
}
async function getAniList() {
  const user = state.inputs.anilist;
  if (!user) throw new Error("AniList: add your username.");
  const query = `query($n:String){User(name:$n){name statistics{anime{count episodesWatched minutesWatched meanScore genres{genre count}}}}
    MediaListCollection(userName:$n,type:ANIME){lists{entries{status score completedAt{year month day} media{title{romaji english} genres episodes duration}}}}}`;
  let r;
  try {
    r = await nativeFetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: { n: user } }) });
  } catch { throw new Error("AniList: could not reach AniList."); }
  const d = r.json();
  if (!r.ok || d.errors) throw new Error("AniList: " + ((d.errors && d.errors[0].message) || ("request blocked (" + r.status + ")")));
  const entries = (d.data.MediaListCollection.lists || []).flatMap((l) => l.entries || [])
    .filter((e) => e.completedAt && e.completedAt.year === state.year);
  const stats = d.data.User.statistics.anime;
  const episodes = entries.reduce((s, e) => s + (e.media.episodes || 0), 0);
  const minutes = entries.reduce((s, e) => s + (e.media.episodes || 0) * (e.media.duration || 24), 0);
  const genres = {};
  entries.forEach((e) => (e.media.genres || []).forEach((g) => genres[g] = (genres[g] || 0) + 1));
  return { titles: entries.map((e) => e.media.title.english || e.media.title.romaji),
    count: entries.length, unit: "anime finished", episodes,
    hours: minutes / 60, hoursNote: fmt(episodes) + " episodes",
    ratings: entries.map((e) => e.score).filter(Boolean).map((s) => s / 2),
    dates: entries.map((e) => `${e.completedAt.year}-${String(e.completedAt.month || 1).padStart(2, "0")}-${String(e.completedAt.day || 1).padStart(2, "0")}`),
    genres,
    top: [...entries].sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 3)
      .map((e) => ({ name: e.media.title.english || e.media.title.romaji, detail: e.score ? e.score + "/10" : "" })),
    extra: `mean score ${stats.meanScore ? (stats.meanScore / 10).toFixed(1) : "—"}/10 all-time` };
}
async function getLastfm() {
  if (state.files.lastfm) {
    const rows = parseCSV(await state.files.lastfm.text());
    const items = rows.filter((r) => {
      const d = r.date || r.timestamp || r["date/time"] || "";
      return d.includes(String(state.year)) || inYear(d, state.year);
    });
    if (!items.length) throw new Error(`Last.fm export: no ${state.year} plays found.`);
    const artists = {};
    items.forEach((r) => { const a = r.artist || r["artist name"] || "Unknown"; artists[a] = (artists[a] || 0) + 1; });
    const top = Object.entries(artists).sort((a, b) => b[1] - a[1]);
    return { titles: top.map(([a]) => a), count: items.length, unit: "songs",
      hours: items.length * 3.5 / 60, hoursNote: "estimated from plays", ratings: [], dates: [],
      top: top.slice(0, 3).map(([a, n]) => ({ name: a, detail: fmt(n) + " plays" })),
      extra: "top artist " + (top[0] ? top[0][0] : "—") };
  }
  const user = state.inputs.lastfm;
  if (!user) throw new Error("Last.fm: add your username or upload an export.");
  if (window.AndroidHTTP) throw new Error("Last.fm: username lookup needs an API key — upload a Last.fm CSV export instead for now.");
  const d = await fetchJSON("/api/lastfm?u=" + encodeURIComponent(user));
  const plays = d.topTracks.reduce((s, t) => s + t.plays, 0);
  return { titles: d.topArtists.map((a) => a.name), count: plays, unit: "top-track plays (12 mo)",
    hours: plays * 3.5 / 60, hoursNote: "from your top tracks", ratings: [], dates: [],
    top: d.topArtists.slice(0, 3).map((a) => ({ name: a.name, detail: fmt(a.plays) + " plays" })),
    extra: d.totalPlays ? fmt(d.totalPlays) + " plays all-time" : "" };
}
async function getChess() {
  const user = state.inputs.chess;
  if (!user) throw new Error("Chess.com: add your username.");
  let d;
  if (window.AndroidHTTP || STATIC_HOST) {
    const arch = (await nativeFetch("https://api.chess.com/pub/player/" + encodeURIComponent(user) + "/games/archives")).json();
    const months = (arch.archives || []).filter((a) => a.includes("/" + state.year + "/"));
    d = { games: 0, wins: 0, draws: 0, losses: 0, byMonth: {}, bestRating: null };
    for (const url of months) {
      const data = (await nativeFetch(url)).json();
      for (const g of data.games || []) {
        d.games++;
        const me = g.white.username.toLowerCase() === user.toLowerCase() ? g.white : g.black;
        const dt = new Date(g.end_time * 1000);
        const key = dt.getUTCFullYear() + "-" + String(dt.getUTCMonth() + 1).padStart(2, "0");
        d.byMonth[key] = (d.byMonth[key] || 0) + 1;
        if (me.result === "win") d.wins++;
        else if (["draw","stalemate","repetition","insufficient","50move","timevsinsufficient"].includes(me.result)) d.draws++;
        else d.losses++;
      }
    }
    const stats = (await nativeFetch("https://api.chess.com/pub/player/" + encodeURIComponent(user) + "/stats")).json();
    const ratings = ["chess_rapid","chess_blitz","chess_bullet"].map((k) => stats[k] && stats[k].last && stats[k].last.rating).filter(Boolean);
    d.bestRating = ratings.length ? Math.max(...ratings) : null;
  } else {
    d = await fetchJSON(`/api/chess?u=${encodeURIComponent(user)}&year=${state.year}`);
  }
  if (!d.games) throw new Error(`Chess.com: no ${state.year} games found for that username.`);
  return { titles: ["Rapid", "Blitz", "Bullet", "Wins " + d.wins, "Draws " + d.draws],
    count: d.games, unit: "games", hours: d.games * 10 / 60, hoursNote: "estimated at 10 min a game",
    ratings: [], dates: Object.entries(d.byMonth).flatMap(([m, n]) => Array(n).fill(m + "-15")),
    top: [{ name: d.wins + " wins", detail: Math.round(d.wins / d.games * 100) + "% win rate" },
          { name: d.draws + " draws", detail: d.losses + " losses" },
          ...(d.bestRating ? [{ name: "Best rating " + d.bestRating, detail: "current" }] : [])],
    extra: `${d.wins}W · ${d.draws}D · ${d.losses}L` };
}

async function getStoryGraph() {
  const file = state.files.storygraph;
  if (!file) throw new Error("StoryGraph: choose your export CSV (Settings → Import/Export).");
  const rows = parseCSV(await file.text());
  const pick = (r, keys) => { for (const k of keys) if (r[k]) return r[k]; return ""; };
  const items = rows.map((r) => ({
    title: pick(r, ["title", "book title"]),
    author: pick(r, ["authors", "author"]),
    date: pick(r, ["last date read", "date read", "dates read"]),
    rating: Number(pick(r, ["star rating", "rating"])) || null,
    pages: Number(pick(r, ["pages", "number of pages", "page count"])) || 0,
  })).filter((i) => i.title && String(i.date).includes(String(state.year)));
  if (!items.length) throw new Error(`StoryGraph: no books read in ${state.year} in that export.`);
  const pages = items.reduce((s, i) => s + i.pages, 0);
  return { titles: items.map((i) => i.title), count: items.length, unit: "books",
    hours: pages ? pages / 35 : items.length * 6, hoursNote: pages ? fmt(pages) + " pages" : "estimated",
    ratings: items.map((i) => i.rating).filter(Boolean), dates: [],
    top: [...items].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 3).map((i) => ({ name: i.title, detail: i.author })),
    extra: pages ? fmt(pages) + " pages read" : "" };
}
async function getListenBrainz() {
  const user = state.inputs.listenbrainz;
  if (!user) throw new Error("ListenBrainz: add your username.");
  const now = new Date().getFullYear();
  const range = state.year === now ? "this_year" : state.year === now - 1 ? "last_year" : "all_time";
  const r = await nativeFetch(`https://api.listenbrainz.org/1/stats/user/${encodeURIComponent(user)}/artists?range=${range}&count=1000`);
  const d = r.json();
  if (!r.ok || !d.payload) throw new Error("ListenBrainz: no stats for that username yet.");
  const artists = d.payload.artists || [];
  if (!artists.length) throw new Error("ListenBrainz: no listens in that period.");
  const plays = artists.reduce((s, a) => s + (a.listen_count || 0), 0);
  return { titles: artists.map((a) => a.artist_name), count: plays, unit: "listens",
    hours: plays * 3.5 / 60, hoursNote: "from top artists", ratings: [], dates: [],
    top: artists.slice(0, 3).map((a) => ({ name: a.artist_name, detail: fmt(a.listen_count) + " listens" })),
    extra: fmt(d.payload.total_artist_count || artists.length) + " artists" };
}
async function getLichess() {
  const user = state.inputs.lichess;
  if (!user) throw new Error("Lichess: add your username.");
  const since = Date.UTC(state.year, 0, 1), until = Date.UTC(state.year + 1, 0, 1);
  const r = await nativeFetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?since=${since}&until=${until}`);
  if (!r.ok) throw new Error("Lichess: could not load that username (" + r.status + ").");
  const games = r.text.trim().split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  if (!games.length) throw new Error(`Lichess: no ${state.year} games found.`);
  let wins = 0, draws = 0, losses = 0; const byMonth = {};
  for (const g of games) {
    const mine = g.players.white.user && g.players.white.user.name.toLowerCase() === user.toLowerCase() ? "white" : "black";
    if (!g.winner) draws++; else if (g.winner === mine) wins++; else losses++;
    const dt = new Date(g.createdAt);
    const key = dt.getUTCFullYear() + "-" + String(dt.getUTCMonth() + 1).padStart(2, "0");
    byMonth[key] = (byMonth[key] || 0) + 1;
  }
  return { titles: ["Blitz", "Rapid", "Classical", "Wins " + wins], count: games.length, unit: "games",
    hours: games.length * 10 / 60, hoursNote: "estimated at 10 min a game", ratings: [],
    dates: Object.entries(byMonth).flatMap(([m, n]) => Array(n).fill(m + "-15")),
    top: [{ name: wins + " wins", detail: Math.round(wins / games.length * 100) + "% win rate" }, { name: draws + " draws", detail: losses + " losses" }],
    extra: `${wins}W · ${draws}D · ${losses}L` };
}
async function getGitHub() {
  const user = state.inputs.github;
  if (!user) throw new Error("GitHub: add your username.");
  const repos = [];
  for (let page = 1; page <= 20; page++) {
    const r = await nativeFetch(`https://api.github.com/users/${encodeURIComponent(user)}/repos?per_page=100&sort=updated&page=${page}`);
    const batch = r.json();
    if (!r.ok || !Array.isArray(batch)) throw new Error("GitHub: " + (batch.message || "could not load that username."));
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const active = repos.filter((x) => inYear(x.pushed_at, state.year));
  const langs = {};
  repos.forEach((x) => { if (x.language) langs[x.language] = (langs[x.language] || 0) + 1; });
  const topLangs = Object.entries(langs).sort((a, b) => b[1] - a[1]);
  const stars = repos.reduce((s, x) => s + (x.stargazers_count || 0), 0);
  return { titles: (active.length ? active : repos).map((x) => x.name), count: active.length, unit: "repos active",
    hours: 0, hoursNote: "", ratings: [], dates: active.map((x) => x.pushed_at.slice(0, 10)),
    top: topLangs.slice(0, 3).map(([l, n]) => ({ name: l, detail: n + (n === 1 ? " repo" : " repos") })),
    extra: repos.length + " public repos · " + stars + " stars" };
}


async function getSpotify() {
  const file = state.files.spotify;
  if (!file) throw new Error("Spotify: choose your streaming history export (JSON or CSV from Spotify privacy download).");
  const text = await file.text();
  let plays = [];
  try {
    const data = JSON.parse(text);
    const rows = Array.isArray(data) ? data : [];
    plays = rows.map((r) => ({
      artist: r.master_metadata_album_artist_name || r.artistName || r.artist || "",
      track: r.master_metadata_track_name || r.trackName || r.track || "",
      date: r.ts || r.endTime || r.date || "",
      ms: r.ms_played || r.msPlayed || 0,
    }));
  } catch {
    plays = parseCSV(text).map((r) => ({ artist: r.artist || r["artist name"] || "", track: r.track || r["track name"] || "", date: r.date || r.timestamp || "", ms: 0 }));
  }
  plays = plays.filter((x) => x.artist && String(x.date).includes(String(state.year)));
  if (!plays.length) throw new Error(`Spotify export: no ${state.year} plays found.`);
  const artists = {};
  plays.forEach((x) => artists[x.artist] = (artists[x.artist] || 0) + 1);
  const top = Object.entries(artists).sort((a, b) => b[1] - a[1]);
  const ms = plays.reduce((sum, x) => sum + (x.ms || 0), 0);
  return { titles: top.map(([a]) => a), count: plays.length, unit: "songs",
    hours: ms ? ms / 3600000 : plays.length * 3.5 / 60, hoursNote: ms ? "real listening time" : "estimated from plays",
    ratings: [], dates: plays.map((x) => String(x.date).slice(0, 10)).filter((d) => d.length === 10),
    top: top.slice(0, 3).map(([a, n]) => ({ name: a, detail: fmt(n) + " plays" })),
    extra: fmt(top.length) + " artists" };
}

const FETCHERS = { letterboxd: getLetterboxd, goodreads: getGoodreads, anilist: getAniList, lastfm: getLastfm, chess: getChess, storygraph: getStoryGraph, listenbrainz: getListenBrainz, lichess: getLichess, github: getGitHub, spotify: getSpotify };

async function build() {
  state.errors = []; state.results = {};
  const chosen = PLATFORMS.filter((p) => state.selected.has(p.id));
  state.building = chosen.map((p) => ({ id: p.id, name: p.name, status: "run", note: "" }));
  state.screen = "building"; render();
  for (const p of chosen) {
    const row = state.building.find((b) => b.id === p.id);
    try {
      state.results[p.id] = await FETCHERS[p.id]();
      row.status = "ok"; row.note = fmt(state.results[p.id].count) + " " + state.results[p.id].unit;
    } catch (e) {
      row.status = "fail"; row.note = "skipped — see first card";
      state.errors.push(e.message);
    }
    renderBuilding();
  }
  if (!Object.keys(state.results).length) { state.screen = "card"; render(); return; }
  state.slide = 0; state.screen = "player"; render();
}

/* ---------- stats + personality ---------- */
function summarize() {
  const shelves = PLATFORMS.filter((p) => state.results[p.id]).map((p) => ({ ...p, ...state.results[p.id] }));
  const hours = shelves.reduce((s, x) => s + (x.hours || 0), 0);
  const ratings = shelves.flatMap((x) => x.ratings || []);
  const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
  const months = Array(12).fill(0);
  shelves.flatMap((x) => x.dates || []).forEach((d) => {
    const m = Number(String(d).slice(5, 7));
    if (m >= 1 && m <= 12) months[m - 1]++;
  });
  const peak = months.indexOf(Math.max(...months));
  const genres = {};
  shelves.forEach((x) => Object.entries(x.genres || {}).forEach(([g, n]) => genres[g] = (genres[g] || 0) + n));
  const topGenres = Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g);
  const biggest = [...shelves].sort((a, b) => (b.hours || 0) - (a.hours || 0))[0];
  const name = state.inputs.letterboxd || state.inputs.anilist || state.inputs.lastfm || state.inputs.chess || "You";
  let personality = "The Midnight Story Collector";
  if (biggest && biggest.id === "chess") personality = "The Quiet Grandmaster";
  else if (biggest && biggest.id === "lastfm") personality = "The Repeat Listener";
  else if (biggest && biggest.id === "goodreads") personality = "The Margin Note Keeper";
  else if (biggest && biggest.id === "anilist") personality = "The Season Finisher";
  else if (avg && avg >= 4.2) personality = "The Generous Romantic";
  else if (avg && avg <= 3.2) personality = "The Hard-to-Please Critic";
  return { shelves, hours, avg, months, peak, topGenres, personality, name };
}
function loadDemo() {
  state.results = {
    letterboxd: { titles: ["Past Lives", "Dune: Part Two", "Spirited Away", "Amélie", "Oldboy", "Parasite", "Whiplash"], count: 143, unit: "films", hours: 286, ratings: [4.5, 4, 5, 4], dates: ["2026-11-04", "2026-11-12", "2026-03-02"], top: [{ name: "Past Lives", detail: "5 stars" }, { name: "Whiplash", detail: "4.5 stars" }], extra: "38 liked · 12 rewatches" },
    goodreads: { titles: ["Left Hand of Darkness", "Poems", "Dune", "Sula", "The Making of Prince of Persia"], count: 18, unit: "books", hours: 155, ratings: [5, 4, 4], dates: ["2026-11-20", "2026-06-11"], top: [{ name: "Left Hand of Darkness", detail: "Ursula K. Le Guin" }], extra: "5,412 pages read" },
    anilist: { titles: ["Frieren", "Vinland Saga", "Cowboy Bebop", "Pluto", "Mob Psycho 100"], count: 24, unit: "anime finished", episodes: 412, hours: 165, ratings: [4.5, 4.5], dates: ["2026-11-28", "2026-08-15"], genres: { Drama: 14, "Sci-Fi": 9, Action: 7 }, top: [{ name: "Frieren", detail: "9/10" }], extra: "mean score 8.1/10 all-time" },
    lastfm: { titles: ["Bon Iver", "Frank Ocean", "SZA", "Radiohead"], count: 9204, unit: "songs", hours: 537, ratings: [], dates: [], top: [{ name: "Bon Iver", detail: "1,204 plays" }], extra: "top artist Bon Iver" },
  };
  state.errors = ["Sample shelf — these numbers are made up. Build yours with real usernames."];
}

/* ---------- player ---------- */
function slides() {
  const s = summarize();
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const list = [];
  list.push(`<div class="slide dark" data-slide>
    <div class="segments">${""}</div>
    <header class="poster-head"><span>THE SHELF</span><span>${state.year}</span></header>
    <h2 class="poster-title">${esc(s.name)}, look<br>at your year.</h2>
    <div class="unit dark-unit">
      ${s.shelves.map((x) => shelfHTML(x.name.toUpperCase(), x.titles, fmt(x.count) + " " + x.unit.toUpperCase(), 8)).join("")}
    </div>
    <p class="poster-foot">${fmt(s.hours)} hours of stories, all in a row.</p>
    ${state.errors.length ? `<div class="notice dark-notice">${state.errors.map(esc).join("<br>")}</div>` : ""}
  </div>`);
  list.push(`<div class="slide paper" data-slide>
    <div class="segments"></div>
    <header class="poster-head"><span>THE SHELF</span><span>${state.year}</span></header>
    <p class="kicker" style="color:#c8553d">TIME IN STORIES</p>
    <div class="big-stat">${fmt(s.hours)}h</div>
    <p class="big-label">That is about ${Math.max(1, Math.round(s.hours / 24))} full days inside other worlds${s.avg ? `, rated <b>${s.avg.toFixed(1)} / 5</b> on average` : ""}.</p>
    <div class="top-list">
      ${s.shelves.map((x) => `<div><span>${esc(x.name)}</span><small>${fmt(x.count)} ${esc(x.unit)} · ${esc(x.extra || "")}</small></div>`).join("")}
    </div>
    <p class="poster-foot" style="color:var(--muted)">Hours are honest estimates where apps do not report them.</p>
  </div>`);
  list.push(`<div class="slide paper" data-slide>
    <div class="segments"></div>
    <header class="poster-head"><span>THE SHELF</span><span>${state.year}</span></header>
    <p class="kicker" style="color:#c8553d">TOP OF THE SHELF</p>
    <h2 class="poster-title">The ones<br>you kept.</h2>
    <div class="top-list">
      ${s.shelves.flatMap((x) => (x.top || []).slice(0, 2).map((t) => `<div><span>${esc(t.name)}</span><small>${esc(x.name)}${t.detail ? " · " + esc(t.detail) : ""}</small></div>`)).join("")}
    </div>
    ${s.topGenres.length ? `<p class="big-label" style="margin-top:26px">Your shelves lean <b>${s.topGenres.map(esc).join(", ")}</b>.</p>` : ""}
  </div>`);
  if (s.months.some((n) => n > 0)) {
    const max = Math.max(...s.months);
    list.push(`<div class="slide paper" data-slide>
      <div class="segments"></div>
      <header class="poster-head"><span>THE SHELF</span><span>${state.year}</span></header>
      <p class="kicker" style="color:#c8553d">YOUR RHYTHM</p>
      <h2 class="poster-title">${monthNames[s.peak]} was<br>your month.</h2>
      <div class="months">${s.months.map((n, i) => `<div class="${i === s.peak ? "peak" : ""}" style="height:${Math.max(4, n / max * 100)}%" title="${monthNames[i]}: ${n}"><span>${n || ""}</span></div>`).join("")}</div>
      <div class="month-labels">${monthNames.map((m) => `<span>${m[0]}</span>`).join("")}</div>
      <p class="big-label" style="margin-top:24px">Dated entries across your shelves, month by month.</p>
    </div>`);
  }
  const sideA = (s.shelves[0] ? s.shelves[0].titles : []).slice(0, 3);
  const sideB = (s.shelves[1] ? s.shelves[1].titles : s.shelves[0] ? s.shelves[0].titles.slice(3, 6) : []).slice(0, 3);
  const statCells = s.shelves.slice(0, 3).map((x) => `<div><strong>${fmt(x.count)}</strong><small>${esc(x.unit)}</small></div>`).join("")
    + `<div><strong>${fmt(s.hours)}h</strong><small>in stories</small></div>`;
  list.push(`<div class="slide paper" data-slide>
    <div class="segments"></div>
    <header class="poster-head"><span>THE SHELF</span><span>${state.year}</span></header>
    <div class="cover-row">
      <div class="side-spines">${sideA.map((t) => spine(t, 1.15)).join("")}</div>
      <div class="cover"><small>TASTE PERSONALITY</small><strong>${esc(s.personality)}</strong>
      <span>${s.topGenres.length ? s.topGenres.map(esc).join(" · ") : s.shelves.map((x) => x.sub.split(",")[0]).join(" · ")}<br>${esc(s.name)} · ${state.year}</span></div>
      <div class="side-spines">${sideB.map((t) => spine(t, 1.15)).join("")}</div>
    </div>
    <div class="cover-plank"></div>
    <div class="final-stats">${statCells}</div>
    <p class="tops">${s.shelves.map((x) => x.top && x.top[0] ? esc(x.top[0].name) : "").filter(Boolean).join(" · ")}</p>
  </div>`);
  return list;
}
function renderPlayer() {
  const list = slides();
  state.slide = Math.min(state.slide, list.length - 1);
  const last = state.slide === list.length - 1;
  $app.innerHTML = `<section class="player">
    ${list[state.slide]}
    <div class="player-nav">
      <button class="icon-btn" id="nav-prev" aria-label="Previous card">${icon("ArrowLeft01Icon", 20)}</button>
      <span>${state.slide + 1} of ${list.length}${last ? " · That is your shelf" : ""}</span>
      <button class="icon-btn" id="nav-next" aria-label="Next card">${icon("ArrowRight02Icon", 20)}</button>
    </div>
    ${last ? `<div class="player-actions">
      <button class="cta" id="share">${icon("Share08Icon", 20)} Share</button>
      <button class="ghost" id="download">${icon("Download01Icon", 20)} Download</button>
      <button class="ghost" id="again" style="grid-column:1/-1">${icon("RefreshIcon", 19)} Build another shelf</button>
    </div>` : ""}
  </section>`;
  $app.querySelectorAll(".segments").forEach((seg) => {
    seg.innerHTML = list.map((_, i) => `<i class="${i <= state.slide ? "on" : ""}"></i>`).join("");
  });
  document.getElementById("nav-prev").onclick = () => { if (state.slide > 0) state.slide--; else state.screen = "pick"; render(); };
  document.getElementById("nav-next").onclick = () => { if (state.slide < list.length - 1) state.slide++; render(); };
  const slideEl = $app.querySelector("[data-slide]");
  slideEl.onclick = (e) => {
    const x = e.clientX / window.innerWidth;
    if (x < 0.3 && state.slide > 0) state.slide--;
    else if (x < 0.3 && state.slide === 0) { state.screen = "pick"; }
    else if (state.slide < list.length - 1) state.slide++;
    render();
  };
  if (last) {
    document.getElementById("download").onclick = () => downloadCard();
    document.getElementById("share").onclick = () => shareCard();
    document.getElementById("again").onclick = () => { state.screen = "pick"; state.errors = []; render(); };
  }
}

/* ---------- share card PNG ---------- */
function drawCard() {
  const s = summarize();
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 1350;
  const x = c.getContext("2d");
  x.fillStyle = "#fbfaf4"; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = "#8a7f63"; x.font = "900 30px Arial"; x.fillText("THE SHELF", 70, 90);
  x.textAlign = "right"; x.fillText(String(state.year), 1010, 90); x.textAlign = "left";
  // side spines
  const drawSpines = (titles, startX) => {
    let px = startX;
    titles.slice(0, 3).forEach((t) => {
      const h = hash(t);
      x.fillStyle = PALETTE[h % PALETTE.length];
      x.fillRect(px, 300, 52, 560);
      x.save(); x.translate(px + 34, 830); x.rotate(-Math.PI / 2);
      x.fillStyle = "rgba(255,255,255,.94)"; x.font = "800 26px Arial";
      x.fillText(t.slice(0, 24), 0, 0); x.restore();
      px += 62;
    });
  };
  drawSpines(s.shelves[0] ? s.shelves[0].titles : [], 70);
  drawSpines(s.shelves[1] ? s.shelves[1].titles : [], 824);
  // cover
  x.fillStyle = "#2e5e4e"; x.beginPath(); x.roundRect(280, 190, 520, 670, 26); x.fill();
  x.fillStyle = "rgba(0,0,0,.22)"; x.fillRect(280, 190, 26, 670);
  x.fillStyle = "#d9a441"; x.font = "900 27px Arial"; x.fillText("TASTE PERSONALITY", 345, 280);
  x.fillStyle = "#f2f0e4"; x.font = "700 76px Georgia";
  const words = s.personality.split(" ");
  let line = "", ly = 390;
  words.forEach((w) => {
    if ((line + " " + w).trim().length > 13) { x.fillText(line.trim(), 345, ly); ly += 92; line = w; }
    else line += " " + w;
  });
  x.fillText(line.trim(), 345, ly);
  x.fillStyle = "#cfdcc8"; x.font = "700 32px Arial";
  x.fillText((s.topGenres.join(" · ") || s.shelves.map((sh) => sh.sub.split(",")[0]).join(" · ")), 345, 770);
  x.fillText(s.name + " · " + state.year, 345, 820);
  // plank
  x.fillStyle = "#8a5a3b"; x.fillRect(60, 866, 960, 26);
  // stats
  const cells = s.shelves.slice(0, 3).map((sh) => [fmt(sh.count), sh.unit]);
  cells.push([fmt(s.hours) + "h", "in stories"]);
  cells.forEach(([v, label], i) => {
    const cx = 70 + i * 245;
    x.fillStyle = "#eef1e8"; x.beginPath(); x.roundRect(cx, 950, 225, 150, 24); x.fill();
    x.fillStyle = "#1f2a22"; x.font = "900 54px Arial"; x.textAlign = "center";
    x.fillText(v, cx + 112, 1025);
    x.fillStyle = "#8a968c"; x.font = "700 26px Arial";
    x.fillText(label.slice(0, 18), cx + 112, 1070);
    x.textAlign = "left";
  });
  x.fillStyle = "#5a6a5e"; x.font = "800 30px Arial"; x.textAlign = "center";
  x.fillText(s.shelves.map((sh) => sh.top && sh.top[0] ? sh.top[0].name : "").filter(Boolean).join("  ·  ").slice(0, 64), 540, 1190);
  x.fillStyle = "#8a968c"; x.font = "700 26px Arial";
  x.fillText("Your year, on a shelf.", 540, 1260);
  return c;
}
function downloadCard() {
  if (window.AndroidShare) { window.AndroidShare.saveImage(drawCard().toDataURL("image/png").split(",")[1]); return; }
  drawCard().toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "the-shelf-" + state.year + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, "image/png");
}
async function shareCard() {
  if (window.AndroidShare) { window.AndroidShare.shareImage(drawCard().toDataURL("image/png").split(",")[1]); return; }
  const blob = await new Promise((r) => drawCard().toBlob(r, "image/png"));
  const file = new File([blob], "the-shelf-" + state.year + ".png", { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: "My year on The Shelf" }).catch(() => {});
  } else downloadCard();
}
const _q = new URLSearchParams(location.search);
if (_q.has("demo")) { loadDemo(); state.screen = "player"; state.slide = Math.min(Number(_q.get("slide")) || 0, 9); }
else if (["pick", "card"].includes(_q.get("screen"))) state.screen = _q.get("screen");
render();
checkForUpdate(false);


