import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { SPOTS, active, changeLines, painPatch, spotName } from '../coach/pain';
import { norm } from './anchors';
import { BodyModel } from './BodyModel';
import { Modal } from '../components/Modal';

const back = (deg) => {
  const a = norm(deg);
  return a > 90 && a < 270;
};

// Pain check (wireframe 10e, render bento-pain.png), opened from Home's "Body · pain check".
// Tap where it hurts, rate it 1-5, see what changes in the plan, Save. It stays until marked
// better. The list under the body is for spots that are hard to tap, and for screen readers.
export function PainCheck({ coach, store, onClose }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const [angle, setAngle] = useState(0);
  const [picks, setPicks] = useState(() => Object.fromEntries(active(coach).map((p) => [p.key, p.n])));
  const [list, setList] = useState(false);
  const spots = Object.entries(picks).filter(([, n]) => n > 0).map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n);
  const planned = !!(coach.prog() || {}).kinbar;
  const own = !!(coach.prog() || {}).own;
  const lines = planned ? changeLines(spots, weekLifts(coach)) : [];
  const bad = spots.some((s) => s.n >= 4);
  const had = active(coach).length > 0;
  const set = (key, n) => {
    tap();
    setPicks((p) => ({ ...p, [key]: n }));
  };
  const save = async () => {
    tap();
    await store.putProfile(painPatch(coach, picks));
    onClose();
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg }} testID="pain-check">
        <ScrollView contentContainerStyle={{ paddingHorizontal: t.layout.edge, paddingTop: insets.top + 8, paddingBottom: 24, gap: t.layout.between }}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Back to Home" testID="pain-back" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text variant="body" tone="muted">‹ Home</Text>
          </Pressable>
          <Text variant="title" accessibilityRole="header">Pain or injury</Text>

          <Card>
            <Cap>Tap where it hurts</Cap>
            <View style={{ alignItems: 'center', marginTop: 8 }}>
              <BodyModel height={320} angle={angle} onAngle={setAngle} marks={picks} onPick={(key) => (picks[key] > 0 ? null : set(key, 2))} />
            </View>
            <Segmented items={[['front', 'Front'], ['back', 'Back']]} value={back(angle) ? 'back' : 'front'} onPick={(v) => setAngle(v === 'back' ? 180 : 0)} testIDPrefix="pain-side-" style={{ marginTop: 8 }} />
            <Pressable onPress={() => { tap(); setList(!list); }} accessibilityRole="button" accessibilityState={{ expanded: list }} testID="pain-list" style={{ minHeight: 44, justifyContent: 'center', marginTop: 4 }}>
              <Text variant="caption" tone="muted">{list ? 'Hide the list' : 'Drag to turn · or pick from a list'}</Text>
            </Pressable>
            {list ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {SPOTS.flatMap(([k, , pair]) => (pair ? [`${k}-L`, `${k}-R`] : [k])).map((key) => {
                  const on = picks[key] > 0;
                  return (
                    <Pressable key={key} onPress={() => set(key, on ? 0 : 2)} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`pain-add-${key}`} style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? c.text : c.surfaceAlt }}>
                      <Text variant="caption" style={{ color: on ? c.bg : c.text }}>{spotName(key)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </Card>

          {spots.length ? (
            <Card style={{ gap: 16 }}>
              {spots.map((s) => (
                <View key={s.key} testID={`pain-spot-${s.key}`}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 }}>
                    <Text variant="bodyStrong">{spotName(s.key)}</Text>
                    <Pressable onPress={() => set(s.key, 0)} accessibilityRole="button" accessibilityLabel={`${spotName(s.key)} is better`} testID={`pain-better-${s.key}`} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
                      <Text variant="caption" tone="muted">Better, remove</Text>
                    </Pressable>
                  </View>
                  <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>
                    {[1, 2, 3, 4, 5].map((n) => {
                      const on = s.n === n;
                      return (
                        <Pressable key={n} onPress={() => set(s.key, n)} accessibilityRole="radio" accessibilityLabel={`${n} of 5`} accessibilityState={{ checked: on }} testID={`pain-${s.key}-${n}`} style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : c.surfaceAlt }}>
                          <Text variant="bodyStrong" style={{ color: on ? c.bg : c.textSoft }}>{n}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
              <Text variant="caption" tone="muted">1 barely notice · 3 changes how I move · 5 sharp, can't load it</Text>
            </Card>
          ) : null}

          {lines.length ? (
            <Card testID="pain-changes">
              <Text variant="heading">What changes next</Text>
              {lines.map((l) => (
                <Text key={l.key} variant="caption" style={{ marginTop: 12, color: c.textSoft }} testID={`pain-line-${l.key}`}>
                  <Text variant="caption" style={{ color: c.text }}>{`${l.name} ${l.n}: `}</Text>
                  {l.text}
                </Text>
              ))}
              <Text variant="caption" tone="muted" style={{ marginTop: 12 }}>Stays on until you mark it better.</Text>
            </Card>
          ) : null}

          {own && spots.length ? (
            <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }} testID="pain-own">You're on your own program, so Kinbar leaves your lifts as you set them.</Text>
          ) : null}

          <Text variant="caption" style={{ paddingHorizontal: 8, color: bad ? c.drop : c.textMuted }} testID="pain-note">
            {bad ? 'Pain this bad is worth a doctor or physio before you train it again. ' : ''}
            Not medical advice. Kinbar only changes your training. Sharp or shooting pain, numbness, or pain that lasts more than a few days: stop and see a doctor or physio.
          </Text>
        </ScrollView>
        <View style={{ paddingHorizontal: t.layout.edge, paddingTop: 12, paddingBottom: insets.bottom + 16 }}>
          <GoButton label="Save" icon={null} size="lg" disabled={!spots.length && !had} onPress={save} testID="pain-save" />
        </View>
      </View>
    </Modal>
  );
}

// This week's planned lifts, each once, before pain changes them.
function weekLifts(coach) {
  const wk = coach.wkOf(coach.curW());
  return coach.prog().days.flatMap((d) => coach.planFor(d.k, wk) || []);
}
