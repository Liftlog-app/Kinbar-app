import React from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BuildLabel } from '../components/BuildLabel';
import { Feather } from '../components';
import { Go, Label } from '../home/parts';
import { num } from '../home/today';
import { useTabSpace } from '../navigation/GlassTabBar';
import { C, T } from '../onboard/parts';
import { Leaving, Page } from '../plan/parts';
import { Item, Nothing, Rows } from '../history/parts';
import { Lands, Tap, line } from './parts';

// The More tab itself, from the interactive design (#more): History and Meets with how many, and the
// way to Settings.
const Count = ({ title, n, unit, none, onPress, testID }) => {
  const words = n ? unit : none;
  return (
    <Tap onPress={onPress} say={`${title}, ${n ? `${n} ${words}` : none}`} testID={testID} style={{ flex: 1, minHeight: 128 }}>
      <View style={line}><Label>{title}</Label><Go /></View>
      <View style={{ flex: 1, minHeight: 8 }} />
      {n ? <T s={40} w={800} lh={44} ls={-0.04} maxFontSizeMultiplier={1.3} testID={`${testID}-count`}>{n.toLocaleString('en-US')}</T> : null}
      <T c={C.mute} num="proportional" testID={`${testID}-detail`}>{words}</T>
    </Tap>
  );
};
export function More({ m, scroll, onHistory, onMeets, onSettings }) {
  const insets = useSafeAreaInsets();
  const tabs = useTabSpace();
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }} testID="more-page">
      <ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8, paddingHorizontal: 24, paddingBottom: tabs }}>
        <T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header">More</T>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
          <Count title="History" n={m.history} unit={m.history === 1 ? 'workout' : 'workouts'} none="No workouts yet" onPress={onHistory} testID="more-History" />
          <Count title="Meets" n={m.meets} unit={m.meets === 1 ? 'result' : 'results'} none="No results yet" onPress={onMeets} testID="more-meets" />
        </View>
        <View style={{ marginTop: 12 }}>
          <Tap onPress={onSettings} say="Settings" testID="more-settings" style={{ ...line, minHeight: 64 }}><T s={16} w={600}>Settings</T><Go /></Tap>
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ alignItems: 'center', gap: 8, paddingTop: 32, paddingBottom: 8 }}>
          <Feather size={20} color="#85857f" />
          <BuildLabel plain />
        </View>
      </ScrollView>
    </View>
  );
}

// Meets (#meets): the one you train for, and every result under it.
// ghost: { row, at, go } one just deleted: its row closes where it was. landAt: { id, n } one that is back.
export function Meets({ next, rows, unit, onBack, onNext, onOpen, ghost, onGhost, landAt }) {
  const { width } = useWindowDimensions();
  const big = width < 350 ? 20 : 28;
  const list = ghost && !rows.some((r) => r.id === ghost.row.id) ? [...rows.slice(0, ghost.at), { ...ghost.row, gone: true }, ...rows.slice(ghost.at)] : rows;
  return (
    <Page back="More" onBack={onBack} title="Meets" testID="meets-page" backID="meets-back" top={8}>
      {next.date ? (
        <Tap onPress={onNext} say={`Next meet, ${next.when}, ${next.day}`} testID="meets-next">
          <View style={line}><Label>Next meet</Label><Go /></View>
          <T s={28} w={800} lh={31} ls={-0.04} testID="meets-when" style={{ marginTop: 8 }}>{next.when}</T>
          <T c={C.mute} num="proportional" testID="meets-day">{next.day}</T>
        </Tap>
      ) : <Tap onPress={onNext} say="Set a meet date" testID="meets-set" style={{ ...line, minHeight: 64 }}><T s={16} w={600}>Set a meet date</T><Go /></Tap>}
      {list.length ? (
        <Rows testID="meets-list">
          {list.map((r, i) => (
            <Leaving key={r.id} apart gone={!!(r.gone && ghost.go)} onGone={onGhost}>
              <Item h={80} first={!i} onPress={(from) => { if (!r.gone) onOpen(r.id, from); }} say={`${r.name}, ${r.day}, ${r.total ? `${num(r.total)} ${unit}` : 'No total'}`} testID={`meet-${i}`}>
                <View style={{ flex: 1 }}>
                  <T s={16} w={600} num="proportional">{r.name}</T>
                  <T s={12} lh={17} c={C.mute} num="proportional">{r.day}{r.up ? <T s={12} lh={17} c={C.mute}> · <T s={12} lh={17} w={600} c={C.gain} num="proportional" testID={`meet-${i}-up`}>{`+${num(r.up)} ${unit}`}</T></T> : null}</T>
                </View>
                <Lands at={landAt && landAt.id === r.id ? landAt.n : null} knock={16}>
                  {r.total ? <T s={big} w={800} lh={Math.round(big * 1.1)} ls={-0.04} maxFontSizeMultiplier={1.3} testID={`meet-${i}-total`}>{num(r.total)}<T w={600} c={C.mute} num="proportional">{` ${unit}`}</T></T> : <T w={600} c={C.mute} num="proportional">No total</T>}
                </Lands>
              </Item>
            </Leaving>
          ))}
        </Rows>
      ) : <Nothing testID="meets-empty">Your results land here</Nothing>}
    </Page>
  );
}
