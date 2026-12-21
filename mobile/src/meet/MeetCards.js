import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Cap, Card, Num, Text } from '../components';
import { fmtDay } from '../setup/model';
import { LIFTS } from './model';

const fmtW = (v) => (Number.isInteger(v) ? String(v) : String(+(+v).toFixed(1)));

// A meet's result in one card (Home after a meet, More → Meets): total, meet PR, good
// attempts and date, the best lift of each, scores.
export function MeetCard({ m, testID = 'meet-card', home }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Card testID={testID}>
      <Cap>{home ? `Meet total · ${m.name}` : m.name}</Cap>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
        <Num value={m.bombed ? 'No total' : fmtW(m.total)} unit={m.bombed ? null : m.unit} testID={`${testID}-total`} />
        {m.pr ? <Text variant="bodyStrong" style={{ color: c.gain }} testID={`${testID}-pr`}>{`+${fmtW(m.pr)} ${m.unit} meet PR`}</Text> : null}
      </View>
      <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{`${m.good} of 9 good · ${fmtDay(m.date)}`}</Text>
      <View style={{ flexDirection: 'row', marginTop: 16, borderTopWidth: 1, borderColor: c.border, paddingTop: 12 }}>
        {LIFTS.map(([label]) => (
          <View key={label} style={{ flex: 1 }}>
            <Cap>{label}</Cap>
            <Text variant="heading" style={{ marginTop: 4, color: m.best[label] ? c.text : c.drop }}>{m.best[label] ? fmtW(m.best[label]) : '✕'}</Text>
          </View>
        ))}
      </View>
      {m.dots ? <Text variant="caption" tone="muted" style={{ marginTop: 12 }}>{`DOTS ${m.dots} · IPF GL ${m.gl}`}</Text> : null}
    </Card>
  );
}
