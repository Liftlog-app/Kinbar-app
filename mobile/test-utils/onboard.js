import { screen, fireEvent } from '@testing-library/react-native';
import { appNow } from '../src/device/clock';
import { createCoach } from '../src/coach';
import { suggested } from '../src/onboard/model';

// Going through setup the way a lifter does, for tests of what comes after it.
const press = (id) => fireEvent.press(screen.getByTestId(id));
const text = (id) => screen.getByTestId(id).props.children;
export const liftText = (k) => screen.queryByTestId(`setup-max-${k}`)?.props.children;

// Set a lift with the + and − buttons.
export async function setLift(k, target) {
  await press(`setup-tile-${k}`);
  for (let i = 0; i < 200; i++) {
    const n = +text('setup-number');
    const set = liftText(k) === String(target);
    if (set) return;
    await press(n < target || (n === target && !set) ? 'setup-more' : 'setup-less');
  }
  throw new Error(`${k} never reached ${target}: ${text('setup-number')}`);
}
export async function setLifts(m) {
  for (const k of ['Squat', 'Bench', 'Deadlift']) await setLift(k, m[k]);
}
// Type the bodyweight on the number pad.
export async function typeWeight(v) {
  await press('setup-bw');
  for (const c of String(v)) await press(`pad-${c}`);
  await press('pad-ok');
}
// Tap a meet about 11 weeks out, on the month the calendar opens with.
export const pickMeet = () => {
  const c = createCoach({ now: appNow });
  return press(`setup-day-${suggested(c.iso(c.today()))}`);
};
// From the goal to "Your plan".
export async function toPlan({ kind = 'meet', maxes, bw, days, unit } = {}) {
  await press(`setup-kind-${kind}`);
  await press('setup-next');
  if (kind === 'meet') {
    await pickMeet();
    await press('setup-next');
  }
  if (unit) await press(`setup-unit-${unit}`);
  await press('setup-next');
  await setLifts(maxes);
  await press('setup-next');
  await press('setup-next'); // style
  if (days) await press(`setup-days-${days}`);
  await press('setup-next');
  if (bw) await typeWeight(bw);
  await press('setup-next');
  await press('setup-next'); // what's ahead
}
