import { WrongSecretError, cleanWords, listBackups, listSets, newLock, parsePasscodes, randomWords, seal, unseal, useBackup, usedBackups } from "./core.js";
import { addBackup, allCodes, arrange, isTnoodle, oddCodes, readTnoodle, summary } from "./tnoodle.js";
import { apply, compare, compareBackup, fromList, fromTnoodle, kindOf } from "./add.js";
import { labelOf, layout, openLacks } from "./layout.js";
import { PLAN, isFor, loadPlan, numberOf, shortNames, staffOf } from "./wcif.js";
import { PROGRESS, duration, pace, progressOf, saveProgress, tooEarly } from "./progress.js";
import { eventIcon, lineIcon } from "./icons.js";
import { button, esc, groupPage, lackText, paceView, setTheme, showPicked, themeView, updatedAt } from "./views.js";
import { versionLine } from "./version.js";

const BOX = "scramble-checklist.box"; // the encrypted list
const FAILS = "scramble-checklist.fails"; // wrong PINs in a row: { count, until }
const PIN_LENGTH = 6;
const MAX_FILE = 1000000; // bytes. A passcode file is far smaller, and reading a video would freeze the phone

const app = document.getElementById("app");
const picker = document.getElementById("file"); // outside app, so that it stays when the page is drawn again

// Secrets live in data, lock and sets only while the checklist is unlocked.
let data = null; // { competition, rounds, done, words, backup, used, last, times }. last is the set opened last: { id }, or { id, r, n } for a backup set. times: { id of a set: when it was opened }
let lock = null; // the key made from the PIN
let sets = [];
let plan = null; // the schedule that schedule.html stored, if there is one. This page only reads it, or deletes it
let groups = []; // for each set its { act, group } in plan, or null when that is not certain
let sections = []; // the rounds with their sets, in the order of plan: see layout.js
let have = new Set(); // the names of the sets with a passcode
let short = String; // shortens a name from plan
let fileText = ""; // a file waiting for its words, or for what is in it
let pickedFor = ""; // what the file picker was opened for: see readList
let waiting = null; // a file that was chosen while the page locked itself: { name, adding, text }. It is opened after the PIN
let isUnlocked = false; // the passcodes come from a file that is not locked, so the user has to delete it
let ui = {};

const box = () => localStorage.getItem(BOX);

// go shows another screen and forgets the state of the one before.
function go(screen, more = {}) {
  ui = { screen, day: ui.day || 0, pin: "", firstPin: "", error: "", typed: "", sheet: "", ...more };
  draw();
}

function open(newData, newKey) {
  data = newData;
  lock = newKey;
  plan = loadPlan(localStorage);
  short = plan ? shortNames(plan) : String;
  putInOrder();
  tellProgress();
  const [next, picked] = [nextSet(), waiting];
  waiting = null;
  go("list", { day: next ? days().indexOf(sectionOf(next).date) : days().length - 1 });
  if (picked) {
    go("add");
    openPicked(picked);
  }
  if (document.hidden) lockNow(); // the phone was put away while the key was being made
}

// putInOrder must run when data.rounds changed.
function putInOrder() {
  sets = listSets(data);
  ({ groups, sections, have } = layout(plan, data, sets));
}

function forget() {
  data = lock = plan = null;
  sets = [];
  groups = [];
  sections = [];
  have = new Set();
  listTop = 0;
  fileText = "";
  waiting = null;
  isUnlocked = false;
}

// ---- Saving ----

let saving = Promise.resolve();
let generation = 0; // raised by wipe, so that a save already under way cannot bring the list back

// helped finds the groups without a passcode of their own that got a backup set. They count as opened.
const helped = () => sections.filter((x) => x.act).flatMap((x) => x.lacks.map((l) => ({ x, l, u: (data.used || []).find((u) => u.n === l.n && x.rs.includes(u.r)) }))).filter(({ u }) => u);

const progress = () => progressOf([
  ...sets.filter((s) => s.code && groups[s.id]).map((s) => ({ ...groups[s.id], time: isDone(s) ? data.times?.[s.id] || 0 : null })),
  ...helped().map(({ x, l, u }) => ({ act: x.act, group: l.group, time: u.time || 0 })),
]);

// tellProgress tells the schedule page which groups were opened. It must not give it any passcode.
function tellProgress() {
  try {
    saveProgress(localStorage, data.competition, progress(), [...have, ...helped().map(({ x, l }) => labelOf(x.event, x.round, l.set))]);
  } catch { /* the phone is full: the checklist works without it */ }
}

function save() {
  tellProgress();
  const [key, copy, started] = [lock, structuredClone(data), generation];
  saving = saving.catch(() => {}).then(async () => { // one failed save must not stop the next
    const sealed = await seal(key, copy);
    if (started === generation) localStorage.setItem(BOX, sealed);
  });
  saving.catch(() => { ui.error = "This phone could not save the list. Ticks may be lost when you close it."; draw(); });
  return saving;
}

function wipe(withPlan) {
  generation++;
  localStorage.removeItem(BOX);
  localStorage.removeItem(FAILS);
  localStorage.removeItem(PROGRESS);
  if (withPlan) localStorage.removeItem(PLAN);
  forget();
  go("start");
}

// ---- Checklist helpers ----

const days = () => [...new Set(sections.filter((x) => x.placed).map((x) => x.date))];
const isDone = (set) => data.done.includes(set.id);
const inOrder = () => sections.filter((x) => x.placed).flatMap((x) => x.sets);
const nextSet = () => inOrder().find((s) => !isDone(s));
const sectionOf = (set) => sections.find((x) => x.sets.includes(set));
const fullName = (s) => `${s.backup ? "BACKUP " : ""}${s.round.event} Round ${s.round.round} ${s.name}`; // a backup's PDF has the same start
const snapshot = () => ({ done: [...data.done], used: data.used && [...data.used], last: data.last, times: { ...data.times } }); // for Undo
const held = () => ({ last: ui.last, copied: ui.copied, before: ui.before, message: ui.message, isNews: ui.isNews }); // what the list shows about the last tap
const backupFor = (id, r, n) => ({ ...listBackups(data, data.rounds[r].event).find((s) => s.id === id), usedFor: r, n });
const lastOpened = () => data.last && (data.last.r === undefined ? sets[data.last.id] : backupFor(data.last.id, data.last.r, data.last.n));
const noExtras = (event) => /Fewest Moves|Multiple Blindfolded/.test(event); // TNoodle makes no E1 and E2 for these

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false; // the code is on the screen to type
  }
}

// ---- Views. Names and codes come from pasted text, so every one goes through esc ----

const error = () => `<p class="error" role="alert">${esc(ui.error)}</p>`;
const page = (title, text, rest, cls = "", under = "") => `<div class="page ${cls}"><h1>${title}</h1>${under}<p>${text}</p>${rest}</div>`;

function pinPad(title, text, rest = "", under = "") {
  const dots = Array.from({ length: PIN_LENGTH }, (_, i) => `<i class="${i < ui.pin.length ? "full" : ""}"></i>`).join("");
  const off = ui.busy || (ui.screen === "locked" && waitSeconds()) ? "disabled" : "";
  const digit = (n) => button("digit", n, "", `data-n="${n}" ${off}`);
  return page(title, text, `<div class="dots" role="img" aria-label="${ui.pin.length} of ${PIN_LENGTH} digits">${dots}</div>${error()}
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit).join("")}<span></span>${digit(0)}${button("erase", "Delete", "erase", off)}</div>${rest}`, "", under);
}

// roundView shows the sets of section i as buttons, and the groups without a passcode.
function roundView(x, i) {
  const next = nextSet();
  const manyVenues = new Set(sections.filter((y) => y.placed).map((y) => y.venue)).size > 1;
  const lacks = ui.takeOver ? [] : openLacks(x, data.used);
  const buttons = [...x.sets.map((s) => {
    const done = isDone(s);
    const cls = done ? "done" : s === next && !ui.takeOver ? "next" : "";
    return [numberOf(s.name), button("set", (done ? "✓ " : "") + esc(s.name.replace(/^Set /, "")), cls, `data-n="${s.id}" aria-label="${esc(fullName(s))}${done ? ", opened" : ""}"`)];
  }), ...lacks.map((l) => [l.n, button("lack", esc(l.set.replace(/^Set /, "") || "?"), "none", `data-n="${i}" data-role="${l.n}" aria-label="${esc(`${x.event} Round ${x.round}: ${lackText([l])}`)}"`)])]
    .sort((a, b) => a[0] - b[0]).map(([, html]) => html).join("");
  const name = `${esc(x.event)} Round ${esc(x.round)}`;
  const known = x.sets.find((s) => groups[s.id]);
  const people = known && !ui.takeOver ? button("groups", "Groups", "pill", `data-n="${known.id}" aria-label="Groups of ${name}"`) : "";
  const backups = listBackups(data, x.event);
  const usedHere = backups.filter((s) => s.used.some((r) => x.rs.includes(r))).map((s) => `<p class="used">${backupName(s)} used here</p>`).join("");
  const backup = backups.length && !ui.takeOver && x.placed ? button("backup", "Backup", "backup", `data-n="${i}" aria-label="Backup sets for ${name}"`) : "";
  const count = plan?.acts.filter((a) => a.title === `${x.event} · Round ${x.round}`).flatMap((a) => a.groups.filter((g) => g.n)).length;
  const place = x.placed ? `${esc(x.time)} · ${esc(manyVenues ? `${x.venue} · ${x.room}` : x.room)}`
    : isFor(plan, data.competition) && count ? `The schedule has ${count} ${count === 1 ? "group" : "groups"}. You can still open this.` : "This is not in the schedule. You can still open it.";
  return `<section class="round"><div class="top">${eventIcon(x.event)}<div><h2>${esc(x.event)} · Round&nbsp;${esc(x.round)}</h2><small>${place}</small></div>${people}${backup}</div><div class="sets">${buttons}</div>${lacks.length ? `<p class="lack">${esc(lackText(lacks))}</p>` : ""}${usedHere}</section>`;
}

// backupName adds the name of the file when the backup sets came from more than one.
const manyFiles = () => data.backup?.sets.some((s) => s.from);
const backupName = (s) => `BACKUP Round ${esc(s.round.round)} ${esc(s.name)}${manyFiles() ? ` (${esc(s.from)})` : ""}`;

function listView() {
  const date = days()[ui.day];
  const all = sections.map((x, i) => ({ x, i }));
  const mine = all.filter(({ x }) => x.placed && x.date === date);
  const today = mine.flatMap(({ x }) => x.sets);
  const isOver = ({ x }) => x.sets.every(isDone) && !openLacks(x, data.used).length;
  const show = (list) => list.map(({ x, i }) => roundView(x, i)).join("");
  const [open, over, loose] = [mine.filter((m) => !isOver(m)), mine.filter(isOver), all.filter(({ x }) => !x.placed)];
  const rounds = ui.takeOver ? show(mine) // in order, to find the last opened set
    : `${cardsView(date)}${planNote()}${open.length ? `<h2 class="part">Rounds to open</h2>${show(open)}` : ""}${over.length ? `<h2 class="part">Opened rounds</h2>${show(over)}` : ""}${loose.length ? `<h2 class="part">No group now</h2>${show(loose)}` : ""}`;

  return `<header class="head">
      <div class="title"><div><h1>${esc(data.competition)}</h1><span>${today.filter(isDone).length} of ${today.length} opened</span></div>${button("schedule", "Schedule", "pill")}${button("menu", "⋯", "more", 'aria-label="More actions"')}</div>
      ${days().length > 1 ? `<div class="days">${days().map((d, i) => button("day", `Day ${i + 1}`, "", `data-n="${i}" aria-pressed="${i === ui.day}"`)).join("")}</div>` : ""}
    </header>
    ${ui.takeOver ? "" : '<div id="pace"></div>'}${ui.takeOver ? `<div class="tip"><div>Tap the last set that was opened</div>${button("cancelTakeOver", "Cancel", "")}</div>` : ""}
    <div class="rounds">${ui.takeOver ? "" : lackView(date)}${rounds}</div>${barView()}${sheetView()}`;
}

// lackView warns about groups without a passcode, on this day and later ones.
function lackView(date) {
  const found = sections.flatMap((x, i) => (x.placed && x.date >= date ? openLacks(x, data.used).map((l) => ({ x, i, l })) : []));
  if (!found.length) return "";
  const [{ x, i, l }] = found;
  const nameOf = (f) => `${f.x.event} · Round ${f.x.round}${f.l.who ? ` · ${f.l.who}` : ""}`;
  const isOne = found.length === 1;
  const title = isOne ? `${nameOf(found[0])} has no passcode` : `${found.length} groups have no passcode`;
  const text = isOne ? (x.act && x.sets.length ? "The schedule has this group, but this phone has no set for it." : "This phone has no set for it.")
    : `${found.slice(0, 3).map(nameOf).join(", ")}${found.length > 3 ? ` and ${found.length - 3} more` : ""}.`;
  return `<section class="lacks" role="status">${lineIcon("triangle-alert")}<div><b>${esc(title)}</b><p>${esc(text)}</p><div class="two">${button("add", "Add passcodes")}${isOne && listBackups(data, x.event).length ? button("backup", "Use a backup set", "second", `data-n="${i}" data-role="${l.n}"`) : ""}</div></div></section>`;
}

// planNote says how old the groups are, or why there are none.
function planNote() {
  const text = !plan ? "Open Schedule to add times, scramblers and judges."
    : isFor(plan, data.competition) ? `Groups updated ${updatedAt(plan.at)}`
      : `The saved schedule is for ${plan.name}. Open Schedule to change it.`;
  return `<p class="plan">${esc(text)}</p>`;
}

const groupName = ({ group }) => (group ? `Group ${group.n} · ` : "");

// peopleView shows who is in the group of set s, with buttons to the whole lists.
function peopleView(s) {
  const found = groups[s.id];
  if (!found) return isFor(plan, data.competition) ? '<p class="warn">This set has no certain group on the WCA website. Check the schedule before you open it.</p>' : "";
  const staff = staffOf(plan, found.act, found.group);
  const names = (role) => (staff[role] || []).map((name) => `<span>${esc(short(name))}</span>`).join(", ") || '<i>None listed</i>';
  const count = (role, one, many) => {
    const n = (staff[role] || []).length;
    return button("groups", `<b>${n}</b> ${n === 1 ? one : many} ›`, "", `data-n="${s.id}" data-role="${role}"`);
  };
  return `<dl><dt>Scramblers</dt><dd>${names("scrambler")}</dd><dt>Runners</dt><dd>${names("runner")}</dd></dl>
    <div class="counts">${count("judge", "Judge", "Judges")}${count("competitor", "Competitor", "Competitors")}</div>`;
}

// timeOf is the group's time on the WCA website, or else the round's time from the passcode list.
function timeOf(s) {
  const found = groups[s.id];
  const { date, time } = sectionOf(s) || s.round;
  if (!found) return time;
  const when = found.group || found.act;
  return `${when.date === date ? "" : `${when.date} `}${when.start}–${when.end}`;
}

// cardsView shows the set that was opened last, and the next one if it is on this day.
function cardsView(date) {
  const next = nextSet();
  const isToday = !!next && sectionOf(next).date === date;
  const opened = ui.last ? openedCard(ui.last) : "";
  if (!isToday) return opened || lastRow();
  const found = groups[next.id];
  const title = `${found ? groupName(found) : ""}${esc(next.name)}`;
  const round = `${esc(next.round.event)} · Round&nbsp;${esc(next.round.round)}`;
  const open = (label) => button("next", label, "main", `data-n="${next.id}" aria-label="Open ${esc(fullName(next))}"`);
  if (!opened) {
    return `<section class="card" aria-label="Next set"><div class="when"><span>Next</span><span>${esc(timeOf(next))}</span></div>
      <h2>${eventIcon(next.round.event)}${round}</h2><p class="name">${title}</p>${peopleView(next)}${open(`Open ${esc(next.name)}`)}</section>${lastRow()}`;
  }
  const scramblers = found ? (staffOf(plan, found.act, found.group).scrambler || []).map(short).join(", ") : "";
  return `${opened}<section class="after" aria-label="Next set">${eventIcon(next.round.event)}<div><small>Next · ${esc(timeOf(next))}</small><small>${round}</small><b>${title}</b>${scramblers ? `<small>${esc(scramblers)}</small>` : ""}${!found && isFor(plan, data.competition) ? '<small class="warn">No certain group: check the schedule</small>' : ""}</div>${open(`Open ${esc(next.name.replace(/^Set /, ""))}`)}</section>`;
}

// lastRow offers the last passcode again, without showing it: the list was locked or left since then.
function lastRow() {
  const s = lastOpened();
  if (!s?.code || ui.message) return "";
  const round = s.backup ? data.rounds[s.usedFor] : s.round;
  const name = s.backup ? backupName(s) : `${groups[s.id] ? groupName(groups[s.id]) : ""}${esc(s.name)}`;
  return `<section class="after quiet" aria-label="Last opened set">${eventIcon(round.event)}<div><small>Last opened</small><small>${esc(round.event)} · Round ${esc(round.round)}</small><b>${name}</b></div>${button("again", "Copy", "second", `aria-label="Copy ${esc(fullName(s))} again"`)}</section>`;
}

function openedCard(s) {
  if (!s.code) return `<section class="card opened bad" role="alert">There is no passcode for ${esc(fullName(s))} in the list.</section>`;
  const found = s.backup ? null : groups[s.id];
  const target = s.backup ? data.rounds[s.usedFor] : s.round;
  return `<section class="card opened ${!ui.copied ? "bad" : s.backup ? "backup" : ""}">
    <div class="when"><span>Opened</span><span>${s.backup ? "" : esc(timeOf(s))}</span></div>
    <h2>${eventIcon(target.event)}${s.backup ? "For " : ""}${esc(target.event)} · Round&nbsp;${esc(target.round)}${s.backup && s.n ? ` · ${noExtras(target.event) ? "Attempt" : "Group"} ${esc(s.n)}` : ""}</h2>
    <p class="name">${s.backup ? backupName(s) : `${found ? groupName(found) : ""}${esc(s.name)}`}</p>${s.backup ? "" : peopleView(s)}
    <div class="code" role="status"><small>${!ui.copied ? "Copy was blocked, type this" : ui.again ? "Copied again" : "Copied"}: ${esc(fullName(s))}</small><code>${esc(s.code)}</code></div>
    <div class="counts">${button("again", "Copy", "")}${button("large", "Large", "")}${ui.before ? button("undo", "Undo", "") : ""}</div>
    ${!ui.before && !s.backup && isDone(s) ? `<div class="counts">${button("unopen", "Mark as not opened", "", `data-n="${s.id}"`)}</div>` : ""}</section>`;
}

// showPace is not in listView, so that it can change each minute without drawing the page again.
const paceNow = () => (isFor(plan, data?.competition) ? pace(plan, progress(), Date.now()) : null);
function showPace() {
  const place = document.getElementById("pace");
  if (place) place.innerHTML = paceView(paceNow(), true);
}

function barView() {
  if (ui.error) return `<div class="bar bad" role="alert">${esc(ui.error)}</div>`;
  if (ui.message) return `<div class="bar" role="status"><p><span>${esc(ui.message)}</span>${ui.isNews ? button("send", "Send", "") : button("undo", "Undo", "")}</p></div>`;
  return "";
}

function sheetView() {
  if (ui.sheet === "menu") {
    return `<div class="shade"><div class="sheet" role="dialog" aria-label="More actions"><h2>More</h2>
      ${button("add", "Add passcodes", "second")}${button("takeOver", "Take over a shift", "second")}${button("send", "Send to a delegate", "second")}${button("lock", "Lock now", "second")}
      ${button("askWipe", "Delete all passcodes", "second risky")}${themeView()}${button("closeSheet", "Close")}</div></div>`;
  }
  if (ui.sheet === "lack") {
    const r = sections[ui.round];
    const lack = r.lacks.find((l) => l.n === ui.lack);
    return `<div class="shade"><div class="sheet" role="dialog" aria-label="No passcode"><h2>${esc(lackText([lack]))}</h2><p class="for">${esc(r.event)} · Round ${esc(r.round)}</p>
      ${button("add", "Add passcodes")}${listBackups(data, r.event).length ? button("backup", "Use a backup set", "second", `data-n="${ui.round}" data-role="${lack.n}"`) : "<p>There are no backup sets for this event on this phone.</p>"}${button("closeSheet", "Cancel", "second")}</div></div>`;
  }
  if (ui.sheet === "backup") {
    const r = sections[ui.round];
    const lack = r.lacks.find((l) => l.n === ui.lack);
    const help = noExtras(r.event)
      ? "<p>This event has no E1 or E2. Each PDF holds one attempt.</p>"
      : lack?.n ? "<p>Use the whole backup set for this group, and for no other group.</p>" // it has no E1 and E2 of a main set
      : "<p><b>Extra attempts:</b> use E1 and E2 of the main set first. Then E3 = scramble 1, E4 = scramble 2.</p><p>Use one backup set for one group only.</p>";
    const list = listBackups(data, r.event).map((s) => {
      const rounds = [...new Set(s.used.map((i) => data.rounds[i].round))].join(", ");
      return button("openBackup", `<b>${rounds ? "✓ " : ""}${backupName(s)}</b><span>${rounds ? `Used in Round ${esc(rounds)}` : "Not used"}</span>`, rounds ? "spent" : "", `data-n="${s.id}"`);
    }).join("");
    return `<div class="shade"><div class="sheet pick" role="dialog" aria-label="Open a backup set"><h2>Open a backup set?</h2><p class="for">For ${esc(r.event)} · Round ${esc(r.round)}${lack?.who ? ` · ${esc(lack.who)}` : ""}</p>
      ${help}<div class="backups">${list}</div>${button("closeSheet", "Cancel", "second")}</div></div>`;
  }
  if (ui.sheet === "early") {
    const { s, group, start: { date, start, from } } = ui.early;
    const minutes = Math.round((from - Date.now()) / 60000);
    const day = new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    return `<div class="shade"><div class="sheet" role="alertdialog" aria-label="Open this set early"><h2>Open ${s.backup ? backupName(s) : esc(s.name)} now?</h2>
      <p>${s.backup ? "For " : ""}${esc(s.round.event)} · Round ${esc(s.backup ? sections[ui.round].round : s.round.round)}${group ? ` · Group ${group.n}` : ""}${s.backup ? ", which" : ""} starts ${minutes < 12 * 60 ? "at" : `on ${esc(day)} at`} <b>${esc(start)}</b>, in ${duration(minutes)}. Some competitors may not be here yet.</p>
      ${button("closeSheet", "Wait")}${button(s.backup ? "openBackupEarly" : "openEarly", `Open ${s.backup ? "BACKUP " : ""}${esc(s.name)} now`, "second", `data-n="${s.id}"`)}</div></div>`;
  }
  if (ui.sheet === "wipe") {
    const used = data ? usedBackups(data) : [];
    const summary = used.length ? `<div class="summary"><b>Backup sets used</b><p>Write this down first: you need it to submit the scrambles. Match the whole set, even if you used one scramble.</p><dl><dt>From</dt><dd>${esc(data.backup.name)}</dd>${used.map((u) => `<dt>${esc(u.round)}</dt><dd>${esc(u.set)}${u.from ? ` (from ${esc(u.from)})` : ""}</dd>`).join("")}</dl></div>` : "";
    // After a competition everything goes. With a forgotten PIN the list is pasted again, and that needs the schedule.
    const choices = !localStorage.getItem(PLAN) ? [["wipe", "Delete from this phone"]]
      : data ? [["wipeAll", "Delete passcodes and schedule"], ["wipe", "Delete passcodes only"]]
      : [["wipe", "Delete passcodes only"], ["wipeAll", "Delete passcodes and schedule"]];
    return `<div class="shade"><div class="sheet" role="alertdialog" aria-label="Delete all passcodes"><h2>Delete all passcodes?</h2>${summary}
      <p>They are removed from this phone only. Other delegates must delete theirs. This cannot be undone.</p>
      ${choices.map(([action, label], i) => button(action, label, i ? "second risky" : "main danger")).join("")}${button("closeSheet", "Keep", "second")}</div></div>`;
  }
  return "";
}

// oddNote warns about passcodes that were cut off: see oddCodes.
const oddNote = (odd) => (odd.length ? `<div class="note alert" role="alert"><b>${odd.length === 1 ? "A passcode does" : `${odd.length} passcodes do`} not look whole</b><p>All passcodes should have the same length. Copy everything again.</p><ul>${odd.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>` : "");

// deleteNote asks to delete a file that is not locked, but only once its passcodes are stored: after what.
const deleteNote = (what) => (isUnlocked ? `<div class="note alert"><b>Then delete the file</b><p>It is not locked: anyone who has it can read the passcodes. After you ${what}, delete it from this phone, and from the chat or cloud that brought it here.</p></div>` : "");

const views = {
  start: () => page("No passcodes on this phone", "Passcodes stay on this phone. This page never sends them anywhere.",
    `${navigator.standalone === false ? '<p class="note">First add this page to your Home Screen: tap Share (it may be in the menu beside the address), then “Add to Home Screen” (it may be under View More). Open it from there: passcodes pasted here will not be in that copy.</p>' : ""}
     <p>Paste the list from Scramble Organizer, or open its locked file or one from a delegate. TNoodle’s passcode file works too, but load the schedule first.</p>
     ${error()}${button("paste", "Paste scramble passcodes")}${button("receive", "Open from a file", "second")}${button("schedule", "Schedule and groups", "second")}<p id="offline"></p>`, "", versionLine()),

  paste: () => page(/ackup/.test(ui.adding) ? "Paste the backup passcodes" : "Paste the passcodes", "Touch and hold the box, then tap Paste.",
    `<textarea id="pasteBox" rows="5" aria-label="Passcode list" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>${error()}${button({ backup: "check", more: "add", moreBackup: "add" }[ui.adding] || "home", "Cancel", "second")}`),

  // What the text or the file gave, to look at before it is stored.
  check: () => {
    const saved = loadPlan(localStorage);
    const hasPlan = isFor(saved, data.competition);
    const { planned, missing, extra, backup, odd } = summary(data, saved);
    const some = (title, names, help, cls = "") => (names.length ? `<div class="note ${cls}"><b>${title}</b><p>${help}</p><ul>${names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>` : "");
    return page("Check the passcodes", esc(data.competition), `${oddNote(odd)}<div class="note"><b>${hasPlan ? `${planned - missing.length} of ${planned}` : planned - missing.length} sets have a passcode</b><p>${backup ? `${backup} backup ${backup === 1 ? "set" : "sets"} from “${esc(data.backup.name)}”` : "No backup sets"}</p></div>
      ${hasPlan ? "" : `<div class="note alert"><b>Is that all of them?</b><p>This page cannot tell without the schedule. Compare the number with “PDFs” in Scramble Organizer. The last one here is ${esc(allCodes(data).at(-1)?.label || "")}.</p></div>`}
      ${some("No passcode", missing, "These have no passcode in what you gave. Was all of it copied?", "alert")}${some("Not in the schedule", extra, "You can still open these, at the end of the list.")}
      ${deleteNote("set the PIN")}
      <p>Open one PDF with its passcode before the competition: this page cannot tell whether the file and the PDFs were made together. Then delete the passcode file from any computer that scramblers use.</p>
      ${error()}${odd.length ? button("home", "Start again") + button("setPin", "Continue anyway", "second") : button("setPin", "Continue")}${button("pasteBackup", backup ? "Paste other backup passcodes" : "Paste backup passcodes", "second")}${button("backupFile", "Open backup from a file", "second")}${button("home", "Cancel", "link")}`);
  },

  // Passcodes for a list that is already in use: see add.js.
  add: () => page("Add passcodes", "Sets you already opened, and your PIN, stay as they are.",
    `${error()}${button("pasteMore", "Paste scramble passcodes")}${button("pasteMoreBackup", "Paste backup passcodes", "second")}${button("receiveMore", "Open from a file", "second")}
     <p class="note">If the new file calls the set by another letter, add it as backup. A backup set can be used for any round of its event.</p>${button("back", "Back to checklist", "link")}`),

  checkMore: () => {
    const { added, changed, kept, backup } = ui.found;
    const count = (n, what = "set") => `${n} ${n === 1 ? what : `${what}s`}`;
    const spare = backup ? backup.sets.length : 0;
    const other = changed.length + kept.length;
    const fresh = [...added, ...changed, ...(backup?.sets || [])].map((s) => ({ label: labelOf(s.event, s.round, s.name), code: s.code }));
    const odd = oddCodes(fresh, [...allCodes(data), ...fresh]);
    const isNothing = !added.length && !spare && !other;
    return page(isNothing ? "Nothing new in this file" : "Check the new passcodes", isNothing ? "This phone already has all of these passcodes." : esc(data.competition), `
      ${oddNote(odd)}
      ${added.length ? `<div class="note"><b>${count(added.length)} ${added.length === 1 ? "gets" : "get"} a passcode</b><ul>${added.map((s) => `<li>${esc(labelOf(s.event, s.round, s.name))}</li>`).join("")}</ul></div>` : ""}
      ${spare ? `<div class="note"><b>${count(spare, "new backup set")}</b><p>From “${esc(backup.name)}”</p></div>` : ""}
      ${other ? `<div class="note"><b>${count(other)} ${other === 1 ? "has" : "have"} a different passcode in this file</b><p>This phone keeps the ones it has. They belong to the PDFs you have now.${changed.length ? " Replace them only if you will use the PDFs that came with this file." : ""}</p></div>` : ""}
      ${deleteNote("add them")}
      ${added.length || spare ? "<p>Open one new PDF with its passcode before the group starts.</p>" : ""}
      ${odd.length ? button("add", "Start again") : ""}${added.length || spare ? button("applyMore", odd.length ? "Add anyway" : `Add ${count(added.length + spare, "passcode")}`, odd.length ? "second" : "main") : ""}${changed.length ? button("replaceMore", `Replace ${count(changed.length)} not opened yet`, "second") : ""}${button("add", isNothing ? "Back" : "Cancel", "link")}`);
  },

  words: () => page("Type the 4 words", "This file is locked. The person who made it has the words.",
    `<div class="note"><b>${esc(ui.fileName)}</b></div>
     <label>The 4 words<input type="text" id="words" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label>
     ${error()}${button("openFile", ui.busy ? "Opening…" : "Unlock file", "main", ui.busy ? "disabled" : "")}${button(ui.adding ? "add" : "home", "Cancel", "second")}`),

  // TNoodle's file does not say what it is for, and a backup file often has the name of the competition too.
  which: () => page("What is in this file?", "The file does not say it, and a wrong answer mixes up the passcodes.",
    `<div class="note"><b>${esc(ui.fileName)}</b></div>${button("asMain", "Main scrambles", "second")}${button("asBackup", "Backup scrambles", "second")}${button("add", "Cancel", "link")}`),

  setPin: () => pinPad(ui.firstPin ? "Enter the PIN again" : "Set a PIN",
    ui.firstPin ? "To make sure there is no typing mistake." : "6 digits. You need it each time you open the checklist.",
    button("home", "Cancel", "link")),

  locked: () => pinPad("Enter your PIN", waiting ? "Then the file you chose opens." : "The passcodes are locked.", button("schedule", "Schedule and groups", "second") + button("askWipe", "Forgot the PIN?", "link"), versionLine()) + sheetView(),

  leaving: () => "", // already locked: the PIN pad would only flash before the schedule opens

  list: listView,

  group: () => {
    const { act } = groups[ui.set];
    // The set letters of this page's list, not a guess: a group that no set belongs to shows none.
    return groupPage(plan, act, ui.index, (n) => sets.find((s) => groups[s.id]?.act === act && groups[s.id].group?.n === n)?.name || "");
  },

  large: () => {
    const s = ui.last;
    const parts = s.code.match(/.{1,4}/g);
    return page(esc(s.round.event), `${s.backup ? "BACKUP · " : ""}Round ${esc(s.round.round)} · ${esc(s.name)}`,
      `<code aria-label="${esc(s.code)}">${parts.map((p) => `<span>${esc(p)}</span>`).join("")}</code>${button("back", "Done", "second")}`, s.backup ? "large backup" : "large");
  },

  send: () => page("Send to a delegate", "Share the locked file, then say these words in person. Do not send them with the file.",
    `<div class="words">${esc(data.words)}</div><p>The words stay the same until you delete the passcodes.</p>${error()}
     ${button("share", ui.file ? "Share file" : "Locking the file…", "main", ui.file ? "" : "disabled")}${button("back", "Back to checklist", "second")}`),
};

let drawn = "";
let listTop = 0; // where the list was scrolled to, for coming back to it

function draw() {
  const focus = document.activeElement?.dataset;
  const top = app.querySelector(".rounds")?.scrollTop || 0;
  if (drawn === "list" && data) listTop = top;
  app.innerHTML = views[ui.screen]();
  showPace();
  const rounds = app.querySelector(".rounds");
  if (rounds) rounds.scrollTop = ui.screen === "list" ? listTop : 0;
  showPicked(app);
  drawn = ui.screen;
  const words = document.getElementById("words");
  if (words) words.value = ui.typed;
  if (focus?.a) app.querySelector(`[data-a="${focus.a}"]${focus.n ? `[data-n="${focus.n}"]` : ""}`)?.focus({ preventScroll: true });
  if (ui.screen === "start") showOffline();
}

let openedAt = 0; // when a set was tapped last
let askedAt = 0; // when the question before deleting came up

// isAnswer is false for a double tap on "Delete all passcodes": the buttons of the question come up under the finger.
const isAnswer = () => Date.now() - askedAt > 800;

// askEarly asks before set s is opened, and returns true, if its group or round should not start yet. start is that group or round.
function askEarly(s, group, start) {
  if (!s.code || !tooEarly(start.from, Date.now(), paceNow())) return false;
  Object.assign(ui, { sheet: "early", early: { s, group, start } });
  draw();
  return true;
}

// toTop brings the cards into view.
const toTop = () => { app.querySelector(".rounds").scrollTop = 0; };

// ---- Getting a list ----

// receive takes a list from a computer or a delegate, and asks for a PIN before it is stored.
function receive(newData) {
  data = newData;
  go("setPin");
}

// readList takes pasted text, or a file that is not locked.
// adding is "" for a new list, and "backup" for its backup sets. "more" and "moreBackup" are for a list already in use.
function readList(text, adding = "", isFile = false) {
  isUnlocked = isFile || (adding === "backup" && isUnlocked);
  try {
    if (/ackup/.test(adding) && !isTnoodle(text)) throw new Error("This is not TNoodle’s passcode file. Copy everything in it, from its first line.");
    if (adding === "more") return showNew(isTnoodle(text) ? fromTnoodle(readTnoodle(text)) : fromList(parsePasscodes(text)));
    if (adding === "moreBackup") return go("checkMore", { found: compareBackup(data, readTnoodle(text)) });
    data = !isTnoodle(text) ? parsePasscodes(text) : adding ? addBackup(data, readTnoodle(text)) : arrange(loadPlan(localStorage), readTnoodle(text));
    go("check");
  } catch (e) {
    go(adding === "backup" ? "check" : adding ? "add" : isFile || isTnoodle(text) ? "start" : "paste", { error: e.message }); // start has the button to the schedule
  }
}

const showNew = (file) => go("checkMore", { found: compare(data, file, isFor(plan, data.competition) ? [plan.shortName] : []) });

function addFound(isReplacing) {
  const { added, changed, backup } = ui.found;
  const count = added.length + (backup ? backup.sets.length : 0);
  data = apply(data, ui.found, isReplacing);
  putInOrder();
  const text = [count && `Added ${count} ${count === 1 ? "passcode" : "passcodes"}.`, isReplacing && `Replaced ${changed.length}.`].filter(Boolean).join(" ");
  go("list", { message: `${text} Other delegates need this too.`, isNews: true });
  toTop();
  save();
}

async function pasteList(adding) {
  const screen = ui;
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    return ui === screen && go("paste", { adding }); // not allowed: paste by hand
  }
  if (ui === screen) readList(text, adding);
}

// pickFile must run right after a tap: phones open the picker only then.
function pickFile(adding) {
  pickedFor = adding;
  picker.value = ""; // so that the same file can be chosen again
  picker.click();
}

// openPicked looks at what is in the file, not at its name: a chat may have changed that.
function openPicked({ name, adding, text, error }) {
  const kind = kindOf(text);
  const isBackup = adding === "backup";
  if (error || !kind || (isBackup && kind !== "tnoodle")) {
    return go(isBackup ? "check" : adding ? "add" : "start", {
      error: error || (isBackup ? "Choose TNoodle’s passcode file of the backup scrambles. Its name ends in “SECRET.txt”."
        : "This is not a passcode file. Choose a locked file, or TNoodle’s file whose name ends in “SECRET.txt”."),
    });
  }
  fileText = text;
  if (kind === "locked") return go("words", { adding, fileName: name });
  if (kind === "tnoodle" && adding === "more") return go("which", { fileName: name });
  readList(text, adding, true);
}

async function openFile() {
  if (!cleanWords(ui.typed)) { ui.error = "Type the 4 words first."; return draw(); }
  Object.assign(ui, { busy: true, error: "" });
  draw();
  const screen = ui;
  try {
    const { data: received } = await unseal(fileText, cleanWords(ui.typed));
    if (ui !== screen) return; // locked meanwhile
    fileText = "";
    isUnlocked = false;
    if (ui.adding) showNew(fromList(received));
    else receive(received);
  } catch (e) {
    if (ui !== screen) return;
    Object.assign(ui, { busy: false, error: e instanceof WrongSecretError ? "The words do not fit this file." : e.message });
    draw();
  }
}

async function prepareFile() {
  if (!data.words) {
    data.words = randomWords();
    save();
  }
  go("send");
  const screen = ui;
  const { competition, rounds, done, words, backup, used } = data;
  const text = await seal(await newLock(words), { competition, rounds, done, backup, used });
  if (ui !== screen) return; // left the screen meanwhile
  ui.file = new File([text], `${competition.replace(/[^\p{L}\p{N} ._-]/gu, "")} - locked passcodes.txt`, { type: "text/plain" });
  draw();
}

async function share(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === "AbortError") return; // closed the share menu
    }
  }
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

// ---- PIN ----

const fails = () => JSON.parse(localStorage.getItem(FAILS) || '{"count":0,"until":0}');
const waitSeconds = () => Math.max(0, Math.ceil((fails().until - Date.now()) / 1000));

async function digit(n) {
  if (ui.busy || (ui.screen === "locked" && waitSeconds()) || ui.pin.length >= PIN_LENGTH) return;
  ui.pin += n;
  ui.error = "";
  if (ui.pin.length < PIN_LENGTH) return draw();

  if (ui.screen === "setPin" && !ui.firstPin) return go("setPin", { firstPin: ui.pin });
  if (ui.screen === "setPin" && ui.pin !== ui.firstPin) return go("setPin", { error: "The two PINs were different. Start again." });

  ui.busy = true;
  draw();
  if (ui.screen === "setPin") {
    try {
      lock = await newLock(ui.pin);
      await save();
      localStorage.removeItem(FAILS);
      navigator.storage?.persist?.(); // ask the browser not to clear the list by itself
      open(data, lock);
    } catch {
      lock = null;
      go("setPin", { error: "This phone could not save the list. Turn off private browsing, then try again." });
    }
    return;
  }

  try {
    const { lock: key, data: unlocked } = await unseal(box(), ui.pin);
    localStorage.removeItem(FAILS);
    open(unlocked, key);
  } catch (e) {
    if (!(e instanceof WrongSecretError)) return go("locked", { error: "The stored list is damaged. Delete it, then paste it again." });
    // After 5 wrong PINs, wait 30 seconds, and twice as long after each further one.
    const count = fails().count + 1;
    const wait = count < 5 ? 0 : Math.min(900, 30 * 2 ** (count - 5));
    localStorage.setItem(FAILS, JSON.stringify({ count, until: Date.now() + wait * 1000 }));
    showLocked("Wrong PIN.");
  }
}

function showLocked(message = "") {
  const wait = waitSeconds();
  go("locked", { error: wait ? `Too many wrong PINs. Try again in ${wait} seconds.` : message });
  if (wait) setTimeout(() => { if (ui.screen === "locked" && !ui.busy && !ui.sheet && !ui.pin) showLocked(); }, 1000);
}

function lockNow() {
  if (!lock || !box()) return;
  forget();
  showLocked();
}

document.addEventListener("visibilitychange", () => { if (document.hidden) lockNow(); });

// stay asks for the PIN when this page is still here, or here again, after leaving for the schedule.
function stay() {
  if (ui.screen === "leaving") showLocked();
}

window.addEventListener("pageshow", stay);

// ---- Actions ----

const actions = {
  home() { forget(); go("start"); },
  back() { go("list", held()); },
  async schedule() {
    if (lock && box()) { // the other page has network access: leave nothing open behind it
      forget();
      go("leaving");
    }
    await saving.catch(() => {}); // a tick may still be on its way to the phone's memory
    location.href = "schedule.html";
    setTimeout(stay, 3000); // in case the page did not open
  },
  paste() { pasteList(""); },
  pasteBackup() { pasteList("backup"); },
  add() { fileText = ""; go("add"); },
  pasteMore() { pasteList("more"); },
  pasteMoreBackup() { pasteList("moreBackup"); },
  receiveMore() { pickFile("more"); },
  backupFile() { pickFile("backup"); },
  asMain() { readList(fileText, "more", true); },
  asBackup() { readList(fileText, "moreBackup", true); },
  applyMore() { addFound(false); },
  replaceMore() { addFound(true); },
  theme(n) { setTheme(n); draw(); },
  check() { go("check"); },
  setPin() { go("setPin"); },
  receive() { pickFile(""); },
  openFile,
  digit,
  erase() { ui.pin = ui.pin.slice(0, -1); draw(); },
  day(n) { ui.day = n; draw(); toTop(); },
  groups(id, role) {
    const { act, group } = groups[id];
    go("group", { ...held(), set: id, index: group ? act.groups.indexOf(group) : 0 });
    if (role) app.querySelector(`[data-role="${role}"]`)?.scrollIntoView();
  },
  group(i) { ui.index = i; draw(); },

  next(n) {
    if (Date.now() - openedAt > 800) actions.set(n); // a double tap must not open the set after it too
  },
  openEarly(n) {
    if (Date.now() - openedAt > 800) actions.set(n, true); // nor may it answer the question
  },
  async set(n, isSure) {
    const s = sets[n];
    openedAt = Date.now();
    if (!ui.takeOver && isSure !== true && s.code && !isDone(s) && groups[n]) {
      const { act, group } = groups[n];
      if (askEarly(s, group, group || act)) return;
    }
    const before = snapshot();
    if (ui.takeOver) {
      const order = inOrder();
      data.done = [...new Set([...before.done, ...order.slice(0, order.indexOf(s) + 1).map((x) => x.id)])];
      data.last = { id: n };
      go("list", { before, message: `Opened up to ${fullName(s)}` });
      return save();
    }
    if (!s.code) { go("list", { last: s }); return toTop(); }
    const copied = await copy(s.code);
    if (!data) return; // locked while copying
    const isNew = !isDone(s);
    if (isNew) {
      data.done.push(n);
      data.times = { ...data.times, [n]: openedAt };
    }
    data.last = { id: n };
    go("list", { last: s, copied, before: isNew ? before : null });
    toTop();
    save();
  },
  unopen(n) {
    const before = snapshot();
    data.done = data.done.filter((id) => id !== n);
    delete data.times?.[n]; // before has its own copy
    if (data.last?.id === n && data.last.r === undefined) data.last = undefined;
    go("list", { before, message: `${fullName(sets[n])} is not opened` });
    save();
  },
  lack(i, n) { Object.assign(ui, { sheet: "lack", round: i, lack: Number(n) }); draw(); },
  backup(i, n) { Object.assign(ui, { sheet: "backup", round: i, lack: n === undefined ? undefined : Number(n) }); draw(); },
  openBackupEarly(id) {
    if (Date.now() - openedAt > 800) actions.openBackup(id, true);
  },
  async openBackup(id, isSure) {
    const [x, n] = [sections[ui.round], ui.lack];
    openedAt = Date.now();
    const isUsed = data.used.some((u) => u.id === id && x.rs.includes(u.r) && (n === undefined || u.n === n));
    if (isSure !== true && !isUsed && x.act) { // without a group of its own, such as for extra attempts, the start of the round counts
      const group = x.lacks.find((l) => l.n === n)?.group;
      if (askEarly(listBackups(data, x.event).find((b) => b.id === id), group, group || x.act)) return;
    }
    if (!x.rs.length) { // a round that came after the passcodes: the stored list needs a place to note the backup set
      data.rounds.push({ date: x.date, time: x.time, venue: x.venue, room: x.room, event: x.event, round: x.round, sets: [] });
      x.rs.push(data.rounds.length - 1);
    }
    const [round] = x.rs;
    const s = backupFor(id, round, n);
    if (!s.code) { go("list", { last: s }); return toTop(); }
    const before = snapshot();
    const copied = await copy(s.code);
    if (!data) return; // locked while copying
    const isNew = useBackup(data, id, round, n, Date.now());
    data.last = { id, r: round, n };
    go("list", { last: s, copied, before: isNew ? before : null });
    toTop();
    save();
  },
  async again() { // something else was copied since then
    const [s, before] = [ui.last || lastOpened(), ui.last ? ui.before : null];
    const copied = await copy(s.code);
    if (!data) return; // locked while copying
    go("list", { last: s, copied, before, again: true });
    toTop();
  },
  undo() { Object.assign(data, ui.before); go("list"); save(); },
  large() { go("large", held()); },

  menu() { ui.sheet = "menu"; draw(); },
  closeSheet() {
    if (ui.screen === "locked") return showLocked();
    ui.sheet = "";
    draw();
  },
  takeOver() { go("list", { takeOver: true }); },
  cancelTakeOver() { go("list"); },
  send: prepareFile,
  share() { share(ui.file); },
  lock: lockNow,
  askWipe() { ui.sheet = "wipe"; askedAt = Date.now(); draw(); },
  wipe() { if (isAnswer()) wipe(false); },
  wipeAll() { if (isAnswer()) wipe(true); },
};

app.addEventListener("click", (e) => {
  const target = e.target.closest("button[data-a]");
  if (target) actions[target.dataset.a](Number(target.dataset.n), target.dataset.role);
});

app.addEventListener("input", (e) => {
  if (e.target.id === "words") ui.typed = e.target.value;
  if (e.target.id === "pasteBox") readList(e.target.value, ui.adding);
});

picker.addEventListener("change", async () => {
  const [file, adding] = [picker.files[0], pickedFor];
  if (!file) return;
  const picked = { name: file.name, adding, text: "" };
  try {
    if (file.size <= MAX_FILE) picked.text = await file.text();
  } catch {
    picked.error = "This phone could not read the file. Save it on the phone first, then try again.";
  }
  if (ui.screen === { "": "start", backup: "check", more: "add" }[adding]) return openPicked(picked);
  if (adding !== "more" || ui.screen !== "locked") return;
  waiting = picked; // some phones hide this page behind the file picker, and then it locks
  draw();
});

document.addEventListener("keydown", (e) => {
  if (!["setPin", "locked"].includes(ui.screen) || ui.sheet || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^\d$/.test(e.key)) digit(Number(e.key));
  if (e.key === "Backspace" && !ui.busy) actions.erase();
});

// ---- Offline copy ----

async function showOffline() {
  if (!("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.ready;
  const line = document.getElementById("offline");
  if (line) line.textContent = "Ready to use without internet.";
}

if (window.top !== window.self) {
  app.textContent = "Open this page by itself, not inside another page.";
} else {
  navigator.serviceWorker?.register("sw.js").catch(() => {}); // the page still works online
  setInterval(showPace, 30000);
  if (box()) showLocked();
  else go("start");
}
