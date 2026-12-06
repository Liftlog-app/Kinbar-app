import React, { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { tap } from '../device/haptics';

// Hold-and-drag list (build 2, Nheil 2026-12-05). Hold a row for a moment: it lifts with a
// buzz, a dashed slot shows where it will land, the other rows slide out of the way, and
// letting go calls onMove(from, to). Rows have a fixed height, so the drop spot is just the
// distance dragged. Screen readers (and tests) move a row with the "Move up" / "Move down"
// actions. Plain PanResponder + Animated: no gesture library needed.
//
//   <ReorderList items={[{ key, ... }]} rowHeight={58} renderRow={(item, i) => ...}
//                onMove={(from, to) => ...} onPress={(i) => ...} onDragging={(on) => ...} />
export function ReorderList({ items, rowHeight = 58, renderRow, onMove, onPress, onDragging, label = (it) => it.label || it.key, testID = 'reorder', rowTestID, gap = 0, rowStyle, liftStyle, disabled = false }) {
  const t = useTheme();
  const step = rowHeight + gap;
  const [drag, setDrag] = useState(null); // { from, to }
  const dy = useRef(new Animated.Value(0)).current;
  const live = useRef(null);
  const panOn = useRef(false); // the pan took over the touch (the finger is dragging)
  live.current = { drag, items, onMove, onDragging, step };

  const finish = (g) => {
    const { drag: d, items: its, onMove: mv, onDragging: od, step: s } = live.current;
    panOn.current = false;
    if (!d) return;
    const to = Math.max(0, Math.min(its.length - 1, d.from + Math.round((g ? g.dy : 0) / s)));
    setDrag(null);
    dy.setValue(0);
    od && od(false);
    if (to !== d.from) {
      tap();
      mv && mv(d.from, to);
    }
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: () => !!live.current.drag,
        onMoveShouldSetPanResponderCapture: () => !!live.current.drag,
        onMoveShouldSetPanResponder: () => !!live.current.drag,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => {
          panOn.current = true;
        },
        onPanResponderMove: (_, g) => {
          const { drag: d, items: its, step: s } = live.current;
          if (!d) return;
          const lo = -d.from * s;
          const hi = (its.length - 1 - d.from) * s;
          const y = Math.max(lo - s / 2, Math.min(hi + s / 2, g.dy));
          dy.setValue(y);
          const to = Math.max(0, Math.min(its.length - 1, d.from + Math.round(y / s)));
          if (to !== d.to) setDrag({ ...d, to });
        },
        onPanResponderRelease: (_, g) => finish(g),
        onPanResponderTerminate: (_, g) => finish(g),
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  function lift(i) {
    if (disabled || items.length < 2) return;
    tap();
    dy.setValue(0);
    setDrag({ from: i, to: i });
    onDragging && onDragging(true);
  }

  // A long press with no movement still needs a drop (the finger lifts without a pan).
  function pressOut() {
    if (live.current.drag) setTimeout(() => live.current.drag && !panOn.current && finish({ dy: 0 }), 0);
  }

  return (
    <View testID={testID} {...pan.panHandlers} style={{ position: 'relative' }}>
      {drag ? (
        <View
          pointerEvents="none"
          testID={`${testID}-slot`}
          style={{ position: 'absolute', left: -6, right: -6, top: drag.to * step, height: rowHeight, borderWidth: 1, borderStyle: 'dashed', borderColor: t.mode === 'dark' ? 'rgba(255,255,255,0.28)' : 'rgba(11,12,14,0.25)', borderRadius: 14 }}
        />
      ) : null}
      {items.map((it, i) => {
        const me = drag && drag.from === i;
        let shift = 0;
        if (drag && !me) {
          if (drag.from < i && i <= drag.to) shift = -step;
          else if (drag.to <= i && i < drag.from) shift = step;
        }
        return (
          <Animated.View
            key={it.key}
            style={[
              { height: rowHeight, marginBottom: i === items.length - 1 ? 0 : gap },
              me
                ? [
                    {
                      zIndex: 5,
                      elevation: 8,
                      transform: [{ translateY: dy }, { scale: 1.03 }, { rotate: '-1deg' }],
                    },
                  ]
                : shift
                  ? { transform: [{ translateY: shift }] }
                  : null,
            ]}
          >
            <Pressable
              onPress={() => !drag && onPress && onPress(i)}
              onLongPress={() => lift(i)}
              delayLongPress={350}
              onPressOut={pressOut}
              accessibilityRole={onPress ? 'button' : undefined}
              accessibilityLabel={label(it, i)}
              accessibilityHint="Hold to move it"
              accessibilityActions={[
                ...(i > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
                ...(i < items.length - 1 ? [{ name: 'moveDown', label: 'Move down' }] : []),
              ]}
              onAccessibilityAction={(e) => {
                const a = e.nativeEvent.actionName;
                if (a === 'moveUp' && i > 0) onMove && onMove(i, i - 1);
                if (a === 'moveDown' && i < items.length - 1) onMove && onMove(i, i + 1);
              }}
              testID={rowTestID ? rowTestID(i) : `${testID}-row-${i}`}
              style={({ pressed }) => [
                { flex: 1, flexDirection: 'row', alignItems: 'center' },
                rowStyle,
                me
                  ? [
                      {
                        backgroundColor: t.mode === 'dark' ? '#141518' : '#FFFFFF',
                        borderWidth: 1,
                        borderColor: t.mode === 'dark' ? 'rgba(255,255,255,0.28)' : 'rgba(11,12,14,0.2)',
                        borderRadius: 16,
                        marginHorizontal: -10,
                        paddingHorizontal: 10,
                        boxShadow: t.mode === 'dark' ? '0 18px 44px rgba(0,0,0,0.9)' : '0 14px 34px rgba(11,12,14,0.22)',
                      },
                      liftStyle,
                    ]
                  : null,
                { opacity: pressed && !drag ? 0.7 : 1 },
              ]}
            >
              {renderRow(it, i, { lifted: !!me })}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

// The ☰ grip at the end of a row.
export function Grip({ color, lifted }) {
  const t = useTheme();
  return (
    <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Ionicons name="reorder-three-outline" size={22} color={lifted ? t.colors.text : color || t.colors.hint} />
    </View>
  );
}
