// Where each spot sits on the 3D body (metres, from the MakeHuman mesh the turntable was
// rendered from): [x, y, z, facing]. x is the lifter's left, z the front. facing 1 shows
// only from the front, -1 only from the back, 0 from any side it isn't hidden on.
const A = {
  head: [0, 1.7, 0.03, 0],
  neck: [0, 1.53, 0.01, 0],
  shoulder: [0.2, 1.42, 0.0, 0],
  chest: [0, 1.33, 0.1, 1],
  back: [0, 1.36, -0.1, -1],
  abs: [0, 1.12, 0.1, 1],
  lowback: [0, 1.12, -0.08, -1],
  upperarm: [0.285, 1.335, 0.02, 0],
  elbow: [0.366, 1.237, 0.016, 0],
  forearm: [0.43, 1.175, 0.11, 0],
  wrist: [0.49, 1.115, 0.2, 0],
  hand: [0.53, 1.065, 0.25, 0],
  hip: [0.13, 0.94, 0.0, 0],
  quad: [0.135, 0.74, 0.07, 1],
  hamstring: [0.135, 0.74, -0.07, -1],
  knee: [0.157, 0.525, 0.03, 0],
  calf: [0.18, 0.32, -0.03, 0],
  ankle: [0.205, 0.09, 0.01, 0],
  foot: [0.21, 0.03, 0.13, 0],
};
// Every spot with its side: { key, x, y, z, f }.
export const ANCHORS = Object.entries(A).flatMap(([k, [x, y, z, f]]) =>
  x ? [{ key: `${k}-L`, x, y, z, f }, { key: `${k}-R`, x: -x, y, z, f }] : [{ key: k, x, y, z, f }]);

// The turntable picture: 25 frames, 7.5 degrees apart, front (0) to back (180). The body is
// the same on both sides, so 180-360 is the same frames mirrored.
export const SHEET = { cols: 5, rows: 5, w: 420, h: 560, step: 7.5, ppm: 300, foot: 0.03 };

export const norm = (deg) => ((deg % 360) + 360) % 360;
export function frameAt(deg) {
  const a = norm(deg);
  const flip = a > 180;
  return { i: Math.round((flip ? 360 - a : a) / SHEET.step), flip };
}

// A spot on screen for a body drawn `height` tall and turned `deg`: { x, y, show 0..1 }.
export function project(p, deg, height) {
  const k = height / SHEET.h;
  const r = (norm(deg) * Math.PI) / 180;
  const x = p.x * Math.cos(r) + p.z * Math.sin(r);
  const near = -p.x * Math.sin(r) + p.z * Math.cos(r); // toward the viewer
  const show = p.f ? Math.max(0, Math.min(1, (p.f * Math.cos(r) + 0.1) * 2)) : near < -0.12 ? 0.25 : 1;
  return { x: (SHEET.w / 2 + x * SHEET.ppm) * k, y: height - (p.y + SHEET.foot) * SHEET.ppm * k, near, show };
}

// The spot under a tap, or null when the tap is off the body.
export function spotAt(tx, ty, deg, height) {
  let best = null;
  for (const p of ANCHORS) {
    const q = project(p, deg, height);
    if (q.show < 0.5) continue;
    // A little preference for the spot nearer the viewer when two overlap from the side.
    const d = Math.hypot(q.x - tx, q.y - ty) - q.near * 8;
    if (!best || d < best.d) best = { key: p.key, d };
  }
  return best && best.d <= height * 0.09 ? best.key : null;
}
