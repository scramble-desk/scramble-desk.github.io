// Adds passcodes to a list that is already in use, without any page code.
// New sets go to the end of the stored list, so the numbers in data.done, data.times and data.last stay right.
import { isList, isLocked, listSets } from "./core.js";
import { labelOf } from "./layout.js";
import { plainName, sameName } from "./wcif.js";
import { isTnoodle, nameOf } from "./tnoodle.js";

// kindOf tells what a file holds: "locked", "tnoodle", "list" for the text of Scramble Organizer, or "" for something else.
export const kindOf = (text) => (isLocked(text) ? "locked" : isTnoodle(text) ? "tnoodle" : isList(text) ? "list" : "");

// fromTnoodle and fromList give { title, sets: [{ event, round, name, code }], backup }.
export const fromTnoodle = (file) => ({ title: file.title, sets: file.sets.map((s) => ({ event: s.event, round: s.round, name: plainName(nameOf(s)), code: s.code })) });
export const fromList = (list) => ({
  title: list.competition,
  sets: list.rounds.flatMap((r) => r.sets.map((s) => ({ event: r.event, round: r.round, name: plainName(s.name), code: s.code }))),
  backup: list.backup,
});

const label = (s) => labelOf(s.event, s.round, s.name);
const mainCodes = (data) => new Set(data.rounds.flatMap((r) => r.sets.map((s) => s.code)).filter(Boolean));
const newBackups = (data, backup) => {
  const codes = new Set((data.backup?.sets || []).map((s) => s.code));
  const events = new Set(data.rounds.map((r) => r.event));
  return backup.sets.filter((s) => s.code && events.has(s.event) && !codes.has(s.code));
};

// compare looks at what a file would change: { added, changed, kept, backup }.
// added: sets that have no passcode yet. changed: another passcode, and not opened yet. kept: another passcode, but opened.
// names are other names of the competition, such as the short one that TNoodle may use.
export function compare(data, file, names = []) {
  if (![data.competition, ...names].some((name) => name && sameName(name, file.title))) {
    throw new Error(`These passcodes are for “${file.title}”, not for “${data.competition}”. If they are backup sets, add them as backup.`);
  }
  const incoming = [...new Map(file.sets.filter((s) => s.code).map((s) => [label(s), s])).values()];
  const backups = new Set((data.backup?.sets || []).map((s) => s.code));
  if (incoming.length && incoming.every((s) => backups.has(s.code))) throw new Error("These are the backup passcodes, and they are already on this phone.");

  const mine = listSets(data);
  const out = { added: [], changed: [], kept: [], backup: null };
  for (const s of incoming) {
    const old = mine.filter((x) => labelOf(x.round.event, x.round.round, x.name) === label(s));
    if (!old.some((x) => x.code)) out.added.push(s);
    else if (old.some((x) => x.code && x.code !== s.code)) out[old.some((x) => data.done.includes(x.id)) ? "kept" : "changed"].push(s);
  }
  const spare = file.backup ? newBackups(data, file.backup) : [];
  if (spare.length) out.backup = { name: file.backup.name, sets: spare };
  return out;
}

// compareBackup does the same for a file of backup sets, which may have any name.
export function compareBackup(data, file) {
  const main = mainCodes(data);
  if (file.sets.some((s) => main.has(s.code))) throw new Error("This file has the same passcodes as the main one. Use the file of the backup scrambles.");
  const all = file.sets.map((s) => ({ event: s.event, round: s.round, name: nameOf(s), code: s.code }));
  const events = new Set(data.rounds.map((r) => r.event));
  if (!all.some((s) => events.has(s.event))) throw new Error("This file has no sets for the events of the competition.");
  const sets = newBackups(data, { sets: all });
  if (!sets.length) throw new Error("These backup passcodes are already on this phone.");
  return { added: [], changed: [], kept: [], backup: { name: file.title, sets } };
}

// apply returns a new list with what compare found. Only with isReplacing it changes passcodes, and never of an opened set.
export function apply(data, found, isReplacing = false) {
  const out = structuredClone(data);
  const mine = out.rounds.flatMap((round) => round.sets.map((set) => ({ round, set })));
  for (const s of isReplacing ? [...found.added, ...found.changed] : found.added) {
    const old = mine.filter(({ round, set }) => labelOf(round.event, round.round, set.name) === label(s));
    for (const { set } of old) set.code = s.code;
    if (old.length) continue;
    let round = out.rounds.slice(data.rounds.length).find((r) => r.event === s.event && r.round === s.round);
    if (!round) out.rounds.push(round = { date: "", time: "", venue: "", room: "", event: s.event, round: s.round, extra: true, sets: [] });
    round.sets.push({ name: s.name, code: s.code });
  }
  if (found.backup) {
    const { name, sets } = found.backup;
    out.backup ??= { name, sets: [] };
    out.used ??= [];
    out.backup.sets.push(...sets.map((s) => ({ ...s, ...(name !== out.backup.name && { from: s.from || name }) })));
  }
  return out;
}
