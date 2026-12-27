import { act, fireEvent, screen } from '@testing-library/react-native';
import { closeFocus, openFocus, openWorkoutDay } from '../src/workout/nav';

// Open a workout in tests without going through its Start button. Call after the app shows.
let last = 'pushA';
async function leave() {
  if (screen.queryByTestId('tab-Workout')) await fireEvent.press(screen.getByTestId('tab-Workout'));
  await act(async () => closeFocus());
}
// The lifts of day k, not started (nothing is timed).
export async function openDay(k = 'pushA') {
  last = k;
  await leave();
  await act(async () => {
    openWorkoutDay(k);
    openFocus();
  });
  await screen.findByTestId('workout-session');
}
// Start day k (or the one opened last): readiness is asked, then the exercises.
export async function startDay(k = last) {
  last = k;
  await leave();
  await act(async () => openWorkoutDay(k, true));
}
export const skipFeel = async () => {
  const s = screen.queryByTestId('feel-start');
  if (s) await fireEvent.press(s);
};
