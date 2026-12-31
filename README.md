# Scramble Desk

**English** | [ภาษาไทย](README.th.md)

A phone page for WCA Delegates. On competition day it opens the scramble passcodes set by set, in the order of the schedule, and shows each group with its people.

**https://scramble-desk.github.io**

It has two pages:

| Page | What it is for |
|---|---|
| **Passcodes** | Opens and copies the passcode of each scramble set. Locked with a PIN. |
| **Schedule** | The rounds, groups, competitors, judges, scramblers and runners from the WCA website. No PIN, and no passcodes. |

**[Screen flow](docs/screen-flow.md)** shows the steps with pictures of the real screens. **[Diagrams](docs/diagrams.md)** show every way between the screens, and where the data goes.

This is not an official WCA page.

## Before the competition

1. Open the page on your phone. On an iPhone, add it to the Home Screen first and open it from there: passcodes that you paste in Safari are not in that copy.
2. Press **Schedule and groups** and find the competition. This needs internet.
3. Bring the passcodes to the phone, in one of these ways:

   | From | On the phone |
   |---|---|
   | [Scramble Organizer](https://github.com/CristCuber/scramble-organizer), **Copy passcodes** | Press **Paste scramble passcodes**. |
   | Scramble Organizer, **Download locked file** | Press **Open from a file**, choose the file and type its 4 words. |
   | TNoodle's passcode file, `… - Computer Display PDF Passcodes - SECRET.txt` | Press **Open from a file** and choose it, or copy everything in it and press **Paste scramble passcodes**. The page needs the schedule to sort it. |

   TNoodle's file is not locked: anyone who has it can read the passcodes. Do not send it through a chat if you can use the locked file.
4. Look at what the page found, and add backup passcodes there if you have them. Then choose a PIN of 6 digits, and delete TNoodle's file from the phone, and from the chat or cloud that brought it there.
5. Open one PDF with its passcode. The page cannot tell whether the passcodes and the PDFs were made together: see [How the page checks what you give it](#how-the-page-checks-what-you-give-it).
6. Press **⋯**, then **Send to a delegate**. Share the locked file, and say the 4 words in person.

With pictures: [Load the schedule](docs/screen-flow.md#1-load-the-schedule), [Bring the passcodes](docs/screen-flow.md#2-bring-the-passcodes) and [Send them to another Delegate](docs/screen-flow.md#3-send-them-to-another-delegate).

After the first visit both pages open without internet. The schedule then stays as it was at the last update.

### How the page checks what you give it

The page looks at the text itself, not at the name of the file. It does this on the phone.

| The text starts with | It is | Paste | Open from a file |
|---|---|---|---|
| `Scramble checklist v1:` or `v2:` and the competition | The list of Scramble Organizer | Yes | Yes |
| `SECRET SCRAMBLE SET PASSCODES` | TNoodle's passcode file | Yes | Yes |
| `{` and has `scrambleChecklist` in it | A locked file | No | Yes, then it asks for the 4 words |
| Anything else | Unknown | Refused | Refused |

TNoodle's zip can also have a file with `ORDERED` in its name. It has the same passcodes in another order, so you can use either one.

Then the page reads every set:

- **The list of Scramble Organizer:** it refuses a list without its first line, with a line that it cannot read, or with a round that has no sets.
- **TNoodle's file:** it refuses a file for another competition than the schedule, or with the same set twice.
- **A locked file:** it does not open with wrong words, or when anything in it was changed.

For the first two it then shows **Check the passcodes**, with a warning in these cases:

- **No passcode:** the schedule has groups that are not in the text. Maybe its last lines were not copied.
- **A passcode does not look whole:** it is not as long as the others. TNoodle makes them all equally long, so a part of it is missing. Press **Start again** and copy everything.
- **Is that all of them?** There is no schedule on the phone, so the page cannot know. Compare the number of sets with **PDFs** in Scramble Organizer, or load the schedule first.

**What the page cannot see:**

- **Missing backup sets,** because they are not in the schedule. Compare their number with Scramble Organizer.
- **A wrong passcode** that is as long as the others.
- **Passcodes that belong to other PDFs,** or a new list that was made from the backup file.

So open one PDF with its passcode in any case.

## At the competition

- **Next** shows the next group, its people and its set. Opening the set copies the passcode and ticks it.
- **Undo** is there right after you open a set. Later, tap the set again and press **Mark as not opened**.
- The strip at the top says how early or late the competition is, from the last set that you opened. If a set is 30 minutes or more too early, the page asks before it opens it.
- **Take over a shift** ticks everything up to the set that the other Delegate opened last. Phones do not share their ticks.
- **Backup** in a round opens a backup set for it. Use one backup set for one group only.
- The page locks when you leave it. After 5 wrong PINs you have to wait, longer each time.

With pictures: [Open a set](docs/screen-flow.md#4-open-a-set), [Open a set too early](docs/screen-flow.md#5-open-a-set-too-early), [A set was opened by mistake](docs/screen-flow.md#6-a-set-was-opened-by-mistake) and [Take over a shift](docs/screen-flow.md#8-take-over-a-shift).

### When the groups change

Open **Schedule** with internet, or press **Update** there. The checklist then follows the new groups. Ticks and passcodes stay with their sets.

- **A new group** has no passcode. Both pages say so until you add one or open a backup set for it.
- **A set without a group** moves to **No group now** at the end. You can still open it.

Group 1 uses Set A, group 2 uses Set B, and so on.

### When you need more passcodes

Press **⋯**, then **Add passcodes**. You can paste from Scramble Organizer or TNoodle, paste backup passcodes, or press **Open from a file** for a locked file or TNoodle's file.

- The page fills in only what is missing.
- For TNoodle's file, the page asks whether it has the main or the backup scrambles. Both files can have the same name, so check it before you answer.
- If TNoodle made all scrambles again, the other sets have new passcodes too. The page keeps the ones that it has, because they belong to the PDFs that you have now. Use only the new group's PDF from the new files.
- To use all the new PDFs, press **Replace … not opened yet**. Opened sets never change.
- Send the new passcodes to the other Delegates.

With pictures: [A group has no passcode](docs/screen-flow.md#7-a-group-has-no-passcode).

## After the competition

Press **⋯**, then **Delete all passcodes**. If you used backup sets, write down the list that it shows first: you need it to submit the scrambles. Every Delegate has to do this on their own phone.

With pictures: [Delete the passcodes](docs/screen-flow.md#9-delete-the-passcodes).

## Privacy

- The passcodes stay on the phone. The Passcodes page is not allowed to use the network (`connect-src 'none'`).
- They are stored encrypted (AES-GCM, with a key made from the PIN). A PIN has only 6 digits, so it does not replace the lock of the phone.
- A locked file opens only with its 4 words. A file from TNoodle is not locked, and the page cannot delete it for you.
- Only the Schedule page asks the WCA website for data. It gets the names of the sets and which ones were opened, never their passcodes.
- Appearance, schedule and progress are stored on the phone too, not encrypted.

As a diagram: [Where the data goes](docs/diagrams.md#6-where-the-data-goes).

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
| `add.js` | Tells what a file holds, and adds passcodes to a list that is in use |
| `progress.js` | Early or late, and which sets were opened |
| `views.js`, `icons.js`, `style.css`, `theme.js` | What both pages share |
| `version.js` | The version on the first screen and above the PIN |
| `sw.js` | Keeps the offline copy |
| `docs/screen-flow.md`, `docs/screens/` | [Screen flow](docs/screen-flow.md) with pictures, and the script that takes them |
| `docs/diagrams.md` | [Diagrams](docs/diagrams.md) of the screens, the data and the code |

- **When a served file changes,** raise `VERSION` in `sw.js`, and add new files to `FILES`. Phones keep the old copy until then. The new one takes over after every open tab of the page was closed.
- **Before every release,** raise `RELEASE` in `version.js`, and give the commit the same git tag.
- **When a screen, a button or a stored key changes,** change `docs/diagrams.md` too, and take the pictures again with `node docs/screens/make.mjs`.
- **When the guide changes,** change both languages: the Thai pages end in `.th.md`.
- **New sets go to the end of the stored list.** The ticks are stored as positions in it.
- **The list and the locked file are shared with Scramble Organizer.** If you change their format, update `passcodes.txt`, `passcodes-backup.txt` and `passcodes-locked.txt` in the `testdata` folder of both repos. Scramble Organizer's tests write the locked one.
- **For a new WCA event,** add it to `EVENTS` in `wcif.js` here and to `organizer/const.go` in Scramble Organizer, with the name that TNoodle uses.
- The license notices of the icons are in `icons.js`.
