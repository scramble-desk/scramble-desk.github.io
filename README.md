# Scramble Desk

A phone page for WCA Delegates. On competition day it opens the scramble passcodes set by set, in the order of the schedule, and shows each group with its people.

**https://scramble-desk.github.io**

It has two pages:

| Page | What it is for |
|---|---|
| **Passcodes** | Opens and copies the passcode of each scramble set. Locked with a PIN. |
| **Schedule** | The rounds, groups, competitors, judges, scramblers and runners from the WCA website. No PIN, and no passcodes. |

This is not an official WCA page.

## Before the competition

1. Open the page on your phone. On an iPhone, add it to the Home Screen first and open it from there: passcodes that you paste in Safari are not in that copy.
2. Press **Schedule and groups** and find the competition. This needs internet.
3. Get the passcodes, in one of these ways:
   - Press **Copy passcodes** in [Scramble Organizer](https://github.com/CristCuber/scramble-organizer).
   - Copy everything in TNoodle's passcode file, `… - Computer Display PDF Passcodes - SECRET.txt`. The page needs the schedule to sort it.
4. Press **Paste scramble passcodes** and choose a PIN of 6 digits. After TNoodle's file, the page first shows which sets it found. You can add backup passcodes there.
5. Open one PDF with its passcode. The page cannot tell whether the passcodes and the PDFs were made together.
6. Press **⋯**, then **Send to a delegate**. Share the locked file, and say the 4 words in person.

After the first visit both pages open without internet. The schedule then stays as it was at the last update.

## At the competition

- **Next** shows the next group, its people and its set. Opening the set copies the passcode and ticks it.
- **Undo** is there right after you open a set. Later, tap the set again and press **Mark as not opened**.
- The strip at the top says how early or late the competition is, from the last set that you opened. If a set is 30 minutes or more too early, the page asks before it opens it.
- **Take over a shift** ticks everything up to the set that the other Delegate opened last. Phones do not share their ticks.
- **Backup** in a round opens a backup set for it. Use one backup set for one group only.
- The page locks when you leave it. After 5 wrong PINs you have to wait, longer each time.

### When the groups change

Open **Schedule** with internet, or press **Update** there. The checklist then follows the new groups. Ticks and passcodes stay with their sets.

- **A new group** has no passcode. Both pages say so until you add one or open a backup set for it.
- **A set without a group** moves to **No group now** at the end. You can still open it.

Group 1 uses Set A, group 2 uses Set B, and so on.

### When you need more passcodes

Press **⋯**, then **Add passcodes**. You can paste from Scramble Organizer or TNoodle, paste backup passcodes, or open a file from a delegate.

- The page fills in only what is missing.
- If TNoodle made all scrambles again, the other sets have new passcodes too. The page keeps the ones that it has, because they belong to the PDFs that you have now. Use only the new group's PDF from the new files.
- To use all the new PDFs, press **Replace … not opened yet**. Opened sets never change.
- Send the new passcodes to the other Delegates.

## After the competition

Press **⋯**, then **Delete all passcodes**. If you used backup sets, write down the list that it shows first: you need it to submit the scrambles. Every Delegate has to do this on their own phone.

## Privacy

- The passcodes stay on the phone. The Passcodes page is not allowed to use the network (`connect-src 'none'`).
- They are stored encrypted (AES-GCM, with a key made from the PIN). A PIN has only 6 digits, so it does not replace the lock of the phone.
- Only the Schedule page asks the WCA website for data. It gets the names of the sets and which ones were opened, never their passcodes.
- Appearance, schedule and progress are stored on the phone too, not encrypted.

## Development

Plain HTML, CSS and JavaScript modules, without a build step. GitHub Pages serves the `main` branch, so a merge is live within a few minutes. Do not merge on a competition day.

```bash
node --test
```

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

| File | Contents |
|---|---|
| `index.html`, `app.js` | The Passcodes page |
| `schedule.html`, `schedule.js` | The Schedule page |
| `core.js`, `words.js` | Reads the list, encrypts it, and makes the 4 words |
| `wcif.js` | Reads the schedule and groups of the WCA website |
| `tnoodle.js` | Reads TNoodle's passcode file |
| `layout.js` | Puts the sets in the order of the newest schedule |
| `add.js` | Adds passcodes to a list that is in use |
| `progress.js` | Early or late, and which sets were opened |
| `views.js`, `icons.js`, `style.css`, `theme.js` | What both pages share |
| `sw.js` | Keeps the offline copy |

- **When a served file changes,** raise `VERSION` in `sw.js`, and add new files to `FILES`. Phones keep the old copy until then. The new one takes over after every open tab of the page was closed.
- **New sets go to the end of the stored list.** The ticks are stored as positions in it.
- **The list format is shared with Scramble Organizer.** If you change it, update `passcodes.txt` and `passcodes-backup.txt` in the `testdata` folder of both repos.
- **For a new WCA event,** add it to `EVENTS` in `wcif.js` here and to `organizer/const.go` in Scramble Organizer, with the name that TNoodle uses.
- The license notices of the icons are in `icons.js`.
