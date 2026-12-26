import fs from 'fs';
import path from 'path';
import { appNow, clockRate, realNow, setClock, toReal } from '../src/device/clock';

afterEach(() => setClock(null));

test('the phone’s own time until it is moved, and back again', () => {
  expect(Math.abs(appNow() - Date.now())).toBeLessThan(50);
  const at = new Date('2027-03-01T10:00:00').getTime();
  setClock({ at });
  expect(Math.abs(appNow() - at)).toBeLessThan(50);
  setClock({ at, real: realNow() - 1000, rate: 60 });
  expect(clockRate()).toBe(60);
  expect(Math.abs(appNow() - at - 60000)).toBeLessThan(3000);
  // A pretend minute from now is one real second away.
  expect(Math.abs(toReal(appNow() + 60000) - realNow() - 1000)).toBeLessThan(50);
  setClock(null);
  expect(Math.abs(appNow() - Date.now())).toBeLessThan(50);
});

// Everything that asks for the time must ask the app's clock, or time travel misses it.
test('nothing in the app reads the phone’s clock by itself', () => {
  const src = path.join(__dirname, '..', 'src');
  // Animations time themselves (one move's own seconds); src/debug sets the clock; coach/core.js
  // is the HTML app's code with its own Date that asks appNow (scripts/sync-coach.js).
  const own = /^(debug\/|device\/clock\.js|coach\/core\.js|onboard\/(Line|Goal|parts|drag|Back)\.js)/;
  const files = fs.readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith('.js') && !own.test(f));
  expect(files.length).toBeGreaterThan(100);
  const bad = files.filter((f) => /\bDate\.now\b|new Date\(\)/.test(fs.readFileSync(path.join(src, f), 'utf8').replace(/^\s*\/\/.*$/gm, '')));
  expect(bad).toEqual([]);
});

test('the night the clocks change is found, whichever way they go', () => {
  const { clockChange } = require('../src/debug/acts');
  const spy = jest.spyOn(Date.prototype, 'getTimezoneOffset').mockImplementation(function off() {
    const iso = this.toISOString().slice(5, 10);
    return iso >= '03-14' && iso < '11-07' ? 240 : 300;
  });
  try {
    const spring = clockChange(new Date('2027-01-10T12:00:00Z').getTime());
    expect(new Date(spring.night).toISOString().slice(0, 10)).toBe('2027-03-13');
    expect(spring.forward).toBe(true);
    expect(clockChange(new Date('2027-07-10T12:00:00Z').getTime()).forward).toBe(false);
  } finally {
    spy.mockRestore();
  }
});
