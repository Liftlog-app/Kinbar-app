import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

// Reanimated redraws a style when a shared value the style holds changes. It finds them in the
// style's own variables, lists and plain objects, never inside a function the style calls. So a
// style that only calls box() would stand still on a phone (the lime once never left the button).
const styles = [];
const R = require('react-native-reanimated');
const seen = (x, out = []) => {
  if (Array.isArray(x)) x.forEach((y) => y && seen(y, out));
  else if (x && typeof x === 'object' && typeof x.get === 'function' && typeof x.set === 'function') out.push(x);
  else if (x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) Object.values(x).forEach((y) => y && seen(y, out));
  return out;
};
let was;
beforeEach(() => {
  globalThis.__kinbarMotion = true;
  styles.length = 0;
  was = R.useAnimatedStyle;
  R.useAnimatedStyle = (fn) => { styles.push(fn); return was(fn); };
});
afterEach(() => {
  R.useAnimatedStyle = was;
  delete globalThis.__kinbarMotion;
});
const check = (n) => {
  expect(styles.length).toBeGreaterThanOrEqual(n);
  for (const fn of styles) {
    expect(fn.__closure).toBeTruthy();
    expect([String(fn).slice(0, 200), seen(Object.values(fn.__closure)).length > 0]).toEqual([expect.any(String), true]);
  }
};

test('a page that opens out of a card', async () => {
  const { Grow } = require('../src/workout/Grow');
  await render(<Grow from={{ x: 24, y: 200, w: 342, h: 400 }}><Text testID="in">Page</Text></Grow>);
  expect(screen.getByTestId('in')).toBeTruthy();
  check(9);
});

test('the lime that starts a workout', async () => {
  const { StartFx, useIntro, IntroItem } = require('../src/workout/StartFx');
  const ref = React.createRef();
  const A = () => {
    const intro = useIntro();
    return <><IntroItem intro={intro} i={0}><Text>Squat</Text></IntroItem><StartFx ref={ref} intro={intro} /></>;
  };
  await render(<A />);
  await act(async () => { ref.current.run({ from: { x: 24, y: 700, w: 342, h: 50 }, kg: '220', unit: 'kg', lift: 'Squat', onFull: () => {}, target: () => null, onEnd: () => {} }); });
  expect(screen.getByTestId('start-fx', { includeHiddenElements: true })).toBeTruthy();
  check(12);
});
