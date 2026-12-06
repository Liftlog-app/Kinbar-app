import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Grip, ReorderList, Text } from '../components';

// "Your order" (build 2, Nheil 2026-12-05): the lifts of a workout or routine as a list you
// can rearrange. Each row: its number on the left, the name with "4 × 8–10", and a ☰ grip on
// the right. Hold a row to move it. The same list on program days and routine pages.
//
// items: [{ key, n, sub, done? }]. canMove false shows the numbers without grips.
export function LiftOrder({ items, onMove, onPress, onDragging, canMove = true, header = true, hint = '', color, testID = 'order', rowTestID }) {
  const t = useTheme();
  return (
    <View testID={testID}>
      {header ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text variant="eyebrow" style={{ color: t.colors.text }}>Your order</Text>
          {canMove && items.length > 1 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`Hold a lift to move it${hint ? `. ${hint[0].toUpperCase()}${hint.slice(1)}` : ''}`}>
              <Text variant="eyebrow" tone="muted">Hold</Text>
              <Ionicons name="reorder-three-outline" size={16} color={t.colors.textMuted} />
              <Text variant="eyebrow" tone="muted">{hint ? `to move · ${hint}` : 'to move'}</Text>
            </View>
          ) : hint ? (
            <Text variant="eyebrow" tone="muted">{hint}</Text>
          ) : null}
        </View>
      ) : null}
      <ReorderList
        items={items}
        rowHeight={58}
        disabled={!canMove}
        onMove={onMove}
        onPress={onPress}
        onDragging={onDragging}
        testID={`${testID}-list`}
        rowTestID={rowTestID}
        label={(it, i) => `${i + 1}. ${it.n}${it.sub ? `, ${it.sub}` : ''}`}
        rowStyle={{ gap: 14, borderBottomWidth: 1, borderBottomColor: t.colors.border }}
        renderRow={(it, i, { lifted }) => (
          <>
            <Text variant="heading" accessibilityRole="text" style={{ width: 26, color: lifted ? t.colors.text : t.colors.hint, fontVariant: ['tabular-nums'] }}>
              {String(i + 1).padStart(2, '0')}
            </Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 18, lineHeight: 22, color: it.dim ? t.colors.hint : t.colors.text }}>{it.n}</Text>
              {it.sub ? (
                <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, color: t.colors.textMuted }}>{it.sub}</Text>
              ) : null}
            </View>
            {it.done ? <Ionicons name="checkmark" size={16} color={color || t.colors.text} /> : null}
            {canMove ? <Grip lifted={lifted} /> : null}
          </>
        )}
      />
    </View>
  );
}

// A short-lived island message with an optional action (Undo). Hides itself after ms.
export function useToast(ms = 4500) {
  const [toast, setToast] = useState(null); // { text, action, onAction }
  const h = useRef(null);
  const hide = useCallback(() => {
    clearTimeout(h.current);
    setToast(null);
  }, []);
  const show = useCallback(
    (text, action, onAction) => {
      clearTimeout(h.current);
      setToast({ text, action, onAction });
      h.current = setTimeout(() => setToast(null), ms);
    },
    [ms],
  );
  useEffect(() => () => clearTimeout(h.current), []);
  return { toast, show, hide };
}
