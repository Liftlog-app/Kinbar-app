import React, { useMemo, useRef, useState } from 'react';
import { Image, PanResponder, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { ANCHORS, SHEET, frameAt, project, spotAt } from './anchors';

const SRC = require('../../assets/body/turntable.webp');
const DEG_PER_PT = 0.9;

// The 3D body (wireframe 10e): drag sideways to turn it, tap to pick a spot. It is a real 3D
// model (MakeHuman, CC0) rendered ahead of time into 25 turned pictures, so turning it only
// moves one image and stays smooth on slow phones. marks: { key: 1-5 } glow red.
export function BodyModel({ height = 300, angle, onAngle, marks = {}, onPick }) {
  const k = height / SHEET.h;
  const w = SHEET.w * k;
  const live = useRef({});
  live.current = { angle, onAngle, onPick, height };
  const start = useRef(0);
  const [drag, setDrag] = useState(false);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        // Sideways drags turn the body; up and down still scrolls the page.
        onMoveShouldSetPanResponder: (e, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderTerminationRequest: (e, g) => Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderGrant: () => {
          start.current = live.current.angle;
        },
        onPanResponderMove: (e, g) => {
          if (Math.abs(g.dx) < 6) return;
          setDrag(true);
          live.current.onAngle(start.current + g.dx * DEG_PER_PT);
        },
        onPanResponderRelease: (e, g) => {
          setDrag(false);
          if (Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6) return;
          const { locationX, locationY } = e.nativeEvent;
          const key = spotAt(locationX, locationY, live.current.angle, live.current.height);
          if (key) live.current.onPick(key);
        },
        onPanResponderTerminate: () => setDrag(false),
      }),
    [],
  );
  const f = frameAt(angle);
  const dots = ANCHORS.filter((p) => marks[p.key] > 0);
  return (
    <View {...pan.panHandlers} testID="body-model" accessibilityLabel="3D body. Drag sideways to turn it, tap where it hurts." style={{ width: w, height, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ width: w, height, overflow: 'hidden', transform: [{ scaleX: f.flip ? -1 : 1 }] }}>
        <Image
          source={SRC}
          fadeDuration={0}
          resizeMode="stretch"
          style={{ position: 'absolute', width: w * SHEET.cols, height: height * SHEET.rows, left: -(f.i % SHEET.cols) * w, top: -Math.floor(f.i / SHEET.cols) * height }}
        />
      </View>
      {dots.length ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, opacity: drag ? 0.85 : 1 }}>
          <Svg width={w} height={height}>
            <Defs>
              <RadialGradient id="pain" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#FF4D4D" stopOpacity="1" />
                <Stop offset="0.45" stopColor="#FF4D4D" stopOpacity="0.7" />
                <Stop offset="1" stopColor="#FF4D4D" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            {dots.map((p) => {
              const q = project(p, angle, height);
              return q.show > 0 ? <Circle key={p.key} cx={q.x} cy={q.y} r={height * (0.032 + marks[p.key] * 0.005)} fill="url(#pain)" opacity={q.show * (0.55 + marks[p.key] * 0.09)} /> : null;
            })}
          </Svg>
        </View>
      ) : null}
    </View>
  );
}
