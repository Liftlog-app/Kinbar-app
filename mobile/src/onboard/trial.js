import { addDays } from '../plan/rules';

// The free trial (Nheil, 2026-12-24: 14 days, then $79.99 a year or $14.99 a month). The screens
// are built, but OFF until Google Play billing is in the app: nobody may be asked to start a
// trial they can't start, or be locked out. Turning this on needs a real `onBuy`.
export const TRIAL_ON = false;
export const TRIAL_DAYS = 14;
export const PRICE = { year: '$79.99', month: '$14.99', yearMonthly: '$6.67', save: 'Save 55%' };
export const remindOn = (today) => addDays(today, TRIAL_DAYS - 2);
export const endsOn = (today) => addDays(today, TRIAL_DAYS);
export const trialOn = () => TRIAL_ON || globalThis.__kinbarTrial === true; // tests and previews

// Login codes by email aren't set up on the server yet, so the button stays hidden.
export const EMAIL_LOGIN = false;
export const emailOn = () => EMAIL_LOGIN || globalThis.__kinbarEmail === true;

// What the trial-ended screen can honestly say: a gain, sessions done, or a fresh start.
export function endedState({ gain, sessions }) {
  if (gain > 0) return 'up';
  return sessions >= 3 ? 'flat' : 'idle';
}
