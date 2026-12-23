// Edits to one of your own programs (the HTML app's editProg).

// The HTML app's editProg: edit a deep copy; the built-in PPL plan turns into a custom
// copy with your swaps written in (as before, so swaps are kept).
export function editProgram(coach, fn) {
  const p = JSON.parse(JSON.stringify(coach.prog()));
  if (p.ppl) {
    const sw = coach.swaps();
    p.days.forEach((d) => (d.ex || []).forEach((e) => {
      const key = d.k + '|' + e.n;
      if (sw[key]) e.n = sw[key];
    }));
    p.ppl = false;
    p.name = 'Push Pull Legs (custom) · 15-week blocks';
    fn(p);
    return { program: p, swaps: {} };
  }
  fn(p);
  return { program: p };
}
