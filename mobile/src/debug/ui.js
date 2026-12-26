// What the debug menu itself is showing. Kept apart from the app, which knows nothing of it.
import { useSyncExternalStore } from 'react';

let s = { open: false, busy: '', say: '', bad: false, preview: null, x: 0, y: 0 };
const subs = new Set();
export const ui = {
  get: () => s,
  set(p) {
    s = { ...s, ...p };
    subs.forEach((f) => f());
  },
  subscribe(f) {
    subs.add(f);
    return () => subs.delete(f);
  },
};
export const useUi = () => useSyncExternalStore(ui.subscribe, ui.get, ui.get);
let t = null;
export function say(text, bad = false) {
  clearTimeout(t);
  ui.set({ say: text || '', bad });
  if (text) t = setTimeout(() => ui.set({ say: '' }), bad ? 9000 : 6000);
}
