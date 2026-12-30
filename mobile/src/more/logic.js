// The More tab, worked out from what is saved, no drawing here: the counts on it, the meets, the
// account's backup line, and what the settings can be.
import { historyOf } from '../history/logic';
import { isOwn } from '../program/own';
import { dayNum } from '../plan/rules';
import { planOf } from '../plan/view';

const s_ = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const workouts = (n) => `${n.toLocaleString('en-US')} workout${n === 1 ? '' : 's'}`;
// "Oct 3", with the year when it isn't this one.
export const dayText = (iso, today) => new Date(iso + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(iso.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) });

// The two cards: everything in History, and the meets in it.
export function moreModel(coach, data) {
  const list = historyOf(coach, data).list.filter((x) => !x.live);
  return { history: list.length, meets: list.filter((x) => x.meet).length };
}

// The meet you are training for: how long to go, and which page of the plan a tap opens.
export function nextMeet(coach, today) {
  const pr = coach.__data().profile || {};
  const own = isOwn(pr.program);
  const date = own ? pr.program.meet : (pr.plan || {}).meet;
  // No meet: where one is set. A program from before the plans has no place for a date.
  if (!date) return { date: '', to: own ? 'edit' : planOf(pr) ? 'move' : 'programs' };
  const n = dayNum(date) - dayNum(today);
  return {
    date,
    when: n < 0 ? 'Log your results' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 14 ? `${n} days` : s_(Math.round(n / 7), 'week'),
    day: new Date(date + 'T00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    to: n < 0 ? 'results' : n < 7 ? 'attempts' : 'plan',
  };
}

// Every meet, newest first. up: how much its total beat every meet before it by.
export function meetsModel(coach, data, today) {
  const list = historyOf(coach, data).list.filter((x) => x.meet);
  return list.map((x, i) => {
    const best = Math.max(0, ...list.slice(i + 1).map((y) => y.total));
    return { id: x.id, name: x.name, day: dayText(x.date, today), total: x.total, up: best && x.total > best ? Math.round((x.total - best) * 10) / 10 : 0 };
  });
}

// ---------- settings ----------
export const BARS = { kg: [15, 20, 25], lb: [35, 45, 55] };
export const PLATES = { kg: [0.25, 0.5, 1.25, 2.5], lb: [0.5, 1.25, 2.5, 5] };
export const MAIN = [120, 180, 240, 300];
export const REST = [60, 90, 120, 180];
const DEFAULT_PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
// The plate list for a smallest plate: the usual big plates, and small ones down to it.
export function platesFrom(unit, small) {
  const all = [...new Set([...DEFAULT_PLATES[unit], ...PLATES[unit]])].sort((a, b) => b - a);
  return all.filter((p) => p >= small);
}

// ---------- the backup ----------
const DAY = 864e5;
// "just now", "12 min ago", "today 18:05", "3 days ago"
export function ago(at, now) {
  if (!at) return '';
  const m = Math.floor((now - at) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const a = new Date(at);
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const time = `${a.getHours()}:${String(a.getMinutes()).padStart(2, '0')}`;
  if (at >= midnight) return `today ${time}`;
  if (at >= midnight - DAY) return `yesterday ${time}`;
  return `${Math.ceil((midnight - at) / DAY)} days ago`;
}
// Under your email: { text, ok }. A tap on it says when the last backup was (`lastBackup`).
export function backupState({ syncing, error, last }, waiting) {
  if (error === 'auth') return { text: 'Backup paused' };
  if (error === 'offline') return { text: 'Offline. Backs up when you’re back.' };
  if (error) return { text: 'Backup didn’t work. Trying again soon.' };
  if (syncing || waiting) return { text: 'Backing up…' };
  return last ? { text: 'Backed up', ok: true } : { text: 'Not backed up yet' };
}
export const lastBackup = ({ last }, now) => (last ? `Last backup ${ago(last, now)}` : 'Not backed up yet');
