// Reads the passcode file that TNoodle makes, and puts its sets in the order of the schedule.
// The result has the same shape as parsePasscodes in core.js gives for a list from Scramble Organizer.
import { listSets } from "./core.js";
import { labelOf, layout } from "./layout.js";
import { BY_ATTEMPT, EVENTS, letterOf, sameName } from "./wcif.js";

const FIRST_LINE = "SECRET SCRAMBLE SET PASSCODES"; // passcodeTemplate.txt in thewca/tnoodle; the competition's name follows
const SET = /^(.+) Round (\d+) Scramble Set ([A-Z]+)(?: Attempt (\d+))?$/;

const linesOf = (text) => text.replace(/^\uFEFF/, "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

export const isTnoodle = (text) => linesOf(text)[0] === FIRST_LINE;

// readTnoodle returns { title, sets: [{ event, round, letter, attempt, code }] }. Its Errors can be shown to the user.
export function readTnoodle(text) {
  const [, title, ...lines] = linesOf(text);
  const sets = [];
  for (const line of lines) {
    const [name, ...rest] = line.split(":");
    if (!rest.length) continue; // the advice at the top
    const m = name.trim().match(SET);
    if (!m) {
      if (/ Round \d+ /.test(name)) throw new Error(`This page does not know the set “${name.trim()}”. Use “Copy passcodes” in Scramble Organizer instead.`);
      continue;
    }
    const set = { event: m[1], round: Number(m[2]), letter: m[3], attempt: Number(m[4] || 0), code: rest.join(":").trim() };
    if (sets.some((s) => s.event === set.event && s.round === set.round && s.letter === set.letter && s.attempt === set.attempt)) {
      throw new Error(`“${name.trim()}” is in the file twice. Copy the whole file again.`);
    }
    sets.push(set);
  }
  if (!title || !sets.length) throw new Error("There are no passcodes in this text. Copy the whole file, from its first line to its last.");
  return { title, sets };
}

export const nameOf = (s) => (s.attempt ? `Set ${s.letter} Attempt ${s.attempt}` : `Set ${s.letter}`);
const inOrder = (a, b) => a.round - b.round || a.letter.length - b.letter.length || (a.letter < b.letter ? -1 : a.letter > b.letter ? 1 : a.attempt - b.attempt);

// arrange gives every set of file its place in the schedule. Group 1 has Set A, group 2 has Set B, and so on.
// A set without a place is not left out: it goes to a round with extra: true at the end.
export function arrange(plan, file) {
  if (!plan) throw new Error("This page needs the schedule to sort TNoodle’s file. Load the competition in “Schedule and groups”, then try again.");
  if (![plan.name, plan.shortName].some((name) => name && sameName(name, file.title))) {
    throw new Error(`These passcodes are for “${file.title}”, but the schedule is for “${plan.name}”.`);
  }

  const left = new Set(file.sets);
  const used = new Set();
  const take = (sets) => { for (const s of sets) used.add(s); return sets; };
  const rounds = [];
  for (const act of plan.acts) {
    const event = EVENTS[act.event];
    if (!event) continue;
    const mine = file.sets.filter((s) => s.event === event && s.round === act.round).sort(inOrder);
    let sets;
    if (BY_ATTEMPT.includes(act.event)) {
      const byAttempt = mine.filter((s) => s.letter === "A" && s.attempt && (!act.attempt || s.attempt === act.attempt));
      sets = take(byAttempt).map((s) => ({ name: `Attempt ${s.attempt}`, code: s.code }));
      if (!sets.length && act.attempt) sets = [{ name: `Attempt ${act.attempt}`, code: "" }];
    } else {
      const groups = act.groups.filter((g) => g.n);
      const isAlone = plan.acts.filter((a) => a.event === act.event && a.round === act.round).length === 1;
      sets = groups.length
        ? groups.map((g) => {
          const letter = letterOf(g.n);
          const [found] = take(mine.filter((s) => s.letter === letter && !s.attempt));
          return { name: `Set ${letter}`, code: found?.code || "" };
        })
        : isAlone ? take(mine).map((s) => ({ name: nameOf(s), code: s.code })) : []; // no groups on the website yet
    }
    if (sets.length) rounds.push({ date: act.date, time: act.start, venue: act.venue, room: act.room, event, round: act.round, sets });
  }
  if (!rounds.length) throw new Error("No set of this file is in the schedule. Update the schedule, then try again.");

  for (const s of used) left.delete(s);
  for (const s of [...left].sort((a, b) => (a.event < b.event ? -1 : a.event > b.event ? 1 : inOrder(a, b)))) {
    let round = rounds.find((r) => r.extra && r.event === s.event && r.round === s.round);
    if (!round) rounds.push(round = { date: "", time: "", venue: "", room: "", event: s.event, round: s.round, extra: true, sets: [] });
    round.sets.push({ name: nameOf(s), code: s.code });
  }
  return { competition: plan.name, rounds, done: [] };
}

// addBackup returns data with the backup sets of another TNoodle file, for the events of the competition.
export function addBackup(data, file) {
  const codes = new Set(data.rounds.flatMap((r) => r.sets.map((s) => s.code)).filter(Boolean));
  if (file.sets.some((s) => codes.has(s.code))) throw new Error("This file has the same passcodes as the main one. Use the file of the backup scrambles.");
  const events = [...new Set(data.rounds.map((r) => r.event))];
  const sets = events.flatMap((event) => file.sets.filter((s) => s.event === event).sort(inOrder))
    .map((s) => ({ event: s.event, round: s.round, name: nameOf(s), code: s.code }));
  if (!sets.length) throw new Error("This file has no sets for the events of the competition.");
  return { ...data, backup: { name: file.title, sets }, used: [] };
}

// summary counts what the user should check before the passcodes are stored. With the schedule of the competition
// it also finds the groups that the list does not have.
export function summary(data, plan) {
  const { sections } = layout(plan, data, listSets(data));
  const placed = sections.filter((x) => x.placed);
  const nameOf = (x, set) => labelOf(x.event, x.round, set).trim();
  const missing = placed.flatMap((x) => x.lacks.map((l) => nameOf(x, l.set)));
  return {
    planned: placed.flatMap((x) => x.sets).length + missing.length,
    missing,
    extra: sections.filter((x) => !x.placed).flatMap((x) => x.sets.map((s) => nameOf(x, s.name))),
    backup: data.backup ? data.backup.sets.length : 0,
    odd: oddCodes(allCodes(data)),
  };
}

// allCodes lists every passcode with the name of its set: [{ label, code }].
export const allCodes = (data) => [
  ...listSets(data).map((s) => ({ label: labelOf(s.round.event, s.round.round, s.name), code: s.code })),
  ...(data.backup?.sets || []).map((s) => ({ label: `BACKUP ${labelOf(s.event, s.round, s.name)}`, code: s.code })),
].filter((s) => s.code);

// oddCodes returns the names of the passcodes that are not as long as most of all. TNoodle makes them all equally long,
// so such a one was cut off. With as many of one length as of another, the longer ones are taken for whole.
export function oddCodes(some, all = some) {
  const count = new Map();
  for (const { code } of all) count.set(code.length, (count.get(code.length) || 0) + 1);
  const [usual] = [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] || [];
  return some.filter((s) => s.code.length !== usual).map((s) => s.label);
}
