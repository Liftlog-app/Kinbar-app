// The small TEST tag on every page and pop-up in test mode: the pretend date, and a tap opens
// the menu. Drag it away when it covers something.
import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { Text } from '../components/Text';
import { useTheme } from '../theme';
import { appNow, clockRate } from '../device/clock';
import { when } from './acts';
import { fpsOn, frame, onFps, slowSpeed } from './motion';
import { ui, useUi } from './ui';

const TOP = ((initialWindowMetrics && initialWindowMetrics.insets && initialWindowMetrics.insets.top) || 24) - 4;

// Its own component: once a second, only this text is drawn again.
function Now() {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, []);
  const extra = `${clockRate() !== 1 ? ` · ${clockRate()}x` : ''}${slowSpeed() !== 1 ? ` · slow ${slowSpeed()}x` : ''}`;
  return <Text variant="unit" style={{ color: '#000' }} testID="debug-date" maxFontSizeMultiplier={1.2}>{`TEST · ${when(appNow()).replace(/ \d{4},/, ',')}${extra}`}</Text>;
}

// Frames drawn in the last second on both threads, and how many were missed since you turned it on.
function Fps() {
  const c = useTheme().colors;
  const count = useSharedValue(0);
  useFrameCallback(() => {
    'worklet';
    count.value += 1;
  });
  const [v, setV] = useState({ js: 0, ui: 0, lost: 0 });
  useEffect(() => {
    let on = true;
    let js = 0;
    let uiWas = count.value;
    let max = 60;
    let lost = 0;
    let first = true;
    const loop = () => { js++; if (on) frame(loop); };
    frame(loop);
    let t = global.performance.now();
    const h = setInterval(() => {
      const now = global.performance.now();
      const sec = (now - t) / 1000;
      const uiN = (count.value - uiWas) / sec;
      const jsN = js / sec;
      // The phone's own rate: 60, 90 or 120, the highest seen so far.
      for (const r of [90, 120]) if (Math.max(uiN, jsN) > r - 8) max = Math.max(max, r);
      if (!first) lost += Math.max(0, Math.round((max - Math.min(uiN, max)) * sec));
      first = false;
      t = now;
      uiWas = count.value;
      js = 0;
      setV({ js: Math.round(jsN), ui: Math.round(uiN), lost });
    }, 1000);
    return () => { on = false; clearInterval(h); };
  }, [count]);
  return <Text variant="unit" style={{ color: c.text }} testID="debug-fps">{`${v.ui} fps · app ${v.js} fps · ${v.lost} missed`}</Text>;
}

export function Tag() {
  const c = useTheme().colors;
  const u = useUi();
  const [fps, setF] = useState(fpsOn());
  useEffect(() => onFps(() => setF(fpsOn())), []);
  const from = useRef({ x: 0, y: 0 });
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { from.current = { x: ui.get().x, y: ui.get().y }; },
    onPanResponderMove: (_, g) => { if (Math.abs(g.dx) + Math.abs(g.dy) > 6) ui.set({ x: from.current.x + g.dx, y: Math.max(-TOP, from.current.y + g.dy) }); },
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) + Math.abs(g.dy) <= 6) ui.set({ open: true }); },
  })).current;
  const box = { backgroundColor: c.surfaceAlt, borderRadius: 8, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, paddingVertical: 4, marginTop: 4, maxWidth: 320 };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: TOP, left: 0, right: 0, alignItems: 'center', zIndex: 9999, elevation: 9999, transform: [{ translateX: u.x }, { translateY: u.y }] }}>
      <View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel="Test mode. Open the debug menu" onAccessibilityTap={() => ui.set({ open: true })} testID="debug-tag" hitSlop={{ top: 10, bottom: 12, left: 8, right: 8 }} style={{ height: 24, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: '#F2B33D' }}>
        <Now />
      </View>
      {fps ? <View pointerEvents="none" style={box}><Fps /></View> : null}
      {u.busy ? <View pointerEvents="none" style={box}><Text variant="caption" testID="debug-busy">{u.busy}</Text></View> : null}
      {!u.busy && u.say ? <View pointerEvents="none" style={box}><Text variant="caption" style={{ color: u.bad ? c.drop : c.text }} accessibilityLiveRegion="polite" testID="debug-say">{u.say}</Text></View> : null}
    </View>
  );
}
