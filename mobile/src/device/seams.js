import { useEffect, useRef, useSyncExternalStore } from 'react';

// The few places where the debug menu (src/debug, test builds only) reaches into the app. In the
// store app nobody uses them, and they do nothing.

// "Open this": a screen says how to open its pages and pop-ups, by name.
const openers = new Map();
export function useOpener(name, fn) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    const call = (...a) => f.current(...a);
    openers.set(name, call);
    return () => {
      if (openers.get(name) === call) openers.delete(name);
    };
  }, [name]);
}
export const openerOf = (name) => openers.get(name) || null;

// Something to draw over every screen and pop-up (the TEST tag).
let overlay = null;
const subs = new Set();
const sub = (fn) => {
  subs.add(fn);
  return () => subs.delete(fn);
};
export function setOverlay(C) {
  overlay = C;
  subs.forEach((fn) => fn());
}
export const useOverlay = () => useSyncExternalStore(sub, () => overlay, () => overlay);

// What holding the build number does.
let hold = null;
export function setHold(fn) {
  hold = fn;
  subs.forEach((f) => f());
}
export const held = () => { if (hold) hold(); };
export const useHold = () => useSyncExternalStore(sub, () => !!hold, () => !!hold);

// Pretend answers for things that leave the app: { pickText, buy }.
let fakes = {};
export const setFakes = (f) => { fakes = f || {}; };
export const fakeOf = (name) => fakes[name] || null;
