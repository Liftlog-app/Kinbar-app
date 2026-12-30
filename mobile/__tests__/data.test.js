import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore, mergeData, sameData, normalize, emptyData, profileDefaults, mondayOf, STORAGE_KEY } from '../src/data';

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return {
    mem,
    getItem: jest.fn(async (k) => (mem.has(k) ? mem.get(k) : null)),
    setItem: jest.fn(async (k, v) => void mem.set(k, v)),
  };
}

const T0 = Date.UTC(2026, 11, 2, 15); // Wed 2 Dec 2026
const clock = (start = T0) => {
  let t = start;
  const now = () => t;
  now.tick = (ms = 1000) => (t += ms);
  return now;
};

// A saved object exactly as the HTML app writes it (JSON.stringify(S)).
const HTML_SAVE = {
  profile: {
    start: '2026-11-23',
    unit: 'kg',
    swaps: { 'push|Bench press': 'DB bench press' },
    program: { id: 'ppl', days: [{ k: 'push', n: 'Push', c: '#d8342c' }] },
    timer: { rest: 120, main: 180, auto: true, sound: false, adapt: true },
    endW: [1],
    bw: [{ d: '2026-11-30', w: 82.4, u: 'kg' }],
    gear: { bar: 20 },
  },
  sessions: {
    '2026-11-30_push': {
      date: '2026-11-30', W: 2, wk: 2, s: 'push', dn: 'Push',
      ex: { 'Bench press': [{ w: 80, r: 8, e: 8 }, { w: 80, r: 7, e: 8.5, t: 8 }] },
      updated: 1764500000000, act: 1764500000000, start: 1764496400000, end: 1764500000000, dur: 60,
      rd: { sl: 3, so: 2, en: 4 },
    },
  },
  pAt: 1764400000000,
  del: { '2026-11-29_legs': 1764450000000 },
};

describe('S3 data shape', () => {
  test('uses the HTML app key and empty shape', () => {
    expect(STORAGE_KEY).toBe('liftlog.v1');
    expect(emptyData()).toEqual({ profile: null, sessions: {}, pAt: 0, del: {} });
  });

  test('normalize fixes missing or wrong parts and keeps unknown fields', () => {
    expect(normalize(null)).toEqual(emptyData());
    expect(normalize([])).toEqual(emptyData());
    expect(normalize({ profile: 'x', sessions: [], pAt: '5', del: null, future: 1 })).toEqual({ ...emptyData(), future: 1 });
  });

  test('profile defaults match the HTML app (week starts on Monday)', () => {
    const now = new Date(2026, 11, 2, 12); // Wednesday
    expect(mondayOf(now)).toBe('2026-11-30');
    expect(mondayOf(new Date(2026, 11, 6, 23))).toBe('2026-11-30'); // Sunday
    expect(profileDefaults(now)).toEqual({
      start: '2026-11-30',
      unit: 'lb',
      swaps: {},
      timer: { rest: 90, main: 180, auto: true, sound: true, adapt: true },
    });
  });
});

describe('S3 store', () => {
  test('loads data saved by the HTML app unchanged, and saves it back the same', async () => {
    const storage = memStorage({ [STORAGE_KEY]: JSON.stringify(HTML_SAVE) });
    const store = createStore({ storage, now: clock() });
    await store.load();
    expect(store.get()).toEqual(HTML_SAVE);
    await store.replaceAll(store.get());
    expect(JSON.parse(storage.mem.get(STORAGE_KEY))).toEqual(HTML_SAVE);
  });

  test('starts empty when nothing is saved', async () => {
    const store = createStore({ storage: memStorage(), now: clock() });
    await store.load();
    expect(store.get()).toEqual(emptyData());
    expect(store.isLoaded()).toBe(true);
  });

  test('keeps a copy of unreadable data instead of overwriting it', async () => {
    const storage = memStorage({ [STORAGE_KEY]: '{broken' });
    const store = createStore({ storage, now: clock() });
    await store.load();
    expect(store.get()).toEqual(emptyData());
    expect(storage.mem.get(`${STORAGE_KEY}.unreadable.${T0}`)).toBe('{broken');
  });

  test('putSession saves the session, creates a default profile and survives a restart', async () => {
    const now = clock();
    const storage = memStorage();
    const store = createStore({ storage, now });
    await store.load();
    const doc = HTML_SAVE.sessions['2026-11-30_push'];
    await store.putSession('2026-11-30_push', doc);
    expect(store.getSession('2026-11-30_push')).toEqual(doc);
    expect(store.get().profile).toMatchObject({ unit: 'lb', swaps: {} });
    expect(store.get().pAt).toBe(T0);

    const again = createStore({ storage, now });
    await again.load();
    expect(again.get()).toEqual(store.get());
  });

  test('pAt moves only when the profile really changes', async () => {
    const now = clock();
    const store = createStore({ storage: memStorage({ [STORAGE_KEY]: JSON.stringify(HTML_SAVE) }), now });
    await store.load();
    now.tick();
    await store.putProfile({}); // nothing new
    expect(store.get().pAt).toBe(HTML_SAVE.pAt);
    await store.putSession('2026-12-02_pull', { date: '2026-12-02', s: 'pull', ex: {}, updated: now() });
    expect(store.get().pAt).toBe(HTML_SAVE.pAt);
    await store.putProfile({ unit: 'lb' });
    expect(store.get().pAt).toBe(T0 + 1000);
    expect(store.get().profile.gear).toEqual({ bar: 20 }); // other fields kept
  });

  test('setProfile can remove a field', async () => {
    const store = createStore({ storage: memStorage({ [STORAGE_KEY]: JSON.stringify(HTML_SAVE) }), now: clock() });
    await store.load();
    const { gear, ...rest } = store.get().profile;
    await store.setProfile(rest);
    expect(store.get().profile.gear).toBeUndefined();
    expect(store.get().profile.unit).toBe('kg');
  });

  test('delSession removes the session and records when', async () => {
    const now = clock();
    const store = createStore({ storage: memStorage({ [STORAGE_KEY]: JSON.stringify(HTML_SAVE) }), now });
    await store.load();
    now.tick(5000);
    await store.delSession('2026-11-30_push');
    expect(store.getSession('2026-11-30_push')).toBeNull();
    expect(store.get().del['2026-11-30_push']).toBe(T0 + 5000);
    expect(store.get().del['2026-11-29_legs']).toBe(HTML_SAVE.del['2026-11-29_legs']);
  });

  test('writes land in order, so the last change wins', async () => {
    const storage = memStorage();
    let release;
    storage.setItem.mockImplementationOnce((k, v) => new Promise((r) => { release = () => { storage.mem.set(k, v); r(); }; }));
    const store = createStore({ storage, now: clock() });
    await store.load();
    const first = store.putSession('a', { date: '2026-12-01', updated: 1 });
    const second = store.putSession('b', { date: '2026-12-02', updated: 2 });
    await new Promise((r) => setImmediate(r));
    release();
    await Promise.all([first, second]);
    expect(Object.keys(JSON.parse(storage.mem.get(STORAGE_KEY)).sessions)).toEqual(['a', 'b']);
  });

  test('a failed write is reported and cleared by the next good one', async () => {
    const storage = memStorage();
    storage.setItem.mockRejectedValueOnce(new Error('disk full'));
    const store = createStore({ storage, now: clock() });
    await store.load();
    await store.putProfile({ unit: 'kg' });
    expect(store.lastError().message).toBe('disk full');
    expect(store.get().profile.unit).toBe('kg'); // still in memory
    await store.putProfile({ unit: 'lb' });
    expect(store.lastError()).toBeNull();
  });

  test('sessionList is newest first', async () => {
    const store = createStore({ storage: memStorage(), now: clock() });
    await store.load();
    await store.putSession('x', { date: '2026-11-01', updated: 1 });
    await store.putSession('y', { date: '2026-12-01', updated: 1 });
    expect(store.sessionList().map((s) => s.id)).toEqual(['y', 'x']);
  });
});

describe('S3 merge (same rules as the HTML app cloud backup)', () => {
  const now = Date.UTC(2026, 11, 2);
  test('newer session wins, deletions win over older copies, newer profile wins', () => {
    const t = now - 864e5; // yesterday
    const a = {
      profile: { unit: 'lb' }, pAt: 10,
      sessions: { s1: { updated: t + 5 }, s2: { updated: t + 9 }, s3: { updated: t + 1 } },
      del: { old: now - 121 * 864e5 },
    };
    const b = {
      profile: { unit: 'kg' }, pAt: 20,
      sessions: { s1: { updated: t + 7 }, s2: { updated: t + 3 } },
      del: { s3: t + 2 },
    };
    const m = mergeData(a, b, now);
    expect(m.sessions).toEqual({ s1: { updated: t + 7 }, s2: { updated: t + 9 } });
    expect(m.profile).toEqual({ unit: 'kg' });
    expect(m.pAt).toBe(20);
    expect(m.del).toEqual({ s3: t + 2 }); // deletion records over 120 days old are dropped
  });

  test('a session edited after it was deleted elsewhere is kept', () => {
    const t = now - 1000;
    const m = mergeData({ sessions: { s: { updated: t + 10 } } }, { del: { s: t } }, now);
    expect(m.sessions.s).toBeTruthy();
    expect(m.del.s).toBe(t);
  });

  test('sameData ignores pAt and key order', () => {
    expect(sameData({ profile: null, sessions: {}, del: {}, pAt: 1 }, { sessions: {}, pAt: 2 })).toBe(true);
    expect(sameData({ sessions: { a: {} } }, { sessions: {} })).toBe(false);
  });
});

describe('S3 in the app', () => {
  test('More shows how many workouts are saved, and updates live', async () => {
    const store = createStore({ storage: memStorage({ [STORAGE_KEY]: JSON.stringify(HTML_SAVE) }), now: clock() });
    await render(<App store={store} />);
    await fireEvent.press(await screen.findByTestId('tab-More'));
    expect(screen.getByTestId('more-History-count').props.children).toBe('1');
    expect(screen.getByTestId('more-History-detail').props.children).toBe('workout');
    await act(() => store.putSession('2026-12-02_pull', { date: '2026-12-02', updated: 1, ex: { Deadlift: [{ w: 180, r: 5 }] } }));
    expect(screen.getByTestId('more-History-count').props.children).toBe('2');
  });
});

describe('S3 merge equals the HTML app', () => {
  // Pull cloudMerge straight out of src/index.html and compare on random data.
  const fs = require('fs');
  const html = fs.readFileSync(require('path').join(__dirname, '../../src/index.html'), 'utf8');
  const src = html.slice(html.indexOf('function cloudMerge(a,b)'), html.indexOf('const snap=x=>'));
  // eslint-disable-next-line no-new-func
  const htmlMerge = new Function(`${src}; return cloudMerge;`)();

  test('same result on 300 random pairs', () => {
    const now = Date.UTC(2026, 11, 2);
    const spy = jest.spyOn(Date, 'now').mockReturnValue(now);
    let seed = 7;
    const rnd = (n) => ((seed = (seed * 16807) % 2147483647) % n);
    const side = () => {
      const sessions = {};
      const del = {};
      for (let i = 0; i < 6; i++) {
        if (rnd(2)) sessions['s' + i] = { updated: now - rnd(200) * 864e5, v: rnd(9) };
        if (!rnd(3)) del['s' + i] = now - rnd(200) * 864e5;
      }
      return rnd(4) ? { profile: rnd(3) ? { u: rnd(5) } : null, pAt: rnd(50), sessions, del } : null;
    };
    try {
      for (let i = 0; i < 300; i++) {
        const a = side();
        const b = side();
        expect(mergeData(a, b, now)).toEqual(htmlMerge(a, b));
      }
    } finally {
      spy.mockRestore();
    }
  });
});
