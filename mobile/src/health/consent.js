// Sleep, soreness, energy and pain answers are health information, so Kinbar asks before it saves
// any (kinbar.app/health-privacy.html; Washington and Nevada require it). The choice is
// `profile.health = { ok, at }`; without it nobody has been asked yet. A "no" is a rule of the
// store itself (scrubHealth): while it stands, no answer is saved and none stays, wherever it
// would come from (an Undo, another phone, the backup).
export const healthAsked = (profile) => !!(profile && profile.health) || !!globalThis.__kinbarHealthOk;
export const healthOk = (profile) => (profile && profile.health ? !!profile.health.ok : !!globalThis.__kinbarHealthOk);
export const healthNo = (profile) => !!(profile && profile.health && !profile.health.ok);
export const healthPatch = (ok, now) => ({ health: { ok: !!ok, at: now } });

const FIELDS = ['ready', 'feelSkip', 'pain', 'painLog'];

// Any answers saved that turning this off would delete?
export function hasHealthAnswers(data) {
  const p = data.profile || {};
  return !!p.ready || (p.painLog || []).length > 0 || Object.keys(p.pain || {}).length > 0 || Object.values(data.sessions || {}).some((s) => s && s.rd);
}

// The saved data without its health answers when the lifter said no; the same object otherwise.
// A workout that loses its answers is one ms newer, so the backup and other phones follow.
export function scrubHealth(data) {
  if (!data || !healthNo(data.profile)) return data;
  let out = data;
  if (FIELDS.some((f) => f in data.profile)) {
    const profile = { ...data.profile };
    for (const f of FIELDS) delete profile[f];
    out = { ...out, profile };
  }
  const had = Object.entries(data.sessions || {}).filter(([, s]) => s && s.rd);
  if (had.length) {
    const sessions = { ...data.sessions };
    for (const [id, s] of had) {
      const { rd, ...rest } = s;
      sessions[id] = { ...rest, updated: (s.updated || 0) + 1 };
    }
    out = { ...out, sessions };
  }
  return out;
}

// Two phones: the newer profile wins as a whole, but never over a "no" that is newer than its own
// answer. a, b: the two copies `merged` was made from.
export function keepHealthNo(merged, a, b) {
  const mine = (merged.profile && merged.profile.health) || { at: 0 };
  const no = [a, b].map((d) => d && d.profile && d.profile.health).filter((h) => h && !h.ok && (h.at || 0) > (mine.at || 0)).sort((x, y) => y.at - x.at)[0];
  if (!no) return merged;
  return { ...merged, profile: { ...merged.profile, health: no }, pAt: (merged.pAt || 0) + 1 };
}
