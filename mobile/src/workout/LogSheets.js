import React, { useEffect, useRef, useState } from 'react';
import { Image, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Label, Line, Push } from '../home/parts';
import { Sheet } from '../onboard/frame';
import { C, T } from '../onboard/parts';
import { fonts } from '../theme';
import { cuesFor } from './cues';
import { PHOTO_FILES } from './photoFiles';

// The log's sheets: how to do a lift, and taking a set out.
const Shut = ({ onPress, testID }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Close" testID={testID} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? C.chip : '#1a1a1a', alignItems: 'center', justifyContent: 'center' })}>
    <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M1.5 1.5l11 11M12.5 1.5l-11 11" stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg>
  </Pressable>
);
const Top = ({ title, onClose }) => (
  <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
    <T s={20} w={700} lh={26} num="proportional" accessibilityRole="header" style={{ flex: 1 }}>{title}</T>
    <Shut onPress={onClose} testID="sheet-close" />
  </View>
);
const LOOK = { inMs: 280, outMs: 240, bg: C.card, padTop: 16, dim: 0.7, exit: 'heavy' };

export const RemoveSheet = React.forwardRef(function RemoveSheet({ title, label, onRemove, onClosed }, ref) {
  return (
    <Sheet ref={ref} {...LOOK} label={title} onClosed={onClosed} testID="remove-sheet">
      <Top title={title} onClose={() => ref.current.close()} />
      <Pressable onPress={() => ref.current.close(onRemove)} accessibilityRole="button" testID="remove-go" style={({ pressed }) => ({ height: 50, marginTop: 12, borderRadius: 25, backgroundColor: C.key, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: pressed ? 1 : 0 }, { scale: pressed ? 0.97 : 1 }] })}>
        <T s={16} w={600} lh={22} c={C.drop}>{label}</T>
      </Pressable>
    </Sheet>
  );
});

// Two photos, the cues, the common mistake, warm-ups with what to load, and your own note, which is
// saved with Got it or on closing.
export const HowTo = React.forwardRef(function HowTo({ coach, card, name, unit, note, onNote, onUndoDeload, onClosed }, ref) {
  const [text, setText] = useState(note);
  const [keys, setKeys] = useState(0);
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKeys((e.endCoordinates && e.endCoordinates.height) || 0));
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  const q = cuesFor(name);
  const photos = PHOTO_FILES[coach.PHOTOS[name]];
  const close = () => { Keyboard.dismiss(); ref.current.close(); };
  const done = () => {
    if (latest.current.trim() !== note) onNote(latest.current.trim());
    onClosed();
  };
  const warm = card && card.warm;
  const load = card && card.suggestion && card.suggestion.plates;
  const plan = card && card.x.note && card.x.note !== `${card.x.pct}% of max` && !card.dl ? card.x.note : '';
  return (
    <Sheet ref={ref} {...LOOK} padBottom={keys ? keys + 12 : 24} label={name} onClosed={done} testID="cues-sheet">
      <Top title={name} onClose={close} />
      <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {photos && !keys ? (
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
            {photos.map((f, i) => <Image key={i} source={f} accessibilityLabel={`${name}, ${i ? 'end' : 'start'}`} resizeMode="cover" style={{ flex: 1, height: undefined, aspectRatio: 1, borderRadius: 16, backgroundColor: '#242424' }} />)}
          </View>
        ) : null}
        {plan ? <T c={C.soft} num="proportional" style={{ marginBottom: 8 }}>{plan}</T> : null}
        {q ? (
          <>
            {q.cues.map((x, i) => (
              <View key={x} style={{ flexDirection: 'row', gap: 12, paddingVertical: 8 }}>
                <T s={16} w={600} lh={22} c={C.mute} style={{ width: 12 }}>{i + 1}</T>
                <T s={16} lh={22} num="proportional" style={{ flex: 1 }} testID={`cue-${i}`}>{x}</T>
              </View>
            ))}
            <View style={{ marginTop: 12, paddingTop: 16 }}>
              <Line />
              <Label c={C.drop} style={{ marginBottom: 4 }}>Common mistake</Label>
              <T s={16} lh={22} num="proportional" testID="cue-mistake">{q.mistake}</T>
            </View>
          </>
        ) : <T s={16} lh={22} c={C.soft} testID="cues-none">No cues for this lift yet. Add your own below.</T>}
        {warm || load ? (
          <View style={{ marginTop: 16, paddingTop: 16 }} testID={card ? `warm-${card.i}` : undefined}>
            <Line />
            <Label style={{ marginBottom: 4 }}>{warm ? 'Warm-up' : 'Load'}</Label>
            {(warm ? warm.sets : []).map((s) => (
              <View key={s.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
                <T s={16} w={600} lh={22}>{`${s.bar ? 'Bar' : `${s.w} ${unit}`} × ${s.r}`}</T>
                <T c={C.soft} num="proportional" style={{ flexShrink: 1, textAlign: 'right' }}>{s.bar ? '' : s.plates}</T>
              </View>
            ))}
            {load ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }} testID={`plates-${card.i}`}>
                <T s={16} w={600} lh={22}>{`${card.suggestion.w} ${unit}`}</T>
                <T c={C.soft} num="proportional" style={{ flexShrink: 1, textAlign: 'right' }}>{load}</T>
              </View>
            ) : null}
          </View>
        ) : null}
        <T c={C.soft} style={{ marginTop: 16 }}>Your note</T>
        <TextInput value={text} onChangeText={setText} maxLength={200} placeholder="What to remember on this lift" placeholderTextColor={C.mute} accessibilityLabel="Your note" returnKeyType="done" testID="cues-note" style={{ height: 48, marginTop: 8, borderRadius: 16, backgroundColor: '#242424', color: C.ink, fontFamily: fonts.medium, fontSize: 16, paddingHorizontal: 16 }} />
        {onUndoDeload ? <Push lime={false} top={16} label="Undo deload" onPress={() => ref.current.close(onUndoDeload)} testID="undo-deload" /> : null}
      </ScrollView>
      <Push label="Got it" onPress={close} testID="cues-done" />
    </Sheet>
  );
});
