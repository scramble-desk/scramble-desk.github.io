// Puts the stored sets in the order of the newest schedule each time the list is opened, without any page code.
// The stored list never changes for this, so every tick keeps its set when the groups change.
import { BY_ATTEMPT, EVENTS, findGroup, isFor, letterOf, numberOf, plainName } from "./wcif.js";

const roundOf = (act) => `${EVENTS[act.event]} Round ${act.round}`;
const isGrouped = (act) => !BY_ATTEMPT.includes(act.event) && act.groups.some((g) => g.n);

// labelOf names a set without its passcode: "Clock Round 1 Set E".
export const labelOf = (event, round, name) => `${event} Round ${round} ${plainName(name)}`;

// lacksOf returns what has no passcode in a round of the schedule: [{ n, who, set, group }].
// have holds the labels of the sets with a passcode. Without groups on the website n is 0, for the whole round.
export function lacksOf(act, have) {
  if (!EVENTS[act.event]) return [];
  const wanted = act.attempt ? [{ n: act.attempt, who: `Attempt ${act.attempt}`, set: `Attempt ${act.attempt}`, group: null }]
    : isGrouped(act) ? act.groups.filter((g) => g.n).map((group) => ({ n: group.n, who: `Group ${group.n}`, set: `Set ${letterOf(group.n)}`, group }))
      : [];
  if (!wanted.length) return [...have].some((label) => label.startsWith(`${roundOf(act)} `)) ? [] : [{ n: 0, who: "", set: "", group: null }];
  return wanted.filter((w) => !have.has(`${roundOf(act)} ${w.set}`));
}

// layout returns { groups, have, sections }.
// groups: for each set its { act, group } in plan, or null when that is not certain.
// section: { act, event, round, date, time, venue, room, sets, lacks, rs, placed }, in the order to open them.
// sets has only those with a passcode. rs are the indexes in data.rounds that belong to it.
// placed is false for sets that no group needs: they come last, and are never the next one.
export function layout(plan, data, sets) {
  const groups = sets.map((s) => findGroup(plan, data.competition, s));
  const coded = sets.filter((s) => s.code);
  const have = new Set(coded.map((s) => labelOf(s.round.event, s.round.round, s.name)));
  const sections = isFor(plan, data.competition) ? fromPlan(plan, data, coded, groups, have) : [];
  return { groups, have, sections: sections.some((x) => x.placed && x.sets.length) ? sections : fromList(data, sets) };
}

function fromPlan(plan, data, coded, groups, have) {
  const left = new Set(coded);
  const sections = plan.acts.filter((act) => EVENTS[act.event]).map((act) => {
    const sets = coded.filter((s) => groups[s.id]?.act === act);
    for (const s of sets) left.delete(s);
    sets.sort((a, b) => (groups[a.id].group?.n || 0) - (groups[b.id].group?.n || 0) || a.id - b.id);
    return { act, event: EVENTS[act.event], round: act.round, date: act.date, time: act.start, venue: act.venue, room: act.room, sets, lacks: lacksOf(act, have), rs: [], placed: true };
  });
  const isPlace = (x, r) => x.venue === r.venue && x.room === r.room;

  // A round without groups on the website keeps all its sets. So does one with the same group in two places: the page then warns.
  for (const s of left) {
    const n = numberOf(s.name);
    const fits = (act) => (act.attempt ? act.attempt === n : !isGrouped(act) || act.groups.some((g) => g.n === n));
    const open = sections.filter((x) => x.event === s.round.event && x.round === s.round.round && fits(x.act));
    const section = open.find((x) => isPlace(x, s.round)) || open[0];
    if (!section) continue;
    section.sets.push(s);
    left.delete(s);
  }

  data.rounds.forEach((r, i) => {
    const same = sections.filter((x) => x.event === r.event && x.round === r.round);
    for (const x of same) if (same.length === 1 || x.sets.some((s) => s.r === i) || (!r.sets.length && isPlace(x, r) && x.date === r.date && x.time === r.time)) x.rs.push(i);
  });

  for (const s of left) {
    let section = sections.find((x) => !x.placed && x.event === s.round.event && x.round === s.round.round);
    if (!section) sections.push(section = { act: null, event: s.round.event, round: s.round.round, date: "", time: "", venue: "", room: "", sets: [], lacks: [], rs: [], placed: false });
    section.sets.push(s);
    if (!section.rs.includes(s.r)) section.rs.push(s.r);
  }
  return sections;
}

// fromList is for a list without a schedule: the order in which it was pasted.
function fromList(data, sets) {
  return data.rounds.map(({ event, round, date, time, venue, room, extra }, i) => {
    const mine = sets.filter((s) => s.r === i);
    const lacks = extra ? [] : mine.filter((s) => !s.code).map((s) => ({ n: numberOf(s.name), who: s.name, set: s.name, group: null }));
    return { act: null, event, round, date, time, venue, room, sets: mine.filter((s) => s.code), lacks, rs: [i], placed: !extra };
  }).filter((x) => x.sets.length || x.lacks.length).sort((a, b) => b.placed - a.placed);
}

// openLacks leaves out the groups that got a backup set. used is data.used.
export const openLacks = (section, used = []) => section.lacks.filter((l) => !used.some((u) => u.n === l.n && section.rs.includes(u.r)));
