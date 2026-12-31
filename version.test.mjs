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
