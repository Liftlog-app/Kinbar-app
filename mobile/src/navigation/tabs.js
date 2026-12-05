// The app's screens (rebuild plan S2). Only Home, Workout and More show in the tab bar
// (Nheil, 2026-12-02); Program and History are hidden tabs opened from More.
// Each placeholder says which step fills it, so testers know empty screens are expected.
export const TABS = [
  {
    name: 'Home',
    icon: 'home',
    step: 'S9',
    title: 'Home',
    blurb: "Today's workout, your week at a glance, streak, recent records and the weekly coach report.",
  },
  {
    name: 'Workout',
    icon: 'barbell',
    step: 'S5',
    title: 'Workout',
    blurb: 'Log sets with weight, reps and RPE, get the next weight suggested, and run the rest timer.',
  },
  {
    name: 'Program',
    icon: 'calendar',
    hidden: true,
    from: 'Workout', // opened from the Workout tab's Programs list (Nheil, 2026-12-04)
    sub: 'Presets, your plan and swaps',
    step: 'S10',
    title: 'Program',
    blurb: 'Presets, the 15-week PPL plan, your own programs and exercise swaps.',
  },
  {
    name: 'History',
    icon: 'time',
    hidden: true,
    sub: 'Past workouts and records',
    step: 'S13',
    title: 'History',
    blurb: 'Month calendar, workout cards, monthly summary and search.',
  },
  {
    name: 'More',
    icon: 'ellipsis-horizontal-circle',
    step: 'S14, S16, S17',
    title: 'More',
    blurb: 'Body and pain log, Lift Rank, and Settings with units, plates and backup.',
  },
];

// The tabs in the bar, and the screens opened from More.
export const BAR_TABS = TABS.filter((t) => !t.hidden);
export const MORE_LINKS = TABS.filter((t) => t.hidden && !t.from);
