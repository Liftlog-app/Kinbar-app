import { convertUnits } from './units';
import { STORAGE_KEY, emptyData, normalize, parse, profileDefaults } from './shape';
import { appNow } from '../device/clock';
import { scrubHealth } from '../health/consent';

// On-device store for the saved data. Same shape and same rules as the HTML app:
// the whole { profile, sessions, pAt, del } object is saved under one key after every
// change, pAt moves forward only when the profile really changed, and a deleted
// session leaves a record in `del`.
//
// storage: anything with async getItem(key) and setItem(key, value). The app passes
// SQLite key-value storage (see ./index.js); tests pass an in-memory one.
// State is replaced, never mutated, so React can tell when it changed.
export function createStore({ storage, now = () => appNow(), key = STORAGE_KEY } = {}) {
  if (!storage) throw new Error('createStore needs a storage');
  let state = emptyData();
  let profSnap = JSON.stringify(state.profile);
  let loaded = false;
  let error = null;
  let queue = Promise.resolve();
  const listeners = new Set();

  let snapshot = { data: state, loaded, error };
  const emit = () => {
    snapshot = { data: state, loaded, error };
    listeners.forEach((fn) => fn());
  };

  function set(next) {
    state = scrubHealth(next);
    emit();
  }

  // Writes run one after another, in order, so a slow write can't overwrite a newer one.
  function persist(quiet) {
    const ps = JSON.stringify(state.profile);
    if (ps !== profSnap) {
      profSnap = ps;
      if (!quiet) state = { ...state, pAt: now() };
    }
    const text = JSON.stringify(state);
    queue = queue
      .then(() => storage.setItem(key, text))
      .then(() => {
        if (error) {
          error = null;
          emit();
        }
      })
      .catch((e) => {
        error = e || new Error('Could not save');
        emit();
      });
    emit();
    return queue;
  }

  async function load() {
    let text = null;
    try {
      text = await storage.getItem(key);
    } catch (e) {
      error = e;
    }
    const raw = parse(text);
    if (text && raw == null) {
      // Unreadable data: keep a copy instead of overwriting it on the next save.
      try {
        await storage.setItem(`${key}.unreadable.${now()}`, text);
      } catch {
        // Nothing more we can do; the app still starts empty.
      }
    }
    state = normalize(raw);
    profSnap = JSON.stringify(state.profile);
    loaded = true;
    emit();
    return state;
  }

  // Merge a patch into the profile, filling the HTML app's defaults on first save.
  function putProfile(patch = {}) {
    // Defaults only fill fields that are missing, so existing fields keep their order and
    // an unchanged profile serializes the same (pAt only moves on a real change).
    const profile = { ...(state.profile || {}) };
    for (const [k, v] of Object.entries(profileDefaults(new Date(now())))) if (!(k in profile)) profile[k] = v;
    Object.assign(profile, patch);
    set({ ...state, profile });
    return persist();
  }

  // Replace the whole profile, e.g. to remove a field (like clearing a cut goal).
  function setProfile(profile) {
    set({ ...state, profile: profile || null });
    return persist();
  }

  function putSession(id, doc) {
    if (!id) throw new Error('putSession needs an id');
    const profile = state.profile || { ...profileDefaults(new Date(now())) };
    set({ ...state, profile, sessions: { ...state.sessions, [id]: doc } });
    return persist();
  }

  function delSession(id) {
    const sessions = { ...state.sessions };
    delete sessions[id];
    set({ ...state, sessions, del: { ...state.del, [id]: now() } });
    return persist();
  }

  // Put back a session deleted a moment ago (History's Undo): drops its delete record.
  function restoreSession(id, doc) {
    if (!id || !doc) return Promise.resolve();
    const del = { ...state.del };
    // Newer than the delete, so the backup (and other phones) take it back too.
    const at = del[id] || 0;
    const back = at >= (doc.updated || 0) ? { ...doc, updated: at + 1 } : doc;
    delete del[id];
    set({ ...state, sessions: { ...state.sessions, [id]: back }, del });
    return persist();
  }

  // Switch lb / kg and convert every saved weight (src/data/units.js).
  function setUnit(to) {
    const profile = { ...(state.profile || {}) };
    for (const [k, v] of Object.entries(profileDefaults(new Date(now())))) if (!(k in profile)) profile[k] = v;
    set(convertUnits({ ...state, profile }, to, now()));
    return persist();
  }

  // Replace everything (restore from a backup, or the result of mergeData). quiet keeps
  // pAt as given instead of treating the new profile as a fresh edit, like the HTML app.
  function replaceAll(data, { quiet = true } = {}) {
    state = scrubHealth(normalize(data));
    if (quiet) profSnap = JSON.stringify(state.profile);
    emit();
    return persist(quiet);
  }

  return {
    load,
    putProfile,
    setProfile,
    putSession,
    delSession,
    restoreSession,
    replaceAll,
    setUnit,
    get: () => state,
    // { data, loaded, error }: a new object after every change (for useSyncExternalStore).
    snapshot: () => snapshot,
    getSession: (id) => state.sessions[id] || null,
    // Sessions newest first (by date, then last update).
    sessionList: () =>
      Object.entries(state.sessions)
        .map(([id, s]) => ({ ...s, id }))
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updated || 0) - (a.updated || 0)),
    isLoaded: () => loaded,
    lastError: () => error,
    // Resolves when every write so far has finished.
    flush: () => queue,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
