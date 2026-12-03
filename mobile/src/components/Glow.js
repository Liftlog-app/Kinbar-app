import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

let n = 0;

// Soft colour field (Open-style glow): a radial gradient from `color` at the centre,
// fading out by `fade`. Drawn with SVG so it shows on Android, iPhone and the web alike
// (CSS radial-gradient backgrounds don't render everywhere). Fills its parent.
// inner / mid: opacity at the centre and at `midAt`; cy: vertical centre (0..1).
export function Glow({ color, inner = 0.5, mid = 0.16, midAt = 0.45, fade = 0.72, cy = 0.5, testID }) {
  const id = React.useMemo(() => `glow${++n}`, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={testID || 'glow'} data-color={color}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy={`${cy * 100}%`} rx="50%" ry="50%" fx="50%" fy={`${cy * 100}%`}>
            <Stop offset="0" stopColor={color} stopOpacity={inner} />
            <Stop offset={String(midAt)} stopColor={color} stopOpacity={mid} />
            <Stop offset={String(fade)} stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
