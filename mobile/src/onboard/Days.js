import React, { useRef } from 'react';
import { ScrollView, View } from 'react-native';
import { accCount } from '../plan/meet';
import { LB, dots, ipfGL } from '../plan/scores';
import { weightClass } from '../setup/model';
import { DAYN, LIFTS, heavyLine, num, plural, weekShape } from './model';
import { Dock, DockGraph, DockNext } from './Goal';
import { mix } from './geo';
import { C, Card, H, NumField, Seg, Steps, T, useRoom } from './parts';

const Cap = ({ l, r, first, testID }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 12, ...(first ? null : { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: C.rule }) }}>
    <T c={C.soft}>{l}</T>
    {r ? <T c={C.mute} testID={testID}>{r}</T> : null}
  </View>
);

// Screen 4. own: you're bringing your own program, so only your bodyweight is asked.
export function Days({ a, set, own, slotRef, onBack, onNext, tween }) {
  const { small, typing } = useRoom();
  const scroll = useRef(null);
  const at = useRef({ y: 0, h: 0, full: 0 });
  const kg = a.unit === 'lb' ? LB : 1;
  const bw = num(a.bw) * kg;
  const total = LIFTS.reduce((s, k) => s + num(a.maxes[k]), 0) * kg;
  const gl = ipfGL({ sex: a.sex, bw, total });
  const extra = accCount(a.len);
  const on = weekShape(a.days, a.len);
  const toEnd = () => {
    const from = at.current.y;
    tween('scroll', 320, (t) => scroll.current && scroll.current.scrollTo({ y: mix(from, Math.max(0, at.current.full - at.current.h), t), animated: false }));
  };
  return (
    <View style={{ flex: 1 }}>
      <Steps at={3} onBack={onBack} />
      <ScrollView
        ref={scroll}
        style={{ marginHorizontal: -24, marginTop: 6 }}
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => { at.current.y = e.nativeEvent.contentOffset.y; }}
        onLayout={(e) => { at.current.h = e.nativeEvent.layout.height; if (typing) toEnd(); }}
        onContentSizeChange={(_, h) => { at.current.full = h; }}
      >
        <H style={{ marginVertical: 6 }} testID="setup-question">{own ? 'Your bodyweight' : 'Days and bodyweight'}</H>
        {own ? null : (
          <Card style={{ marginTop: 16 }}>
            <Cap first l="Training days a week" />
            <Seg items={[3, 4, 5, 6].map((d) => [d, String(d)])} value={a.days} onPick={(d) => set((s) => ({ ...s, days: d }))} label="Training days a week" prefix="setup-days-" h={56} size={20} weight={800} />
            <Cap l="Session length" r={`${plural(extra, 'extra lift')} a day`} testID="setup-extra" />
            <Seg items={[[60, '60 min'], [75, '75 min'], [90, '90+ min']]} value={a.len} onPick={(x) => set((s) => ({ ...s, len: x }))} label="Session length" prefix="setup-len-" />
          </Card>
        )}
        <Card style={{ marginTop: own ? 16 : 12 }}>
          <Cap first l="Bodyweight" r={weightClass(a.bw, a.unit, a.sex) || 'Optional'} testID="setup-class" />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <NumField value={a.bw} onChange={(x) => set((s) => ({ ...s, bw: x }))} unit={a.unit} label={`Bodyweight in ${a.unit}`} testID="setup-bw" onFocus={toEnd} style={{ flex: 1, width: undefined, minWidth: 116 }} />
            <Seg items={[['M', 'Male'], ['F', 'Female']]} value={a.sex} onPick={(x) => set((s) => ({ ...s, sex: x }))} label="Sex" prefix="setup-sex-" h={52} r={16} inner={12} style={{ flexShrink: 1, width: 168 }} />
          </View>
          {bw && total && gl ? (
            <T c={C.soft} style={{ marginTop: 12 }} testID="setup-score">DOTS <T w={700}>{dots(a.sex, bw, total).toFixed(1)}</T> · IPF GL <T w={700}>{gl.toFixed(1)}</T></T>
          ) : (
            <T c={C.soft} style={{ marginTop: 12 }} testID="setup-score">For DOTS and IPF GL</T>
          )}
        </Card>
      </ScrollView>
      <Dock>
        {own ? null : (
          <DockGraph>
            <View accessibilityLiveRegion="polite">
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <T s={20} w={800} lh={24} ls={-0.03}>{`${a.days} days a week`}</T>
                <T c={C.soft}>{a.len >= 90 ? '90+ min each' : `About ${a.len} min each`}</T>
              </View>
              <T c={C.soft} style={{ marginTop: 4 }}>{heavyLine(a.days)}</T>
            </View>
            <View ref={slotRef} collapsable={false} style={{ height: small ? 32 : 48, marginTop: 12 }} />
            <View style={{ flexDirection: 'row', marginTop: 4, marginBottom: small ? 8 : 16 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {DAYN.map((d, i) => <T key={d} s={12} w={on[i] ? 700 : 500} lh={20} c={on[i] ? C.ink : C.mute} center style={{ flex: 1 }}>{d}</T>)}
            </View>
          </DockGraph>
        )}
        <DockNext title={own ? '' : `${a.days} days a week`} note={own ? '' : a.len >= 90 ? '90+ min each' : `About ${a.len} min each`} onPress={onNext} />
      </Dock>
    </View>
  );
}
