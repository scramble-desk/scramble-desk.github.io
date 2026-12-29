# Screen flow

**English** | [ภาษาไทย](screen-flow.th.md)

What you see on the phone, step by step. The pictures are of the real pages. The competition, the people and the passcodes in them are made up.

A coloured frame is the button to tap, and its arrow goes to the screen that comes next. Tap a picture to make it larger.

**Before the competition**

1. [Load the schedule](#1-load-the-schedule)
2. [Bring the passcodes](#2-bring-the-passcodes)
3. [Send them to another Delegate](#3-send-them-to-another-delegate)

**At the competition**

4. [Open a set](#4-open-a-set)
5. [Open a set too early](#5-open-a-set-too-early)
6. [A set was opened by mistake](#6-a-set-was-opened-by-mistake)
7. [A group has no passcode](#7-a-group-has-no-passcode)
8. [Take over a shift](#8-take-over-a-shift)

**After the competition**

9. [Delete the passcodes](#9-delete-the-passcodes)

The [diagrams](diagrams.md) show every screen and every way between them, also the rare ones. The [README](../README.md) explains the steps in words.

## 1. Load the schedule

![Start screen, search for the competition, rounds of the day, people of a group](screens/1-schedule.png)

## 2. Bring the passcodes

From the Schedule page, **Passcodes** brings you back to the first screen.

![Start screen, check the passcodes, choose a PIN, the checklist; for a locked file first its 4 words](screens/2-passcodes.png)

A file that is not locked goes to **Check the passcodes** too, like pasted text.

## 3. Send them to another Delegate

![The menu, the 4 words with the button to share, then on the other phone the 4 words and a new PIN](screens/3-send-to-a-delegate.png)

## 4. Open a set

![Type the PIN, the next group, the opened set with its passcode, the passcode in large type; and the people of the group](screens/4-open-a-set.png)

## 5. Open a set too early

The page asks when a group starts in 30 minutes or more.

![The next group, the question whether to open it now, the opened set](screens/5-too-early.png)

## 6. A set was opened by mistake

![Tap the opened set again, press Mark as not opened, it is the next set again](screens/6-opened-by-mistake.png)

## 7. A group has no passcode

Here the schedule got a fifth group on the competition day.

![The warning; one way to a backup set, the other way to adding new passcodes](screens/7-group-without-passcode.png)

## 8. Take over a shift

![The menu, tap the last set that was opened, all sets before it are ticked](screens/8-take-over-a-shift.png)

## 9. Delete the passcodes

![The menu, the question with the list of used backup sets, the empty start screen](screens/9-delete.png)

## Making the pictures again

`docs/screens/make.mjs` uses the real pages in a browser without a window, tap by tap, and draws the arrows. It makes the pictures in English and Thai. It stops with an error when a button is not there any more. Run it when a screen changes:

```bash
node docs/screens/make.mjs
```

It needs Node 22 or newer, and Chrome or Playwright's Chromium: put the path in `CHROME` if it does not find one. A number, such as `node docs/screens/make.mjs 6`, makes only the picture of that chapter.
