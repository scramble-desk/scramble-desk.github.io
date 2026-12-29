# Diagrams

**English** | [ภาษาไทย](diagrams.th.md)

How [Scramble Desk](../README.md) works, in pictures. GitHub draws them from the text in this file ([Mermaid](https://mermaid.js.org)), so change the text when the app changes.

To see the real screens, open the [screen flow with pictures](screen-flow.md).

**For Delegates**

1. [Getting the passcodes on the phone](#1-getting-the-passcodes-on-the-phone)
2. [The checklist](#2-the-checklist)
3. [Adding passcodes later](#3-adding-passcodes-later)
4. [The Schedule page](#4-the-schedule-page)
5. [Opening a set](#5-opening-a-set)

**For developers**

6. [Where the data goes](#6-where-the-data-goes)
7. [Locked and unlocked](#7-locked-and-unlocked)
8. [Which set belongs to which group](#8-which-set-belongs-to-which-group)
9. [The files of the code](#9-the-files-of-the-code)

In the screen flows, a box is a screen, a box with round ends is a sheet that comes up over the checklist, and a box with double sides is the other page. The word in brackets is the name in `app.js` or `schedule.js`.

## 1. Getting the passcodes on the phone

```mermaid
flowchart TD
  visit([Open the page]) --> stored{Passcodes on<br/>this phone?}
  stored -->|Yes| locked["Enter your PIN<br/>(locked)"]
  stored -->|No| start["No passcodes on this phone<br/>(start)"]

  start -->|Schedule and groups| schedule[[Schedule page]]
  start -->|Paste scramble passcodes| read{What is<br/>in the text?}
  start -->|Open from a file| read

  read -->|List of Scramble Organizer,<br/>or TNoodle's file| check["Check the passcodes<br/>(check)"]
  read -->|Locked file| words["Type the 4 words<br/>(words)"]
  read -.->|Something else| refused[Refused, with the reason]

  check -->|Add backup| check
  check -->|Continue| setPin["Set a PIN, twice<br/>(setPin)"]
  words -->|The words fit| setPin
  setPin -->|Both are the same| list["Checklist<br/>(list)"]
  locked -->|Right PIN| list
```

- When the phone does not let the page read the clipboard, a box to paste into comes up first (`paste`).
- A locked file is refused when it is pasted: it has to be opened from a file.
- TNoodle's file needs the schedule, so load that first.
- Until the PIN is set, nothing is stored.

## 2. The checklist

```mermaid
flowchart LR
  list["Checklist<br/>(list)"]

  list <-->|Groups, Judges, Competitors| group["People of a group<br/>(group)"]
  list <-->|Large| large["Passcode in large type<br/>(large)"]
  list -->|Schedule: locks first| schedule[[Schedule page]]
  list -->|Backup| backup(["Open a backup set?<br/>(backup)"])
  list -->|Tap a group without a passcode| lack(["Has no passcode<br/>(lack)"])
  list -->|The ⋯ button| menu(["More<br/>(menu)"])

  lack -->|Use a backup set| backup
  lack -->|Add passcodes| add["Add passcodes<br/>(add)"]
  backup -->|Tap a backup set| list

  menu -->|Add passcodes| add
  menu -->|Send to a delegate| send["The 4 words and<br/>the locked file<br/>(send)"]
  menu -->|Take over a shift| takeOver["Tap the last set<br/>that was opened"]
  menu -->|Lock now| locked["Enter your PIN<br/>(locked)"]
  menu -->|Delete all passcodes| wipe(["Delete all passcodes?<br/>(wipe)"])

  takeOver -->|Tap or Cancel| list
  wipe -->|Delete| start["No passcodes on this phone<br/>(start)"]
```

- Every other screen and sheet has a button back to the checklist.
- **Forgot the PIN?** on the PIN screen opens the same question as **Delete all passcodes**.
- Leaving the page locks it, from any of these screens: see [Locked and unlocked](#7-locked-and-unlocked).

## 3. Adding passcodes later

```mermaid
flowchart TD
  add["Add passcodes<br/>(add)"]
  add -->|Paste scramble passcodes| main["Read as<br/>main scrambles"]
  add -->|Paste backup passcodes:<br/>only TNoodle's file| spare["Read as<br/>backup scrambles"]
  add -->|Open from a file| kind{What is<br/>in the file?}

  kind -->|List of Scramble Organizer| main
  kind -->|Locked file| words["Type the 4 words<br/>(words)"]
  kind -->|TNoodle's file| which["What is in this file?<br/>(which)"]
  words --> main
  which -->|Main scrambles| main
  which -->|Backup scrambles| spare

  main --> more["Check the new passcodes<br/>(checkMore)"]
  spare --> more
  more -->|Add: only what is missing| list["Checklist<br/>(list)"]
  more -->|Replace: also change<br/>sets not opened yet| list
```

- Pasted text of TNoodle counts as what the button says. Only for a file does the page ask.
- A list or a locked file can bring its own backup sets. They are added too.
- When something is refused, **Add passcodes** comes back with the reason.
- Some phones hide the page behind the file picker, and then it locks. It goes on with the file after the PIN.

## 4. The Schedule page

```mermaid
flowchart LR
  visit([Open the page]) --> stored{Schedule on<br/>this phone?}
  stored -->|No| pick["Find the competition<br/>(pick)"]
  stored -->|Yes| day["Rounds of a day<br/>(day)"]

  pick -->|Choose one| day
  day <-->|Tap a round| group["People of a group<br/>(group)"]
  day -->|The ⋯ button| menu(["More"])
  menu -->|Change competition| pick
  day -->|Passcodes| passcodes[[Passcodes page]]
  pick -->|Go to passcodes| passcodes
```

It asks the WCA website for the newest groups when it opens, when you come back to it after a minute or more, and when you press **Update**. Without internet it keeps the schedule that it has.

## 5. Opening a set

```mermaid
flowchart TD
  tap([Tap a set]) --> shift{Taking over<br/>a shift?}
  shift -->|Yes| upto[Tick every set<br/>up to this one]
  shift -->|No| early{Not opened yet,<br/>and 30 minutes<br/>or more too early?}

  early -->|Yes| ask(["Open it now?<br/>(early)"])
  early -->|No| copy{Can the page<br/>copy it?}
  ask -->|Wait| nothing([Nothing changes])
  ask -->|Open now| copy

  copy -->|Yes| copied[Copied, and shown]
  copy -->|No| type[Shown, to type by hand]
  copied --> first{Opened<br/>before?}
  type --> first

  first -->|No| tick[Tick it, and note the time]
  first -->|Yes| again[The tick stays.<br/>Mark as not opened<br/>takes it away]
  tick --> save[(Save on the phone)]
  upto --> save
  again --> save
```

- **Undo** is there right after a tick, also after taking over a shift.
- When the competition already runs 30 minutes or more early, the page does not ask again for each group.
- A backup set gets the same question. For extra attempts, the start of the round counts. The page notes for which round it was used, and for which group if that group has no passcode of its own.

## 6. Where the data goes

```mermaid
flowchart TB
  subgraph computer [Computer]
    tnoodle[TNoodle] -->|zip| organizer[Scramble Organizer]
  end
  wca[(WCA website)]

  subgraph phone [Phone]
    passcodes["Passcodes page<br/>no network access"]
    schedule["Schedule page<br/>only the WCA website"]
    box[("box<br/>encrypted with the PIN")]
    plan[("schedule<br/>not encrypted")]
    progress[("progress<br/>not encrypted,<br/>no passcodes")]
  end

  other[Phone of another Delegate]
  pdf[PDF of a set]

  tnoodle -->|Passcode file, not locked| passcodes
  organizer -->|List, or locked file| passcodes
  wca -->|Schedule, groups, names| schedule

  passcodes <--> box
  passcodes --> progress
  progress --> schedule
  schedule --> plan
  plan --> passcodes

  passcodes -->|Locked file.<br/>The 4 words go in person| other
  passcodes -->|Clipboard:<br/>one passcode| pdf
```

All of it is in `localStorage`, and the names begin with `scramble-checklist.`:

| Name | Holds | Encrypted | Written by | Read by |
|---|---|---|---|---|
| `box` | Passcodes, ticks, times, the 4 words | Yes | Passcodes | Passcodes |
| `progress` | Names of the sets, and when they were opened | No | Passcodes | Schedule |
| `schedule` | Rounds, groups and names of the people | No | Schedule | Both |
| `fails` | How many wrong PINs, and until when to wait | No | Passcodes | Passcodes |
| `theme` | Light or dark | No | Both | Both |

The network limit is the `Content-Security-Policy` in `index.html` and `schedule.html`. The browser does not keep the two pages apart in `localStorage`, so `schedule.js` must never read `box`.

## 7. Locked and unlocked

```mermaid
stateDiagram-v2
  state "No passcodes" as Empty
  state "Unlocked: passcodes in memory" as Unlocked
  state "Locked: only the encrypted box" as Locked
  state "Locked, and has to wait" as Waiting

  [*] --> Empty: nothing is stored
  [*] --> Locked: a box is stored
  Empty --> Unlocked: passcodes, and a new PIN
  Unlocked --> Locked: page hidden, Lock now, or Schedule
  Locked --> Unlocked: right PIN
  Locked --> Waiting: wrong PIN, from the 5th on
  Waiting --> Locked: time is over
  Unlocked --> Empty: Delete all passcodes
  Locked --> Empty: Forgot the PIN
  Waiting --> Empty: Forgot the PIN
```

- The wait is 30 seconds after the 5th wrong PIN, and doubles with each further one, up to 15 minutes. The right PIN sets the count back.
- The key is made with PBKDF2 (SHA-256, 600,000 rounds) and encrypts with AES-256-GCM. The locked file uses the same format, with the 4 words in place of the PIN.
- Locking forgets the passcodes and the key. A save that was already under way still finishes.

## 8. Which set belongs to which group

Group 1 uses Set A, group 2 uses Set B, and so on. Fewest Moves and Multiple Blindfolded have one set for each attempt instead. `layout.js` works this out again each time the checklist opens, and never changes the stored list for it.

```mermaid
flowchart TD
  set([A set with a passcode]) --> plan{Schedule of this<br/>competition on the phone?}
  plan -->|No| pasted[In the order of the list,<br/>without people]
  plan -->|Yes| one{Exactly one group<br/>or attempt fits?}
  one -->|Yes| placed[In its round,<br/>with its people]
  one -->|No| round{Its round has no groups yet,<br/>or has this group twice?}
  round -->|Yes| unsure[In its round, but warns:<br/>no certain group]
  round -->|No| loose[No group now,<br/>at the end]

  group([A group without a set]) --> lack[Warning: no passcode]
  lack --> add[Add passcodes]
  lack --> backup[Use a backup set]
```

- When the same group is in two rooms, the venue and the room decide. If they do not, it is not certain.
- If none of the sets fits the schedule, the page keeps the order of the list.
- A set under **No group now** is never the next one, but you can open it.

## 9. The files of the code

An arrow means "imports".

```mermaid
flowchart TD
  subgraph pages [Pages]
    app[app.js]
    schedule[schedule.js]
  end
  subgraph shared [What both pages show]
    views[views.js]
    icons[icons.js]
  end
  subgraph logic [Logic without page code, tested with Node]
    add[add.js]
    tnoodle[tnoodle.js]
    layout[layout.js]
    core[core.js]
    progress[progress.js]
    words[words.js]
    wcif[wcif.js]
  end

  app --> views & icons & add & tnoodle & layout & core & progress
  schedule --> views & icons & layout & progress
  views --> icons & progress
  add --> tnoodle & layout & core
  tnoodle --> layout & core
  core --> words
```

- Left out to keep it readable: every file here except `core.js` and `words.js` also imports `wcif.js`.
- `theme.js` and `sw.js` are not modules. Both HTML pages load `theme.js`, and both page scripts register `sw.js`.
- `core.js` can open the box. Neither `schedule.js` nor any file that it imports uses it.
