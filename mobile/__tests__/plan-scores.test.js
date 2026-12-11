import { dots, dotsCoefficient, ipfGL, round2, toKg } from '../src/plan/scores';

// DOTS and IPF GL against published values (testing plan layer 2, 2026-12-11).
describe('IPF GL matches published results', () => {
  // OpenPowerlifting's own test cases (goodlift.rs, "published_examples").
  test('Dmitry Inzarkin, 2019 IPF Worlds, equipped: 92.04 kg, 1035 kg total = 112.85', () => {
    expect(round2(ipfGL({ sex: 'M', equip: 'equipped', event: 'sbd', bw: 92.04, total: 1035 }))).toBe(112.85);
  });
  test('Susanna Torronen, 2019 Classic Bench Worlds: 70.5 kg, 122.5 kg bench = 96.78', () => {
    expect(round2(ipfGL({ sex: 'F', equip: 'raw', event: 'b', bw: 70.5, total: 122.5 }))).toBe(96.78);
  });
  test('scales with the total and is 0 for a missing bodyweight or total', () => {
    const a = ipfGL({ sex: 'M', bw: 83, total: 600 });
    expect(ipfGL({ sex: 'M', bw: 83, total: 1200 })).toBeCloseTo(2 * a, 9);
    expect(ipfGL({ sex: 'M', bw: 0, total: 600 })).toBe(0);
    expect(ipfGL({ sex: 'M', bw: 83, total: 0 })).toBe(0);
  });
});

describe('DOTS matches published results', () => {
  // fitnessvolt.com/dots-calculator: 1,150 lb total at 185 lb bodyweight = 350.00 DOTS.
  test('1150 lb total at 185 lb bodyweight = 350.0 (men)', () => {
    expect(dots('M', toKg(185, 'lb'), toKg(1150, 'lb'))).toBeCloseTo(350, 0);
  });
  test('bodyweight outside the formula counts as its edge', () => {
    expect(dotsCoefficient('M', 250)).toBe(dotsCoefficient('M', 210));
    expect(dotsCoefficient('M', 30)).toBe(dotsCoefficient('M', 40));
    expect(dotsCoefficient('F', 180)).toBe(dotsCoefficient('F', 150));
  });
  test('a heavier lifter with the same total scores less, for every bodyweight 40–210 kg', () => {
    for (const sex of ['M', 'F']) {
      const top = sex === 'M' ? 210 : 150;
      for (let bw = 40; bw < top; bw += 0.5) expect(dots(sex, bw + 0.5, 500)).toBeLessThan(dots(sex, bw, 500));
    }
  });
});
