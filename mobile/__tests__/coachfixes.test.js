// Coaching-logic fixes (Nheil 2026-12-19): steady maxes and plan notes that match the chart.
import { createCoach } from '../src/coach';
import { liftMax, sessionBest, steadyMax, STEP } from '../src/coach/maxes';
import { fixNote, DELOAD_NOTE } from '../src/coach/notes';

const NOW = Date.UTC(2026, 11, 20, 12);
const sess = (date, sets) => ({ date, s: 'legsA', ex: { 'Back squat': sets } });

describe('steady maxes', () => {
  test('only 1–6 reps at RPE 7+ count when a session has them', () => {
    const heavy = { w: 300, r: 3, e: 8 };
    const easyHighRep = { w: 250, r: 12, e: 6 };
    expect(sessionBest([heavy, easyHighRep])).toBeCloseTo(sessionBest([heavy]), 6);
    expect(sessionBest([easyHighRep])).toBeGreaterThan(0); // accessory / deload days still count
  });

  test('one session moves the max at most 2.5%', () => {
    expect(steadyMax([300, 400])).toBeCloseTo(300 * (1 + STEP), 6);
    expect(steadyMax([300, 200])).toBeCloseTo(300 * (1 - STEP), 6);
    expect(steadyMax([300, 304])).toBeCloseTo(302, 6); // half way inside the cap
    expect(steadyMax([])).toBeNull();
  });

  test('next session reads the blend, not just the last session', () => {
    const sessions = {
      a: sess('2026-12-01', [{ w: 300, r: 3, e: 8 }]),
      b: sess('2026-12-08', [{ w: 300, r: 3, e: 8 }]),
      c: sess('2026-12-15', [{ w: 340, r: 3, e: 8 }]), // one great (or mis-rated) day
    };
    const one = sessionBest([{ w: 300, r: 3, e: 8 }]);
    const m = liftMax(sessions, 'Back squat', '2026-12-15');
    expect(m).toBeCloseTo(one * (1 + STEP), 6);
    const coach = createCoach({ now: () => NOW, data: { profile: { unit: 'lb' }, sessions }, view: { date: '2026-12-20', k: 'legsA' } });
    const last = coach.lastFor('Back squat', null, '2026-12-20');
    const sg = coach.suggest({ n: 'Back squat', reps: '3', rpe: 8 }, [], last);
    expect(sg.est).toBeCloseTo(m, 6);
    // The HTML app keeps its own answer.
    const html = createCoach({ html: true, now: () => NOW, data: { profile: { unit: 'lb' }, sessions }, view: { date: '2026-12-20', k: 'legsA' } });
    expect(html.suggest({ n: 'Back squat', reps: '3', rpe: 8 }, [], last).est).not.toBeCloseTo(m, 1);
  });

  test("today's sets still set today's weights", () => {
    const coach = createCoach({ now: () => NOW, data: { profile: { unit: 'lb' }, sessions: {} }, view: { date: '2026-12-20', k: 'legsA' } });
    const sg = coach.suggest({ n: 'Back squat', reps: '3', rpe: 8 }, [{ w: 315, r: 3, e: 8 }], null);
    expect(sg.src).toBe('today');
  });
});

describe('plan notes match the RPE chart', () => {
  test('peak weeks show the % the chart loads', () => {
    expect(fixNote({ n: 'Back squat', sets: 4, reps: '4', rpe: 8, note: '~85% of 1RM' }).note).toBe('~84% of max');
    expect(fixNote({ n: 'Back squat', sets: 4, reps: '3', rpe: 8.5, note: '~88% of 1RM' }).note).toBe('~88% of max');
    expect(fixNote({ n: 'Back squat', sets: 3, reps: '2, 2, 1', rpe: 9, note: '~93%, then a ~95% single' }).note).toBe('~92%, then a ~96% single');
    expect(fixNote({ n: 'Back squat', sets: 5, reps: '5', rpe: 6, note: 'Deload: ~60% of last week' }).note).toBe(DELOAD_NOTE);
    expect(fixNote({ n: 'Curl', note: 'slow' }).note).toBe('slow');
  });

  test('the 15-week plan uses them in Kinbar only', () => {
    const k = createCoach({ now: () => NOW });
    const h = createCoach({ now: () => NOW, html: true });
    expect(k.planFor('legsA', 11)[0].note).toBe('~84% of max');
    expect(h.planFor('legsA', 11)[0].note).toBe('~85% of 1RM');
    expect(k.planFor('legsA', 5)[0].note).toBe(DELOAD_NOTE);
  });
});
