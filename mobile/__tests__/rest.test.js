import { render, screen, fireEvent, act } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { adjustRest, createRestTimer, readaptRest, restAfterSet, restView, startRest, tickRest, IDLE } from '../src/workout/rest';
import { resetRestTimer } from '../src/workout/appRest';
import { scheduleRestAlert, cancelRestAlert } from '../src/device/restAlert';
import { setHapticsEnabled } from '../src/device/haptics';

// "How do you feel today?" opens at Start once a day (launch look): skip it.
const skipFeel = async () => {
  const s = screen.queryByTestId('feel-skip');
  if (s) await fireEvent.press(s);
};


const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
async function openWorkout(initial) {
  const storage = memStorage(initial ? { [STORAGE_KEY]: JSON.stringify(initial) } : {});
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await fireEvent.press(await screen.findByTestId('tab-Workout'));
  await fireEvent.press(await screen.findByTestId('wk-p-open'));
  await screen.findByTestId('screen-Workout');
  // The exercises live in focus mode: open it on the first one (like tapping it).
  if (screen.queryByTestId('ex-0')) {
    // Tap a lift: the lift island; "Log sets" opens it in focus mode.
    await fireEvent.press(screen.getByTestId('ex-0'));
    if (screen.queryByTestId('lift-open')) await fireEvent.press(screen.getByTestId('lift-open'));
  }
  return store;
}
const type = (id, v) => fireEvent.changeText(screen.getByTestId(id), v);
const leave = (id, v) => fireEvent(screen.getByTestId(id), 'endEditing', { nativeEvent: { text: v } });
const advance = (ms) => act(async () => {
  jest.advanceTimersByTime(ms);
});
const coachWith = (profile) => createCoach({ now: () => T0, data: { profile, sessions: {} }, view: { date: '2026-12-02', k: 'pushA' } });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  jest.clearAllMocks();
  resetRestTimer(null);
  setHapticsEnabled(true);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('S6 rest timer logic (same rules as the HTML app)', () => {
  const coach = coachWith(null);

  test('main lift rests 3:00, others 1:30; hard sets longer, easy sets shorter', () => {
    expect(restAfterSet(coach, 0, 0, '', T0)).toMatchObject({ dur: 180, end: T0 + 180e3, why: '' });
    expect(restAfterSet(coach, 2, 1, '8', T0)).toMatchObject({ dur: 90, why: '' });
    expect(restAfterSet(coach, 2, 1, '9', T0)).toMatchObject({ dur: 113, why: 'longer: RPE 9 set' });
    expect(restAfterSet(coach, 2, 1, '10', T0)).toMatchObject({ dur: 135 });
    expect(restAfterSet(coach, 2, 1, '7', T0)).toMatchObject({ dur: 68, why: 'shorter: RPE 7 set' });
  });

  test('the lifter\'s own timer settings are used, and adapt can be turned off', () => {
    const c = coachWith({ timer: { rest: 120, main: 240, adapt: false } });
    expect(restAfterSet(c, 0, 0, '10', T0)).toMatchObject({ dur: 240, why: '' });
    expect(restAfterSet(c, 1, 0, '10', T0)).toMatchObject({ dur: 120 });
  });

  test('−15 / +15 never go below 1 s left; the bar grows for extra time', () => {
    const T = startRest(30, null, T0);
    expect(adjustRest(T, 15, T0).end).toBe(T0 + 45e3);
    expect(adjustRest(T, 15, T0).dur).toBe(45);
    expect(adjustRest(T, -15, T0 + 20e3).end).toBe(T0 + 21e3);
    expect(adjustRest(IDLE, 15, T0)).toBe(IDLE);
    expect(startRest(2, null, T0).dur).toBe(5); // at least 5 s
  });

  test('RPE typed within a minute redoes the length for that set only', () => {
    const T = restAfterSet(coach, 1, 2, '', T0);
    expect(readaptRest(coach, T, 1, 2, '9.5', T0 + 10e3)).toMatchObject({ dur: 135, end: T0 + 135e3, why: 'longer: RPE 9.5 set' });
    expect(readaptRest(coach, T, 1, 1, '9.5', T0 + 10e3)).toBe(T); // another set
    expect(readaptRest(coach, T, 1, 2, '9.5', T0 + 61e3)).toBe(T); // too late
  });

  test('runs out into a 4 s "Rest over" alarm, then idles', () => {
    const T = startRest(10, null, T0);
    expect(restView(T, T0 + 2500)).toMatchObject({ running: true, left: 8, alarm: false });
    expect(restView(T, T0 + 2500).frac).toBeCloseTo(0.75);
    const r = tickRest(T, T0 + 10e3);
    expect(r.ended).toBe(true);
    expect(restView(r.T, T0 + 11e3)).toMatchObject({ running: false, alarm: true });
    expect(restView(r.T, T0 + 15e3)).toMatchObject({ running: false, alarm: false });
    expect(tickRest(r.T, T0 + 11e3).ended).toBe(false);
  });

  test('the timer store tells the phone about every change and calls onEnd once', () => {
    let now = T0;
    const changes = [];
    const onEnd = jest.fn();
    const timer = createRestTimer({ now: () => now, onChange: (T) => changes.push(T.end), onEnd });
    timer.start(60);
    timer.adjust(15);
    expect(changes).toEqual([T0 + 60e3, T0 + 75e3]);
    now = T0 + 75e3;
    timer.tick();
    timer.tick();
    expect(onEnd).toHaveBeenCalledTimes(1);
    now += 5000;
    timer.tick();
    expect(timer.get()).toBe(IDLE);
  });
});

describe('S6 lock-screen alert', () => {
  test('schedules one notification for the end of rest and replaces it on change', async () => {
    await scheduleRestAlert(90);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const req = Notifications.scheduleNotificationAsync.mock.calls[0][0];
    expect(req.trigger).toMatchObject({ type: 'timeInterval', seconds: 90 });
    expect(req.content).toMatchObject({ title: 'Rest over', data: { kind: 'rest', sound: true } });
    await scheduleRestAlert(105, { sound: false });
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync.mock.calls[1][0].trigger).toMatchObject({ seconds: 105, channelId: 'rest-quiet' });
    await cancelRestAlert();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
  });

  test('a cancel while scheduling drops the stale notification', async () => {
    const p = scheduleRestAlert(60);
    await cancelRestAlert();
    expect(await p).toBeNull();
  });

  test('if the lifter says no to notifications, nothing is scheduled and nothing breaks', async () => {
    Notifications.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false });
    expect(await scheduleRestAlert(60)).toBeNull();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe('S6 Workout screen', () => {
  test('entering reps starts the rest bar; RPE 9 makes it longer; +30s and Skip work', async () => {
    await openWorkout();
    expect(screen.queryByTestId('rest-bar')).toBeNull();
    await type('w-0-0', '200');
    await type('r-0-0', '5');
    await leave('r-0-0', '5');
    expect(screen.getByTestId('rest-left').props.children).toBe('3:00');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalled();

    await type('e-0-0', '9');
    await leave('e-0-0', '9');
    expect(screen.getByTestId('rest-left').props.children).toBe('3:45');
    expect(screen.getByTestId('rest-why').props.children).toBe('longer: RPE 9 set');

    await advance(10e3);
    expect(screen.getByTestId('rest-left').props.children).toBe('3:35');
    await fireEvent.press(screen.getByTestId('rest-plus'));
    expect(screen.getByTestId('rest-left').props.children).toBe('3:50'); // +15s (Nheil, 2026-12-09)
    await fireEvent.press(screen.getByTestId('rest-minus'));
    expect(screen.getByTestId('rest-left').props.children).toBe('3:35'); // −15s
    expect(Haptics.selectionAsync).toHaveBeenCalled(); // buttons buzz

    await fireEvent.press(screen.getByTestId('rest-skip'));
    expect(screen.queryByTestId('rest-bar')).toBeNull();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalled();
  });

  test('rest runs out: "Rest over" with a buzz, OK clears it, and it goes away by itself', async () => {
    await openWorkout();
    await type('r-1-0', '10');
    await leave('r-1-0', '10');
    expect(screen.getByTestId('rest-left').props.children).toBe('1:30');
    await advance(90e3);
    expect(screen.getByTestId('rest-over')).toBeTruthy();
    expect(Haptics.notificationAsync).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('rest-ok'));
    expect(screen.queryByTestId('rest-bar')).toBeNull();

    await type('r-1-1', '10');
    await leave('r-1-1', '10');
    await advance(90e3 + 4500);
    expect(screen.queryByTestId('rest-bar')).toBeNull();
  });

  test('no timer when "start when I enter reps" is off; no buzz when sound is off', async () => {
    await openWorkout({ profile: { timer: { auto: false } }, sessions: {} });
    await type('r-0-0', '5');
    await leave('r-0-0', '5');
    expect(screen.queryByTestId('rest-bar')).toBeNull();
  });

  test('sound off: the alert is silent and the phone does not buzz at the end', async () => {
    await openWorkout({ profile: { timer: { sound: false } }, sessions: {} });
    await type('r-1-0', '10');
    await leave('r-1-0', '10');
    await act(async () => {}); // let the alert schedule
    const req = Notifications.scheduleNotificationAsync.mock.calls.at(-1)[0];
    expect(req.content.data.sound).toBe(false);
    Haptics.notificationAsync.mockClear();
    await advance(91e3);
    expect(screen.getByTestId('rest-over')).toBeTruthy();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  test('haptics off in the profile: no button buzz', async () => {
    await openWorkout({ profile: { haptics: false }, sessions: {} });
    Haptics.selectionAsync.mockClear();
    await fireEvent.press(screen.getByTestId('day-pick')); // the day picker opens from the title
    await fireEvent.press(screen.getByTestId('day-pullA'));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  test('the screen stays on during a live workout and is released after it ends', async () => {
    await openWorkout();
    expect(activateKeepAwakeAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('start'));
    await skipFeel();
    expect(activateKeepAwakeAsync).toHaveBeenCalledWith('kinbar-workout');
    await type('r-0-0', '5');
    await advance(1300);
    await fireEvent.press(screen.getByTestId('end-bottom'));
    await fireEvent.press(screen.getByTestId('end-bottom'));
    expect(deactivateKeepAwake).toHaveBeenCalledWith('kinbar-workout');
  });
});
