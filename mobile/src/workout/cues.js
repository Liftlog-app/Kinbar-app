// How-to cues (wireframe 10d): 3 cues and the most common mistake per lift, in plain words.
// Training guidance, not medical advice. A lift that isn't listed shows only your own note.
const C = (cues, mistake) => ({ cues, mistake });

export const CUES = {
  Squat: C(['Big breath, brace, then unrack', 'Knees out as you sit between your hips', 'Drive your back into the bar out of the hole'], 'Hips shoot up first, turning it into a good morning. Keep chest and hips rising together.'),
  'Pause squat': C(['Brace hard before you go down', 'Stay tight and still for 2 seconds at the bottom', 'Drive straight up, no bounce'], 'Relaxing in the pause. Keep the air in and the pressure on your feet.'),
  'Front squat': C(['Elbows high, bar resting on your shoulders', 'Sit straight down', 'Lead with your elbows on the way up'], 'Elbows drop and the bar rolls forward. Use less weight and keep them up.'),
  'Safety-bar squat': C(['Pull the handles lightly down', 'Upper back tall into the pad', 'Push the floor away evenly'], 'Letting the bar fold you forward. Keep your chest up from the first inch.'),
  'Pin squat': C(['Lower under control onto the pins', 'Settle but stay braced', 'Push hard from a dead stop'], 'Bouncing off the pins. Let the bar come to rest each rep.'),
  'Bench press': C(['Pull your shoulder blades back and down', 'Lower to your lower chest, forearms upright', 'Drive your feet into the floor as you press'], 'Losing your upper back at the bottom. Stay tight and keep your butt on the bench.'),
  'Close-grip bench': C(['Hands about shoulder width', 'Elbows closer to your sides', 'Press to a full lockout'], 'Gripping too narrow, which bends the wrists. Keep them stacked over your elbows.'),
  'Larsen press': C(['Legs straight, heels off the floor', 'Shoulder blades back and down', 'Lower slowly and stay balanced'], 'Rushing the lowering, so the bar drifts. Slow down and touch the same spot.'),
  'Spoto press': C(['Stop just above your chest', 'Hold still for a second', 'Press without dipping first'], 'Sinking to the chest. Pick a weight you can stop in the air.'),
  'Pin press': C(['Set the pins at your sticking point', 'Start each rep from a dead stop', 'Push hard right away'], 'Bouncing the bar off the pins. Let it settle first.'),
  Deadlift: C(['Bar over the middle of your foot', 'Pull the slack out before you lift', 'Push the floor away, bar close to your legs'], 'Yanking the bar with a loose back. Brace and take the slack out first.'),
  'Romanian deadlift': C(['Soft knees, push your hips back', 'Keep the bar against your legs', 'Stop when your hamstrings are fully stretched'], 'Rounding to reach lower. Depth ends where your back starts to round.'),
  'Deficit deadlift': C(['Stand on a low plate, bar over midfoot', 'Hips a little lower than usual', 'Patient off the floor'], 'Using too high a deficit. One to two inches is enough.'),
  'Pause deadlift': C(['Pull to just off the floor and hold', 'Keep the bar tight to your shins', 'Finish without jerking'], 'Letting the hips rise in the pause. Hold the same back angle.'),
  'Block pull': C(['Bar just below the knee', 'Take the slack out', 'Drive your hips to the bar'], 'Leaning back at the top. Stand tall and stop there.'),
  'Leg curl': C(['Hips pressed into the pad', 'Curl all the way', 'Lower for 2 to 3 seconds'], 'Lifting the hips to finish the rep. Use less weight.'),
  'Back extension': C(['Pad just below your hips', 'Hinge at the hips', 'Squeeze your glutes to come up'], 'Swinging past straight at the top. Stop in line with your legs.'),
  'Hanging leg raise': C(['Hang still, shoulders active', 'Curl your hips up', 'Lower slowly'], 'Swinging for momentum. Pause at the bottom.'),
  'Lat pulldown': C(['Chest up, slight lean back', 'Drive your elbows down', 'Control the way up'], 'Pulling with the whole body. Keep your torso still.'),
  'Barbell row': C(['Hinge and brace', 'Pull to your lower ribs', 'Lower under control'], 'Standing up more with each rep. Hold the same angle.'),
  'Triceps pushdown': C(['Elbows pinned to your sides', 'Lock out fully', 'Let it come up slowly'], 'Elbows drifting forward. Step closer and go lighter.'),
  'Face pull': C(['Rope at about face height', 'Pull toward your ears, elbows high', 'Pause and squeeze'], 'Going too heavy and leaning back. Keep it light and strict.'),
};

export const cuesFor = (name) => CUES[name] || null;
