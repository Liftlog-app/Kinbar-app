// What History should open on, asked for from another tab: a workout ({ id }) or the calendar ({}).
// from: the place of what was tapped, for it to open out of. on: the tab Back goes to, Home if not said.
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
