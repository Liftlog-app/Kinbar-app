// The whole menu as data: sections of { id, title, sub, run }.
//   run()    does it and may give a line to show; the menu closes first unless keep is set
//   time()   a moment to jump to (ms, or null for the phone's own time)
//   on()     the choice that is active now
//   ask      a question to answer first
//   page     opens a page of the menu itself
//   soon     not in the app yet: greyed, with why
import * as A from './acts';
import * as W from './world';
import { ALL_PAGES } from './goto';
import { LIFTERS, MORE_LIFTERS } from './lifters';
import { HOW } from './sim';
import { LOGIN, NET } from './cloud';
import { SPEEDS, fpsOn, setFps, setSlow, slowSpeed } from './motion';
import { ui } from './ui';
import { copy, report } from './report';
import { appNow, clockRate } from '../device/clock';
import { forceReducedMotion, forcedMotion } from '../device/motion';
import { alarm, buzz, logged, tap } from '../device/haptics';
import { scheduleRestAlert } from '../device/restAlert';
import { setTrialReminder } from '../device/trialReminder';
import { endsOn, remindOn } from '../onboard/trial';
import { longD } from '../onboard/model';

const { world } = W;
const st = () => world.state();
const page = (title) => ALL_PAGES.find((p) => p.title === title);
const go = (title) => () => A.goTo(page(title));
const how = () => st().how || 'plan';
const today = () => { const c = A.coachNow(); return c.iso(c.today()); };
const NOT = 'Not built yet';

const time = [
  { group: 'Forward' },
  ...A.JUMPS.map(([id, title, to]) => ({ id: `t-${id}`, title, time: to })),
  { group: 'Any moment' },
  { id: 't-pick', title: 'Pick a date and time', page: 'date' },
  { id: 't-now', title: 'Back to now', sub: 'The phone’s own date and time', time: () => null },
  { group: 'Rest timer' },
  { id: 't-rest', title: 'Finish the rest timer now', run: A.finishRest },
  ...[1, 10, 60].map((r) => ({ id: `t-x${r}`, title: r === 1 ? 'Normal speed' : `${r}x faster`, sub: r === 1 ? undefined : 'The whole app clock, rest timers too', on: () => clockRate() === r, run: () => A.restSpeed(r), keep: true })),
];

const goto = [];
for (const p of ALL_PAGES) {
  if (!goto.some((x) => x.group === p.group)) goto.push({ group: p.group });
  goto.push({
    id: `g-${p.group}-${p.title}`,
    title: p.title,
    sub: p.ended ? 'Preview with sample numbers. The app doesn’t open it by itself yet' : undefined,
    run: p.ended ? () => { ui.set({ preview: p.ended }); return null; } : () => A.goTo(p),
  });
}

const lifters = [
  ...LIFTERS.map((l) => ({ id: `l-${l.id}`, title: l.title, sub: l.sub, run: () => A.loadLifter(l.id) })),
  { group: 'More' },
  ...MORE_LIFTERS.map((l) => ({ id: `l-${l.id}`, title: l.title, sub: l.sub, run: () => A.loadLifter(l.id) })),
];

const train = [
  { group: 'How it goes' },
  ...Object.entries(HOW).map(([k, h]) => ({ id: `how-${k}`, title: h.label, sub: { record: 'A heavy single above every earlier one, in the last workout', missed: 'One rep short on the last set, or a missed single', strong: 'The last set is heavier than the plan, in the last workout', easy: 'Sets under RPE 7 don’t move a max in Kinbar' }[k], on: () => how() === k, run: () => W.setState({ how: k }), keep: true })),
  { group: 'Do it' },
  { id: 'a-set', title: 'Finish the current set', run: () => A.autoSets(how(), false) },
  { id: 'a-miss', title: 'Miss the current set', run: A.missSet },
  { id: 'a-lift', title: 'Finish the current lift', run: () => A.autoSets(how(), true) },
  { id: 'a-workout', title: 'Finish the whole workout', sub: 'Or trains the next one, if none is running', run: () => A.autoWorkout(how()) },
  ...[1, 4, 12].map((n) => ({ id: `a-w${n}`, title: `Train ${n} ${n === 1 ? 'week' : 'weeks'}`, sub: 'Moves the pretend date along', run: () => A.autoWeeks(how(), n) })),
];

const edge = [
  { group: 'Results of a workout' },
  { id: 'e-up', title: 'Total went up', run: () => A.celebrate('up') },
  { id: 'e-same', title: 'Total unchanged', run: () => A.celebrate('same') },
  { id: 'e-down', title: 'Total went down', run: () => A.celebrate('down') },
  { id: 'e-record', title: 'New heaviest lift', run: () => A.celebrate('record') },
  { id: 'e-week', title: 'Week finished', run: () => A.celebrate('week') },
  { group: 'Pain and readiness' },
  { id: 'e-p2', title: 'Pain 1 to 3', sub: 'Right knee, 2 on the app’s 1 to 5 scale', run: () => A.pain(2) },
  { id: 'e-p3', title: 'Pain 4 to 6', sub: 'Right knee, 3 of 5', run: () => A.pain(3) },
  { id: 'e-p5', title: 'Pain 7 to 10', sub: 'Right knee, 5 of 5', run: () => A.pain(5) },
  { id: 'e-p0', title: 'No pain', run: () => A.pain(0) },
  { id: 'e-ask', title: 'Health question not asked yet', run: () => A.unasked() },
  { id: 'e-r1', title: 'Low readiness', run: () => A.feel(1) },
  { id: 'e-r3', title: 'A bit low readiness', run: () => A.feel(3) },
  { id: 'e-r5', title: 'High readiness', run: () => A.feel(5) },
  { group: 'Workouts' },
  { id: 'e-early', title: 'Workout finished early', sub: 'Ended after 5 sets', run: A.early },
  { id: 'e-kill', title: 'App closed mid-workout', sub: 'Restarts the app with 4 sets logged', run: () => A.halfway({ kill: true }) },
  { id: 'e-midnight', title: 'Workout that runs past midnight', run: () => A.halfway({ midnight: true }) },
  { id: 'e-light', title: 'Very light lifts', run: () => A.loadLifter('light') },
  { id: 'e-heavy', title: 'Very heavy lifts', run: () => A.loadLifter('heavy') },
  { group: 'Meet and plan' },
  { id: 'e-closer', title: 'Meet moved 3 weeks closer', run: () => A.moveMeet(-3) },
  { id: 'e-later', title: 'Meet moved 4 weeks later', run: () => A.moveMeet(4) },
  { id: 'e-third', title: 'Third attempt too high', sub: 'About 6% over the best squat', run: A.bigThird },
  { id: 'e-routines', title: 'Three routines', sub: 'Under Free session', run: A.routines },
  { id: 'e-long', title: 'Long program names', run: () => A.loadLifter('long') },
  { group: 'Units' },
  { id: 'e-kg', title: 'Kilograms', on: () => unit() === 'kg', run: () => A.units('kg') },
  { id: 'e-lb', title: 'Pounds', on: () => unit() === 'lb', run: () => A.units('lb') },
  { group: 'Empty lists' },
  { id: 'e-nohist', title: 'Empty history', run: async () => { await A.loadLifter('new'); await A.goTo({ ...page('Calendar'), need: () => true }); return null; } },
  { id: 'e-norec', title: 'No records', sub: 'A first workout still going', run: async () => { await A.halfway({ who: 'new' }); await A.goTo({ need: () => true, path: [...page('Records').path, '…rec-empty'] }); return null; } },
  { id: 'e-nomeets', title: 'No meets', run: async () => { await A.loadLifter('new'); await A.goTo({ ...page('Meets'), need: () => true }); return null; } },
  { group: 'Odd dates' },
  { id: 'e-dst', title: 'The night the clocks change', sub: '23:30 the evening before', time: A.toClockChange },
  { id: 'e-year', title: 'New Year’s Eve, 23:50', time: A.toNewYear },
  { id: 'e-east', title: 'Land 6 hours further east', sub: 'Moves the clock. The phone’s time zone itself can’t be changed from here', time: () => appNow() + 6 * 36e5 },
  { id: 'e-west', title: 'Land 6 hours further west', sub: 'Moves the clock back', time: () => appNow() - 6 * 36e5 },
  { group: 'Internet and backup' },
  ...NET.map(([k, t]) => ({ id: `e-net-${k}`, title: t, on: () => st().net === k, run: () => (k === 'ok' ? A.net(k) : A.failedBackup(k)) })),
  { id: 'e-conflict', title: 'Backup conflict', sub: 'The same workout changed on two phones', run: A.conflict },
  ...LOGIN.slice(1).map(([k, t]) => ({ id: `e-login-${k}`, title: `Failed login: ${t.toLowerCase()}`, run: () => A.loginFails(k) })),
  { id: 'e-file-good', title: 'Import file from Strong', sub: 'Half a year of workouts, two lifts to match', run: () => A.openFile(false) },
  { id: 'e-file-bare', title: 'Import file without kg or lb', run: () => A.openFile(true) },
  ...A.FILES.map(([k, t]) => ({ id: `e-file-${k}`, title: t, run: () => A.badFile(k) })),
];
const unit = () => ((world.store() && world.store().get().profile) || {}).unit || 'lb';

const forced = [[null, 'As the phone is set'], [true, 'On'], [false, 'Off']];
const PULSES = [
  ['pick', 'Pick or change something', () => buzz(10)],
  ['climb', 'One step of a climb', () => buzz(11)],
  ['small', 'Small finish: set logged, day ticked', () => buzz(16)],
  ['lime', 'Lime button', () => buzz(30)],
  ['land', 'Big landing', () => buzz(48)],
  ['week', 'Week finished', () => buzz([34, 46, 60])],
  ['record', 'Record', () => buzz([70, 40, 35])],
  ['tap', 'Light tap', tap],
  ['log', 'Log a set', () => logged(false)],
  ['best', 'Log a new best', () => logged(true)],
  ['rest', 'Rest is over', alarm],
];
const anim = [
  { group: 'Play it again' },
  { id: 'm-again', title: 'Today’s result on Home', sub: 'For the workout already finished today', run: A.again },
  { id: 'm-up', title: 'Total gain', run: () => A.celebrate('up') },
  { id: 'm-record', title: 'Record', run: () => A.celebrate('record') },
  { id: 'm-week', title: 'Week done', run: () => A.celebrate('week') },
  { id: 'm-meet', title: 'Meet results saved', run: go('Meet results, saved') },
  { id: 'm-start', title: 'Workout start', run: go('Start, from readiness') },
  { id: 'm-made', title: 'Meet-day number', run: go('8 Meet-day number') },
  { id: 'm-line', title: 'Your plan drawing itself', run: go('9 Your plan') },
  { id: 'm-back', title: 'Welcome back', run: go('Welcome back') },
  { group: 'Slow motion' },
  ...SPEEDS.map(([r, t]) => ({ id: `m-x${r}`, title: t, sub: r === 0.25 ? 'Page slides and scrolling are Android’s own and stay normal' : undefined, on: () => slowSpeed() === r, run: () => { setSlow(r); }, keep: true })),
  { group: 'Reduced motion' },
  ...forced.map(([v, t]) => ({ id: `m-calm-${v}`, title: t, on: () => forcedMotion() === v, run: () => { forceReducedMotion(v); }, keep: true })),
  { group: 'Frame rate' },
  { id: 'm-fps', title: 'Show frame rate and missed frames', on: fpsOn, run: () => { setFps(!fpsOn()); }, keep: true },
  { group: 'Feel each vibration' },
  ...PULSES.map(([k, t, fn]) => ({ id: `v-${k}`, title: t, run: () => { fn(); }, keep: true })),
];

const NEEDS = 'Needs Google Play billing first';
const acct = [
  { group: 'Who is logged in' },
  { id: 'c-out', title: 'Logged out', run: () => A.account('out') },
  { id: 'c-new', title: 'New account', run: () => A.account('new') },
  { id: 'c-back', title: 'Returning, with a plan', run: () => A.account('back') },
  { group: 'Trial' },
  { id: 'c-trial', title: 'Not started', sub: 'Opens the trial screen in setup', run: go('Free trial') },
  { id: 'c-ended', title: 'Ended (preview)', sub: 'The screen exists, but the app doesn’t open it by itself yet', run: () => { ui.set({ preview: 'up' }); return null; } },
  ...['Day 1', 'Day 12', 'Last day', 'Cancelled', 'Paid', 'Payment failed'].map((t) => ({ id: `c-${t}`, title: t, soon: `${NOT}. ${NEEDS}` })),
  { group: 'What the pretend Google Play answers' },
  ...[['ok', 'Purchase works'], ['cancel', 'You close Google Play'], ['fail', 'Purchase fails']].map(([k, t]) => ({ id: `c-buy-${k}`, title: t, on: () => st().buy === k, run: () => W.setState({ buy: k }), keep: true })),
  { group: 'Send a notification now' },
  { id: 'n-rest', title: 'Rest over', sub: 'In 5 seconds. Lock the phone or leave the app to see it', run: async () => ((await scheduleRestAlert(5)) ? 'Rest over comes in 5 seconds.' : 'Notifications are off for Kinbar on this phone.') },
  { id: 'n-trial', title: 'Your trial ends in 2 days', sub: 'In 5 seconds', run: async () => ((await setTrialReminder(remindOn(today()), longD(endsOn(today())), appNow() + 5000 * clockRate())) ? 'The trial reminder comes in 5 seconds.' : 'Notifications are off for Kinbar on this phone.') },
  { id: 'n-more', title: 'Training day, missed days, meet countdown', soon: `${NOT}. Kinbar only has the two above` },
];

const fix = [
  { group: 'Look inside' },
  { id: 'i-plan', title: 'Today’s plan, and why each weight', page: 'plan' },
  { id: 'i-max', title: 'Current maxes, and how they were worked out', page: 'maxes' },
  { group: 'Snapshots' },
  { id: 'i-snaps', title: 'Save, name and load snapshots', page: 'snaps' },
  { id: 'i-undo', title: 'Undo the last debug action', run: async () => { const u = await W.undo(); if (!u) throw new A.Say('Nothing to undo.'); return `Undone: ${u.name}.`; } },
  { group: 'Report and restart' },
  { id: 'i-report', title: 'Copy bug report', sub: 'Leaves out email and login', run: () => { copy(report()); return 'Bug report copied. Paste it in the project chat.'; } },
  { id: 'i-restart', title: 'Restart the app', sub: 'As if the phone had closed it', run: async () => { await W.restart(); return null; } },
  { id: 'i-reset', title: 'Reset test profile', sub: 'Empties test mode, snapshots too. Your real data isn’t touched', ask: { title: 'Reset the test profile?', text: 'The test lifter and every snapshot are deleted. This can’t be undone.', yes: 'Reset it' }, run: async () => { await W.reset(); return 'The test profile is empty.'; } },
];

export const SECTIONS = [
  { id: 'time', title: 'Time travel', items: time },
  { id: 'goto', title: 'Go to a screen', items: goto },
  { id: 'lifters', title: 'Ready-made lifters', items: lifters },
  { id: 'train', title: 'Auto-train', items: train },
  { id: 'edge', title: 'Edge cases', items: edge },
  { id: 'anim', title: 'Animations and vibration', items: anim },
  { id: 'acct', title: 'Account, trial, notifications', items: acct },
  { id: 'fix', title: 'Inspect and fix', items: fix },
];
export const ALL = SECTIONS.flatMap((s) => {
  let group = '';
  return s.items.filter((x) => { if (x.group) group = x.group; else x.at = [s.title, group].filter(Boolean).join(' · '); return !x.group; });
});
export const find = (id) => ALL.find((x) => x.id === id);
export const search = (q) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return ALL.filter((x) => words.every((w) => `${x.title} ${x.sub || ''} ${x.at}`.toLowerCase().includes(w)));
};
