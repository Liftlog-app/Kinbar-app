// A tap on a tab in the bar, for a tab that wants to hear about it: here is true when it was already
// the one on screen.
const heard = {};
export function onTabAgain(name, fn) {
  heard[name] = fn;
  return () => { if (heard[name] === fn) delete heard[name]; };
}
export const tabAgain = (name, here) => { if (heard[name]) heard[name](here); };
