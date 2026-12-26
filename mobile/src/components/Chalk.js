import React, { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';

// Chalk: a slap of dust that bursts from the number when it lands. Each speck's path is worked
// out from its start, so a slow frame can't change where it goes.
const rnd = () => Math.random();
export function makeDust(cx, cy, hw, size = 'big') {
  if (size === 'home') return homeDust(cx, cy, hw);
  const puffs = Array.from({ length: 64 }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    return { x: cx + (rnd() * 2 - 1) * hw, y: cy + 20 + rnd() * 24, vx: s * (40 + rnd() * 420), vy: -20 - rnd() * 90, r: 18 + rnd() * 30, gr: 60 + rnd() * 70, life: 1.1 + rnd() * 0.9, o: 0.03 + rnd() * 0.05 };
  });
  const specks = Array.from({ length: 420 }, () => {
    const a = rnd() * Math.PI * 2;
    const v = 120 + rnd() ** 2 * 760;
    return { x: cx + Math.cos(a) * hw * rnd(), y: cy + Math.sin(a) * 30, vx: Math.cos(a) * v * 1.1, vy: Math.sin(a) * v * 0.8 - 130, r: 0.4 + Math.round(rnd() ** 3 * 5) * 0.3, life: 0.9 + rnd() * 1.7, o: 0.5 + rnd() * 0.5 };
  }).sort((a, b) => a.r - b.r); // by width, so the pen changes six times a frame and not 420
  return { puffs, specks };
}
// Home's own burst for a record: a little smaller than the one on "What's ahead".
function homeDust(cx, cy, hw) {
  const puffs = Array.from({ length: 44 }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    return { x: cx + (rnd() * 2 - 1) * hw, y: cy + rnd() * 20, vx: s * (40 + rnd() * 360), vy: -20 - rnd() * 80, r: 16 + rnd() * 26, gr: 50 + rnd() * 60, life: 0.9 + rnd() * 0.8, o: 0.03 + rnd() * 0.05 };
  });
  const specks = Array.from({ length: 300 }, () => {
    const a = rnd() * Math.PI * 2;
    const v = 110 + rnd() ** 2 * 680;
    return { x: cx + Math.cos(a) * hw * rnd(), y: cy + Math.sin(a) * 20, vx: Math.cos(a) * v * 1.1, vy: Math.sin(a) * v * 0.8 - 120, r: 0.4 + Math.round(rnd() ** 3 * 5) * 0.28, life: 0.7 + rnd() * 1.4, o: 0.5 + rnd() * 0.5 };
  }).sort((a, b) => a.r - b.r);
  return { puffs, specks };
}
export const DUST_MS = 2600;
export const Chalk = React.memo(function Chalk({ dust, t, w, h }) {
  const kit = useMemo(() => {
    const line = Skia.Paint();
    line.setAntiAlias(true);
    line.setStyle(1);
    line.setStrokeCap(1);
    line.setColor(Skia.Color('#f2f2ee'));
    const soft = Skia.Paint();
    soft.setAntiAlias(true);
    soft.setShader(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 1, [Skia.Color('rgba(242,242,238,1)'), Skia.Color('rgba(242,242,238,0)')], null, 0));
    return { line, soft };
  }, []);
  const picture = useDerivedValue(() => {
    const s = (t.get() * DUST_MS) / 1000;
    return createPicture((c) => {
      if (s <= 0 || t.get() >= 1) return;
      const f = Math.exp(-2.2 * s);
      for (const d of dust.puffs) {
        if (s >= d.life) continue;
        const z = 1 - s / d.life;
        const r = d.r + d.gr * (s - (s * s) / (2 * d.life));
        c.save();
        c.translate(d.x + (d.vx * (1 - f)) / 2.2, d.y + ((d.vy + 6 / 2.2) * (1 - f)) / 2.2 - (6 / 2.2) * s);
        c.scale(r, r);
        kit.soft.setAlphaf(d.o * z);
        c.drawCircle(0, 0, 1, kit.soft);
        c.restore();
      }
      const e = Math.exp(-3 * s);
      let pen = 0;
      for (const d of dust.specks) {
        if (s >= d.life) continue;
        const z = 1 - s / d.life;
        const vx = d.vx * e;
        const vy = (d.vy - 70) * e + 70;
        const x = d.x + (d.vx * (1 - e)) / 3;
        const y = d.y + ((d.vy - 70) * (1 - e)) / 3 + 70 * s;
        kit.line.setAlphaf(d.o * Math.min(1, z * 2));
        if (d.r !== pen) {
          pen = d.r;
          kit.line.setStrokeWidth(pen * 2);
        }
        c.drawLine(x, y, x - vx * 0.022 - 0.01, y - vy * 0.022, kit.line);
      }
    }, { width: w, height: h });
  }, [dust, w, h]);
  return <Canvas style={StyleSheet.absoluteFill} pointerEvents="none"><Picture picture={picture} /></Canvas>;
});
