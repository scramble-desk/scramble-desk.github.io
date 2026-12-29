// Takes the pictures in this folder, and the same ones with Thai texts for the folder th: it uses the real pages in a browser, tap by tap, with a made-up competition.
//   CHROME=/path/to/chrome node docs/screens/make.mjs
// Run it again when a screen changes. It needs no internet: the answers of the WCA website come from this file.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../..");
const [WIDTH, HEIGHT] = [390, 844]; // an iPhone
const PIN = "246810";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// ---- A made-up competition. No name, time or passcode here is real ----

const NAME = "Example Open 2027";
const PEOPLE = ["Anna Apple", "Ben Berry", "Chai Cherry (ชัย เชอร์รี่)", "Dana Date", "Emil Elder", "Fon Fig (ฝน ฟิก)", "Gus Grape", "Hana Hazel", "Ivo Ivy", "June Juniper", "Kai Kiwi", "Lena Lemon", "Mali Mango (มะลิ แมงโก้)", "Nils Nutmeg", "Olga Olive", "Pim Papaya (พิมพ์ ปาปาย่า)", "Quin Quince", "Rosa Radish", "Sami Sorrel", "Tara Thyme", "Udo Ume", "Vera Vanilla", "Win Walnut", "Yui Yuzu"];
const [SAT, SUN] = ["2027-03-06", "2027-03-07"];
const at = (day, time) => Date.parse(`${day}T${time}:00+07:00`);

// wcif makes what the WCA website would send. extra adds a fifth group to the first round of 3x3x3.
function wcif(extra = false) {
  const persons = PEOPLE.map((name) => ({ name, registration: { status: "accepted" }, assignments: [] }));
  let id = 0;
  const activity = (code, name, day, start, minutes, groups = 0) => {
    const from = at(day, start);
    const time = (a, b) => ({ startTime: new Date(from + a * 60000).toISOString(), endTime: new Date(from + b * 60000).toISOString() });
    const each = minutes / (groups || 1);
    const childActivities = Array.from({ length: groups }, (_, g) => {
      const child = { id: ++id, name: `Group ${g + 1}`, activityCode: `${code}-g${g + 1}`, ...time(g * each, (g + 1) * each), childActivities: [] };
      const share = Math.floor(PEOPLE.length / Math.max(groups, 2));
      persons.forEach((_, i) => {
        const p = persons[(i + g * share + code.length) % persons.length];
        const role = i < share ? "competitor" : i < share + 2 ? "staff-scrambler" : i < share + 3 ? "staff-runner" : i < share + 7 ? "staff-judge" : "";
        if (role) p.assignments.push({ activityId: child.id, assignmentCode: role });
      });
      return child;
    });
    return { id: ++id, name, activityCode: code, ...time(0, minutes), childActivities };
  };
  const round = (rid, seconds, next) => ({ id: rid, format: "a", timeLimit: { centiseconds: seconds * 100, cumulativeRoundIds: [] }, cutoff: null,
    participationRuleset: { participationSource: next ? { type: "round", roundId: next[0], resultCondition: { type: "ranking", value: next[1] } } : { type: "registrations" } } });
  const groups = extra ? 5 : 4;
  return {
    id: "ExampleOpen2027", name: NAME, shortName: NAME, persons,
    events: [
      { id: "222", rounds: [round("222-r1", 120)] },
      { id: "333", rounds: [round("333-r1", 300), round("333-r2", 300, ["333-r1", 12]), round("333-r3", 300, ["333-r2", 8])] },
      { id: "pyram", rounds: [round("pyram-r1", 180)] },
      { id: "skewb", rounds: [round("skewb-r1", 180)] },
    ],
    schedule: { venues: [{ name: "Example Hall", timezone: "Asia/Bangkok", rooms: [{ name: "Main Room", activities: [
      activity("222-r1", "", SAT, "09:00", 60, 2),
      activity("333-r1", "", SAT, "10:00", groups * 30, groups),
      activity("other-lunch", "Lunch", SAT, extra ? "12:30" : "12:00", 60),
      activity("pyram-r1", "", SAT, "13:30", 60, 2),
      activity("333-r2", "", SAT, "14:30", 60, 2),
      activity("skewb-r1", "", SUN, "09:00", 60, 2),
      activity("333-r3", "", SUN, "10:00", 30, 1),
    ] }] }] },
  };
}

const EVENTS = [["2x2x2", 1, 2], ["3x3x3", 1, 4], ["3x3x3", 2, 2], ["3x3x3", 3, 1], ["Pyraminx", 1, 2], ["Skewb", 1, 2]];
const passcodes = (title, word, events) => ["SECRET SCRAMBLE SET PASSCODES", title, "",
  ...events.flatMap(([event, r, n]) => Array.from({ length: n }, (_, i) => `${event} Round ${r} Scramble Set ${"ABCDE"[i]}: ${word}${event[0].toLowerCase()}${r}${"abcde"[i]}${i + 2}`))].join("\n");
const MAIN = passcodes(NAME, "demo", EVENTS);
const MORE = passcodes(NAME, "demo", EVENTS.map(([e, r, n]) => [e, r, e === "3x3x3" && r === 1 ? 5 : n]));
const BACKUP = passcodes("Example Open 2027 Backup", "back", [["2x2x2", 1, 1], ["3x3x3", 1, 2], ["Pyraminx", 1, 1], ["Skewb", 1, 1]]);

// ---- The browser ----

async function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  const [shell] = (await readdir(cache).catch(() => [])).filter((x) => x.startsWith("chromium_headless_shell-")).sort().reverse();
  return shell ? join(cache, shell, "chrome-headless-shell-mac-arm64/chrome-headless-shell") : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html");
  try {
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { "content-type": TYPES[extname(path)] || "text/plain" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const SITE = `http://127.0.0.1:${server.address().port}/`;

const temp = await mkdtemp(join(tmpdir(), "screens-"));
const chrome = spawn(await findChrome(), ["--headless", "--remote-debugging-port=0", `--user-data-dir=${temp}/profile`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const address = await new Promise((done, fail) => {
  let text = "";
  chrome.on("error", fail);
  chrome.stderr.on("data", (d) => { text += d; const m = text.match(/listening on (ws:\S+)/); if (m) done(m[1]); });
});
const socket = new WebSocket(address);
await new Promise((done) => socket.addEventListener("open", done));
const waiting = new Map();
const listeners = new Map(); // session -> function for its events
let last = 0;
socket.addEventListener("message", ({ data }) => {
  const m = JSON.parse(data);
  if (!m.id) return listeners.get(m.sessionId)?.(m);
  const { done, fail } = waiting.get(m.id);
  waiting.delete(m.id);
  if (m.error) fail(new Error(m.error.message)); else done(m.result);
});
const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
  waiting.set(++last, { done, fail });
  socket.send(JSON.stringify({ id: last, method, params, sessionId }));
});

// Runs in the page before its own code: a clock that can be set, a clipboard, a share menu, and the same 4 words each time.
function prepare() {
  const Real = Date;
  const off = () => Number(localStorage.getItem("demo.off") || 0);
  window.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + off()); }
    static now() { return Real.now() + off(); }
  };
  window.setNow = (time) => localStorage.setItem("demo.off", time - Real.now());
  Object.defineProperty(navigator, "clipboard", { value: { readText: async () => window.clip, writeText: async () => {} } });
  navigator.canShare = () => true;
  navigator.share = async ({ files }) => { window.shared = await files[0].text(); };
  const random = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = (a) => (a instanceof Uint16Array ? (a.set([100, 300, 500, 700]), a) : random(a));
}

// phone opens a new phone with nothing stored.
async function phone(size = [WIDTH, HEIGHT], isMobile = true) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const me = { website: wcif() };

  listeners.set(sessionId, ({ method, params }) => {
    if (method === "Runtime.exceptionThrown") console.error("In the page:", params.exceptionDetails.exception?.description);
    if (method !== "Fetch.requestPaused") return;
    const { requestId, request } = params;
    const answer = request.url.includes("/wcif/") ? me.website : [{ id: "ExampleOpen2027", name: NAME, start_date: SAT }];
    call("Fetch.fulfillRequest", { requestId, responseCode: 200, body: Buffer.from(JSON.stringify(answer)).toString("base64"),
      responseHeaders: [{ name: "access-control-allow-origin", value: "*" }, { name: "content-type", value: "application/json" }] });
  });
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.enable");
  await call("Network.setBypassServiceWorker", { bypass: true });
  await call("Fetch.enable", { patterns: [{ urlPattern: "https://*" }] });
  await call("Emulation.setDeviceMetricsOverride", { width: size[0], height: size[1], deviceScaleFactor: 2, mobile: isMobile });
  await call("Emulation.setTimezoneOverride", { timezoneId: "Asia/Bangkok" });
  if (isMobile) await call("Page.addScriptToEvaluateOnNewDocument", { source: `(${prepare})()` });

  me.run = async (code) => {
    const { result, exceptionDetails } = await call("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(`${exceptionDetails.exception?.description}\n${code}`);
    return result.value;
  };
  me.until = async (code) => {
    for (let i = 0; i < 100; i++) {
      if (await me.run(code).catch(() => false)) return;
      await sleep(100);
    }
    throw new Error(`Waited too long for ${code}\nThe page shows: ${await me.run("document.body.innerText")}`);
  };
  me.go = async (page) => { await call("Page.navigate", { url: SITE + page }); await me.until("document.readyState === 'complete' && !!document.querySelector('#app h1')"); };
  me.now = (day, time) => me.run(`setNow(${at(day, time)})`);
  me.sees = (text) => me.until(`document.getElementById("app").innerText.includes(${JSON.stringify(text)})`);
  // tap presses a button by its text, or by a selector that starts with "[".
  const find = (what) => (what.startsWith("[") ? `document.querySelector(${JSON.stringify(what)})` : `[...document.querySelectorAll("#app button")].findLast((b) => b.innerText.trim() === ${JSON.stringify(what)})`);
  me.tap = async (what, then) => {
    await me.until(`!!(${find(what)}) && !(${find(what)}).disabled`);
    if (/next|openEarly|wipe/.test(what)) await sleep(850); // the page ignores a double tap on these
    await me.run(`${find(what)}.click()`);
    if (then) await me.sees(then);
  };
  me.pin = async () => { for (const n of PIN) await me.run(`document.querySelector('[data-a=digit][data-n="${n}"]').click()`); };
  me.file = async (name, text) => {
    await writeFile(join(temp, name), text);
    const { result } = await call("Runtime.evaluate", { expression: "document.getElementById('file')" });
    await call("DOM.setFileInputFiles", { files: [join(temp, name)], objectId: result.objectId });
  };
  // shot takes the picture, and notes where the buttons are that are tapped next.
  me.shot = async (...taps) => {
    await sleep(150);
    await me.run("document.activeElement?.blur()");
    const rings = [];
    for (const what of taps) {
      const box = await me.run(`(() => { const b = (${find(what)})?.getBoundingClientRect(); return b && [b.x, b.y, b.width, b.height]; })()`);
      if (!box) throw new Error(`No button ${what}`);
      if (box[1] < 0 || box[1] + box[3] > HEIGHT) throw new Error(`${what} is outside the picture`);
      rings.push(box);
    }
    const { data } = await call("Page.captureScreenshot", { format: "png" });
    return { data, rings };
  };
  me.board = async (html) => {
    await call("Page.setDocumentContent", { frameId: (await call("Page.getFrameTree")).frameTree.frame.id, html });
    await me.run("Promise.all([...document.images].map((i) => i.decode()))");
    const { data } = await call("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: size[0], height: size[1], scale: 1 } });
    return Buffer.from(data, "base64");
  };
  me.close = () => send("Target.disposeBrowserContext", { browserContextId });
  return me;
}

// ---- The texts above the screens in Thai. The pages themselves are in English only ----

const THAI = {
  "Nothing on the phone": "ยังไม่มีอะไรในเครื่อง", "The first time that you open the page.": "ครั้งแรกที่เปิดหน้านี้",
  "Find the competition": "ค้นหางานแข่ง", "This needs internet.": "ขั้นนี้ต้องใช้อินเทอร์เน็ต",
  "Rounds of the day": "รอบแข่งของวันนั้น", "Kept on the phone from now on.": "เก็บไว้ในเครื่องแล้วตั้งแต่ตอนนี้",
  "People of a group": "คนในกลุ่ม", "The numbers are the groups.": "ตัวเลขด้านบนคือกลุ่ม",
  "Bring the passcodes": "นำ passcode เข้าเครื่อง", "Paste them, or open a file.": "วาง หรือเปิดจากไฟล์",
  "Check them": "ตรวจดู", "You can add backup passcodes too.": "เพิ่ม passcode สำรองได้ที่นี่ด้วย",
  "Choose a PIN": "ตั้ง PIN", "6 digits, two times.": "6 หลัก ใส่สองครั้ง",
  "The checklist": "รายการ set", "Ready for the competition.": "พร้อมสำหรับวันแข่ง",
  "Only for a locked file": "เฉพาะไฟล์ล็อก", "Type its 4 words. Then choose a PIN.": "พิมพ์คำทั้ง 4 แล้วตั้ง PIN",
  "Type the PIN": "ใส่ PIN", "The page locks when you leave it.": "หน้านี้ล็อกทุกครั้งที่ออกไป",
  "Next": "กลุ่มถัดไป", "The next group, its people and its set.": "บอกกลุ่ม คนในกลุ่ม และ set",
  "Opened": "เปิดแล้ว", "The passcode is copied, the set ticked.": "คัดลอก passcode และติ๊ก set แล้ว",
  "Large": "ตัวใหญ่", "To type it on another device.": "ไว้พิมพ์ตามในอีกเครื่อง",
  "People of the group": "คนในกลุ่มนี้", "Everyone who has a task in it.": "ทุกคนที่มีหน้าที่ในกลุ่ม",
  "40 minutes too early": "เร็วไป 40 นาที", "The group starts at 09:00.": "กลุ่มนี้เริ่ม 09:00",
  "The page asks": "หน้าเว็บถามก่อน", "“Wait” goes back and opens nothing.": "“Wait” คือกลับไป ยังไม่เปิดอะไร",
  "Only after you said so.": "เปิดเมื่อคุณยืนยันเท่านั้น",
  "Tap the set again": "แตะ set นั้นอีกครั้ง", "A set with a tick was opened.": "set ที่มีเครื่องหมายถูกคือเปิดแล้ว",
  "Take the tick away": "เอาเครื่องหมายออก", "Right after opening: press Undo.": "ถ้าเพิ่งเปิด ให้กด Undo แทน",
  "Not opened": "กลับเป็นยังไม่เปิด", "It is the next set again.": "กลับมาเป็น set ถัดไป",
  "A new group": "มีกลุ่มใหม่", "It has no passcode yet.": "กลุ่มนี้ยังไม่มี passcode",
  "Use a backup set": "ใช้ set สำรอง", "One backup set for one group only.": "set สำรองหนึ่งชุดใช้กับกลุ่มเดียว",
  "Orange means a backup set.": "สีส้มคือ set สำรอง",
  "Or add passcodes": "หรือเพิ่ม passcode", "After you made new scrambles.": "หลังสร้าง scramble ใหม่แล้ว",
  "Only what is missing is added.": "เติมเฉพาะส่วนที่ขาด",
  "Added": "เพิ่มแล้ว", "Send them to the other Delegates.": "ส่งให้ Delegate คนอื่นด้วย",
  "Your phone: press ⋯": "เครื่องของคุณ: กด ⋯", "Before the competition.": "ก่อนวันแข่ง",
  "Your phone: share": "เครื่องของคุณ: แชร์", "Say the 4 words in person.": "บอกคำทั้ง 4 ต่อหน้า",
  "The other phone": "อีกเครื่อง", "“Open from a file”, then the 4 words.": "“Open from a file” แล้วพิมพ์คำทั้ง 4",
  "The other Delegate chooses a PIN.": "Delegate อีกคนตั้ง PIN ของตัวเอง",
  "Press ⋯": "กด ⋯", "Phones do not share their ticks.": "แต่ละเครื่องไม่แชร์เครื่องหมายกัน",
  "Tap the last opened set": "แตะ set ล่าสุดที่เปิด", "Ask the other Delegate which one.": "ถาม Delegate อีกคนว่าชุดไหน",
  "All before it are ticked": "ติ๊กให้ถึงชุดนั้น", "Next is the set after it.": "ถัดไปคือชุดที่ต่อจากนั้น",
  "After the competition.": "หลังวันแข่ง",
  "Write down the list": "จดรายการนี้ไว้", "It comes only if you used backup sets.": "ขึ้นเมื่อเคยใช้ set สำรองเท่านั้น",
  "Nothing left": "ไม่เหลืออะไรแล้ว", "Every Delegate has to do this.": "Delegate ทุกคนต้องทำ",
};
function thai(text) {
  if (!THAI[text]) throw new Error(`No Thai text for “${text}”`);
  return THAI[text];
}

// ---- Drawing a flow ----

const COLORS = ["#d6206f", "#6d3be0"]; // the first and the second button of a screen, with their arrows
const [W, GAP, PAD, TEXT] = [260, 76, 36, 70]; // the width of a phone, the room for an arrow, the edge, the text above a phone
const [H, EDGE] = [Math.round((W * HEIGHT) / WIDTH), 7];

// board draws screens in a grid: { id: [column, row, title, text, shot] }. An arrow is [from, ring, to], and starts at that ring.
const board = (name, screens, arrows) => Promise.all([draw(name, screens, arrows, String), draw(`th/${name}`, screens, arrows, thai)]);

async function draw(name, screens, arrows, say) {
  const all = Object.values(screens);
  const [cols, rows] = [0, 1].map((k) => Math.max(...all.map((s) => s[k])) + 1);
  const size = [2 * PAD + cols * W + (cols - 1) * GAP, 2 * PAD + rows * (TEXT + H) + (rows - 1) * PAD];
  const place = ([col, row]) => [PAD + col * (W + GAP), PAD + row * (TEXT + H + PAD) + TEXT];
  const scale = W / WIDTH;
  const phones = all.map((s, i) => {
    const [x, y] = place(s);
    return `<div class="text" style="left:${x}px;top:${y - TEXT}px"><b><i>${i + 1}</i>${say(s[2])}</b><p>${say(s[3])}</p></div>
      <img style="left:${x - EDGE}px;top:${y - EDGE}px" src="data:image/png;base64,${s[4].data}">
      ${s[4].rings.map(([a, b, w, h], k) => `<div class="ring" style="border-color:${COLORS[k]};left:${x + a * scale - 4}px;top:${y + b * scale - 4}px;width:${w * scale + 8}px;height:${h * scale + 8}px"></div>`).join("")}`;
  }).join("");
  const lines = arrows.map(([from, ring, to]) => {
    const [[x1, y1], [x2, y2]] = [place(screens[from]), place(screens[to])];
    const r = screens[from][4].rings[ring];
    const isBeside = ring && r[1] === screens[from][4].rings[0][1]; // two buttons in one row: their arrows must not begin at one point
    const start = [x1 + W + EDGE + 2, (r ? y1 + (r[1] + r[3] / 2) * scale : y1 + H / 2) + (isBeside ? 14 : 0)];
    const end = [x2 - EDGE - 12, screens[from][1] === screens[to][1] ? start[1] : y2 + H * 0.4];
    const mid = (start[0] + end[0]) / 2 - 4;
    const turn = Math.sign(end[1] - start[1]) * 12;
    return `<path marker-end="url(#tip${ring})" style="stroke:${COLORS[ring]}" d="M${start} ${turn ? `H${mid - 12} Q${mid},${start[1]} ${mid},${start[1] + turn} V${end[1] - turn} Q${mid},${end[1]} ${mid + 12},${end[1]} ` : ""}H${end[0]}"/>`;
  }).join("");
  const html = `<!DOCTYPE html><style>
    * { box-sizing: border-box; margin: 0; } body { width: ${size[0]}px; height: ${size[1]}px; background: #eef1f6; color: #1d2330; font: 15px/1.3 system-ui; }
    .text, img, .ring, svg { position: absolute; } .text { width: ${W + 24}px; height: ${TEXT - 16}px; display: flex; flex-direction: column; justify-content: flex-end; gap: 3px; }
    b { font-size: 18px; line-height: 1.2; } i { display: inline-block; min-width: 24px; height: 24px; margin-right: 7px; border-radius: 12px; background: #1d2330; color: #fff; font: 700 14px/24px system-ui; text-align: center; vertical-align: 1px; } p { color: #4a5468; }
    img { width: ${W + 2 * EDGE}px; height: ${H + 2 * EDGE}px; border: ${EDGE}px solid #1d2330; border-radius: 24px; } .ring { border: 3px solid; border-radius: 12px; } svg { inset: 0; } path { fill: none; stroke-width: 3; }
    </style><body>${phones}<svg width="${size[0]}" height="${size[1]}">${COLORS.map((c, k) => `<marker id="tip${k}" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill:${c};stroke:none"/></marker>`).join("")}${lines}</svg>`;
  const page = await phone(size, false);
  const png = await page.board(html);
  await page.close();
  await writeFile(join(HERE, `${name}.png`), png);
  console.log(`${name}.png`, `${size[0]} × ${size[1]}`, `${Math.round(png.length / 1024)} KB`);
}

// ---- The flows ----

const paste = async (p, text, button, then) => { await p.run(`window.clip = ${JSON.stringify(text)}`); await p.tap(button, then); };

async function loadSchedule(p) {
  await p.go("schedule.html");
  await p.run(`(() => { const i = document.getElementById("typed"); i.value = "Example Open"; i.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("form button").click(); })()`);
  await p.until("!!document.querySelector('.results button')");
}

// ready is a phone with the schedule, all passcodes and a PIN.
async function ready() {
  const p = await phone();
  await p.go("index.html");
  await p.now(SAT, "07:30");
  await loadSchedule(p);
  await p.tap("[data-a=choose]", "Day 1");
  await p.go("index.html");
  await paste(p, MAIN, "Paste scramble passcodes", "Check the passcodes");
  await paste(p, BACKUP, "Paste backup passcodes", "backup sets from");
  await p.tap("Continue", "Set a PIN");
  await p.pin();
  await p.sees("Enter the PIN again");
  await p.pin();
  await p.sees("Rounds to open");
  return p;
}

const unlock = async (p) => { await p.pin(); await p.until("!!document.querySelector('.rounds')"); };

// relock opens the list again, as after putting the phone away: without the card of the last set.
const relock = async (p) => { await p.tap("[data-a=menu]"); await p.tap("Lock now", "Enter your PIN"); };

// morning opens both sets of 2x2x2 on time, and stops when the first group of 3x3x3 begins.
async function morning(p) {
  await p.now(SAT, "09:01");
  await p.tap("[data-a=next]", "Opened");
  await p.now(SAT, "09:31");
  await p.tap("[data-a=next]", "Opened");
  await p.now(SAT, "10:01");
  await relock(p);
}

// newGroup opens the four groups of 3x3x3 on time. Then a fifth one comes into the schedule, for 12:00.
async function newGroup(p) {
  await morning(p);
  await unlock(p);
  for (const time of ["10:01", "10:31", "11:01", "11:31"]) {
    await p.now(SAT, time);
    await p.tap("[data-a=next]", "Copied");
  }
  await p.now(SAT, "11:58");
  p.website = wcif(true);
  await p.go("schedule.html");
  await p.sees("5 groups");
  await p.go("index.html");
  await unlock(p);
}

const flows = {
  async "1-schedule"() {
    const p = await phone();
    await p.go("index.html");
    await p.now(SAT, "07:30");
    await p.sees("Ready to use without internet");
    const start = await p.shot("Schedule and groups");
    await loadSchedule(p);
    const pick = await p.shot("[data-a=choose]");
    await p.tap("[data-a=choose]", "Day 1");
    const day = await p.shot("[data-a=act][data-n='1']");
    await p.tap("[data-a=act][data-n='1']", "Competitors");
    await board("1-schedule", {
      a: [0, 0, "Nothing on the phone", "The first time that you open the page.", start],
      b: [1, 0, "Find the competition", "This needs internet.", pick],
      c: [2, 0, "Rounds of the day", "Kept on the phone from now on.", day],
      d: [3, 0, "People of a group", "The numbers are the groups.", await p.shot()],
    }, [["a", 0, "b"], ["b", 0, "c"], ["c", 0, "d"]]);
    await p.close();
  },

  async "2-passcodes"() {
    const p = await phone();
    await p.go("index.html");
    await p.now(SAT, "07:30");
    await loadSchedule(p);
    await p.tap("[data-a=choose]", "Day 1");
    await p.go("index.html");
    await p.sees("Ready to use without internet");
    const start = await p.shot("Paste scramble passcodes", "Open from a file");
    await paste(p, MAIN, "Paste scramble passcodes", "Check the passcodes");
    await paste(p, BACKUP, "Paste backup passcodes", "backup sets from");
    const check = await p.shot("Continue");
    await p.tap("Continue", "Set a PIN");
    const pin = await p.shot();
    await p.pin();
    await p.sees("Enter the PIN again");
    await p.pin();
    await p.sees("Rounds to open");
    const list = await p.shot();

    const { text, words } = await locked(p);
    const other = await phone();
    await other.go("index.html");
    const typed = await typeWords(other, text, words);
    await board("2-passcodes", {
      a: [0, 0, "Bring the passcodes", "Paste them, or open a file.", start],
      b: [1, 0, "Check them", "You can add backup passcodes too.", check],
      c: [2, 0, "Choose a PIN", "6 digits, two times.", pin],
      d: [3, 0, "The checklist", "Ready for the competition.", list],
      e: [1, 1, "Only for a locked file", "Type its 4 words. Then choose a PIN.", typed],
    }, [["a", 0, "b"], ["b", 0, "c"], ["c", 0, "d"], ["a", 1, "e"], ["e", 0, "c"]]);
    await other.close();
    await p.close();
  },
};

// locked makes the file for another Delegate, and gives its words.
async function locked(p) {
  await p.tap("[data-a=menu]");
  await p.tap("Send to a delegate", "Share the locked file");
  await p.until("!document.querySelector('[data-a=share]').disabled");
  await p.tap("Share file");
  await p.until("!!window.shared");
  return { text: await p.run("window.shared"), words: await p.run("document.querySelector('.words').innerText") };
}

async function typeWords(p, text, words) {
  await p.tap("Open from a file");
  await p.file(`${NAME} - locked passcodes.txt`, text);
  await p.sees("Type the 4 words");
  await p.run(`(() => { const i = document.getElementById("words"); i.value = ${JSON.stringify(words)}; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  return p.shot("Unlock file");
}

Object.assign(flows, {
  async "4-open-a-set"() {
    const p = await ready();
    await morning(p);
    const lock = await p.shot();
    await unlock(p);
    const list = await p.shot("[data-a=next]", "[data-role=competitor]");
    await p.tap("[data-role=competitor]", "Group 1");
    const group = await p.shot();
    await p.tap("[data-a=back]", "Rounds to open");
    await p.tap("[data-a=next]", "Copied");
    const opened = await p.shot("Large");
    await p.tap("Large", "Done");
    await board("4-open-a-set", {
      a: [0, 0, "Type the PIN", "The page locks when you leave it.", lock],
      b: [1, 0, "Next", "The next group, its people and its set.", list],
      c: [2, 0, "Opened", "The passcode is copied, the set ticked.", opened],
      d: [3, 0, "Large", "To type it on another device.", await p.shot()],
      e: [2, 1, "People of the group", "Everyone who has a task in it.", group],
    }, [["a", 0, "b"], ["b", 0, "c"], ["c", 0, "d"], ["b", 1, "e"]]);
    await p.close();
  },

  async "5-too-early"() {
    const p = await ready();
    await p.now(SAT, "08:20");
    await relock(p);
    await unlock(p);
    const list = await p.shot("[data-a=next]");
    await p.tap("[data-a=next]", "Wait");
    const ask = await p.shot("[data-a=openEarly]");
    await p.tap("[data-a=openEarly]", "Copied");
    await board("5-too-early", {
      a: [0, 0, "40 minutes too early", "The group starts at 09:00.", list],
      b: [1, 0, "The page asks", "“Wait” goes back and opens nothing.", ask],
      c: [2, 0, "Opened", "Only after you said so.", await p.shot()],
    }, [["a", 0, "b"], ["b", 0, "c"]]);
    await p.close();
  },

  async "6-opened-by-mistake"() {
    const p = await ready();
    await morning(p);
    await unlock(p);
    await p.tap("[data-a=next]", "Copied");
    await p.now(SAT, "10:03");
    await relock(p);
    await unlock(p);
    const set = "[aria-label='3x3x3 Round 1 Set A, opened']";
    await p.run(`document.querySelector("${set}").scrollIntoView({ block: "center" })`);
    const list = await p.shot(set);
    await p.tap(set, "Mark as not opened");
    const card = await p.shot("Mark as not opened");
    await p.tap("Mark as not opened", "is not opened");
    await board("6-opened-by-mistake", {
      a: [0, 0, "Tap the set again", "A set with a tick was opened.", list],
      b: [1, 0, "Take the tick away", "Right after opening: press Undo.", card],
      c: [2, 0, "Not opened", "It is the next set again.", await p.shot()],
    }, [["a", 0, "b"], ["b", 0, "c"]]);
    await p.close();
  },

  async "7-group-without-passcode"() {
    const p = await ready();
    await newGroup(p);
    const list = await p.shot("Use a backup set", "Add passcodes");
    await p.tap("Use a backup set", "Open a backup set?");
    const sheet = await p.shot("[data-a=openBackup]");
    await p.tap("[data-a=openBackup]", "Copied");
    const opened = await p.shot();

    const q = await ready();
    await newGroup(q);
    await q.tap("Add passcodes", "Paste backup passcodes");
    const add = await q.shot("Paste scramble passcodes");
    await paste(q, MORE, "Paste scramble passcodes", "Check the new passcodes");
    const check = await q.shot("[data-a=applyMore]");
    await q.tap("[data-a=applyMore]", "Added 1 passcode");
    await board("7-group-without-passcode", {
      a: [0, 0, "A new group", "It has no passcode yet.", list],
      b: [1, 0, "Use a backup set", "One backup set for one group only.", sheet],
      c: [2, 0, "Opened", "Orange means a backup set.", opened],
      d: [1, 1, "Or add passcodes", "After you made new scrambles.", add],
      e: [2, 1, "Check them", "Only what is missing is added.", check],
      f: [3, 1, "Added", "Send them to the other Delegates.", await q.shot()],
    }, [["a", 0, "b"], ["b", 0, "c"], ["a", 1, "d"], ["d", 0, "e"], ["e", 0, "f"]]);
    await p.close();
    await q.close();
  },

  async "3-send-to-a-delegate"() {
    const p = await ready();
    await p.now(SAT, "08:00");
    await p.tap("[data-a=menu]");
    const menu = await p.shot("Send to a delegate");
    await p.tap("[data-a=closeSheet]");
    const { text, words } = await locked(p);
    const share = await p.shot("Share file");
    const other = await phone();
    await other.go("index.html");
    await other.now(SAT, "08:00");
    const typed = await typeWords(other, text, words);
    await other.tap("Unlock file", "Set a PIN");
    await board("3-send-to-a-delegate", {
      a: [0, 0, "Your phone: press ⋯", "Before the competition.", menu],
      b: [1, 0, "Your phone: share", "Say the 4 words in person.", share],
      c: [2, 0, "The other phone", "“Open from a file”, then the 4 words.", typed],
      d: [3, 0, "The other phone", "The other Delegate chooses a PIN.", await other.shot()],
    }, [["a", 0, "b"], ["b", 0, "c"], ["c", 0, "d"]]);
    await other.close();
    await p.close();
  },

  async "8-take-over-a-shift"() {
    const p = await ready();
    await p.now(SAT, "10:31");
    await p.tap("[data-a=menu]");
    const menu = await p.shot("Take over a shift");
    await p.tap("Take over a shift", "Tap the last set");
    const set = "[aria-label='3x3x3 Round 1 Set A']";
    const choose = await p.shot(set);
    await p.tap(set, "Opened up to");
    await board("8-take-over-a-shift", {
      a: [0, 0, "Press ⋯", "Phones do not share their ticks.", menu],
      b: [1, 0, "Tap the last opened set", "Ask the other Delegate which one.", choose],
      c: [2, 0, "All before it are ticked", "Next is the set after it.", await p.shot()],
    }, [["a", 0, "b"], ["b", 0, "c"]]);
    await p.close();
  },

  async "9-delete"() {
    const p = await ready();
    await morning(p);
    await unlock(p);
    await p.tap("[aria-label='Backup sets for 3x3x3 Round 1']", "Open a backup set?");
    await p.tap("[data-a=openBackup]", "Copied");
    await p.now(SUN, "10:40");
    await p.tap("[data-a=menu]");
    await p.tap("Take over a shift", "Tap the last set");
    await p.tap("Day 2");
    await p.tap("[aria-label='3x3x3 Round 3 Set A']", "Opened up to");
    await relock(p);
    await unlock(p);
    await p.tap("[data-a=menu]");
    const menu = await p.shot("Delete all passcodes");
    await p.tap("Delete all passcodes", "Backup sets used");
    const ask = await p.shot("[data-a=wipeAll]");
    await p.tap("[data-a=wipeAll]", "No passcodes on this phone");
    await p.sees("Ready to use without internet");
    await board("9-delete", {
      a: [0, 0, "Press ⋯", "After the competition.", menu],
      b: [1, 0, "Write down the list", "It comes only if you used backup sets.", ask],
      c: [2, 0, "Nothing left", "Every Delegate has to do this.", await p.shot()],
    }, [["a", 0, "b"], ["b", 0, "c"]]);
    await p.close();
  },
});

try {
  await mkdir(join(HERE, "th"), { recursive: true });
  const wanted = process.argv.slice(2);
  const left = Object.entries(flows).filter(([name]) => !wanted.length || wanted.some((w) => name.startsWith(w))).map(([, make]) => make);
  await Promise.all(Array.from({ length: 4 }, async () => { while (left.length) await left.shift()(); })); // 4 at a time
} finally {
  const ended = new Promise((done) => chrome.on("exit", done));
  chrome.kill();
  await ended;
  server.close();
  socket.close();
  await rm(temp, { recursive: true, force: true }); // only what this run made
}
