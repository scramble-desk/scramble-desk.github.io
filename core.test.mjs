// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WORDS } from "./words.js";
import { WrongSecretError, cleanWords, listBackups, listSets, newLock, parsePasscodes, randomWords, seal, unseal, useBackup, usedBackups } from "./core.js";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const sample = read("./testdata/passcodes.txt"); // same file as organizer/testdata/passcodes.txt in scramble-organizer, which writes this format
const sampleBackup = read("./testdata/passcodes-backup.txt"); // the same, with a backup zip

test("reads the list that Scramble Organizer copies", () => {
  const data = parsePasscodes(sample);
  assert.equal(data.competition, "Test Open 2026");
  assert.deepEqual(data.rounds.map((r) => [r.date, r.time, r.venue, r.room, r.event, r.round, r.sets.length]), [
    ["2026-03-01", "08:00", "Main Venue", "Main Room", "2x2x2", 1, 1],
    ["2026-03-01", "09:00", "Main Venue", "Main Room", "3x3x3", 1, 2],
    ["2026-03-02", "01:00", "Main Venue", "Main Room", "3x3x3 Fewest Moves", 1, 1],
  ]);
  assert.deepEqual(listSets(data).map((s) => [s.id, s.name, s.code]), [
    [0, "Set A", "p222a"], [1, "Set A", "p333a"], [2, "Set B", "p333b"], [3, "Attempt 1", ""],
  ]);
});

test("reads Windows line ends", () => {
  assert.deepEqual(parsePasscodes(sample.replaceAll("\n", "\r\n")), parsePasscodes(sample));
});

test("refuses text that is not a whole list", () => {
  for (const text of ["", "hello", sample.split("\n").slice(3).join("\n"), "Scramble checklist v1: X", sample + "\nstray line",
    "Scramble checklist v1: X\n3x3x3 Round 1 Set A: abc", "Scramble checklist v1: X\n2026-03-01 08:00 | V | R"]) {
    assert.throws(() => parsePasscodes(text), Error, JSON.stringify(text));
  }
});

test("reads a list with backup sets", () => {
  const { backup, used, ...main } = parsePasscodes(sampleBackup);
  assert.deepEqual(main, parsePasscodes(sample), "the main sets are the same as without a backup zip");
  assert.deepEqual(used, []);
  assert.equal(backup.name, "Spare sets 2026");
  assert.deepEqual(backup.sets, [
    { event: "3x3x3", round: 1, name: "Set A", code: "b333a" },
    { event: "3x3x3", round: 1, name: "Set B", code: "b333b" },
    { event: "3x3x3", round: 2, name: "Set A", code: "" },
    { event: "3x3x3 Fewest Moves", round: 1, name: "Set A Attempt 1", code: "bfm1" },
  ]);
  assert.deepEqual(parsePasscodes(sampleBackup.replaceAll("\n", "\r\n")), parsePasscodes(sampleBackup));
});

test("refuses a list whose backup sets are cut off or out of place", () => {
  const start = sampleBackup.indexOf("Backup sets |");
  for (const text of [sampleBackup.slice(0, start), sampleBackup.slice(0, start) + "Backup sets | X", sampleBackup + "stray line",
    sampleBackup + "2026-03-02 01:00 | V | R", sampleBackup.replace(" v2:", " v1:"), sampleBackup.replace(" v2:", " v3:")]) {
    assert.throws(() => parsePasscodes(text), Error, JSON.stringify(text.slice(-60)));
  }
});

test("backup sets serve any round of their event and remember where they were used", () => {
  const data = parsePasscodes(sampleBackup);
  const ids = (event) => listBackups(data, event).map((s) => s.id);
  assert.deepEqual(ids("3x3x3"), [0, 1, 2]);
  assert.deepEqual(ids("3x3x3 Fewest Moves"), [3]);
  assert.deepEqual(ids("2x2x2"), []);
  assert.deepEqual(usedBackups(data), []);

  assert.equal(useBackup(data, 3, 2), true);
  assert.equal(useBackup(data, 0, 1), true);
  assert.equal(useBackup(data, 0, 1), false, "opening it again for the same round is not a second use");
  assert.deepEqual(ids("3x3x3"), [1, 2, 0], "the ones never used come first");
  assert.deepEqual(listBackups(data, "3x3x3")[2].used, [1]);
  assert.deepEqual(data.done, [], "a backup set does not tick a main set");
  assert.deepEqual(usedBackups(data), [
    { round: "3x3x3 Round 1", set: "BACKUP Round 1 Set A" },
    { round: "3x3x3 Fewest Moves Round 1", set: "BACKUP Round 1 Set A Attempt 1" },
  ]);
});

test("a list stored before there were backup sets still works", () => {
  const old = parsePasscodes(sample);
  assert.ok(!("backup" in old) && !("used" in old));
  assert.deepEqual(listBackups(old, "3x3x3"), []);
  assert.deepEqual(usedBackups(old), []);
});

test("a sealed list opens only with its secret and shows nothing", async () => {
  const data = parsePasscodes(sample);
  const lock = await newLock("123456");
  const box = await seal(lock, data);
  for (const secret of ["p333a", "3x3x3", "Test Open", "123456"]) assert.ok(!box.includes(secret), secret);
  assert.deepEqual((await unseal(box, "123456")).data, data);
  await assert.rejects(unseal(box, "123457"), WrongSecretError);
  assert.notEqual(JSON.parse(await seal(lock, data)).iv, JSON.parse(box).iv, "every seal needs a new iv");
});

test("a changed file does not open", async () => {
  const box = JSON.parse(await seal(await newLock("a"), { x: 1 }));
  box.data = (box.data[0] === "A" ? "B" : "A") + box.data.slice(1);
  await assert.rejects(unseal(JSON.stringify(box), "a"), WrongSecretError);
});

test("refuses other files, and files that would freeze the phone", async () => {
  const box = JSON.parse(await seal(await newLock("a"), {}));
  for (const text of ["", "hello", "{}", "null", JSON.stringify({ ...box, iterations: 1e12 }), JSON.stringify({ ...box, salt: "*" })]) {
    await assert.rejects(unseal(text, "a"), /not a passcode file/, text);
  }
});

test("opens the locked file of Scramble Organizer, with the same list as its text", async () => {
  // A copy of organizer/testdata/passcodes-locked.txt in the scramble-organizer repo. Update both when the format changes.
  const { data } = await unseal(read("./testdata/passcodes-locked.txt"), "test word only here");
  assert.deepEqual(data, parsePasscodes(read("./testdata/passcodes-backup.txt")));
});

test("the words are 4 of 1024 and typing them is forgiving", () => {
  assert.equal(new Set(WORDS).size, 1024);
  assert.ok(WORDS.every((w) => /^[a-z]{3,7}$/.test(w)));
  const words = randomWords();
  assert.equal(words.split(" ").length, 4);
  assert.equal(cleanWords("  " + words.toUpperCase().replaceAll(" ", ", ") + " "), words);
});

test("the offline copy lists every file that the pages use", () => {
  const sw = read("./sw.js");
  const files = new Set(["schedule.html", "icon-512.png"]);
  for (const page of ["index.html", "schedule.html"]) for (const [, file] of read(page).matchAll(/(?:href|src)="([^"]+)"/g)) files.add(file);
  for (const file of files) { // the set grows while its scripts are read
    if (file.endsWith(".js")) for (const [, other] of read(file).matchAll(/from "\.\/([^"]+)"/g)) files.add(other);
    assert.ok(sw.includes(`"${file}"`), file);
  }
  assert.ok(files.has("wcif.js") && files.has("words.js"));
});

test("only the schedule page may use the network, and it never touches the passcodes", () => {
  const policy = (page) => read(page).match(/content="default-src [^"]*connect-src ([^;"]+);/)[1];
  assert.equal(policy("index.html"), "'none'");
  assert.equal(policy("schedule.html"), "https://www.worldcubeassociation.org");
  for (const file of ["schedule.js", "views.js", "wcif.js", "progress.js", "icons.js", "layout.js", "theme.js"]) assert.doesNotMatch(read(file), /from "\.\/(core|app)\.js"|scramble-checklist\.box/, file);
});
