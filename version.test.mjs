// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");

test("the version is two numbers, as in the git tag, and is written out for the first screen", async () => {
  const { RELEASE, versionLine } = await import("./version.js");
  assert.match(RELEASE, /^\d+\.\d+$/);
  assert.equal(versionLine(), `<p class="version">Version ${RELEASE}</p>`);
});

test("every script of the page is in the offline copy", () => {
  const [, list] = read("./sw.js").match(/const FILES = (\[.*\]);/);
  const kept = JSON.parse(list);
  for (const file of readdirSync(new URL("./", import.meta.url)).filter((f) => f.endsWith(".js") && f !== "sw.js")) assert.ok(kept.includes(file), file);
});

// firstScreen runs app.js with a made-up browser around it, and returns the page it draws. app.js reads these names while it starts.
let runs = 0;
async function firstScreen(stored) {
  const element = () => ({ innerHTML: "", addEventListener() {}, querySelector: () => null });
  const parts = { app: element(), file: element() };
  const mine = {
    window: { addEventListener() {} }, document: { getElementById: (id) => parts[id] ?? null, addEventListener() {}, activeElement: null, hidden: false },
    localStorage: { getItem: (key) => stored[key] ?? null, setItem() {}, removeItem() {} }, setInterval: () => 0,
  };
  const before = Object.fromEntries(Object.keys(mine).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(mine)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  try {
    await import(`./app.js?run=${++runs}`);
    return parts.app.innerHTML;
  } finally {
    for (const [name, was] of Object.entries(before)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  }
}

test("the page shows its version when it opens, with and without passcodes on the phone", async () => {
  const { versionLine } = await import("./version.js");
  for (const [stored, title] of [[{}, "No passcodes on this phone"], [{ "scramble-checklist.box": "{}" }, "Enter your PIN"]]) {
    assert.ok((await firstScreen(stored)).includes(`<h1>${title}</h1>${versionLine()}`), title);
  }
});
