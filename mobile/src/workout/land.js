import { useCallback, useMemo, useRef, useEffect } from 'react';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { buzz } from '../device/haptics';
import { mix, out3, part } from '../home/moment';

const DROP = 80;
const SETTLE = 350;
const REST = 1e9; // the clock's place when nothing moves

// Lifted for a beat, then set down hard; the card under it takes the hit (the design's `land`).
// Returns { land, thing, card }: styles for what lands and for the card it sits on.
// lift and drop of 0: it only takes the hit, at once.
export function useLand({ up = 1.08, lift = 120, drop = DROP, knock = 48 } = {}) {
  const t = useSharedValue(REST);
  const hit = lift + drop;
  const end = hit + SETTLE;
  const h = useRef(null);
  useEffect(() => () => clearTimeout(h.current), []);
  const land = useCallback((k = knock) => {
    t.set(0);
    t.set(withTiming(end, { duration: end, easing: Easing.linear }));
    clearTimeout(h.current);
    if (k) h.current = setTimeout(() => buzz(k), hit);
  }, [end, hit, knock, t]);
  const thing = useAnimatedStyle(() => {
    const ms = t.get();
    if (ms >= end) return { transform: [{ scale: 1 }] };
    const f = part(ms, lift, hit);
    const z = part(ms, hit, end);
    return { transform: [{ scale: ms < hit ? mix(mix(1, up, out3(part(ms, 0, lift))), 1, f * f) : 1 - 0.03 * Math.sin(z * Math.PI) * (1 - z) }] };
  });
  const card = useAnimatedStyle(() => {
    const z = part(t.get(), hit, end);
    return { transform: [{ translateY: z > 0 && z < 1 ? 3 * Math.sin(Math.PI * Math.min(1, z * 1.6)) * (1 - z) : 0 }] };
  });
  return useMemo(() => ({ land, thing, card }), [land, thing, card]);
}
