import React from 'react';
import { ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, Feather, GoButton, Text } from '../components';
import { Modal } from '../components/Modal';

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso) => {
  const d = new Date(iso + 'T00:00');
  return `${DAY[d.getDay()]}, ${MONTH[d.getMonth()]} ${d.getDate()}`;
};

// Workout done (bento, Nheil 2026-12-19): the end of the core loop. The feather mark, the
// day, then cards: time / sets / lifted, the week-done card, each lift's best set last
// time → today (green up, red down, a white BEST tag for a new best) and what the coach
// set up next. The workout is already saved when this shows; the lime Done just closes it.
export function FinishView({ model, week, dayName, next, onDone }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  if (!model) return null;
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={onDone} statusBarTranslucent supportedOrientations={['portrait']}>
      <View testID="finish-view" style={{ flex: 1, backgroundColor: c.bg }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 104, gap: 12 }}>
          <View style={{ marginBottom: 12 }}>
            <Feather size={28} />
            <Text variant="caption" tone="muted" style={{ marginTop: 8 }}>{`Workout done · ${longDate(model.date)}`}</Text>
            <Text variant="title" style={{ marginTop: 4 }} accessibilityRole="header">{dayName}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[['Time', model.time, 'finish-time'], ['Sets', model.sets, 'finish-sets'], ['Lifted', model.lifted, 'finish-lifted']].map(([k, v, id]) => (
              <Card key={k} style={{ flex: 1 }}>
                <Cap>{k}</Cap>
                <Text variant="stat" style={{ marginTop: 8 }} numberOfLines={1} adjustsFontSizeToFit testID={id}>{v}</Text>
              </Card>
            ))}
          </View>

          {week ? (
            <Card testID="finish-week-done" accessible accessibilityLabel={`${week.label}. ${week.line}. ${week.next}.`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="checkmark-circle" size={20} color={c.gain} />
                <Cap tone={c.text}>{week.label}</Cap>
              </View>
              <View style={{ flexDirection: 'row', gap: 4, marginTop: 16 }}>
                {week.days.map((n, i) => (
                  <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                    <View style={{ alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: c.text }} />
                    <Text variant="label" tone="muted" style={{ marginTop: 8, textAlign: 'center', textTransform: 'none', letterSpacing: 0 }} numberOfLines={2}>{n}</Text>
                  </View>
                ))}
              </View>
              <Text variant="body" style={{ marginTop: 12 }}>{week.line}</Text>
              <Text variant="label" tone="muted" style={{ marginTop: 4, textTransform: 'none', letterSpacing: 0 }}>{week.next}</Text>
            </Card>
          ) : null}

          {model.lifts.length ? (
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                <Cap>Best set</Cap>
                <Cap>Last → today</Cap>
              </View>
              {model.lifts.map((l, i) => (
                <View key={l.n} testID={`finish-lift-${i}`} accessible accessibilityLabel={`${l.n}${l.isBest ? ', new best' : ''}. ${l.last ? `Last ${l.last.w} by ${l.last.r}, ` : ''}today ${l.best.w} by ${l.best.r}. ${l.delta.text}`} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderColor: c.border }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text variant="caption" numberOfLines={1} style={{ flexShrink: 1, color: c.text }}>{l.n}</Text>
                      {l.isBest ? (
                        <View testID={`finish-best-${i}`} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: c.text }}>
                          <Text variant="label" style={{ color: c.bg }}>BEST</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text variant="label" style={{ marginTop: 2, textTransform: 'none', letterSpacing: 0, color: l.delta.tone === 'gain' ? c.gain : l.delta.tone === 'drop' ? c.drop : c.textMuted }}>{l.delta.text}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    {l.last ? <Text variant="label" tone="muted" style={{ letterSpacing: 0 }}>{`${l.last.w} × ${l.last.r}`}</Text> : null}
                    {l.last ? <Text variant="label" tone="muted">→</Text> : null}
                    <Text variant="figure">{`${l.best.w} × ${l.best.r}`}</Text>
                  </View>
                </View>
              ))}
            </Card>
          ) : null}

          {model.why && model.why.length ? (
            <Card testID="finish-why">
              <Cap>Why it changed</Cap>
              {model.why.map((x) => (
                <View key={x.label} style={{ flexDirection: 'row', gap: 12, marginTop: 12 }} accessible accessibilityLabel={`${x.text} ${x.why}`}>
                  <Text variant="caption" style={{ width: 16, color: x.tone === 'gain' ? c.gain : x.tone === 'drop' ? c.drop : c.textMuted }}>{x.tone === 'gain' ? '▲' : x.tone === 'drop' ? '▼' : '='}</Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" style={{ color: c.text }} testID={`why-${x.label}`}>{x.text}</Text>
                    <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{x.why}</Text>
                  </View>
                </View>
              ))}
            </Card>
          ) : null}

          {next && !week ? (
            <Card testID="finish-next">
              <Cap>Coach set up next</Cap>
              <Text variant="heading" style={{ marginTop: 8 }}>{next.title}</Text>
              {next.sub ? <Text variant="caption" style={{ marginTop: 4, color: c.textSoft }}>{next.sub}</Text> : null}
            </Card>
          ) : null}
        </ScrollView>
        <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 24 }}>
          <GoButton label="Done" icon={null} size="lg" onPress={onDone} testID="finish-done" />
        </View>
      </View>
    </Modal>
  );
}
