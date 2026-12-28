// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { EVENTS, readWcif } from "./wcif.js";
import { PROGRESS, duration, isOver, loadHave, loadProgress, pace, progressOf, saveProgress, tooEarly } from "./progress.js";
import { eventIcon, iconOf } from "./icons.js";
import { paceView } from "./views.js";

const MINUTE = 60000;
const at = (time) => Date.parse(`2027-01-02T${time}:00+07:00`);
const part = (code, start, end) => ({ activityCode: code, name: code, startTime: new Date(at(start)).toISOString(), endTime: new Date(at(end)).toISOString(), childActivities: [] });
const round = (code, start, end, ...groups) => ({ ...part(code, start, end), childActivities: groups.map((from, i) => part(`${code}-g${i + 1}`, from, groups[i + 1] || end)) });
const planOf = (...rooms) => readWcif({ id: "Test2027", name: "Test 2027", persons: [], events: [], schedule: { venues: [{ name: "Hall", timezone: "Asia/Bangkok", rooms: rooms.map((activities, i) => ({ name: `Room ${i + 1}`, activities })) }] } }, 0);

const DAY = [part("other-checkin", "08:00", "09:00"), round("fto-r1", "09:00", "10:00", "09:00", "09:20", "09:40"), part("other-lunch", "10:00", "11:00"), round("222-r1", "11:00", "11:40", "11:00", "11:20"), part("333fm-r1-a1", "13:00", "14:00"), part("other-awards", "15:00", "15:30")];
const plan = planOf(DAY);
const act = (code, p = plan) => p.acts.find((a) => a.code === code);

// made gives the sets of p in order of time: a number is minutes after the group's start, "?" an unknown time, null not opened.
function made(p, ...opened) {
  const sets = p.acts.filter((a) => a.event).flatMap((a) => (a.attempt ? [{ act: a, group: null }] : a.groups.map((group) => ({ act: a, group }))));
  const store = new Map();
  saveProgress({ setItem: (k, v) => store.set(k, v) }, p.name, progressOf(sets.map((s, i) => ({ ...s, time: typeof opened[i] === "number" ? (s.group || s.act).from + opened[i] * MINUTE : opened[i] === "?" ? 0 : null }))));
  return loadProgress({ getItem: (k) => store.get(k) }, p);
}
const paceAt = (time, ...opened) => { const p = pace(plan, made(plan, ...opened), at(time)); return p && `${p.level} ${p.late} ${p.next}${p.sync ? " sync" : ""}`; };

test("a round is over when all its sets were opened, a break when a later round began", () => {
  const over = (...opened) => plan.acts.filter((a) => isOver(plan, made(plan, ...opened), a)).map((a) => a.code);
  assert.deepEqual(over(), []);
  assert.deepEqual(over(0, 0), ["other-checkin"]);
  assert.deepEqual(over(0, 0, "?"), ["other-checkin", "fto-r1"]);
  assert.deepEqual(over(0, 0, 0, 0), ["other-checkin", "fto-r1", "other-lunch"]);
  assert.deepEqual(over(0, 0, 0, 0, 0, 0), ["other-checkin", "fto-r1", "other-lunch", "222-r1", "333fm-r1-a1"], "awards have no round after them");
});

test("a group that was added after the passcodes were pasted keeps the round open", () => {
  const progress = made(plan, 0, 0, 0);
  const more = structuredClone(plan);
  const groups = act("fto-r1", more).groups;
  groups.push({ ...groups[2], n: 4 });
  assert.ok(isOver(plan, progress, act("fto-r1")) && !isOver(more, progress, act("fto-r1", more)));
});

test("each level begins at its minute", () => {
  const level = (minutes) => paceAt("08:00", minutes).split(" ")[0];
  assert.deepEqual([-31, -30, -29, -15, -14, -5, -4, 0, 4, 5, 14, 15, 29, 30, 59, 60, 90].map(level),
    ["early3", "early3", "early2", "early2", "early1", "early1", "ontime", "ontime", "ontime", "late1", "late1", "late2", "late2", "late3", "late3", "late4", "late4"]);
});

test("compares the last opened set with its group, and grows late when the next one waits", () => {
  assert.equal(paceAt("09:12", 12), "late1 12 09:32");
  assert.equal(paceAt("09:45", 12), "late2 25 09:45");
  assert.equal(paceAt("09:10", -2, -10), "early1 -10 09:30");
  assert.equal(paceAt("10:30", 0, 0, 0), "ontime 0 11:00", "lunch is not late");
});

test("tells being an hour late from a phone that was not used", () => {
  assert.equal(paceAt("10:22", 60, 62), "late4 62 10:42");
  assert.equal(paceAt("10:25", 0), "late4 65 10:25 sync");
  assert.match(paceView(pace(plan, made(plan, 0), at("10:25")), true), /Ask the other delegates.*data-a="takeOver"/);
  assert.doesNotMatch(paceView(pace(plan, made(plan, 0), at("10:25"))), /data-a/);
});

test("says nothing when there is nothing to compare", () => {
  assert.equal(paceAt("09:30"), null, "nothing was opened");
  assert.equal(paceAt("13:10", 0, 0, 0, 0, 0, 0), null, "everything was opened");
  assert.equal(pace(plan, made(plan, 0), at("09:10") + 1440 * MINUTE), null, "another day");
  assert.equal(pace(plan, new Map(), at("09:10")), null, "no passcodes");
  assert.equal(paceView(null), "");
});

test("after taking over a shift the times are not known, but a waiting group still is", () => {
  assert.equal(paceAt("09:30", 0, "?"), null);
  assert.equal(paceAt("09:50", 0, "?"), "late1 10 09:50");
  assert.equal(paceAt("09:45", 0, "?", 3), "ontime 3 11:03");
});

test("a set that was left out does not make the competition late", () => {
  assert.equal(paceAt("09:45", 0, null, 2), "ontime 2 11:02");
});

test("rooms at the same time do not count as late for each other", () => {
  const two = planOf([round("333-r1", "09:00", "10:00", "09:00", "09:30")], [round("444-r1", "09:00", "10:00", "09:05", "09:35")]);
  assert.equal(pace(two, made(two, 0), at("09:20")).late, 0);
});

test("asks before a set is opened 30 minutes early, but not again for each group", () => {
  const now = at("09:00");
  assert.equal(tooEarly(at("09:29"), now, null), 0);
  assert.equal(tooEarly(at("09:30"), now, null), 30);
  const early = { level: "early3", late: -35 };
  assert.equal(tooEarly(at("09:40"), now, early), 0);
  assert.equal(tooEarly(at("11:00"), now, early), 120, "a much later group was probably tapped by mistake");
});

test("the stored progress has no passcode and belongs to one competition", () => {
  const store = {};
  const storage = { setItem: (k, v) => { store[k] = v; }, getItem: (k) => store[k] };
  const [group] = act("fto-r1").groups;
  saveProgress(storage, "Test 2027", progressOf([{ act: act("fto-r1"), group, time: 5, code: "secret" }]));
  assert.doesNotMatch(store[PROGRESS], /secret/);
  assert.equal(loadProgress(storage, plan).size, 1);
  assert.equal(loadHave(storage, plan), null, "nothing is said to lack without the names");
  saveProgress(storage, "Test 2027", new Map(), ["Clock Round 1 Set A"]);
  assert.ok(loadHave(storage, plan).has("Clock Round 1 Set A"));
  assert.equal(loadHave(storage, { ...plan, name: "Other 2027" }), null);
  assert.equal(loadProgress(storage, { ...plan, name: "Other 2027" }).size, 0);
  store[PROGRESS] = "damaged";
  assert.equal(loadProgress(storage, plan).size, 0);
});

test("writes long times in hours and days", () => {
  assert.deepEqual([5, 60, 72, 7200].map(duration), ["5 min", "1 h", "1 h 12 min", "5 days"]);
});

test("every event has its own icon, and everything else has one too", () => {
  const icons = Object.keys(EVENTS).map((id) => iconOf(`${id}-r1`));
  assert.equal(new Set(icons).size, 18);
  assert.ok(icons.every((icon) => icon.includes("0 0 500 500")));
  assert.equal(eventIcon("Face Turning Octahedron"), iconOf("fto-r1-g2"));
  assert.notEqual(iconOf("other-lunch"), iconOf("other-misc"));
  for (const code of ["other-something", "newevent-r1", "constructor", ""]) assert.equal(iconOf(code), iconOf("other-misc"));
});
