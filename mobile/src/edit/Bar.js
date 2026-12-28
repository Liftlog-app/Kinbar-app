import React, { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Pop } from '../components/Pop';
import { Push } from '../home/parts';
import { C, T } from '../onboard/parts';
import { BAR_H } from '../plan/parts';

// Cancel and Update, at the top of an editing page. Nothing is kept until Update.
export function Bar({ word, ready, onCancel, onSave }) {
  const [down, setDown] = useState(false);
  const pill = useRef(null);
  return (
    <View style={{ height: BAR_H, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable onPress={onCancel} accessibilityRole="button" testID="edit-cancel" style={{ height: 48, paddingRight: 16, justifyContent: 'center' }}>
        <T s={16} w={600} maxFontSizeMultiplier={1.3}>Cancel</T>
      </Pressable>
      <Pressable
        disabled={!ready}
        onPressIn={() => { buzz(30); setDown(true); }}
        onPressOut={() => setDown(false)}
        onPress={() => onSave(boxOf(pill, 0))}
        accessibilityRole="button"
        accessibilityState={{ disabled: !ready }}
        testID="edit-update"
        style={{ height: 48, justifyContent: 'center' }}
      >
        <Animated.View ref={pill} collapsable={false} style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: ready ? C.lime : C.key, transform: [{ translateY: down ? 1 : 0 }, { scale: down ? 0.96 : 1 }], transitionProperty: ['backgroundColor', 'transform'], transitionDuration: [150, 90] }}>
          <T s={16} w={600} c={ready ? C.onLime : '#a5a5a0'} maxFontSizeMultiplier={1.3}>{word}</T>
        </Animated.View>
      </Pressable>
    </View>
  );
}

// "Discard changes?" The phone's Back closes it again.
export function Discard({ onDiscard, onClosed }) {
  const pop = useRef(null);
  const [down, setDown] = useState(false);
  return (
    <Pop ref={pop} label="Discard changes?" onClosed={onClosed} testID="discard-sheet">
      <View style={{ minHeight: 44, justifyContent: 'center' }}><T s={20} w={700} lh={26} accessibilityRole="header">Discard changes?</T></View>
      <Pressable onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onPress={() => pop.current.close(onDiscard)} accessibilityRole="button" testID="discard-go" style={{ marginTop: 12 }}>
        <Animated.View style={{ height: 50, borderRadius: 25, backgroundColor: C.drop, alignItems: 'center', justifyContent: 'center', transform: [{ scale: down ? 0.965 : 1 }], transitionProperty: 'transform', transitionDuration: 90 }}>
          <T s={16} w={600} lh={22} c="#000">Discard changes</T>
        </Animated.View>
      </Pressable>
      <Push top={8} quiet lime={false} label="Cancel" onPress={() => pop.current.close()} testID="discard-stay" />
    </Pop>
  );
}
