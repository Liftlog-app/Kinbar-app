// Exercise names in Strong and Hevy ("Bench Press (Barbell)") → Kinbar's own names, so
// imported history lines up with the plan. Anything not here keeps the name from the file
// and is listed under "To check", where it can be matched by hand.
const MAP = {
  'squat (barbell)': 'Squat', 'squat': 'Squat', 'back squat (barbell)': 'Squat', 'low bar squat (barbell)': 'Squat', 'low bar squat': 'Squat', 'high bar squat (barbell)': 'Squat', 'high bar squat': 'Squat',
  'bench press (barbell)': 'Bench press', 'bench press': 'Bench press',
  'deadlift (barbell)': 'Deadlift', 'deadlift': 'Deadlift', 'sumo deadlift (barbell)': 'Deadlift', 'sumo deadlift': 'Deadlift',
  'pause squat (barbell)': 'Pause squat', 'pause squat': 'Pause squat', 'front squat (barbell)': 'Front squat', 'front squat': 'Front squat',
  'bench press - close grip (barbell)': 'Close-grip bench', 'close grip bench press (barbell)': 'Close-grip bench',
  'larsen press': 'Larsen press', 'spoto press': 'Spoto press', 'floor press (barbell)': 'Floor press',
  'romanian deadlift (barbell)': 'Romanian deadlift', 'deficit deadlift (barbell)': 'Deficit deadlift', 'pause deadlift (barbell)': 'Pause deadlift', 'rack pull (barbell)': 'Rack pull',
  'bench press (dumbbell)': 'DB bench press', 'incline bench press (dumbbell)': 'Incline DB press', 'incline bench press (barbell)': 'Incline barbell press',
  'overhead press (barbell)': 'Overhead press', 'shoulder press (dumbbell)': 'Seated DB shoulder press', 'seated overhead press (dumbbell)': 'Seated DB shoulder press',
  'lat pulldown (cable)': 'Lat pulldown', 'lat pulldown (machine)': 'Lat pulldown', 'bent over row (barbell)': 'Barbell row', 'pendlay row (barbell)': 'Pendlay row', 't bar row': 'T-bar row', 'seated row (cable)': 'Seated cable row', 'seated cable row - v grip (cable)': 'Seated cable row',
  'pull up': 'Pull-up (weighted)', 'pull up (weighted)': 'Pull-up (weighted)', 'chin up': 'Chin-up', 'chin up (weighted)': 'Chin-up',
  'leg press': 'Leg press', 'leg press (machine)': 'Leg press', 'hack squat': 'Hack squat', 'hack squat (machine)': 'Hack squat', 'leg extension (machine)': 'Leg extension',
  'lying leg curl (machine)': 'Leg curl', 'seated leg curl (machine)': 'Leg curl', 'hip thrust (barbell)': 'Hip thrust', 'back extension': 'Back extension', 'back extension (hyperextension)': 'Back extension', 'good morning (barbell)': 'Good morning',
  'hanging leg raise': 'Hanging leg raise', 'triceps pushdown': 'Triceps pushdown', 'triceps pushdown (cable - straight bar)': 'Triceps pushdown', 'triceps rope pushdown': 'Rope pushdown', 'skullcrusher (barbell)': 'Skull crusher',
  'bicep curl (barbell)': 'Barbell curl', 'hammer curl (dumbbell)': 'Hammer curl', 'preacher curl (barbell)': 'Preacher curl', 'face pull': 'Face pull', 'face pull (cable)': 'Face pull',
  'lateral raise (dumbbell)': 'DB lateral raise', 'lateral raise (cable)': 'Cable lateral raise', 'standing calf raise (machine)': 'Standing calf raise', 'seated calf raise (machine)': 'Seated calf raise', 'seated calf raise': 'Seated calf raise',
  'triceps dip (weighted)': 'Weighted dips', 'chest dip (weighted)': 'Weighted dips',
};
const clean = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

// { n, ok }: Kinbar's name, and whether it was recognised. known: names Kinbar already uses.
export function matchName(raw, known = new Set()) {
  const k = clean(raw);
  if (MAP[k]) return { n: MAP[k], ok: true };
  for (const n of known) if (clean(n) === k) return { n, ok: true };
  return { n: String(raw).trim().slice(0, 60), ok: false };
}
