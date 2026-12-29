// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { listSets, parsePasscodes } from "./core.js";
import { PLAN, findGroup, isFor, loadPlan, readWcif, shortNames, splitName, staffOf } from "./wcif.js";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const wcif = (change = () => {}) => { const w = JSON.parse(read("./testdata/wcif.json")); change(w); return w; }; // made-up people
const room = (w) => w.schedule.venues[0].rooms[0];
const list = parsePasscodes(read("./testdata/passcodes.txt"));
const sets = listSets(list);
const find = (plan, set) => findGroup(plan, list.competition, set);

test("reads the schedule in the venue's own time, in order", () => {
  const plan = readWcif(wcif(), 5);
  assert.deepEqual([plan.id, plan.at], ["TestOpen2026", 5]);
  assert.deepEqual(plan.acts.map((a) => [a.date, a.start, a.end, a.title, a.groups.map((g) => g.n)]), [
    ["2026-03-01", "08:00", "09:00", "2x2x2 · Round 1", [1]],
    ["2026-03-01", "09:00", "10:00", "3x3x3 · Round 1", [1, 2]],
    ["2026-03-01", "12:00", "13:00", "Lunch", []],
    ["2026-03-02", "01:00", "02:00", "3x3x3 Fewest Moves · Round 1 · Attempt 1", [0, 1]],
  ]);
});

test("describes the rules of a round", () => {
  assert.deepEqual(readWcif(wcif(), 0).acts.map((a) => a.rules.join(" · ")), [
    "Ao5 · Limit 1:00.50 · No cutoff · Final",
    "Ao5 · Limit 10:00 for all attempts · Cutoff 0:45 in 2 attempts · Top 16 advance",
    "",
    "Mo3 · Cutoff 40 moves in 1 attempt · Final",
  ]);
  const next = (source) => readWcif(wcif((w) => { w.events[1].rounds[1].participationRuleset = source && { participationSource: source, reservedPlaces: null }; }), 0).acts[1].rules.at(-1);
  const cutoff = "Cutoff 0:45 in 2 attempts";
  assert.equal(next(null), cutoff, "a round before the last one is not a final");
  assert.equal(next({ type: "registrations" }), cutoff, "a Dual Round before the last one");
  assert.equal(next({ type: "round", roundId: "333-r1", resultCondition: { type: "percent", scope: "average", value: 75 } }), "Top 75% advance");
  assert.equal(next({ type: "round", roundId: "333-r1", resultCondition: { type: "resultAchieved", scope: "single", value: 1000 } }), cutoff);
});

test("says when two rounds decide together who advances", () => {
  const plan = readWcif(wcif((w) => {
    const [first, last] = w.events[1].rounds;
    const linkedRounds = ["333-r1", "333-r2"];
    w.events[1].rounds = [{ ...first, linkedRounds }, { ...first, id: "333-r2", linkedRounds }, { ...last, id: "333-r3", participationRuleset: {
      participationSource: { type: "linkedRounds", roundIds: linkedRounds, resultCondition: { type: "ranking", scope: "average", value: 12 } }, reservedPlaces: null,
    } }];
    room(w).activities.push({ ...room(w).activities.find((a) => a.activityCode === "333-r1"), id: 90, activityCode: "333-r2", childActivities: [] });
  }), 0);
  for (const code of ["333-r1", "333-r2"]) assert.equal(plan.acts.find((a) => a.code === code).rules.at(-1), "Top 12 from Rounds 1 and 2 advance");
});

test("each set finds its group and people", () => {
  const plan = readWcif(wcif(), 0);
  const found = sets.map((s) => find(plan, s));
  assert.deepEqual(found.map((f) => [f.act.code, f.group?.n ?? null, f.group?.start ?? null]), [
    ["222-r1", 1, "08:00"], ["333-r1", 1, "09:00"], ["333-r1", 2, "09:30"], ["333fm-r1-a1", null, null],
  ]);
  assert.deepEqual(staffOf(plan, found[1].act, found[1].group), {
    scrambler: ["Ann Marie Lee (แอน ลี)"], competitor: ["Bob Stone"], runner: ["Bob Smith"], dataentry: ["Dan Crew"],
  }, "without the person who left the competition");
  assert.deepEqual(staffOf(plan, found[3].act, null), { competitor: ["Bob Stone", "Bob Smith"] }, "an attempt has everyone in it");
});

test("a set that has no certain group gets none", () => {
  const [, a, b] = sets;
  assert.equal(findGroup(readWcif(wcif(), 0), "Another Open 2026", a), null, "another competition");
  assert.equal(find(null, a), null, "no schedule stored");
  const fewer = readWcif(wcif((w) => { room(w).activities[2].childActivities.shift(); }), 0);
  assert.equal(find(fewer, b), null, "the group is gone from the website");
  assert.equal(find(fewer, a).group.n, 1);
  assert.equal(find(readWcif(wcif(), 0), { ...a, round: { ...a.round, round: 2 } }), null, "another round");
  assert.equal(find(readWcif(wcif(), 0), { ...a, name: "Set AA" }), null);
});

test("the same group in two rooms is told apart by the room, or not at all", () => {
  const twice = (name) => readWcif(wcif((w) => { w.schedule.venues[0].rooms.push({ ...structuredClone(room(w)), name }); }), 0);
  assert.equal(find(twice("Side Room"), sets[1]).act.room, "Main Room");
  assert.equal(find(twice("Main Room"), sets[1]), null);
  assert.equal(find(twice("Side Room"), { ...sets[1], round: { ...sets[1].round, room: "Old name" } }), null);
});

test("a set follows its group when the time or the room's name changes", () => {
  const moved = readWcif(wcif((w) => { room(w).name = "New name"; for (const g of room(w).activities[2].childActivities) g.startTime = "2026-03-01T04:00:00Z"; }), 0);
  assert.equal(find(moved, sets[1]).group.start, "11:00");
});

test("compares competition names the way Scramble Organizer writes them", () => {
  assert.ok(isFor({ name: " A |  B " }, "A / B"));
  assert.ok(!isFor({ name: "Test Open 2025" }, "Test Open 2026"));
});

test("refuses what is not a competition with a schedule", () => {
  for (const bad of [null, {}, [], { error: "Not found" }, wcif((w) => { room(w).activities = []; })]) assert.throws(() => readWcif(bad, 0), Error);
});

test("loads the stored schedule, or nothing", () => {
  const store = (text) => ({ getItem: (key) => (key === PLAN ? text : null) });
  const plan = readWcif(wcif(), 1);
  assert.deepEqual(loadPlan(store(JSON.stringify(plan))), plan);
  for (const text of [null, "", "{", "null", '{"v":2}']) assert.equal(loadPlan(store(text)), null);
});

test("shortens names only when that stays clear", () => {
  const short = shortNames(readWcif(wcif(), 0));
  assert.equal(short("Ann Marie Lee (แอน ลี)"), "Ann L.");
  assert.equal(short("Bob Stone"), "Bob Stone", "there is another Bob S.");
  assert.deepEqual(splitName("Ann Marie Lee (แอน ลี)"), { name: "Ann Marie Lee", local: "แอน ลี" });
  assert.deepEqual(splitName("Prince"), { name: "Prince", local: "" });
});
