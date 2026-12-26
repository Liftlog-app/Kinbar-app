// Proof that the store app has no debug menu: bundles the Android app twice, as the test app and
// as com.nheil.kinbar, and looks for words that only src/debug contains.
//   node scripts/check-store-bundle.js
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
// The storage keys, the menu and its safety copy, and a line from every kind of file in there.
const WORDS = ['kinbar.debug.on', 'kinbar.test.', 'Debug menu', 'Exit test mode', 'Ready-made lifters', 'test-lifter', 'Kinbar bug report', '__kinbarSlow'];

function bundle(id) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kinbar-bundle-'));
  return new Promise((done, fail) => {
    const p = spawn('npx', ['expo', 'export', '-p', 'android', '--no-bytecode', '--no-minify', '--output-dir', out], { cwd: root, env: { ...process.env, KINBAR_APP_ID: id, EXPO_OFFLINE: '1', CI: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('exit', (code) => {
      if (code) return fail(new Error(`expo export failed for ${id}`));
      const files = [];
      const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((f) => (f.isDirectory() ? walk(path.join(d, f.name)) : files.push(path.join(d, f.name))));
      walk(path.join(out, '_expo'));
      const text = files.filter((f) => /\.(js|hbc)$/.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
      fs.rmSync(out, { recursive: true, force: true });
      return done(text);
    });
  });
}

Promise.all([bundle('com.nheil.kinbar.V2'), bundle('com.nheil.kinbar')]).then(([test, store]) => {
  const missing = WORDS.filter((w) => !test.includes(w));
  const leaked = WORDS.filter((w) => store.includes(w));
  console.log(`test app: ${(test.length / 1e6).toFixed(2)} MB, store app: ${(store.length / 1e6).toFixed(2)} MB`);
  if (missing.length) throw new Error(`The test app should have the debug menu, but these are missing: ${missing.join(', ')}`);
  if (leaked.length) throw new Error(`The store app contains debug code: ${leaked.join(', ')}`);
  if (!store.includes('kinbar.homeSeen.v1')) throw new Error('The store bundle looks empty.');
  console.log('The store app has no debug menu.');
}).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
