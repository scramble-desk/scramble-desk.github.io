// The checklist's logic without any page code, so that Node can test it.
import { WORDS } from "./words.js";

const HEADER = /^Scramble checklist v([12]): (.*)$/; // v2 has backup sets at the end
const PLACE = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) \| ([^|]*) \| ([^|]*)$/;
const SET = /^(.+) Round (\d+) (Set [A-Z]|Attempt \d+):(.*)$/;
const BACKUP = /^Backup sets \| (.*)$/;
const BACKUP_SET = /^(.+) Round (\d+) (Set [A-Z]+(?: Attempt \d+)?):(.*)$/;

// isList tells whether text is such a list, whole or not.
export const isList = (text) => HEADER.test(text.trimStart().split(/\r?\n/, 1)[0].trimEnd());

// parsePasscodes reads the text that Scramble Organizer copies (Result.Passcodes in organizer.go).
// It throws an Error whose message can be shown to the user.
export function parsePasscodes(text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const header = lines.length && lines[0].match(HEADER);
  if (!header) {
    throw new Error("This is not a passcode list. Copy everything in TNoodle’s passcode file, from its first line, or click “Copy passcodes” in Scramble Organizer. Then paste again.");
  }

  const rounds = [];
  let place = null;
  let backup = null; // { name, sets }: name is the one in the backup zip
  for (const line of lines.slice(1)) {
    if (backup) {
      const b = line.match(BACKUP_SET);
      if (!b) throw new Error("The passcode list is damaged. Copy it again on the computer.");
      backup.sets.push({ event: b[1], round: Number(b[2]), name: b[3], code: b[4].trim() });
      continue;
    }
    const start = header[1] === "2" && line.match(BACKUP);
    if (start) {
      backup = { name: start[1].trim(), sets: [] };
      continue;
    }
    const p = line.match(PLACE);
    if (p) {
      place = { date: p[1], time: p[2], venue: p[3].trim(), room: p[4].trim() };
      rounds.push({ ...place, event: "", round: 0, sets: [] });
      continue;
    }
    const s = line.match(SET);
    if (!s || !place) {
      throw new Error("The passcode list is damaged. Copy it again on the computer.");
    }
    const round = rounds[rounds.length - 1];
    round.event = s[1];
    round.round = Number(s[2]);
    round.sets.push({ name: s[3], code: s[4].trim() });
  }
  if (!rounds.length || rounds.some((r) => !r.sets.length) || (header[1] === "2" && !backup?.sets.length)) {
    throw new Error("The passcode list is incomplete. Copy it again on the computer.");
  }
  const data = { competition: header[2], rounds, done: [] };
  return backup ? { ...data, backup, used: [] } : data;
}

// listSets numbers every set in schedule order. The numbers are what data.done holds.
export function listSets(data) {
  return data.rounds.flatMap((round, r) => round.sets.map((set) => ({ ...set, r, round })))
    .map((set, id) => ({ ...set, id }));
}

// ---- Backup sets: any of them can stand in for any round of its event ----
// data.used holds { id, r }: backup set id was opened for data.rounds[r]. Lists without backup sets have neither field.

const uses = (data, id) => (data.used || []).filter((u) => u.id === id);

// listBackups returns the backup sets of an event, with the ones never used first.
export function listBackups(data, event) {
  return (data.backup?.sets || [])
    .map((set, id) => ({ id, name: set.name, code: set.code, from: set.from || data.backup.name, round: { event: set.event, round: set.round }, backup: true, used: uses(data, id).map((u) => u.r) }))
    .filter((set) => set.round.event === event)
    .sort((a, b) => (a.used.length > 0) - (b.used.length > 0) || a.id - b.id);
}

// useBackup notes that a backup set was opened for round r. It returns false when that was noted already.
// n is the group (or attempt) without a passcode of its own that it was opened for, and time is when.
export function useBackup(data, id, r, n, time) {
  const isSame = (u) => u.id === id && u.r === r && (n === undefined || u.n === n);
  if (data.used.some(isSame)) return false;
  data.used.push(n === undefined ? { id, r } : { id, r, n, time });
  return true;
}

// usedBackups lists what the delegate needs to submit the scrambles, in schedule order and without repeats.
export function usedBackups(data) {
  const lines = [...(data.used || [])].sort((a, b) => a.r - b.r || a.id - b.id).map(({ id, r }) => {
    const [round, set] = [data.rounds[r], data.backup.sets[id]];
    return { round: `${round.event} Round ${round.round}`, set: `BACKUP Round ${set.round} ${set.name}`, ...(set.from && { from: set.from }) };
  });
  return lines.filter((a, i) => lines.findIndex((b) => a.round === b.round && a.set === b.set && a.from === b.from) === i);
}

// ---- Encryption: AES-256-GCM with a key made from the PIN or the words ----

const ITERATIONS = 600000;
const MAX_ITERATIONS = 5000000; // a crafted file must not freeze the phone

const toBase64 = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function deriveKey(secret, salt, iterations) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

// newLock makes a fresh key from secret. Keep it to seal again without asking for the secret.
export async function newLock(secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { key: await deriveKey(secret, salt, ITERATIONS), salt, iterations: ITERATIONS };
}

export async function seal(lock, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // must be new for every seal
  const bytes = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, lock.key, new TextEncoder().encode(JSON.stringify(data)));
  return JSON.stringify({
    scrambleChecklist: 1,
    iterations: lock.iterations,
    salt: toBase64(lock.salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(bytes)),
  });
}

// isLocked tells whether text is a file that seal made, here or in Scramble Organizer.
export function isLocked(text) {
  try {
    return "scrambleChecklist" in JSON.parse(text);
  } catch {
    return false;
  }
}

export class WrongSecretError extends Error {}

// unseal returns { lock, data }, or throws WrongSecretError when secret does not fit.
export async function unseal(text, secret) {
  let box, salt, iv, bytes;
  try {
    box = JSON.parse(text);
    if (box.scrambleChecklist !== 1 || !Number.isInteger(box.iterations) || box.iterations < 1 || box.iterations > MAX_ITERATIONS) throw 0;
    [salt, iv, bytes] = [box.salt, box.iv, box.data].map(fromBase64);
  } catch {
    throw new Error("This is not a passcode file from Scramble Desk or Scramble Organizer.");
  }
  const lock = { key: await deriveKey(secret, salt, box.iterations), salt, iterations: box.iterations };
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, lock.key, bytes);
  } catch {
    throw new WrongSecretError();
  }
  return { lock, data: JSON.parse(new TextDecoder().decode(plain)) };
}

// ---- The words that open a locked file ----

// randomWords picks 4 of 1024 words: 40 random bits.
export function randomWords() {
  return Array.from(crypto.getRandomValues(new Uint16Array(4)), (n) => WORDS[n % WORDS.length]).join(" ");
}

// cleanWords forgives capitals, commas and extra spaces in typed words.
export const cleanWords = (text) => (text.toLowerCase().match(/[a-z]+/g) || []).join(" ");
