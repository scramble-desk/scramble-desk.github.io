// What was opened on this phone, for the schedule page, and how far the competition is from its schedule.
// app.js writes it without passcodes, so it is not encrypted: only the groups, and when their sets were opened.
import { isFor } from "./wcif.js";

export const PROGRESS = "scramble-checklist.progress"; // localStorage key
const MINUTE = 60000;
export const TOO_EARLY = 30; // minutes

const keyOf = (act, n) => [act.code, act.venue, act.room, n].join("|");

// partsOf returns what has a scramble set of its own: the groups, or the whole act for Fewest Moves and Multiple Blindfolded.
function partsOf(act) {
  if (!act.event) return [];
  if (act.attempt) return [{ act, key: keyOf(act, 0), from: act.from }];
  return act.groups.filter((g) => g.n).map((g) => ({ act, key: keyOf(act, g.n), from: g.from }));
}

// progressOf returns a Map from group to time, for the sets that have a passcode and a place in the schedule: [{ act, group, time }].
// time is null for a set that was not opened, and 0 when it is not known, such as after taking over a shift.
export const progressOf = (sets) => new Map(sets.map(({ act, group, time }) => [keyOf(act, group ? group.n : 0), time]));

// have: the names of the sets that have a passcode, see layout.js.
export function saveProgress(storage, competition, progress, have = []) {
  storage.setItem(PROGRESS, JSON.stringify({ v: 1, competition, sets: [...progress], have: [...have] }));
}

function load(storage, plan) {
  try {
    const stored = JSON.parse(storage.getItem(PROGRESS));
    return stored?.v === 1 && isFor(plan, stored.competition) ? stored : null;
  } catch {
    return null;
  }
}

// loadProgress returns that Map again. It is empty when nothing is stored for the competition of plan.
export const loadProgress = (storage, plan) => new Map(load(storage, plan)?.sets);

// loadHave returns the names as a Set. It is null when this phone has no passcodes for the competition of plan.
export function loadHave(storage, plan) {
  const have = load(storage, plan)?.have;
  return have?.length ? new Set(have) : null;
}

const isOpened = (progress, part) => (progress.get(part.key) ?? null) !== null;

// isOver tells whether every set of a round was opened. The last group may still be solving.
// A break is over when a set of a later round was opened, because the clock alone cannot tell.
export function isOver(plan, progress, act) {
  if (act.event) {
    const parts = partsOf(act);
    return parts.length > 0 && parts.every((p) => isOpened(progress, p));
  }
  return plan.acts.some((a) => a.date === act.date && a.venue === act.venue && a.from >= act.to && partsOf(a).some((p) => isOpened(progress, p)));
}

// atVenue moves a time so that toISOString writes it as the wall clock at the venue of act.
const atVenue = (act, time) => new Date(time + Date.parse(`${act.date}T${act.start}:00Z`) - act.from).toISOString();

const levelOf = (late) => (late <= -TOO_EARLY ? "early3" : late <= -15 ? "early2" : late <= -5 ? "early1" : late < 5 ? "ontime" : late < 15 ? "late1" : late < 30 ? "late2" : late < 60 ? "late3" : "late4");

// pace compares the last opened set with the schedule. It returns null when there is nothing to compare today, or
// { late, level, next, sync }: late in minutes (less than 0 is early), next the likely time of the next group,
// and sync when a set should have been opened long ago, so that other delegates may have done it.
export function pace(plan, progress, now) {
  const parts = plan.acts.filter((a) => atVenue(a, now).startsWith(a.date)).flatMap(partsOf).filter((p) => progress.has(p.key)).sort((a, b) => a.from - b.from);
  const opened = parts.filter((p) => isOpened(progress, p));
  const timed = opened.filter((p) => progress.get(p.key)).sort((a, b) => progress.get(b.key) - progress.get(a.key))[0];
  const untimed = opened.filter((p) => !progress.get(p.key)).at(-1);
  const isKnown = timed && !(untimed?.from > timed.from); // after taking over a shift, the times from before say nothing
  const last = isKnown ? timed : untimed;
  // A set before the last one was left out: it does not make the competition late.
  const next = last && parts.find((p) => !isOpened(progress, p) && p.from >= last.from && p.act.venue === last.act.venue && p.act.room === last.act.room);
  if (!next) return null;

  const waits = Math.round((now - next.from) / MINUTE);
  const was = isKnown ? Math.round((progress.get(last.key) - last.from) / MINUTE) : waits;
  const late = Math.max(was, waits);
  if (!isKnown && late < 5) return null;
  const level = levelOf(late);
  return { late, level, next: atVenue(next.act, next.from + late * MINUTE).slice(11, 16), sync: level === "late4" && waits - Math.max(was, 0) >= 30 };
}

// tooEarly returns in how many minutes a group starts if its set should not be opened yet, or 0.
// It does not ask again for each group while the competition already runs that early.
export function tooEarly(from, now, current) {
  const minutes = Math.round((from - now) / MINUTE);
  const known = current?.level === "early3" ? 15 - current.late : 0;
  return minutes >= TOO_EARLY && minutes > known ? minutes : 0;
}

export function duration(minutes) {
  if (minutes < 60) return `${minutes} min`;
  if (minutes >= 48 * 60) return `${Math.round(minutes / 1440)} days`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}
