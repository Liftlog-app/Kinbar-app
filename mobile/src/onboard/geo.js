// The one line that runs through the whole onboarding, as plain numbers (ported from the
// interactive design, ui-redesign/onboarding/index.html). A line is N points, stored flat
// [x0, y0, x1, y1, …]. The functions marked 'worklet' also run on the UI thread, every frame.
export const N = 120;
export const NOW = 0.6; // "Today" sits here on the login graph

export const CURVE = [[0, 0.1], [0.08, 0.1], [0.16, 0.19], [0.25, 0.16], [0.34, 0.3], [0.42, 0.27], [0.51, 0.42], [0.6, 0.49], [0.7, 0.55], [0.8, 0.68], [0.9, 0.8], [1, 0.94]];
export const OFFLINE = [[0, 0.08], [0.4, 0.42], [0.44, 0.32], [0.72, 0.7], [0.76, 0.6], [1, 1]];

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
//   lift   { a, b, box }            [lifts reached, end of squat, end of bench]
//   week   { a, b, box }            seven heights and how wide each bump is
export function linePoints(s, t) {
  'worklet';
  const out = new Array(N * 2);
  if (s.k === 'mix') {
    for (let i = 0; i < N * 2; i++) out[i] = mix(s.a[i], s.b[i], t);
    return out;
  }
  const q = s.box;
  if (s.k === 'graph') {
    const to = mix(s.a, s.b, t);
    for (let i = 0; i < N; i++) {
      const p = graphPt((to * i) / (N - 1), q, s.curve);
      out[i * 2] = p[0];
      out[i * 2 + 1] = p[1];
    }
    return out;
  }
  if (s.k === 'lift') {
    const f = mix(s.a[0], s.b[0], t);
    const S = [[0, 0], [1 / 3, mix(s.a[1], s.b[1], t)], [2 / 3, mix(s.a[2], s.b[2], t)], [1, 1]];
    for (let i = 0; i < N; i++) {
      const u = ((f / 3) * i) / (N - 1);
      out[i * 2] = q.x + 5 + u * (q.w - 10);
      out[i * 2 + 1] = q.y + q.h - 5 - at(S, u) * (q.h - 10);
    }
    return out;
  }
  // week
  const c = q.w / 7;
  const wide = mix(s.a[7], s.b[7], t);
  const H = [];
  for (let d = 0; d < 7; d++) H.push(mix(s.a[d], s.b[d], t));
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * (q.w - 10) + 5;
    const u = x / c - 0.5;
    let y = 0;
    for (let d = 0; d < 7; d++) {
      const far = (u - d) / wide;
      if (far < 4 && far > -4) y = Math.max(y, H[d] * Math.exp((-far * far) / 2)); // further away it adds nothing
    }
    out[i * 2] = q.x + x;
    out[i * 2 + 1] = q.y + q.h - 4 - y * (q.h - 8);
  }
  return out;
}

// The dashed line still ahead: on login from today to meet day, on lifts the lifts not typed yet.
export function liftAhead(s, t) {
  'worklet';
  const q = s.box;
  const f = mix(s.a[0], s.b[0], t);
  if (f >= 3) return [];
  const S = [[0, 0], [1 / 3, mix(s.a[1], s.b[1], t)], [2 / 3, mix(s.a[2], s.b[2], t)], [1, 1]];
  const out = [];
  for (const u of [f / 3, 1 / 3, 2 / 3, 1]) {
    if (out.length && u <= f / 3) continue;
    out.push(q.x + 5 + u * (q.w - 10), q.y + q.h - 5 - at(S, u) * (q.h - 10));
  }
  return out;
}

// ---------- lines the screens hand over, on the JS thread
export const graphAhead = (b) => {
  const out = [];
  for (let u = NOW; u <= 1.001; u += 0.02) out.push(...graphPt(Math.min(1, u), b, CURVE));
  return out;
};
const cardLine = { meet: (u) => at(CURVE, u) * 1.06, off: (u) => at(OFFLINE, u) };
// The line on a goal card (h 56), moved to the card's place on the screen.
export const cardPts = (k, w, x = 0, y = 0, h = 56) => {
  const out = [];
  for (let i = 0; i < N; i++) out.push(x + (i / (N - 1)) * (w - 6) + 1, y + h - 2 - cardLine[k](i / (N - 1)) * (h - 8));
  return out;
};
// The plan in the goal screen's dock: a step per block. B = [[name, weeks, height]].
export function dockPts(B, b) {
  const tot = B.reduce((a, x) => a + x[1], 0);
  let u = 0;
  const S = [[0, B[0][2]]];
  B.forEach((x, i) => {
    if (i) S.push([u + 0.02, x[2]]);
    u += x[1] / tot;
    S.push([Math.max(u - 0.02, S[S.length - 1][0]), x[2]]);
  });
  S.push([1, B[B.length - 1][2]]);
  const out = [];
  for (let i = 0; i < N; i++) out.push(b.x + 2 + (i / (N - 1)) * (b.w - 8), b.y + b.h - 5 - at(S, i / (N - 1)) * (b.h - 10));
  return out;
}
export const dotPts = (b) => Array.from({ length: N * 2 }, (_, i) => (i % 2 ? b.y + b.h / 2 : b.x + 5));
export const move = (P, x, y) => P.map((v, i) => v + (i % 2 ? y : x));
export const toPath = (P) => {
  let d = '';
  for (let i = 0; i < P.length; i += 2) d += `${i ? 'L' : 'M'}${P[i].toFixed(1)} ${P[i + 1].toFixed(1)}`;
  return d;
};
