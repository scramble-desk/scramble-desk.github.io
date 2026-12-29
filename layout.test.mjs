// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { listBackups, listSets, newLock, parsePasscodes, seal, useBackup, usedBackups } from "./core.js";
import { arrange, readTnoodle } from "./tnoodle.js";
import { letterOf, numberOf, readWcif } from "./wcif.js";
import { lacksOf, layout, openLacks } from "./layout.js";
import { apply, compare, compareBackup, fromList, fromTnoodle, kindOf } from "./add.js";

const HOUR = 3600000, START = Date.parse("2027-01-02T02:00:00Z");
const act = (code, hour, groups = [], first = 1) => {
  const at = (h) => new Date(START + h * HOUR).toISOString();
  return { activityCode: code, name: code, startTime: at(hour), endTime: at(hour + 1), childActivities: Array.from({ length: groups }, (_, i) => ({ activityCode: `${code}-g${i + first}`, name: "", startTime: at(hour + i / groups), endTime: at(hour + (i + 1) / groups), childActivities: [] })) };
};
const planOf = (...rooms) => readWcif({ id: "Test2027", name: "Test 2027", persons: [], events: [], schedule: { venues: [{ name: "Hall", timezone: "Asia/Bangkok", rooms: rooms.map((activities, i) => ({ name: `Room ${i + 1}`, activities })) }] } }, 0);
const fileOf = (title, ...lines) => readTnoodle(`SECRET SCRAMBLE SET PASSCODES\n${title}\n\n${lines.join("\n")}`);
const some = (event, round, letters, code = "p") => [...letters].map((l) => `${event} Round ${round} Scramble Set ${l}: ${code}-${event}-${round}-${l}`);
const FILE = [...some("Clock", 1, "ABCD"), ...some("2x2x2", 1, "AB")];
const before = planOf([act("clock-r1", 0, 4), act("222-r1", 1, 2)]);
const listOf = (...lines) => arrange(before, fileOf("Test 2027", ...lines));

// show writes the sections: "Clock 1: ABCD", what lacks after a "-", and "loose" for sets that no group needs.
const show = (plan, data) => layout(plan, data, listSets(data)).sections.map((x) => `${x.placed ? "" : "loose "}${x.event} ${x.round}: ${x.sets.map((s) => s.name.replace("Set ", "")).join("")}${openLacks(x, data.used).map((l) => ` -${l.who || "all"}`).join("")}`);

test("letters and numbers of groups go both ways, also after Z", () => {
  assert.deepEqual([1, 26, 27, 52, 53].map(letterOf), ["A", "Z", "AA", "AZ", "BA"]);
  for (const n of [1, 26, 27, 52, 53, 702]) assert.equal(numberOf(`Set ${letterOf(n)}`), n);
  assert.deepEqual(["Attempt 2", "Set A Attempt 3", "Set B Attempt 1", "Set 1"].map(numberOf), [2, 3, 0, 0]);
});

test("nothing moves when the groups stay the same", () => {
  assert.deepEqual(show(before, listOf(...FILE)), ["Clock 1: ABCD", "2x2x2 1: AB"]);
});

test("a new group lacks a passcode", () => {
  assert.deepEqual(show(planOf([act("clock-r1", 0, 5), act("222-r1", 1, 2)]), listOf(...FILE)), ["Clock 1: ABCD -Group 5", "2x2x2 1: AB"]);
});

test("a spare set in the file takes the new group", () => {
  const data = listOf(...FILE, ...some("Clock", 1, "E"));
  assert.deepEqual(show(before, data), ["Clock 1: ABCD", "2x2x2 1: AB", "loose Clock 1: E"]);
  assert.deepEqual(show(planOf([act("clock-r1", 0, 5), act("222-r1", 1, 2)]), data), ["Clock 1: ABCDE", "2x2x2 1: AB"]);
});

test("a set without a group any more goes to the end, and so does a cancelled round", () => {
  assert.deepEqual(show(planOf([act("clock-r1", 0, 3), act("222-r1", 1, 2)]), listOf(...FILE)), ["Clock 1: ABC", "2x2x2 1: AB", "loose Clock 1: D"]);
  assert.deepEqual(show(planOf([act("222-r1", 1, 2)]), listOf(...FILE)), ["2x2x2 1: AB", "loose Clock 1: ABCD"]);
});

test("a new round lacks everything, and rounds follow the order of the schedule", () => {
  assert.deepEqual(show(planOf([act("clock-r1", 3, 4), act("222-r1", 1, 2), act("222-r2", 5, 1), act("333-r1", 6)]), listOf(...FILE)), ["2x2x2 1: AB", "Clock 1: ABCD", "2x2x2 2:  -Group 1", "3x3x3 1:  -all"]);
});

test("a round whose groups are not on the website keeps its sets", () => {
  assert.deepEqual(show(planOf([act("clock-r1", 0), act("222-r1", 1, 2)]), listOf(...FILE)), ["Clock 1: ABCD", "2x2x2 1: AB"]);
});

test("a round in two parts, or with the same groups in two rooms, loses no set", () => {
  assert.deepEqual(show(planOf([act("clock-r1", 0, 2), act("222-r1", 1, 2), act("clock-r1", 2, 2, 3)]), listOf(...FILE)), ["Clock 1: AB", "2x2x2 1: AB", "Clock 1: CD"]);
  const names = show(planOf([], [act("clock-r1", 0, 4), act("222-r1", 1, 2)], [act("clock-r1", 0, 4)]), listOf(...FILE)).join();
  assert.ok(names.includes("Clock 1: ABCD") && !names.includes("loose"), names);
});

test("without the right schedule the list stays as it was pasted", () => {
  const data = listOf(...FILE.slice(1), ...some("Clock", 1, "E"));
  assert.deepEqual(show(null, data), ["Clock 1: BCD -Set A", "2x2x2 1: AB", "loose Clock 1: E"]);
  assert.deepEqual(show({ ...before, name: "Other" }, data), show(null, data));
});

test("attempts lack a passcode one by one", () => {
  const plan = planOf([act("333fm-r1-a1", 0), act("333fm-r1-a2", 1), act("222-r1", 2, 2)]);
  const data = arrange(plan, fileOf("Test 2027", "3x3x3 Fewest Moves Round 1 Scramble Set A Attempt 1: f1", ...some("2x2x2", 1, "AB")));
  assert.deepEqual(show(plan, data), ["3x3x3 Fewest Moves 1: Attempt 1", "3x3x3 Fewest Moves 1:  -Attempt 2", "2x2x2 1: AB"]);
  const more = apply(data, compare(data, fromTnoodle(fileOf("Test 2027", "3x3x3 Fewest Moves Round 1 Scramble Set A Attempt 2: f2"))));
  assert.deepEqual(show(plan, more).slice(0, 2), ["3x3x3 Fewest Moves 1: Attempt 1", "3x3x3 Fewest Moves 1: Attempt 2"]);
});

test("a backup set fills only the group it was opened for", () => {
  const plan = planOf([act("clock-r1", 0, 5), act("222-r1", 1, 2)]);
  const plain = listOf(...FILE);
  const data = apply(plain, compareBackup(plain, fileOf("Spare", ...some("Clock", 1, "A", "b"))));
  assert.ok(useBackup(data, 0, 0));
  assert.match(show(plan, data)[0], /-Group 5/, "used for extra attempts of another group");
  assert.ok(useBackup(data, 0, 0, 5, 1) && !useBackup(data, 0, 0, 5, 2));
  assert.equal(show(plan, data)[0], "Clock 1: ABCD");
  assert.equal(usedBackups(data).length, 1);
});

test("adding passcodes keeps the ticks, times and passcodes there are", () => {
  const data = Object.assign(listOf(...FILE), { done: [0, 1], times: { 0: 5 }, last: { id: 1 } });
  const found = compare(data, fromTnoodle(fileOf("Test 2027", ...some("Clock", 1, "ABCDE", "new"), ...some("2x2x2", 1, "AB"))));
  assert.deepEqual([found.added, found.changed, found.kept].map((x) => x.map((s) => s.name)), [["Set E"], ["Set C", "Set D"], ["Set A", "Set B"]]);

  const [old, added, replaced] = [listSets(data), apply(data, found), apply(data, found, true)];
  for (const next of [added, replaced]) {
    assert.deepEqual([next.done, next.times, next.last], [data.done, data.times, data.last]);
    assert.deepEqual(listSets(next).slice(0, old.length).map((s) => [s.id, s.round.event, s.name]), old.map((s) => [s.id, s.round.event, s.name]));
  }
  const codes = (d) => listSets(d).map((s) => s.code.split("-")[0]).join(" ");
  assert.equal(codes(added), "p p p p p p new");
  assert.equal(codes(replaced), "p p new new p p new", "opened sets keep theirs");
  assert.equal(listSets(data).length, 6, "the list itself was not changed");
  assert.deepEqual(show(planOf([act("clock-r1", 0, 5), act("222-r1", 1, 2)]), added), ["Clock 1: ABCDE", "2x2x2 1: AB"]);
});

test("a set that was stored without a passcode gets one in its place", () => {
  const data = listOf(...FILE.slice(1));
  const more = apply(data, compare(data, fromTnoodle(fileOf("Test 2027", ...FILE))));
  assert.deepEqual([listSets(more).length, listSets(more)[0].code], [6, "p-Clock-1-A"]);
  const again = compare(more, fromTnoodle(fileOf("Test 2027", ...FILE)));
  assert.deepEqual(again, { added: [], changed: [], kept: [], backup: null });
});

test("knows what a file holds from its text", async () => {
  const read = (name) => readFileSync(new URL(`./testdata/${name}`, import.meta.url), "utf8");
  const windows = (text) => "\uFEFF" + text.replaceAll("\n", "\r\n");
  assert.equal(kindOf(read("passcodes-locked.txt")), "locked");
  assert.equal(kindOf(await seal(await newLock("a"), {})), "locked", "from another phone");
  for (const text of [read("tnoodle.txt"), windows(read("tnoodle.txt"))]) assert.equal(kindOf(text), "tnoodle");
  for (const text of [read("passcodes.txt"), windows(read("passcodes-backup.txt"))]) assert.equal(kindOf(text), "list");
  for (const text of ["", "hello", "{}", "1", "null", "[1]", '{"a":', read("wcif.json"), "\n3x3x3 Round 1 Set A: x"]) assert.equal(kindOf(text), "", text.slice(0, 20));
});

test("takes a list of Scramble Organizer or a delegate, with its backup sets", () => {
  const data = listOf(...FILE);
  const list = parsePasscodes("Scramble checklist v2: Test 2027\n\n2027-01-02 09:00 | Hall | Room 1\nClock Round 1 Set E: e\n\nBackup sets | Spare\nClock Round 1 Set A: b\nSkewb Round 1 Set A: c");
  const more = apply(data, compare(data, fromList(list)));
  assert.deepEqual([listSets(more).at(-1).code, listBackups(more, "Clock").map((s) => s.code), more.backup.sets.length], ["e", ["b"], 1]);
});

test("a second file of backup sets is added to the first", () => {
  const plain = listOf(...FILE);
  const one = apply(plain, compareBackup(plain, fileOf("Spare", ...some("Clock", 1, "A", "b"))));
  useBackup(one, 0, 0);
  const two = apply(one, compareBackup(one, fileOf("Extra", ...some("Clock", 1, "A", "c"))));
  useBackup(two, 1, 0);
  assert.deepEqual(listBackups(two, "Clock").map((s) => [s.id, s.from]), [[0, "Spare"], [1, "Extra"]]);
  assert.deepEqual(usedBackups(two).map((u) => u.from), [undefined, "Extra"]);
  assert.throws(() => compareBackup(two, fileOf("Extra", ...some("Clock", 1, "A", "c"))), /already on this phone/);
  assert.throws(() => compareBackup(two, fileOf("X", ...FILE)), /same passcodes/);
  assert.throws(() => compareBackup(two, fileOf("X", ...some("Skewb", 1, "A"))), /no sets for the events/);
  assert.throws(() => compare(two, fromTnoodle(fileOf("Test 2027", ...some("Clock", 1, "A", "c")))), /are the backup passcodes/);
});

test("refuses the passcodes of another competition", () => {
  const data = listOf(...FILE);
  const file = fromTnoodle(fileOf("Tést", ...FILE));
  assert.throws(() => compare(data, file), /are for “Tést”/);
  assert.equal(compare(data, file, ["Test"]).added.length, 0, "the short name is fine");
});

test("the schedule page sees what lacks from the names alone", () => {
  const { have } = layout(before, listOf(...FILE), listSets(listOf(...FILE)));
  assert.ok(![...have].some((name) => name.includes("p-")));
  assert.deepEqual(lacksOf(planOf([act("clock-r1", 0, 5)]).acts[0], have).map((l) => l.who), ["Group 5"]);
  assert.deepEqual(lacksOf(planOf([act("other-lunch", 0)]).acts[0], have), []);
});
