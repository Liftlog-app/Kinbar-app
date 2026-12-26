import { usePanGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

// One finger on a ruler or a wheel. The gesture runs natively and on the UI thread, so it follows
// the finger while the app is busy, and it takes the touch with the first move: the page around it
// can't start to scroll. All three callbacks are worklets.
//   grab()                      the finger is down
//   move(by, v)                 px since the finger went down, and its speed in px a ms
//   let_({ tap, by, v, at })    lifted; v is 0 when it rested first, `at` is where on the view
export function useDrag({ axis = 'x', grab, move, let_ }) {
  const g = useSharedValue(null);
  const x = axis === 'x';
  return usePanGesture({
    minDistance: 0,
    maxPointers: 1,
    onBegin: (e) => {
      'worklet';
      const p = x ? e.absoluteX : e.absoluteY;
      g.set({ from: p, last: p, t: Date.now(), v: 0, at: x ? e.x : e.y, moved: false });
      grab();
    },
    onUpdate: (e) => {
      'worklet';
      const q = g.get();
      if (!q) return;
      const p = x ? e.absoluteX : e.absoluteY;
      const now = Date.now();
      const v = q.v + ((p - q.last) / Math.max(1, now - q.t) - q.v) * 0.5;
      const moved = q.moved || Math.abs(p - q.from) >= 3;
      g.set({ from: q.from, last: p, t: now, v, at: q.at, moved });
      if (moved) move(p - q.from, v);
    },
    onFinalize: () => {
      'worklet';
      const q = g.get();
      if (!q) return;
      g.set(null);
      const by = q.last - q.from;
      let_({ tap: !q.moved || Math.abs(by) < 4, by, v: Date.now() - q.t < 80 ? q.v : 0, at: q.at });
    },
  });
}
