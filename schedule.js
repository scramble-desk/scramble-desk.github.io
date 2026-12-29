// The schedule page: loads the public schedule and groups from the WCA website and keeps them on the phone.
// It must never read or ask for passcodes, because this page has network access.
import { PLAN, loadPlan, readWcif } from "./wcif.js";
import { lacksOf } from "./layout.js";
import { isOver, loadHave, loadProgress, pace } from "./progress.js";
import { iconOf } from "./icons.js";
import { button, esc, groupPage, lackText, paceView, setTheme, showPicked, themeView, updatedAt } from "./views.js";

const API = "https://www.worldcubeassociation.org/api/v0/competitions";
const AGAIN = 60000; // coming back to the page loads again after this time

const app = document.getElementById("app");
let plan = loadPlan(localStorage);
let ui = { screen: plan ? "day" : "pick", date: "", typed: "", results: null, note: "", menu: false };
let loading = ""; // the ID of the competition that is on its way
let asked = 0;

const days = () => [...new Set(plan.acts.map((a) => a.date))];

// today is the first day that is not over, or the first day of a competition in the past.
function today() {
  const now = Date.now();
  return plan.acts.find((a) => a.to > now)?.date || days()[0];
}

function go(screen, more = {}) {
  ui = { ...ui, screen, note: "", menu: false, ...more };
  draw(true);
}

// ---- Loading ----

async function ask(path) {
  // no-cache: always ask whether there is something newer. The WCA website itself may be some minutes behind.
  const response = await fetch(API + path, { cache: "no-cache", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(90000) });
  if (response.status === 404) throw new Error("This competition was not found on the WCA website.");
  if (!response.ok) throw new Error("The WCA website did not answer. Try again in a minute.");
  return response.json();
}

const reason = (e) => (["TypeError", "TimeoutError", "AbortError", "SyntaxError"].includes(e.name) ? "Could not reach the WCA website." : e.message);

// load replaces the stored schedule only once the new one is complete.
async function load(id) {
  if (loading === id) return;
  loading = id;
  asked = Date.now();
  ui.note = "";
  draw();
  let note = "";
  try {
    const wcif = await ask(`/${encodeURIComponent(id)}/wcif/version/2`);
    if (loading !== id) return; // another competition was picked meanwhile
    const isNew = plan?.id !== wcif.id;
    plan = readWcif(wcif, Date.now());
    if (isNew) Object.assign(ui, { screen: "day", date: today() });
    try {
      localStorage.setItem(PLAN, JSON.stringify(plan));
    } catch {
      note = "This phone could not save the schedule, so the passcode page cannot show it.";
    }
  } catch (e) {
    if (loading !== id) return;
    note = reason(e);
  }
  loading = "";
  ui.note = note;
  draw();
}

const update = () => { if (plan && ui.screen !== "pick" && Date.now() - asked > AGAIN) load(plan.id); };

async function search() {
  const typed = ui.typed.trim();
  if (!typed) return;
  const link = typed.match(/\/competitions\/(\w+)/);
  if (link) return load(link[1]);
  Object.assign(ui, { searching: true, results: null, note: "" });
  draw();
  try {
    const found = await ask(`?${new URLSearchParams({ q: typed, sort: "-start_date", per_page: 20 })}`);
    ui.results = found.map((c) => ({ id: String(c.id), name: String(c.name), date: String(c.start_date) }));
  } catch (e) {
    ui.note = reason(e);
  }
  ui.searching = false;
  if (ui.screen === "pick") draw();
}

// ---- Views ----

const note = () => (ui.note ? `<p class="error" role="alert">${esc(ui.note)}</p>` : "");

function pickView() {
  const results = ui.results && (ui.results.length
    ? `<div class="results">${ui.results.map((c, i) => button("choose", `<b>${esc(c.name)}</b><small>${esc(c.date)}</small>`, "second", `data-n="${i}" ${loading ? "disabled" : ""}`)).join("")}</div>`
    : '<p role="status">No competition with this name.</p>');
  return `<div class="page"><h1>Schedule and groups</h1><p>They come from the WCA website and stay on this phone, to read without internet. Passcodes are not on this page.</p>
    <form id="search"><label>Competition name, ID or link<input type="text" id="typed" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
      <button class="main" ${ui.searching || loading ? "disabled" : ""}>${loading ? "Loading…" : ui.searching ? "Searching…" : "Search"}</button></form>
    ${note()}${results || ""}${plan ? button("back", "Cancel", "second") : button("passcodes", "Go to passcodes", "second")}</div>`;
}

function dayView() {
  const acts = plan.acts.filter((a) => a.date === ui.date);
  const rooms = new Set(plan.acts.map((a) => `${a.venue} · ${a.room}`));
  const now = Date.now();
  const progress = loadProgress(localStorage, plan); // which sets were opened on this phone, without passcodes
  const have = loadHave(localStorage, plan); // the names of the sets with a passcode
  const rows = acts.map((a) => {
    const place = rooms.size > 1 ? `<small>${esc(a.room)}</small>` : "";
    const over = isOver(plan, progress, a);
    if (!a.event) return `<div class="pause ${over ? "over" : ""}"><span>${esc(a.start)}</span>${iconOf(a.code)}<div>${esc(a.title)}${place}</div></div>`;
    const count = a.groups.filter((g) => g.n).length;
    const lacks = have && !over ? lacksOf(a, have) : [];
    const isNow = a.from <= now && now < a.to;
    return button("act", `<span class="time">${esc(a.start)}</span>${iconOf(a.code)}<span class="what"><b>${esc(a.title).replace(/Round (?=\d)/, "Round&nbsp;")}</b>${over ? "" : `<small>${esc(a.rules.join(" · "))}</small>${place}${lacks.length ? `<small class="lack">${esc(lackText(lacks))}</small>` : ""}`}</span><span class="count">${over ? "✓ All opened" : count ? `${count} ${count === 1 ? "group" : "groups"}` : "No groups"} ›</span>`,
      `act ${isNow ? "now" : ""} ${over ? "over" : ""}`, `data-n="${plan.acts.indexOf(a)}" ${isNow ? 'aria-current="time"' : ""}`);
  }).join("");
  const date = new Date(`${ui.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const status = loading ? "Updating…" : `${ui.note ? `${ui.note} Showing the schedule from` : "Updated"} ${updatedAt(plan.at)}`;

  return `<header class="head">
      <div class="title"><div><h1>${esc(plan.name)}</h1><span>${esc(date)}${rooms.size === 1 ? ` · ${esc(plan.acts[0].room)}` : ""}</span></div>${button("passcodes", "Passcodes", "pill")}${button("menu", "⋯", "more", 'aria-label="More actions"')}</div>
      ${days().length > 1 ? `<div class="days">${days().map((d, i) => button("day", `Day ${i + 1}`, "", `data-n="${i}" aria-pressed="${d === ui.date}"`)).join("")}</div>` : ""}
      <div class="update ${ui.note && !loading ? "bad" : ""}"><span role="status">${esc(status)}</span>${button("update", "Update", "link", loading ? "disabled" : "")}</div>
    </header>
    <div id="pace"></div><div class="rounds">${rows}</div>${ui.menu ? menuView() : ""}`;
}

const menuView = () => `<div class="shade"><div class="sheet" role="dialog" aria-label="More actions"><h2>More</h2>
      ${button("change", "Change competition", "second")}${themeView()}${button("closeMenu", "Close")}</div></div>`;

// pickedAct finds the round again after an update. One round may be in the schedule twice, before and after lunch.
function pickedAct() {
  const same = plan.acts.filter((a) => a.code === ui.code && a.venue === ui.venue && a.room === ui.room);
  return same.find((a) => a.from === ui.from) || same.find((a) => a.groups.some((g) => g.n === ui.n)) || same[0];
}

function groupView() {
  const act = pickedAct();
  if (!act) { ui.screen = "day"; return dayView(); } // no longer in the schedule after an update
  return groupPage(plan, act, Math.max(0, act.groups.findIndex((g) => g.n === ui.n)));
}

// showPace is not in dayView, so that it can change each minute without drawing the page again.
function showPace() {
  const place = document.getElementById("pace");
  if (place) place.innerHTML = paceView(pace(plan, loadProgress(localStorage, plan), Date.now()));
}

let drawn = "";
let dayTop = 0;

function draw(fromTop = false) {
  if (plan && !days().includes(ui.date)) ui.date = today();
  const focus = document.activeElement;
  const [key, isTyping] = [focus?.dataset, focus?.id === "typed"];
  const top = app.querySelector(".rounds")?.scrollTop || 0;
  if (drawn === "day") dayTop = top;
  app.innerHTML = { pick: pickView, day: dayView, group: groupView }[ui.screen]();
  showPace();
  const rounds = app.querySelector(".rounds");
  if (rounds) rounds.scrollTop = ui.screen === "day" ? dayTop : fromTop ? 0 : top;
  showPicked(app);
  drawn = ui.screen;
  const input = document.getElementById("typed");
  if (input) input.value = ui.typed;
  if (input && isTyping) input.focus({ preventScroll: true });
  else if (key?.a) app.querySelector(`[data-a="${key.a}"]${key.n ? `[data-n="${key.n}"]` : ""}`)?.focus({ preventScroll: true });
}

// ---- Actions ----

const actions = {
  passcodes() { location.href = "./"; },
  update() { load(plan.id); },
  menu() { ui.menu = true; draw(); },
  closeMenu() { ui.menu = false; draw(); },
  change() { go("pick", { typed: "", results: null }); },
  choose(n) { load(ui.results[n].id); },
  back() { go("day"); },
  day(n) { ui.date = days()[n]; draw(); app.querySelector(".rounds").scrollTop = 0; },
  act(n) {
    const { code, venue, room, from, groups } = plan.acts[n];
    const now = Date.now();
    go("group", { code, venue, room, from, n: (groups.find((g) => g.n && g.from <= now && now < g.to) || groups[0])?.n });
  },
  group(i) { ui.n = pickedAct().groups[i].n; draw(true); },
  theme(n) { setTheme(n); draw(); },
};

app.addEventListener("click", (e) => {
  const target = e.target.closest("button[data-a]");
  if (target) actions[target.dataset.a](Number(target.dataset.n));
});
app.addEventListener("input", (e) => { if (e.target.id === "typed") ui.typed = e.target.value; });
app.addEventListener("submit", (e) => { e.preventDefault(); search(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
window.addEventListener("online", update);

if (window.top !== window.self) {
  app.textContent = "Open this page by itself, not inside another page.";
} else {
  navigator.serviceWorker?.register("sw.js").catch(() => {});
  draw();
  setInterval(showPace, 30000);
  update(); // every opening and every refresh asks for the newest groups
}
