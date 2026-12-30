import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { buzz } from '../device/haptics';
import { Label, Line } from '../home/parts';
import { C, Chevron, T } from '../onboard/parts';
import { EDGE, FIELD, Page } from '../plan/parts';
import { fonts } from '../theme';
import { Glass, Item, Nothing, Rows, SetWords } from './parts';

// Find a lift, then every workout with it (#history-search).
// q: { text, pick, max }. opened: the page has opened, so the keyboard may come up.
export function Search({ sm, q, setQ, onBack, onOpen, opened }) {
  const field = useRef(null);
  const scroll = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => { if (opened && !q.text && field.current) field.current.focus(); }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps
  const bar = (
    <View style={{ height: 68, paddingLeft: 24, paddingRight: 20, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ flex: 1, height: 52, justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 16, backgroundColor: FIELD, borderWidth: on ? 2 : 1, borderColor: on ? C.ink : EDGE }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 16 }}><Glass color={C.mute} /></View>
        <TextInput
          ref={field}
          value={q.text}
          onChangeText={(v) => setQ({ text: v.slice(0, 60), pick: '', max: 30 })}
          onFocus={() => setOn(true)}
          onBlur={() => setOn(false)}
          onSubmitEditing={() => Keyboard.dismiss()}
          placeholder="Search a lift"
          placeholderTextColor={C.mute}
          selectionColor={C.ink}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Search a lift"
          testID="hist-q"
          style={[{ position: 'relative', height: 52, paddingLeft: 46, paddingRight: 48, color: C.ink, fontFamily: fonts.body, fontSize: 16 }, Platform.OS === 'web' ? { outlineStyle: 'none' } : null]}
        />
        {q.text ? (
          <Pressable onPress={() => { setQ({ text: '', pick: '', max: 30 }); if (field.current) field.current.focus(); }} accessibilityRole="button" accessibilityLabel="Clear" testID="hist-clear" style={{ position: 'absolute', right: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M1 1l10 10M11 1L1 11" stroke={C.soft} strokeWidth={2} strokeLinecap="round" /></Svg>
          </Pressable>
        ) : null}
      </View>
      <Pressable onPress={() => { Keyboard.dismiss(); onBack(); }} accessibilityRole="button" accessibilityLabel="Cancel search" testID="hist-cancel" style={{ height: 52, justifyContent: 'center', paddingLeft: 12, paddingRight: 4 }}><T w={600} c={C.soft}>Cancel</T></Pressable>
    </View>
  );
  const pick = (l) => {
    setQ({ text: l.name, pick: l.k, max: 30 });
    Keyboard.dismiss();
    if (scroll.current && scroll.current.scrollTo) scroll.current.scrollTo({ y: 0, animated: false });
  };
  return (
    <Page bar={bar} barH={64} top={0} head={<View />} scroll={scroll} testID="hist-search-page">
      {sm.one ? (
        <>
          {q.pick ? null : <Label style={{ marginTop: 16 }}>{sm.name}</Label>}
          <Rows testID="hist-hits">
            {sm.hits.map((h, i) => (
              <Item key={h.id} h={52} first={!i} onPress={(box) => { Keyboard.dismiss(); onOpen(h.id, box, sm.one); }} say={`${h.day}: ${h.sets.map((s) => s.say || s.text).join(', ')}`} testID={`hq-hit-${h.id}`}>
                <View style={{ flex: 1 }}>
                  <T w={600} num="proportional">{h.day}</T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>{h.sets.map((s, k) => <SetWords key={k} s={s} size={14} />)}</View>
                </View>
                <Chevron />
              </Item>
            ))}
            {sm.more ? (
              <Pressable onPress={() => { buzz(10); setQ({ ...q, max: q.max + 30 }); }} accessibilityRole="button" testID="hist-more" style={({ pressed }) => ({ height: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#1e1e1e' : 'transparent' })}><Line /><T w={600}>Show older</T></Pressable>
            ) : null}
          </Rows>
        </>
      ) : sm.none ? <Nothing testID="hist-noresults">{`No “${sm.none}” in your workouts`}</Nothing> : (
        <Rows testID="hist-lifts">
          {sm.lifts.map((l, i) => <Item key={l.k} h={52} first={!i} onPress={() => pick(l)} say={l.name} testID={`hq-lift-${l.k}`}><T s={16} w={600} num="proportional" style={{ flexShrink: 1 }}>{l.name}</T><Chevron /></Item>)}
        </Rows>
      )}
    </Page>
  );
}
