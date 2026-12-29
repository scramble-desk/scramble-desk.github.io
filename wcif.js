// The schedule and groups from the WCA website (a WCIF file, version 2), without any page code, so that Node can test it.
// schedule.js loads and stores them. app.js only reads what is stored: that page has no network access.

export const PLAN = "scramble-checklist.schedule"; // localStorage key. Public data, so it is not encrypted

// The names that TNoodle and Scramble Organizer give to events (EventCodeToFullMap in organizer/const.go).
export const EVENTS = {
  333: "3x3x3", 222: "2x2x2", 444: "4x4x4", 555: "5x5x5", 666: "6x6x6", 777: "7x7x7",
  "333bf": "3x3x3 Blindfolded", "333fm": "3x3x3 Fewest Moves", "333oh": "3x3x3 One-Handed",
  clock: "Clock", minx: "Megaminx", pyram: "Pyraminx", skewb: "Skewb", sq1: "Square-1",
  "444bf": "4x4x4 Blindfolded", "555bf": "5x5x5 Blindfolded", "333mbf": "3x3x3 Multiple Blindfolded",
  fto: "Face Turning Octahedron", // from January 2, 2027
};
export const BY_ATTEMPT = ["333fm", "333mbf"]; // one scramble set for each attempt instead of each group
const FORMATS = { 1: "Best of 1", 2: "Best of 2", 3: "Best of 3", 5: "Best of 5", a: "Ao5", m: "Mo3" };

const list = (x) => (Array.isArray(x) ? x : []);

// readCode splits "333-r1-g2" into { event: "333", r: 1, g: 2, a: 0 }.
function readCode(code) {
  const [event, ...parts] = String(code).split("-");
  const out = { event, r: 0, g: 0, a: 0 };
  for (const part of parts) if (/^[rga]\d+$/.test(part)) out[part[0]] = Number(part.slice(1));
  return out;
}

// clock returns a function that turns a UTC time into the date and time on the wall at the venue.
function clock(timeZone) {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return (time) => {
    const p = Object.fromEntries(format.formatToParts(new Date(time)).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  };
}

const when = (local, a) => ({ date: local(a.startTime).date, start: local(a.startTime).time, end: local(a.endTime).time, from: Date.parse(a.startTime), to: Date.parse(a.endTime) });

// duration writes hundredths of a second as 0:45 or 1:00.50.
function duration(cs) {
  const rest = cs % 100 ? "." + String(cs % 100).padStart(2, "0") : "";
  const seconds = Math.floor(cs / 100);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}${rest}`;
}

function result(event, value) {
  if (event === "333fm") return `${value} moves`;
  if (event === "333mbf") return `${99 - Math.floor(value / 1e7)} points`;
  return duration(value);
}

// rules describes a round in a few words. It leaves out what the website does not say.
function rules(event, round, all) {
  const { format, timeLimit: limit, cutoff } = round;
  const out = [FORMATS[format]];
  if (limit?.centiseconds) {
    const shared = list(limit.cumulativeRoundIds).length;
    out.push(`Limit ${duration(limit.centiseconds)}${shared > 1 ? " shared with other rounds" : shared ? " for all attempts" : ""}`);
  }
  if (cutoff) out.push(`Cutoff ${result(event, cutoff.resultValue)} in ${cutoff.numberOfAttempts} ${cutoff.numberOfAttempts === 1 ? "attempt" : "attempts"}`);
  else if (cutoff === null) out.push("No cutoff");
  if (round === all.at(-1)) out.push("Final");
  else out.push(advance(round.id, all));
  return out.filter(Boolean);
}

// advance says who goes on from a round. That is written in the later round that takes its people from this one,
// or from this one and others together (Dual Rounds).
function advance(id, all) {
  for (const { participationRuleset } of all) {
    const from = participationRuleset?.participationSource;
    const ids = from?.type === "linkedRounds" ? list(from.roundIds) : [from?.roundId];
    if (!ids.includes(id)) continue;
    const { type, value } = from.resultCondition ?? {};
    const top = type === "ranking" ? `Top ${value}` : type === "percent" ? `Top ${value}%` : "";
    if (top) return `${top}${ids.length > 1 ? ` from Rounds ${ids.map((x) => readCode(x).r).join(" and ")}` : ""} advance`;
  }
  return "";
}

// readWcif keeps only what the pages show. It throws when the file is not a competition with a schedule.
// Result: { v, id, name, shortName, at, people: [name], acts: [act] } with acts in order of time.
// act: { code, event, round, attempt, title, venue, room, date, start, end, from, to, rules, groups }
// group: { n, start, end, from, to, staff: { role: [index in people] } }; n is 0 for people of the whole round.
export function readWcif(wcif, at) {
  if (typeof wcif?.id !== "string" || typeof wcif.name !== "string" || !Array.isArray(wcif.schedule?.venues) || !Array.isArray(wcif.persons)) {
    throw new Error("The WCA website sent something else than a competition.");
  }

  const people = [];
  const roles = new Map(); // activity id -> { role: [index in people] }
  for (const person of wcif.persons) {
    const status = person.registration?.status;
    if (status && status !== "accepted") continue; // left the competition
    const jobs = list(person.assignments);
    if (!jobs.length) continue;
    const index = people.push(String(person.name)) - 1;
    for (const job of jobs) {
      const role = String(job.assignmentCode).replace(/^staff-/, "");
      if (!roles.has(job.activityId)) roles.set(job.activityId, {});
      (roles.get(job.activityId)[role] ??= []).push(index);
    }
  }

  const rounds = new Map(list(wcif.events).flatMap((e) => list(e.rounds).map((r, i, all) => [r.id, rules(e.id, r, all)])));
  const acts = [];
  for (const venue of wcif.schedule.venues) {
    const local = clock(venue.timezone);
    for (const room of list(venue.rooms)) {
      for (const activity of list(room.activities)) {
        const code = readCode(activity.activityCode);
        const other = code.event === "other" || !code.r;
        const groups = list(activity.childActivities).map((c) => ({ n: readCode(c.activityCode).g, ...when(local, c), staff: roles.get(c.id) || {} }))
          .sort((a, b) => a.n - b.n);
        if (roles.has(activity.id)) groups.unshift({ n: 0, ...when(local, activity), staff: roles.get(activity.id) });
        acts.push({
          code: String(activity.activityCode),
          event: other ? "" : code.event,
          round: code.r,
          attempt: code.a,
          title: other ? String(activity.name) : `${EVENTS[code.event] || code.event} · Round ${code.r}${code.a ? ` · Attempt ${code.a}` : ""}`,
          venue: String(venue.name),
          room: String(room.name),
          ...when(local, activity),
          rules: other ? [] : rounds.get(`${code.event}-r${code.r}`) || [],
          groups,
        });
      }
    }
  }
  if (!acts.length) throw new Error("This competition has no schedule on the WCA website yet.");
  acts.sort((a, b) => a.from - b.from || a.to - b.to);
  return { v: 1, id: wcif.id, name: wcif.name, shortName: String(wcif.shortName || ""), at, people, acts };
}

// loadPlan reads the stored schedule, or returns null.
export function loadPlan(storage) {
  try {
    const plan = JSON.parse(storage.getItem(PLAN));
    return plan?.v === 1 ? plan : null;
  } catch {
    return null;
  }
}

// ---- Which group a scramble set belongs to ----

const same = (text) => String(text).replaceAll("|", "/").split(/\s+/).filter(Boolean).join(" "); // as oneLine in organizer.go

// sameName compares competition names without accents and capitals: TNoodle may leave the accents out.
const plain = (text) => same(text).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const sameName = (a, b) => plain(a) === plain(b);

export const isFor = (plan, competition) => !!plan && same(plan.name) === same(competition);

// letterOf gives the letters of a group's set: 1 is A, 26 is Z, 27 is AA. numberOf turns the name of a set back into that number.
export const letterOf = (n) => (n > 26 ? letterOf(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(65 + ((n - 1) % 26));
export function numberOf(name) {
  const [, attempt, letters] = plainName(name).match(/^(?:Attempt (\d+)|Set ([A-Z]+))$/) || [];
  return attempt ? Number(attempt) : [...(letters || "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
}

// plainName: TNoodle writes "Set A Attempt 1" where the list of Scramble Organizer has "Attempt 1".
export const plainName = (name) => name.replace(/^Set A (?=Attempt \d+$)/, "");

// findGroup returns { act, group } for a set of the passcode list, or null when it is not certain.
// Scramble Organizer gives Set A to group 1, Set B to group 2, and so on. Fewest Moves and
// Multiple Blindfolded have one set for each attempt: then group is null, and everyone in act has that set.
export function findGroup(plan, competition, set) {
  if (!isFor(plan, competition)) return null;
  const n = numberOf(set.name);
  if (!n) return null;
  const attempt = /Attempt/.test(set.name) ? n : 0;

  let found = plan.acts
    .filter((act) => act.event && EVENTS[act.event] === set.round.event && act.round === set.round.round && act.attempt === attempt)
    .flatMap((act) => (attempt ? [{ act, group: null }] : act.groups.filter((g) => g.n === n).map((group) => ({ act, group }))));
  if (found.length > 1) found = found.filter(({ act }) => same(act.venue) === same(set.round.venue) && same(act.room) === same(set.round.room));
  return found.length === 1 ? found[0] : null;
}

// ---- Who is in a group ----

// staffOf returns { role: [name] }. Without a group it takes everyone in the round.
export function staffOf(plan, act, group) {
  const out = {};
  for (const g of group ? [group] : act.groups) {
    for (const [role, indexes] of Object.entries(g.staff)) out[role] = [...new Set([...(out[role] || []), ...indexes])];
  }
  return Object.fromEntries(Object.entries(out).map(([role, indexes]) => [role, indexes.map((i) => plan.people[i])]));
}

// splitName separates "Name (ชื่อ)" into the name and the local name.
export function splitName(name) {
  const [, latin, local] = name.match(/^(.*?)\s*\((.*)\)$/) || [];
  return latin ? { name: latin, local } : { name, local: "" };
}

const initial = (name) => {
  const words = splitName(name).name.split(/\s+/);
  return words.length > 1 ? `${words[0]} ${words.at(-1)[0]}.` : words[0];
};

// shortNames returns a function that shortens "Ann Marie Lee" to "Ann L.", unless someone else would get the same.
export function shortNames(plan) {
  const count = new Map();
  for (const name of plan.people) count.set(initial(name), (count.get(initial(name)) || 0) + 1);
  return (name) => (count.get(initial(name)) > 1 ? splitName(name).name : initial(name));
}
