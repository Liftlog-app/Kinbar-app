// Presses the app's own buttons, found by their test names, so "Go to" walks the same way you
// would: every page opens through its real button, and Back works because it is the real page.
let root = null; // any class component inside the app
export const setRoot = (c) => { root = c; };

// The tree on the screen now, in drawing order (later ones are on top).
function walk(visit) {
  let f = root && root._reactInternals;
  if (!f) return;
  while (f.return) f = f.return;
  const top = f.stateNode && f.stateNode.current ? f.stateNode.current : f;
  const go = (n) => {
    for (let x = n; x; x = x.sibling) {
      visit(x);
      if (x.child) go(x.child);
    }
  };
  if (top.child) go(top.child);
}
const props = (f) => f.memoizedProps || {};
export function findAll(id) {
  const out = [];
  walk((f) => { if (props(f).testID === id) out.push(props(f)); });
  return out;
}
export const has = (id) => findAll(id).length > 0;
export function testIDs() {
  const out = [];
  walk((f) => { const t = props(f).testID; if (typeof t === 'string' && out[out.length - 1] !== t) out.push(t); });
  return out;
}

export const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const STEP = 40;
async function until(fn, ms, what) {
  for (let t = 0; t <= ms; t += STEP) {
    const v = fn();
    if (v) return v;
    await pause(STEP);
  }
  throw new Error(`Couldn’t find ${what} on this screen.`);
}
export const waitFor = (id, ms = 4000) => until(() => has(id), ms, `“${id}”`);

// The topmost thing with this name that can be pressed.
export async function press(id, ms = 4000) {
  const p = await until(() => findAll(id).filter((x) => typeof x.onPress === 'function' && !x.disabled).pop(), ms, `“${id}”`);
  p.onPress({ nativeEvent: {}, stopPropagation() {}, preventDefault() {} });
  await pause(60);
}
export async function type(id, text, ms = 4000) {
  const p = await until(() => findAll(id).filter((x) => typeof x.onChangeText === 'function').pop(), ms, `“${id}”`);
  p.onChangeText(text);
  await pause(60);
}
// The first button whose name starts like this.
const like = (start) => until(() => testIDs().find((t) => t.startsWith(start) && !/-status$/.test(t) && findAll(t).some((x) => x.onPress && !x.disabled)), 4000, `“${start}…”`);
// 'name' presses, '~na' presses the first that starts so, '?name' presses when it is there, 'name=text' types, '…name' only waits.
export async function follow(path) {
  for (const s of path) {
    if (typeof s === 'function') await s();
    else if (s[0] === '~') await press(await like(s.slice(1)));
    else if (s[0] === '…') await waitFor(s.slice(1));
    else if (s[0] === '?') { await pause(120); if (has(s.slice(1))) await press(s.slice(1)); }
    else if (s.includes('=')) await type(...s.split('='));
    else await press(s);
  }
}

// Which pages are up, for the bug report: the last screen-like names, topmost last.
const PAGES = /^(screen-\w+|step-\w+|login|onboarding|workout-session|[\w-]+-(page|sheet|screen|view|check|edit|list-view)|import-export|keypad|countdown|hist-menu-sheet)$/;
export const pagesUp = () => [...new Set(testIDs().filter((t) => PAGES.test(t)))];
export const tabNow = () => {
  for (const t of ['Home', 'Workout', 'More']) if (findAll(`tab-${t}`).some((p) => p.accessibilityState && p.accessibilityState.selected)) return t;
  return null;
};
// What was touched: the nearest button or field around the touched view.
export function nameOf(target) {
  let f = target && (target.__internalInstanceHandle || target._internalInstanceHandle);
  for (let i = 0; f && i < 60; i++, f = f.return) {
    const p = props(f);
    if (typeof p.testID === 'string' && (p.onPress || p.onChangeText || p.onClick || p.accessibilityRole)) return p.testID;
  }
  return null;
}
