// Runs the whole app inside the debug menu, as on the test phone. The phone's storage lives on
// globalThis, so start() again is the app opening again: fresh code, same storage.
export const phone = () => (globalThis.__phone = globalThis.__phone || new Map());
export const mockStorage = () => {
  const mem = globalThis.__phone = globalThis.__phone || new Map();
  const api = {
    getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: async (k, v) => void mem.set(k, v),
    removeItem: async (k) => void mem.delete(k),
    getAllKeys: async () => [...mem.keys()],
  };
  return { __esModule: true, default: api };
};

let screen = null;
let last = null;
export async function start() {
  stop();
  jest.resetModules();
  delete globalThis.__kinbarFetch;
  globalThis.fetch = globalThis.__realFetch = globalThis.__realFetch || jest.fn(async () => { throw new TypeError('the internet'); });
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  const React = require('react');
  const T = require('@testing-library/react-native/pure');
  T.configure({ asyncUtilTimeout: 15000 });
  require('expo-constants').default.expoConfig.extra = { appId: 'com.nheil.kinbar.V2', buildN: '27' };
  const { withDebug } = require('../src/debug');
  const App = require('../App').default;
  const Root = withDebug(App);
  screen = T.render(React.createElement(Root));
  const r = await Promise.resolve(screen);
  screen = r;
  const D = {
    ...r,
    T,
    screen: T.screen,
    W: require('../src/debug/world'),
    A: require('../src/debug/acts'),
    drive: require('../src/debug/drive'),
    items: require('../src/debug/items'),
    menu: require('../src/debug/Menu'),
    log: require('../src/debug/log'),
    ui: require('../src/debug/ui').ui,
    clock: require('../src/device/clock'),
    expo: require('expo'),
  };
  last = D;
  D.run = async (id) => {
    const x = D.items.find(id);
    if (!x) throw new Error(`No item ${id}`);
    const go = x.time ? async () => D.A.jump(x.time()) : x.run;
    await D.menu.perform(x.title, go, x);
    return D.ui.get();
  };
  return D;
}
export const stop = () => {
  if (screen) screen.unmount();
  if (last) (last.W.world.account() || require('../src/account').getAppAccount()).stop(); // no retries left ticking
  screen = last = null;
};

// Press every item of these sections, one after another, like someone going down the list.
// before: items to run first, by section. Fails with every item that went wrong.
export async function pressAll(sections, before = {}, skip = []) {
  phone().clear();
  phone().set('kinbar.debug.on', '1');
  const D = await start();
  await D.drive.waitFor('login', 8000);
  const bad = [];
  const pages = {};
  for (const s of D.items.SECTIONS.filter((x) => sections.includes(x.id))) {
    if (before[s.id]) await D.run(before[s.id]);
    for (const x of s.items) {
      if (x.group || x.page || skip.includes(x.id)) continue;
      if (x.soon) {
        if (x.run || !/^Not built yet/.test(x.soon)) bad.push(`${x.id}: must be greyed out`);
        continue;
      }
      const was = D.log.errors().length;
      const u = await D.run(x.id);
      if (u.bad || u.busy || D.log.errors().length > was) bad.push(`${x.id}: ${u.say || u.busy} ${D.log.errors().slice(-1)}`);
      pages[x.id] = [D.drive.tabNow(), ...D.drive.pagesUp()].filter(Boolean);
      D.ui.set({ preview: null });
    }
  }
  if (globalThis.fetch !== globalThis.__realFetch && globalThis.__realFetch.mock.calls.length) bad.push('something reached for the internet');
  if (bad.length) throw new Error(bad.join('\n'));
  return { D, pages };
}
export function likePhone() {
  globalThis.__kinbarHealthOk = false; // the lifters have said yes themselves
  Object.assign(globalThis, { __kinbarNoLogin: false, __kinbarNoSetup: false, __kinbarPagedFocus: false, __kinbarDetailsOpen: false });
}
