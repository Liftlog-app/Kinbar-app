// The one line that runs through the login, as plain numbers (ported from the
// interactive design, ui-redesign/onboarding/index.html). A line is N points, stored flat
// [x0, y0, x1, y1, …]. The functions marked 'worklet' also run on the UI thread, every frame.
export const N = 120;
export const NOW = 0.6; // "Today" sits here on the login graph

export const CURVE = [[0, 0.1], [0.08, 0.1], [0.16, 0.19], [0.25, 0.16], [0.34, 0.3], [0.42, 0.27], [0.51, 0.42], [0.6, 0.49], [0.7, 0.55], [0.8, 0.68], [0.9, 0.8], [1, 0.94]];

export function mix(a, b, t) {
  'worklet';
  return a + (b - a) * t;
}
// Height of a run of [x, y] stops at u.
export function at(S, u) {
  'worklet';
  for (let i = 1; i < S.length; i++) {
    if (u <= S[i][0] + 1e-9) {
      const a = S[i - 1];
      const b = S[i];
      return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]);
    }
  }
  return S[S.length - 1][1];
}
// The design's one easing: 1 − (1 − t)⁴.
export function ease(t) {
  'worklet';
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 4);
}
// Views: the old one is gone at 40 %, the new one comes in from 30 %.
export function fadeOut(t) {
  'worklet';
  return Math.max(0, 1 - t * 2.5);
}
export function fadeIn(t) {
  'worklet';
  return Math.max(0, (t - 0.3) / 0.7);
}

// ---------- login: the training graph. b = the hero's box, w reaching the screen's edge.
export function graphPt(u, b, curve) {
  'worklet';
  return [mix(-3, b.w - 28, u), b.y + b.h - 24 - at(curve, u) * (b.h - 36)];
}

// One state of the line, at progress t (already eased), as N points.
//   mix    { a, b }                 any line into any other
//   graph  { a, b, box, curve }     the login graph, drawn up to a … b
export function linePoints(s, t) {
  'worklet';
  const out = new Array(N * 2);
  if (s.k === 'mix') {
    for (let i = 0; i < N * 2; i++) out[i] = mix(s.a[i], s.b[i], t);
    return out;
  }
  const to = mix(s.a, s.b, t);
  for (let i = 0; i < N; i++) {
    const p = graphPt((to * i) / (N - 1), s.box, s.curve);
    out[i * 2] = p[0];
    out[i * 2 + 1] = p[1];
  }
  return out;
}

// ---------- lines the screens hand over, on the JS thread
export const graphAhead = (b) => {
  const out = [];
  for (let u = NOW; u <= 1.001; u += 0.02) out.push(...graphPt(Math.min(1, u), b, CURVE));
  return out;
};
// The line as the rule under a field, or the first part of it (1 = all of it).
export function flatPts(b, part = 1) {
  const out = [];
  for (let i = 0; i < N; i++) out.push(b.x + 1 + ((b.w - 2) * part * i) / (N - 1), b.y + 1);
  return out;
}
