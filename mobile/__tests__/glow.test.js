import { render, screen, act } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { CornerBloom, Glow } from '../src/components';

// Breathing glow (Nheil, 2026-12-03): the soft colour slowly fades down and back up.
const opacity = (id) => StyleSheet.flatten(screen.getByTestId(id).props.style).opacity;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

// The loop runs on the native driver, so Jest can't watch the opacity change; check that a
// slow fade-down / fade-up loop starts (and stops on unmount) instead.
test('a breathing glow runs a slow fade-down / fade-up loop', async () => {
  AccessibilityInfo.isReduceMotionEnabled.mockImplementationOnce(async () => false);
  const loop = jest.spyOn(Animated, 'loop');
  const timing = jest.spyOn(Animated, 'timing');
  const r = await render(<Glow color="#d8342c" breathe testID="g" />);
  await act(async () => {});
  expect(loop).toHaveBeenCalledTimes(1);
  const cfg = timing.mock.calls.map((c) => c[1]);
  expect(cfg.map((c) => c.toValue)).toEqual([0.55, 1]);
  expect(cfg.every((c) => c.duration >= 2500 && c.useNativeDriver)).toBe(true);
  expect(screen.getByTestId('g').props['data-breathe']).toBe(true);
  r.unmount();
  loop.mockRestore();
  timing.mockRestore();
});

test('a still glow, or reduced motion, never moves', async () => {
  const loop = jest.spyOn(Animated, 'loop');
  await render(<Glow color="#d8342c" testID="a" />);
  await act(async () => jest.advanceTimersByTime(3000));
  expect(opacity('a')).toBe(1);
  await render(<CornerBloom color="#2a63d4" breathe testID="b" />); // reduced motion (jest.setup)
  await act(async () => jest.advanceTimersByTime(3000));
  expect(opacity('glow')).toBe(1);
  expect(loop).not.toHaveBeenCalled();
  loop.mockRestore();
});
