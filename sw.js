// Keeps a copy of the page on the phone, so that it opens without internet.
// Raise VERSION whenever a file below changes: phones keep the old copy until then.
const VERSION = "18";
const PREFIX = "scramble-checklist-";
const FILES = ["./", "schedule.html", "app.js", "schedule.js", "core.js", "wcif.js", "tnoodle.js", "layout.js", "add.js", "theme.js", "views.js", "progress.js", "icons.js", "words.js", "version.js", "style.css", "manifest.webmanifest", "icon-180.png", "icon-512.png"];

const PAGES = { "/": "./", "/index.html": "./", "/schedule.html": "schedule.html" }; // address -> file

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PREFIX + VERSION).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((names) => Promise.all(
    names.filter((name) => name.startsWith(PREFIX) && name !== PREFIX + VERSION).map((name) => caches.delete(name)),
  )));
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // the schedule from the WCA website: always from the network
  const wanted = e.request.mode === "navigate" ? PAGES[url.pathname] : e.request;
  if (!wanted) return; // a link to something else, such as a file in testdata: a page of the app would be blank there
  e.respondWith(caches.open(PREFIX + VERSION).then((cache) => cache.match(wanted, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
