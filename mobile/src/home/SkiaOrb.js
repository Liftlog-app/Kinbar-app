import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { cancelAnimation, Easing, useDerivedValue, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useIsFocused } from '@react-navigation/native';
import { ORB_SKSL } from './orbShader';

// The GPU orb (Nheil, 2026-12-07). One SkSL shader (orbShader.js) draws the whole orb; time
// runs on the UI thread through a Reanimated shared value, so the JS thread does nothing per
// frame. It stops when Home is not the focused tab and stands still under reduced motion.

let effect;
export function orbEffect() {
  if (effect === undefined) {
    try {
      effect = Skia.RuntimeEffect.Make(ORB_SKSL) || null;
    } catch {
      effect = null;
    }
  }
  return effect;
}

export function hexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return [1, 1, 1];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const CHALK = [0.85, 0.92, 1.0];
const LOOP = 600; // seconds of shader time per animation loop

function useReduceMotion() {
  const [reduce, setReduce] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    let p = null;
    try {
      p = AccessibilityInfo.isReduceMotionEnabled && AccessibilityInfo.isReduceMotionEnabled();
    } catch {
      p = null;
    }
    if (p && typeof p.then === 'function') p.then((v) => live && setReduce(!!v), () => {});
    return () => {
      live = false;
    };
  }, []);
  return reduce;
}

// size: the orb's box (the sphere's radius is about a third of it). color: the day's plate
// colour when tinted, otherwise the orb is chalk white. light: a light background, so the
// particles are drawn dark (in `color`) instead of glowing.
export default function SkiaOrb({ size = 300, color = '#ffffff', tinted = false, light = false, animate = true, testID = 'orb-gl' }) {
  const fx = orbEffect();
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const t = useSharedValue(3);
  const run = animate && focused && !reduce;

  React.useEffect(() => {
    if (!run) {
      cancelAnimation(t);
      return undefined;
    }
    const from = t.value % LOOP;
    t.value = from;
    t.value = withRepeat(withTiming(from + LOOP, { duration: LOOP * 1000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [run, t]);

  const tint = light ? hexRgb(color) : tinted ? hexRgb(color) : CHALK;
  const amt = light ? 0.6 : tinted ? 0.9 : 0.15;
  const rad = size * 0.34;
  const uniforms = useDerivedValue(() => ({ box: [size, size], rad, t: t.value, tint, amt, ink: light ? 1 : 0 }), [size, rad, tint[0], tint[1], tint[2], amt, light]);

  if (!fx) return null;
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none" testID={testID}>
      <Fill>
        <Shader source={fx} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
