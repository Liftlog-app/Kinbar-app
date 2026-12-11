// The meet plan (PRD section 5). NOT BUILT YET: app builds are paused until Nheil says go.
// When it is built, give each of these a function; __tests__/plan-meet.test.js then runs the
// same rule sweeps on it that it runs on the reference plan in test-support/refMeetPlan.js,
// and the "app" suites stop being skipped. Plan shape: see src/plan/rules.js.
export const buildMeetPlan = null; // ({ start, meet, daysPerWeek }) => plan
export const moveMeet = null; //      (plan, { today, meet }) => plan, done weeks kept
export const editPlan = null; //      (plan, edit, change) => plan, edit as in rules.checkEdit
export const stayOnSchedule = null; // (plan, { today }) => plan after 7+ days missed
