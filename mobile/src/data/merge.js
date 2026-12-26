import { appNow } from '../device/clock';

// Merge two copies of the saved data (this phone and a backup). Ported unchanged from the
// HTML app's cloudMerge so both apps agree: for each session the newer `updated` wins, a
// deletion wins over any older copy of that session, the newer profile (by pAt) wins,
// and deletion records older than 120 days are dropped. Nothing else is dropped.
export function mergeData(a, b, now = appNow()) {
  a = a || {};
  b = b || {};
  const del = { ...(b.del || {}) };
  for (const [k, t] of Object.entries(a.del || {})) del[k] = Math.max(t, del[k] || 0);
  const old = now - 120 * 864e5;
  for (const k of Object.keys(del)) if (del[k] < old) delete del[k];
  const sessions = {};
  const A = a.sessions || {};
  const B = b.sessions || {};
  for (const id of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = A[id];
    const y = B[id];
    const w = !y ? x : !x ? y : (y.updated || 0) > (x.updated || 0) ? y : x;
    if (del[id] && del[id] >= (w.updated || 0)) continue;
    sessions[id] = w;
  }
  const pa = a.pAt || 0;
  const pb = b.pAt || 0;
  const useB = b.profile && (!a.profile || pb > pa);
  return { profile: useB ? b.profile : a.profile || null, pAt: useB ? pb : pa, sessions, del };
}

// True when two copies hold the same profile, sessions and deletions (HTML app's snap()).
export function sameData(x, y) {
  const snap = (d) => JSON.stringify({ p: d.profile || null, s: d.sessions || {}, d: d.del || {} });
  return snap(x) === snap(y);
}
