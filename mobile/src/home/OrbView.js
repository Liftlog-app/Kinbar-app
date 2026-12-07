import React from 'react';
import { Platform } from 'react-native';
import { Orb as SvgOrb, useBob } from './OrbSvg';

// Which orb to draw. On phones: the Skia shader orb (SkiaOrb.js, Nheil 2026-12-07). On the web
// (screenshot previews) or if the shader can't be made: the older SVG orb (OrbSvg.js).
export { useBob };

let SkiaOrb = null;
let skiaReady = () => false;
if (Platform.OS !== 'web') {
  try {
    const m = require('./SkiaOrb');
    SkiaOrb = m.default;
    skiaReady = () => !!m.orbEffect();
  } catch {
    SkiaOrb = null;
  }
}

export const Orb = React.memo(function Orb(props) {
  if (SkiaOrb && skiaReady()) return <SkiaOrb {...props} />;
  return <SvgOrb {...props} />;
});
