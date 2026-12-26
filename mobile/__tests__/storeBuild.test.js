import path from 'path';

// The store app (com.nheil.kinbar) must not contain the debug menu. scripts/check-store-bundle.js
// builds both bundles and searches them (it runs in CI); this checks the rule itself.
jest.mock('expo/metro-config', () => ({ getDefaultConfig: () => ({ resolver: {} }) }));
const { withoutDebug } = require('../metro.config.js');

const src = path.join(__dirname, '..', 'src');
const next = (_, name) => ({ type: 'sourceFile', filePath: path.join(src, name) });

test('the store app gets an empty stand-in for every file of the menu', () => {
  const store = withoutDebug(next, 'com.nheil.kinbar');
  for (const f of ['debug/index.js', 'debug/world.js', 'debug/Menu.js']) expect(store({}, f, 'android').filePath).toBe(path.join(src, 'debugOff.js'));
  expect(store({}, 'home/HomeScreen.js', 'android').filePath).toBe(path.join(src, 'home/HomeScreen.js'));
  expect(withoutDebug(next, 'com.nheil.kinbar.V2')({}, 'debug/index.js', 'android').filePath).toBe(path.join(src, 'debug/index.js'));
  const App = () => null;
  expect(require('../src/debugOff').withDebug(App)).toBe(App);
});

test('the app itself never imports the menu: only index.js does', () => {
  const fs = require('fs');
  const files = fs.readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith('.js') && !f.startsWith('debug'));
  expect(files.filter((f) => /from '[./]+debug(\/|')/.test(fs.readFileSync(path.join(src, f), 'utf8')))).toEqual([]);
  expect(fs.readFileSync(path.join(src, '..', 'App.js'), 'utf8')).not.toContain('/debug');
});

test('with any other app ID the menu refuses to open, even if its code were there', () => {
  const Constants = require('expo-constants').default;
  const { withDebug } = require('../src/debug');
  const App = () => null;
  Constants.expoConfig.extra = { appId: 'com.nheil.kinbar' };
  expect(withDebug(App)).toBe(App);
  Constants.expoConfig.extra = { appId: 'com.nheil.kinbar.V2' };
  expect(withDebug(App)).not.toBe(App);
});
