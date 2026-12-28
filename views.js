// The pieces of page that app.js and schedule.js share. All text from outside goes through esc.
import { splitName, staffOf } from "./wcif.js";
import { duration } from "./progress.js";
import { iconOf, lineIcon } from "./icons.js";

export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const button = (action, label, cls = "main", more = "") => `<button type="button" class="${cls}" data-a="${action}" ${more}>${label}</button>`;

// updatedAt writes when the schedule was loaded: "10:20", or with the date if that was not today.
export function updatedAt(at) {
  const date = new Date(at);
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return date.toDateString() === new Date().toDateString() ? time : `${date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ${time}`;
}

// showPicked scrolls a long row of days or groups to the one that is picked.
export const showPicked = (app) => app.querySelector('.days [aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });

// themeView lets the user pick light or dark. theme.js, which runs before the page is drawn, keeps the choice.
const THEMES = [["", "Auto"], ["light", "Light"], ["dark", "Dark"]];
export const themeView = () => `<div class="seg" role="group" aria-label="Appearance"><span>Appearance</span><div>${THEMES.map(([theme, name], i) => button("theme", name, "", `data-n="${i}" aria-pressed="${theme === window.theme.get()}"`)).join("")}</div></div>`;
export const setTheme = (i) => window.theme.set(THEMES[i][0]);

// lackText says which groups have no passcode: see lacksOf in layout.js.
export function lackText(lacks) {
  if (!lacks[0].who) return "No passcodes for this round";
  const names = lacks.map((l) => l.who);
  return names.length === 1 ? `${names[0]} has no passcode` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)} have no passcode`;
}

// paceView shows how early or late the competition is. Only the passcode page has the button to take over a shift.
export function paceView(pace, hasButton) {
  if (!pace) return "";
  const { late, level, next, sync } = pace;
  const label = level === "ontime" ? "On time" : `About ${duration(Math.abs(late))} ${late > 0 ? "late" : "early"}`;
  const help = level === "early3" ? "Some competitors may not be here yet. Consider a break before the next group."
    : sync ? "No set was opened on this phone for a while. Ask the other delegates which set was opened last."
      : level === "late4" ? `Next group about ${esc(next)}. Tell competitors the new times.` : "";
  if (help) return `<div class="pace tall ${level}">${lineIcon("clock-exclamation-point")}<div><b>${label}</b><p>${help}</p>${sync && hasButton ? button("takeOver", "Take over a shift", "") : ""}</div></div>`;
  return `<div class="pace ${level}"><b>${label}</b>${late >= 5 ? `<span>Next group about ${esc(next)}</span>` : ""}</div>`;
}

const ROLES = { scrambler: "Scramblers", runner: "Runners", judge: "Judges", competitor: "Competitors" }; // always shown
const MORE_ROLES = { dataentry: "Data entry", announcer: "Announcers", Delegate: "Delegates", stagelead: "Stage leads" };

// groupPage lists everyone in one group of a round. setOf gives the scramble set of a group number, or "".
export function groupPage(plan, act, index, setOf = () => "") {
  const group = act.groups[index];
  const label = (g) => (g.n ? `Group ${g.n}` : "Whole round");
  const set = group ? setOf(group.n) : "";
  const about = group ? `${label(group)}${set ? ` · ${set}` : ""} · ${group.start}–${group.end}` : `${act.start}–${act.end}`;
  const chips = act.groups.length > 1
    ? `<div class="days">${act.groups.map((g, i) => button("group", g.n || "All", "", `data-n="${i}" aria-pressed="${i === index}" aria-label="${label(g)}"`)).join("")}</div>` : "";

  const staff = group ? staffOf(plan, act, group) : {};
  const section = ([role, title]) => {
    const names = (staff[role] || []).map(splitName).sort((a, b) => a.name.localeCompare(b.name));
    return `<h2 data-role="${esc(role)}">${esc(title)} <span>${names.length}</span></h2><ul>${names.map((p) => `<li>${esc(p.name)}${p.local ? ` <small>${esc(p.local)}</small>` : ""}</li>`).join("") || '<li class="none">None listed</li>'}</ul>`;
  };
  const others = Object.keys(staff).filter((role) => !(role in ROLES)).map((role) => [role, MORE_ROLES[role] || role]);

  return `<header class="head">
      <div class="title">${button("back", "‹", "more", 'aria-label="Back"')}${iconOf(act.code)}<div><h1>${esc(act.title)}</h1><span>${esc(about)}</span></div></div>
      ${act.rules.length ? `<p class="rules">${esc(act.rules.join(" · "))}</p>` : ""}${chips}
    </header>
    <div class="rounds people">${group ? [...Object.entries(ROLES), ...others].map(section).join("") : "<p>There are no groups for this on the WCA website yet.</p>"}</div>`;
}
