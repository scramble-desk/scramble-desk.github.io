// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Runs sw.js with a made-up browser around it. ask returns what a request is answered with, or null when sw.js leaves it alone.
function start() {
  const on = {};
  const origin = "https://example.test";
  const cache = { match: async (wanted) => `kept ${typeof wanted === "string" ? wanted : new URL(wanted.url).pathname}` };
  vm.runInNewContext(readFileSync(new URL("./sw.js", import.meta.url), "utf8"), {
    self: { addEventListener: (name, run) => { on[name] = run; } }, location: { origin }, URL, caches: { open: async () => cache }, fetch: async () => "network",
  });
  return async (url, mode = "cors", method = "GET") => {
    let answer = null;
    on.fetch({ request: { url: new URL(url, origin).href, mode, method }, respondWith: (x) => { answer = x; } });
    return answer;
  };
}

test("without internet each page opens as itself", async () => {
  const ask = start();
  assert.equal(await ask("/", "navigate"), "kept ./");
  assert.equal(await ask("/?x=1", "navigate"), "kept ./");
  assert.equal(await ask("/index.html", "navigate"), "kept ./");
  assert.equal(await ask("/schedule.html", "navigate"), "kept schedule.html");
  assert.equal(await ask("/schedule.html?x=1", "navigate"), "kept schedule.html");
  assert.equal(await ask("/app.js"), "kept /app.js");
});

test("a link to anything else opens that, and not a page of the app", async () => {
  const ask = start();
  for (const url of ["/testdata/passcodes-locked.txt", "/README.md", "/testdata/", "/toString"]) assert.equal(await ask(url, "navigate"), null, url);
});

test("the schedule from the WCA website is never answered from the offline copy", async () => {
  assert.equal(await start()("https://www.worldcubeassociation.org/api/v0/competitions/X/wcif/version/2"), null);
});
