import React from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { tap } from '../device/haptics';
import { MiniBar } from '../workout/MiniBar';

// Floating glass tab bar (Nheil, 2026-12-03): a see-through pill above the bottom edge
// instead of a full-width bar. Icons only; a brighter glass bubble marks the active tab
// and slides between them in step with the page swipe (it reads the pager's scroll
// offset, native driver, so it never waits on JS). While a workout runs, its clock or
// rest countdown sits at the left of the same pill. Real blur on iPhone; on Android a
// translucent tint (live blur made the Workout tab lag there).
export const SLOT = 52;
export const GAP = 4;
// Room the pill takes at the bottom of a screen, on top of the safe-area inset.
export const TAB_BAR_SPACE = 96;
export function useTabSpace() {
  const insets = useSafeAreaInsets();
  return insets.bottom + TAB_BAR_SPACE;
}

export function glassColors(t) {
  const dark = t.mode === 'dark';
  return {
    fill: dark ? 'rgba(28,30,34,0.55)' : 'rgba(255,255,255,0.62)',
    border: dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)',
    edge: dark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.9)',
    bubble: dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.07)',
  };
}

export function GlassTabBar({ state, navigation, descriptors, bar, scrollX, pageW, tabs }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const g = glassColors(t);
  const focused = state.routes[state.index];
  const n = bar.length;
  const pages = bar.map((_, i) => i * pageW);

  // The bubble follows the swipe: it moves one slot per page and stretches a little
  // mid-way, like a drop of glass sliding across.
  const one = n > 1;
  const translateX = one
    ? scrollX.interpolate({ inputRange: pages, outputRange: bar.map((_, i) => i * (SLOT + GAP)), extrapolate: 'clamp' })
    : 0;
  const midIn = [];
  const midOut = [];
  bar.forEach((_, i) => {
    midIn.push(i * pageW);
    midOut.push(1);
    if (i < n - 1) {
      midIn.push((i + 0.5) * pageW);
      midOut.push(1.55);
    }
  });
  const scaleX = one ? scrollX.interpolate({ inputRange: midIn, outputRange: midOut, extrapolate: 'clamp' }) : 1;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 14, alignItems: 'center' }}>
      <View
        testID="tab-bar"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          padding: 5,
          borderRadius: 30,
          borderWidth: 1,
          borderColor: g.border,
          backgroundColor: Platform.OS === 'ios' ? 'transparent' : g.fill,
          overflow: 'hidden',
          boxShadow: t.mode === 'dark' ? '0 12px 32px rgba(0,0,0,0.45)' : '0 10px 28px rgba(0,0,0,0.12)',
        }}
      >
        {Platform.OS === 'ios' ? (
          <BlurView intensity={40} tint={t.mode === 'dark' ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { backgroundColor: t.mode === 'dark' ? 'rgba(28,30,34,0.25)' : 'rgba(255,255,255,0.35)' }]} />
        ) : null}
        {/* A thin light line along the top edge, for the glass. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 22, right: 22, height: 1, backgroundColor: g.edge, opacity: 0.6 }} />
        <MiniBar onOpen={() => navigation.navigate('Workout')} />
        <View style={{ flexDirection: 'row', gap: GAP }}>
          <Animated.View
            pointerEvents="none"
            testID="tab-bubble"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: SLOT,
              height: 48,
              borderRadius: 24,
              backgroundColor: g.bubble,
              borderWidth: t.mode === 'dark' ? StyleSheet.hairlineWidth : 0,
              borderColor: 'rgba(255,255,255,0.25)',
              transform: [{ translateX }, { scaleX }],
            }}
          />
          {bar.map((r, i) => {
            const tab = tabs.find((x) => x.name === r.name) || {};
            const active = r.key === focused.key;
            const opacity = one
              ? scrollX.interpolate({ inputRange: [(i - 1) * pageW, i * pageW, (i + 1) * pageW], outputRange: [0.5, 1, 0.5], extrapolate: 'clamp' })
              : 1;
            const label = (descriptors[r.key] && descriptors[r.key].options.title) || r.name;
            return (
              <Pressable
                key={r.key}
                testID={`tab-${r.name}`}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  if (active) return;
                  tap();
                  navigation.navigate(r.name);
                }}
                style={{ width: SLOT, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Animated.View style={{ opacity }}>
                  <Ionicons name={`${tab.icon}-outline`} size={22} color={t.colors.text} />
                </Animated.View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
