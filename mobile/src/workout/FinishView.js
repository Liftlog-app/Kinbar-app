import React from 'react';
import { Modal, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { GoButton, Text } from '../components';

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso) => {
  const d = new Date(iso + 'T00:00');
  return `${DAY[d.getDay()]}, ${MONTH[d.getMonth()]} ${d.getDate()}`;
};

// Workout done (launch look, Nheil 2026-12-09): the end of the core loop. Time, sets and
// total lifted, each lift's best set last time → today (green up, red down, a lime BEST
// tag for a new best), and what the coach set up next. The workout is already saved when
// this shows; Done just closes it.
export function FinishView({ model, week, dayName, next, onDone }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  if (!model) return null;
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={onDone} statusBarTranslucent supportedOrientations={['portrait']}>
      <View testID="finish-view" style={{ flex: 1, backgroundColor: c.bg }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 28, paddingBottom: insets.bottom + 120 }}>
          <Text variant="eyebrow" tone="muted">{`Workout done · ${longDate(model.date)}`}</Text>
          <Text variant="hero" style={{ fontSize: 52, lineHeight: 58, marginTop: 8 }} accessibilityRole="header">{dayName}</Text>
          <View style={{ flexDirection: 'row', marginTop: 20 }}>
            {[['Time', model.time, 'finish-time'], ['Sets', model.sets, 'finish-sets'], ['Lifted', model.lifted, 'finish-lifted']].map(([k, v, id], i) => (
              <View key={k} style={{ flex: 1, paddingLeft: i ? 16 : 0, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.lineSoft }}>
                <Text tone="muted" style={{ fontSize: 13 }}>{k}</Text>
                <Text variant="big" style={{ fontSize: 30, lineHeight: 34, marginTop: 4 }} numberOfLines={1} adjustsFontSizeToFit testID={id}>{v}</Text>
              </View>
            ))}
          </View>

          {week ? (
            <View testID="finish-week-done" accessible accessibilityLabel={`${week.label}. ${week.line}. ${week.next}.`} style={{ marginTop: 28, borderRadius: 24, borderWidth: 1, borderColor: c.accentLine, backgroundColor: c.accentSoft, padding: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="checkmark" size={18} color={c.onAccent} />
                </View>
                <Text variant="eyebrow" style={{ color: c.accentText }}>{week.label}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 4, marginTop: 16 }}>
                {week.days.map((n, i) => (
                  <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                    <View style={{ alignSelf: 'stretch', height: 5, borderRadius: 3, backgroundColor: c.accent }} />
                    <Text tone="muted" style={{ fontSize: 11, marginTop: 6, textAlign: 'center' }} numberOfLines={2}>{n}</Text>
                  </View>
                ))}
              </View>
              <Text style={{ fontSize: 17, marginTop: 12 }}>{week.line}</Text>
              <Text tone="muted" style={{ fontSize: 13, marginTop: 3 }}>{week.next}</Text>
            </View>
          ) : null}

          {model.lifts.length ? (
            <View style={{ marginTop: 32 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                <Text variant="eyebrow" tone="muted">Best set</Text>
                <Text variant="eyebrow" tone="muted">Last → today</Text>
              </View>
              {model.lifts.map((l, i) => (
                <View key={l.n} testID={`finish-lift-${i}`} accessible accessibilityLabel={`${l.n}${l.isBest ? ', new best' : ''}. ${l.last ? `Last ${l.last.w} by ${l.last.r}, ` : ''}today ${l.best.w} by ${l.best.r}. ${l.delta.text}`} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text numberOfLines={1} style={{ fontSize: 16, flexShrink: 1 }}>{l.n}</Text>
                      {l.isBest ? (
                        <View testID={`finish-best-${i}`} style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: c.accent }}>
                          <Text style={{ fontSize: 11, lineHeight: 15, letterSpacing: 1, color: c.onAccent }}>BEST</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ fontSize: 13, marginTop: 2, color: l.delta.tone === 'gain' ? c.gain : l.delta.tone === 'drop' ? c.drop : c.hint }}>{l.delta.text}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    {l.last ? <Text style={{ fontSize: 13, color: c.hint }}>{`${l.last.w} × ${l.last.r}`}</Text> : null}
                    {l.last ? <Text style={{ fontSize: 12, color: c.hint }}>→</Text> : null}
                    <Text variant="figure" style={{ fontSize: 22, lineHeight: 26 }}>{`${l.best.w} × ${l.best.r}`}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {next && !week ? (
            <View testID="finish-next" style={{ marginTop: 28, borderRadius: 24, borderWidth: 1, borderColor: c.line, paddingVertical: 16, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text variant="eyebrow" tone="muted">Coach set up next</Text>
                <Text style={{ fontSize: 17, marginTop: 6 }}>{next.title}</Text>
                {next.sub ? <Text tone="muted" style={{ fontSize: 13, marginTop: 3 }}>{next.sub}</Text> : null}
              </View>
              <Ionicons name="checkmark-circle-outline" size={22} color={c.textMuted} />
            </View>
          ) : null}
        </ScrollView>
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>
          <GoButton label="Done" icon="checkmark" size="lg" onPress={onDone} testID="finish-done" />
        </View>
      </View>
    </Modal>
  );
}
