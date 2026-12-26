import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import { Lifts } from '../src/onboard/Lifts';
import { LineCanvas, useLine } from '../src/onboard/Line';
import { Made } from '../src/onboard/Made';
import { aheadModel, suggested } from '../src/onboard/model';
import { Weight } from '../src/onboard/Weight';
import { Wheel } from '../src/onboard/Wheel';
import pkg from '../package.json';

// What broke on the phone in build 24: the number on What's ahead, and dragging the rulers.
const T0 = new Date(2026, 11, 21, 9, 0).getTime();
beforeEach(() => jest.useFakeTimers({ now: T0 }));
afterEach(() => jest.useRealTimers());
const text = (id) => screen.getByTestId(id).props.children;
const at = (x) => ({ absoluteX: x, absoluteY: x, x, y: x });
// One finger, moved in steps and lifted after a rest, so it doesn't fling.
const drag = async (id, from, to, rest = 200) => {
  const g = () => screen.getByTestId(id).props.gesture;
  await act(async () => { g().onBegin(at(from)); });
  for (let i = 1; i <= 10; i++) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(16);
      g().onUpdate(at(from + ((to - from) * i) / 10));
    });
  }
  await act(async () => {
    await jest.advanceTimersByTimeAsync(rest);
    g().onFinalize(at(to));
    await jest.advanceTimersByTimeAsync(50);
  });
};

test('the ruler takes the touch with the first move, so the page behind it can’t scroll', async () => {
  await render(<Lifts maxes={{}} unit="kg" maxSrc="est" today="2026-12-21" still onMax={() => {}} onSrc={() => {}} onNext={() => {}} onToast={() => {}} />);
  expect(screen.getByTestId('setup-ruler').props.gesture.minDistance).toBe(0);
});

test('dragging sets the lift, and setup hears it once, when the ruler rests', async () => {
  const onMax = jest.fn();
  await render(<Lifts maxes={{}} unit="kg" maxSrc="est" today="2026-12-21" still onMax={onMax} onSrc={() => {}} onNext={() => {}} onToast={() => {}} />);
  expect(text('setup-number')).toBe('100');
  await drag('setup-ruler', 300, 160); // ten steps of 14 px
  expect(text('setup-number')).toBe('125');
  expect(text('setup-max-Squat')).toBe('125');
  expect(onMax.mock.calls).toEqual([['Squat', '125']]);
  await drag('setup-ruler', 200, 202); // a tap on 200 with a small wobble
  expect(onMax).toHaveBeenCalledTimes(2);
  await drag('setup-ruler', 100, 9000); // far past the end
  expect(text('setup-number')).toBe('2.5');
});

test('bodyweight drags in half kilos', async () => {
  const onBw = jest.fn();
  await render(<Weight bw="" sex="M" unit="kg" still onBw={onBw} onSex={() => {}} onNext={() => {}} />);
  await drag('setup-bw-ruler', 200, 165);
  expect(text('setup-bw-value')).toBe('83.5');
  expect(onBw.mock.calls).toEqual([['83.5']]);
});

test('a wheel lands on a whole step, and stops at its ends', async () => {
  const onPick = jest.fn();
  await render(<Wheel values={[1, 2, 3, 4, 5]} value={3} label="Sets" onPick={onPick} still testID="w" />);
  await drag('w', 100, 50);
  expect(onPick).toHaveBeenLastCalledWith(4);
  await drag('w', 100, 900);
  expect(onPick).toHaveBeenLastCalledWith(1);
});

test('every rolling digit has room: Android cuts a text off at the height it was measured', async () => {
  const M = aheadModel({ kind: 'meet', meet: suggested('2026-12-21'), unit: 'kg', maxes: { Squat: '180', Bench: '120', Deadlift: '215' }, bw: '90', sex: 'M', days: 4, len: 75, comp: {} }, '2026-12-21');
  await render(<Made M={M} still onNext={() => {}} onMore={() => {}} />);
  const strips = screen.getByTestId('made-number', { includeHiddenElements: true }).queryAll((n) => n.type === 'Text' && typeof n.props.children === 'string');
  expect(strips.length).toBeGreaterThan(2);
  for (const s of strips) {
    const rows = s.props.children.split('\n').length;
    const { height, lineHeight } = StyleSheet.flatten(s.props.style);
    expect(height).toBeCloseTo(rows * lineHeight, 3);
    expect(StyleSheet.flatten(s.parent.props.style).height).toBeCloseTo(rows * lineHeight, 3);
  }
  // The last row of each strip is the number you see: together they say the projected total.
  expect(strips.map((s) => s.props.children.split('\n').pop().trim()).join('').replace(',', '')).toBe(String(M.end));
});

test('the login line has a canvas only as tall as it needs, and moves skip the layout tree', async () => {
  const Probe = () => <LineCanvas line={useLine()} height={300} />;
  await render(<Probe />);
  expect(StyleSheet.flatten(screen.getByTestId('onboard-line').parent.props.style).height).toBe(300);
  expect(pkg.reanimated.staticFeatureFlags.ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS).toBe(true);
});
