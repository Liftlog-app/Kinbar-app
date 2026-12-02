// The five main tabs (rebuild plan S2). Each placeholder says which step fills it,
// so testers know the empty screens are expected.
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
    step: 'S10',
    title: 'Program',
    blurb: 'Presets, the 15-week PPL plan, your own programs and exercise swaps.',
  },
  {
    name: 'History',
    icon: 'time',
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
