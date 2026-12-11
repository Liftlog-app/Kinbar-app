// Powerlifting scores for Home (PRD section 5: "estimated total, DOTS with IPF GL beside it").
// Pure functions, no app state. Weights are kilograms; convert lb first (lb × 0.45359237).
//
// Constants are copied from OpenPowerlifting's reference code (MIT licence), which is what
// lifters' meet results are scored with:
//   https://gitlab.com/openpowerlifting/opl-data/-/raw/main/crates/coefficients/src/dots.rs
//   https://gitlab.com/openpowerlifting/opl-data/-/raw/main/crates/coefficients/src/goodlift.rs
// Not wired into any screen yet (app builds are paused); __tests__/plan-scores.test.js checks
// them against published meet results.

export const LB = 0.45359237;
export const toKg = (v, unit) => (unit === 'lb' ? v * LB : v);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const poly4 = (a, b, c, d, e, x) => a * x ** 4 + b * x ** 3 + c * x ** 2 + d * x + e;

// DOTS. Bodyweights outside the formula's range count as its edge (men 40–210 kg, women 40–150 kg).
export function dotsCoefficient(sex, bw) {
  if (sex === 'F') return 500 / poly4(-0.0000010706, 0.0005158568, -0.1126655495, 13.6175032, -57.96288, clamp(bw, 40, 150));
  return 500 / poly4(-0.000001093, 0.0007391293, -0.1918759221, 24.0900756, -307.75076, clamp(bw, 40, 210));
}
export function dots(sex, bw, total) {
  if (!(bw > 0) || !(total > 0)) return 0;
  return total * dotsCoefficient(sex, bw);
}

// IPF GL (GOODLIFT) points: total × 100 / (A − B·e^(−C·bodyweight)).
// equip 'raw' (classic) or 'equipped' (single-ply); event 'sbd' (full meet) or 'b' (bench only).
const GL = {
  sbd: { M: { raw: [1199.72839, 1025.18162, 0.00921], equipped: [1236.25115, 1449.21864, 0.01644] },
         F: { raw: [610.32796, 1045.59282, 0.03048], equipped: [758.63878, 949.31382, 0.02435] } },
  b: { M: { raw: [320.98041, 281.40258, 0.01008], equipped: [381.22073, 733.79378, 0.02398] },
       F: { raw: [142.40398, 442.52671, 0.04724], equipped: [221.82209, 357.00377, 0.02937] } },
};
export function ipfGL({ sex = 'M', equip = 'raw', event = 'sbd', bw, total }) {
  const p = GL[event] && GL[event][sex === 'F' ? 'F' : 'M'] && GL[event][sex === 'F' ? 'F' : 'M'][equip];
  if (!p || !(bw >= 35) || !(total > 0)) return 0;
  const [A, B, C] = p;
  const den = A - B * Math.exp(-C * bw);
  return den > 0 ? (total * 100) / den : 0;
}

// Scores shown to two decimals, as meet results print them.
export const round2 = (v) => Math.round(v * 100) / 100;
