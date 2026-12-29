// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { listBackups, listSets, parsePasscodes } from "./core.js";
import { findGroup, readWcif } from "./wcif.js";
import { addBackup, allCodes, arrange, isTnoodle, oddCodes, readTnoodle, summary } from "./tnoodle.js";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const text = read("./testdata/tnoodle.txt"); // made-up passcodes in the form of TNoodle's file
const planWith = (change = () => {}) => { const w = JSON.parse(read("./testdata/wcif.json")); change(w, w.schedule.venues[0].rooms[0].activities); return readWcif(w, 0); };
const plan = planWith();
const names = (data) => listSets(data).map((s) => `${s.round.extra ? "extra " : ""}${s.round.event} R${s.round.round} ${s.name} ${s.code}`);

test("knows TNoodle's file from a list of Scramble Organizer", () => {
  assert.ok(isTnoodle(text) && isTnoodle("\uFEFF" + text.replaceAll("\n", "\r\n")));
  assert.ok(!isTnoodle(read("./testdata/passcodes.txt")) && !isTnoodle("") && !isTnoodle("hello"));
});

test("puts the sets in the order of the schedule and keeps the one without a group", () => {
  const data = arrange(plan, readTnoodle(text.replaceAll("\n", "\r\n")));
  assert.deepEqual(names(data), ["2x2x2 R1 Set A p222a", "3x3x3 R1 Set A p333a", "3x3x3 R1 Set B p333b", "3x3x3 Fewest Moves R1 Attempt 1 pfm1", "extra 3x3x3 R1 Set C p333c"]);
  assert.deepEqual(summary(data, plan), { planned: 4, missing: [], extra: ["3x3x3 Round 1 Set C"], backup: 0, odd: ["3x3x3 Fewest Moves Round 1 Attempt 1"] });
});

test("gives the same as Scramble Organizer for the same competition", () => {
  const organizer = parsePasscodes(read("./testdata/passcodes.txt"));
  const same = arrange(plan, readTnoodle(text.replace(/^.*Set C.*\n/m, "").replace("pfm1", "")));
  assert.deepEqual({ ...same, competition: "" }, { ...organizer, competition: "" });
  assert.deepEqual(listSets(same).map((s) => findGroup(plan, same.competition, s)?.act.code), ["222-r1", "333-r1", "333-r1", "333fm-r1-a1"]);
});

test("the order of the lines does not matter", () => {
  const lines = text.trim().split("\n");
  const turned = [...lines.slice(0, 9), ...lines.slice(9).reverse()].join("\n");
  assert.deepEqual(arrange(plan, readTnoodle(turned)), arrange(plan, readTnoodle(text)));
});

test("says which scheduled sets have no passcode", () => {
  const data = arrange(plan, readTnoodle(text.replace(/^.*Set B.*\n/m, "").replace(/^.*Fewest.*\n/m, "")));
  assert.deepEqual(summary(data, plan).missing, ["3x3x3 Round 1 Set B", "3x3x3 Fewest Moves Round 1 Attempt 1"]);
});

test("lists the sets of a round that has no groups on the website yet", () => {
  const data = arrange(planWith((w, acts) => { acts[2].childActivities = []; }), readTnoodle(text));
  assert.deepEqual(names(data).slice(1, 4), ["3x3x3 R1 Set A p333a", "3x3x3 R1 Set B p333b", "3x3x3 R1 Set C p333c"]);
});

test("Multiple Blindfolded has one set for each attempt", () => {
  const multi = planWith((w, acts) => { acts[0].activityCode = "333mbf-r1-a2"; });
  const data = arrange(multi, readTnoodle(text.replace(/3x3x3 Fewest.*/, "3x3x3 Multiple Blindfolded Round 1 Scramble Set A Attempt 1: m1\n3x3x3 Multiple Blindfolded Round 1 Scramble Set A Attempt 2: m2")));
  assert.deepEqual(names(data).slice(3), ["3x3x3 Multiple Blindfolded R1 Attempt 2 m2", "extra 3x3x3 R1 Set C p333c", "extra 3x3x3 Multiple Blindfolded R1 Set A Attempt 1 m1"]);
});

test("knows Face Turning Octahedron, an event from 2027", () => {
  const fto = planWith((w, acts) => { acts[0].activityCode = "fto-r1"; });
  const data = arrange(fto, readTnoodle(text.replace(/3x3x3 Fewest.*/, "Face Turning Octahedron Round 1 Scramble Set A: pfto")));
  assert.ok(listSets(data).some((s) => s.round.event === "Face Turning Octahedron" && s.code === "pfto"));
});

test("refuses another competition, no schedule and damaged files", () => {
  assert.throws(() => arrange(null, readTnoodle(text)), /needs the schedule/);
  assert.throws(() => arrange(plan, readTnoodle(text.replace("Test Open", "Other Open"))), /are for “Other Open”/);
  assert.throws(() => arrange(planWith((w, acts) => { acts.splice(0, 3); }), readTnoodle(text)), /No set of this file/);
  assert.throws(() => readTnoodle("SECRET SCRAMBLE SET PASSCODES\nTest Open\n"), /no passcodes/);
  assert.throws(() => readTnoodle(text + "3x3x3 Round 1 Scramble Set A: other\n"), /twice/);
  assert.throws(() => readTnoodle(text + "3x3x3 Round 1 Scramble Set A (1): other\n"), /does not know the set/);
});

test("adds the sets of a backup file with any name", () => {
  const data = arrange(plan, readTnoodle(text));
  const spare = readTnoodle("SECRET SCRAMBLE SET PASSCODES\nSpare sets\n\n3x3x3 Round 2 Scramble Set A: b3\n3x3x3 Round 1 Scramble Set B: b2\n3x3x3 Round 1 Scramble Set A: b1\nClock Round 1 Scramble Set A: bc\n3x3x3 Fewest Moves Round 1 Scramble Set A Attempt 1: bf\n");
  const full = addBackup(data, spare);
  assert.equal(full.backup.name, "Spare sets");
  assert.deepEqual(listBackups(full, "3x3x3").map((s) => [s.round.round, s.name, s.code]), [[1, "Set A", "b1"], [1, "Set B", "b2"], [2, "Set A", "b3"]]);
  assert.deepEqual(listBackups(full, "3x3x3 Fewest Moves").map((s) => s.name), ["Set A Attempt 1"]);
  assert.equal(summary(full, plan).backup, 4, "Clock is not at this competition");
  assert.throws(() => addBackup(data, readTnoodle(text)), /same passcodes/);
  assert.throws(() => addBackup(data, readTnoodle("SECRET SCRAMBLE SET PASSCODES\nX\nClock Round 1 Scramble Set A: bc")), /no sets for the events/);
});

test("finds what is missing when the end of a list was not copied", () => {
  const list = read("./testdata/passcodes.txt");
  const cut = parsePasscodes(list.slice(0, list.indexOf("3x3x3 Round 1 Set B")));
  const { planned, missing, extra } = summary(cut, plan);
  assert.deepEqual([planned, missing, extra], [4, ["3x3x3 Round 1 Set B", "3x3x3 Fewest Moves Round 1 Attempt 1"], []]);
  const other = planWith((w) => { w.name = "Other Open"; });
  for (const p of [null, other]) assert.deepEqual([summary(cut, p).planned, summary(cut, p).missing], [2, []], "only the schedule knows what is missing");
});

test("finds a passcode that was cut off", () => {
  const codes = (...all) => all.map((code, i) => ({ label: `${i}`, code }));
  assert.deepEqual(oddCodes(codes("a2b3c4d5", "k7m8n9p2", "q3r4")), ["2"]);
  assert.deepEqual(oddCodes(codes("q3r4", "k7m8n9p2")), ["0"], "the shorter one of two");
  assert.deepEqual(oddCodes(codes("q3r4"), codes("a2b3c4d5", "k7m8n9p2", "q3r4")), ["0"], "a new one among those in use");
  assert.deepEqual([oddCodes([]), oddCodes(codes("a2b3c4d5", "k7m8n9p2"))], [[], []]);

  const data = parsePasscodes(read("./testdata/passcodes-backup.txt"));
  assert.ok(allCodes(data).every((s) => s.code), "a set without a passcode is missing, not cut off");
  assert.deepEqual(summary(data).odd, ["BACKUP 3x3x3 Fewest Moves Round 1 Attempt 1"]);
});
