// What History should open on, asked for from another tab: a workout ({ id }) or the calendar ({}).
// from: the place of what was tapped, for it to open out of. on: the tab Back goes to, Home if not said.
// back: what Back is called, when that isn't the tab's name. month: the month the calendar opens on.
// row: a meet's row in the list it was opened from, handed back in the note if it is deleted.
// History is made anew each time it opens, so it reads this once.
let asked = null;
export function askHistory(what = {}) {
  asked = what;
}
export function takeHistory() {
  const a = asked;
  asked = null;
  return a;
}
// What the tab under History should say once it shows again: { text, undo, row }. Read once.
let note = null;
export function leaveNote(x) {
  note = x;
}
export function takeNote() {
  const x = note;
  note = null;
  return x;
}
