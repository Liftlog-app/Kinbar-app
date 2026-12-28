import React, { useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { buzz } from '../device/haptics';
import { C, EASE, T } from '../onboard/parts';
import { Chev } from '../workout/FocusList';
import { Keys, perSide } from '../workout/LogDock';
import { useStill } from '../workout/TabCards';
import { num } from './numbers';

const Bin = () => <Svg width={18} height={18} viewBox="0 0 18 18"><Path d="M2.5 4.5h13M7 4.5v-2h4v2M4 4.5l.8 11h8.4l.8-11" fill="none" stroke={C.drop} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>;

// The editor's number pad: up from the bottom, over the tab bar. at: { k, f } of the box, or null when
// it is down. live: the weight in the box. auto: Kinbar's pick to go back to, when yours differs.
export function Pad({ at, name, live, auto, many, coach, step, onKey, onAuto, onBin, onSize }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useStill();
  const [h, setH] = useState(0);
  const small = height <= 700;
  const kept = useRef(null); // what it says stays while it goes down
  if (at) kept.current = { k: at.k, f: at.f, name, live, auto, many, step };
  const s = kept.current;
  const up = !!at && (h > 0 || still);
  const plates = s && s.f === 'w' && s.auto == null ? perSide(coach, s.name, s.live) : '';
  const round = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
  return (
    <Animated.View
      collapsable={false}
      pointerEvents={at ? 'auto' : 'none'}
      accessibilityElementsHidden={!at}
      importantForAccessibility={at ? 'auto' : 'no-hide-descendants'}
      testID={at ? 'keypad' : undefined}
      onLayout={(e) => { const v = e.nativeEvent.layout.height; setH(v); onSize(v); }}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 3, backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: '#2a2a2a', paddingTop: 16, paddingHorizontal: width <= 380 ? 16 : 24, paddingBottom: (small ? 16 : 24) + insets.bottom, opacity: h || still ? 1 : 0, transform: [{ translateY: up ? 0 : (h || 400) + 8 }], transitionProperty: 'transform', transitionDuration: still ? 0 : up ? 280 : 240, transitionTimingFunction: up ? EASE : 'ease-in' }}
    >
      <View style={{ marginTop: -12, minHeight: 44, flexDirection: 'row', alignItems: 'center' }}>
        <T c={C.soft} num="proportional" numberOfLines={1} maxFontSizeMultiplier={1.3} testID="keypad-label" style={{ flex: 1 }}><T w={600}>{s ? `Set ${s.k + 1}` : ' '}</T>{plates ? ` · each side ${plates}` : ''}</T>
        {at && s.auto != null ? (
          <Pressable onPress={() => { buzz(10); onAuto(); }} accessibilityRole="button" testID="key-auto" style={{ height: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
            <T w={600} num="proportional" maxFontSizeMultiplier={1.3}>{typeof s.auto === 'number' ? `Back to ${num(s.auto)} ${coach.unit()}` : s.auto === 'Not set' ? 'Clear' : `Back to ${s.auto === 'Bodyweight' ? 'bodyweight' : s.auto}`}</T>
          </Pressable>
        ) : null}
        {at && s.many ? <Pressable onPress={onBin} accessibilityRole="button" accessibilityLabel={`Remove set ${s.k + 1}`} testID="key-trash" style={round}><Bin /></Pressable> : null}
        <Pressable onPress={() => onKey('done')} accessibilityRole="button" accessibilityLabel="Close number pad" testID="key-close" style={[round, { marginRight: -12 }]}><Chev /></Pressable>
      </View>
      <View style={{ marginTop: -8 }}><Keys quiet step={s ? s.step : 1} range={!!s && s.f === 'r'} small={small} onKey={onKey} done="Done" doneBuzz={16} /></View>
    </Animated.View>
  );
}
