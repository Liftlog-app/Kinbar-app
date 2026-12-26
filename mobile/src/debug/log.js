// What happened lately, for "Copy bug report": the last 20 things and the last errors. Kept in
// memory only, and never an email address, a name or anything typed.
import { appNow } from '../device/clock';

const KEEP = 20;
const ERRORS = 8;
let acts = [];
let errs = [];
const two = (n) => String(n).padStart(2, '0');
const stamp = () => {
  const d = new Date(appNow());
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};
export const clean = (s) => String(s == null ? '' : s)
  .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)*/g, '[email]')
  .replace(/\beyJ[\w-]+\.[\w.-]+/g, '[login]')
  .replace(/((?:access|refresh|token|password|idToken|apikey|code)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1[hidden]')
  .slice(0, 400);

export function note(kind, text = '') {
  acts = [...acts, `${stamp()} ${kind}${text ? ` ${clean(text)}` : ''}`].slice(-KEEP);
}
export function noteError(e, fatal) {
  const lines = String((e && e.stack) || '').split('\n').slice(1, 4).map((l) => l.trim());
  errs = [...errs, `${stamp()} ${fatal ? 'CRASH ' : ''}${clean((e && e.message) || e)}${lines.length ? `\n    ${clean(lines.join('\n    '))}` : ''}`].slice(-ERRORS);
}
export const actions = () => acts;
export const errors = () => errs;

let set = false;
export function watch() {
  if (set) return;
  set = true;
  const was = console.error;
  console.error = (...a) => {
    noteError(a[0] instanceof Error ? a[0] : { message: a.map((x) => (x instanceof Error ? x.message : String(x))).join(' ') });
    was(...a);
  };
  const G = globalThis.ErrorUtils;
  if (G && G.getGlobalHandler) {
    const old = G.getGlobalHandler();
    G.setGlobalHandler((e, fatal) => {
      noteError(e, fatal);
      if (old) old(e, fatal);
    });
  }
}
export const forget = () => { acts = []; errs = []; };
