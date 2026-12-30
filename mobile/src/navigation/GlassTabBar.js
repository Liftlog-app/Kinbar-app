import React, { useMemo } from 'react';
import { Animated, Pressable, View, useWindowDimensions } from 'react-native';
import Fades from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Feather, Text } from '../components';
import Ionicons from '@expo/vector-icons/Ionicons';
import { tap } from '../device/haptics';
import { useData } from '../data';
import { createCoach } from '../coach';
import { useFocus } from '../workout/nav';
import { MiniBar } from '../workout/MiniBar';
import { useBarCovered, useMoreCovered } from './barCover';
import { tabAgain } from './again';

// Bento tab bar (Nheil, 2026-12-19): a solid dark pill floating above the bottom edge
// (no live blur, it lagged on Android), text tabs in small spaced caps, the active one a
// white segment with black text. The Home tab carries the Kinbar feather mark. The white
// segment slides between tabs in step with the page swipe (native driver).
// While a workout runs its clock sits at the left of the same pill and the tabs shrink
// to icons, so everything still fits a 390 px phone.
export const SLOT = 106; // the interactive Home design's bar, 336 wide; narrower on a small phone
export const SLOT_ICON = 52;
export const GAP = 4;
// Room the pill takes at the bottom of a screen, on top of the safe-area inset.
export const TAB_BAR_SPACE = 96;
export function useTabSpace() {
  const insets = useSafeAreaInsets();
  return insets.bottom + TAB_BAR_SPACE;
}

const Fader = Fades.View;
const ICONS = { Workout: 'barbell', More: 'ellipsis-horizontal' };

function useLive() {
  const { data } = useData();
  const focus = useFocus();
  const coach = useMemo(() => createCoach({}), []);
  coach.set({ data });
  return !!coach.liveSess() && !focus.open;
}

export function GlassTabBar({ state, navigation, descriptors, bar, scrollX, pageW, page, tabs }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const compact = useLive();
  const { width } = useWindowDimensions();
  const slot = compact ? SLOT_ICON : Math.min(SLOT, Math.floor((width - 48) / 3));
  const focused = state.routes[state.index];
  const more = useMoreCovered();
  const away = useBarCovered() && (focused.name === 'Workout' || focused.name === 'History' || (focused.name === 'More' && more));
  const n = bar.length;
  const one = n > 1;
  const pages = bar.map((_, i) => i * pageW);
  const translateX = one
    ? scrollX.interpolate({ inputRange: pages, outputRange: bar.map((_, i) => i * (slot + GAP)), extrapolate: 'clamp' })
    : 0;

  return (
    <Fader pointerEvents={away ? 'none' : 'box-none'} accessibilityElementsHidden={away} importantForAccessibility={away ? 'no-hide-descendants' : 'auto'} testID="tab-bar-room" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 16, alignItems: 'center', opacity: away ? 0 : 1, transitionProperty: 'opacity', transitionDuration: away ? 90 : 160, transitionDelay: away ? 0 : 120 }}>
      <View
        testID="tab-bar"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          padding: 4,
          borderRadius: 28,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.tabBar,
          boxShadow: '0 12px 32px rgba(0,0,0,0.5)',
        }}
      >
        <MiniBar onOpen={() => navigation.navigate('Workout')} />
        <View style={{ flexDirection: 'row', gap: GAP }}>
          <Animated.View
            pointerEvents="none"
            testID="tab-bubble"
            style={{ position: 'absolute', left: 0, top: 0, width: slot, height: 44, borderRadius: 22, backgroundColor: c.text, transform: [{ translateX }] }}
          />
          {bar.map((r, i) => {
            const tab = tabs.find((x) => x.name === r.name) || {};
            const active = r.key === focused.key;
            // While History covers the pager the bubble stays on More, so its label stays dark.
            const lit = active || (!bar.some((x) => x.key === focused.key) && i === page);
            const label = (descriptors[r.key] && descriptors[r.key].options.title) || r.name;
            const ink = lit ? c.bg : c.textMuted;
            const home = r.name === 'Home';
            return (
              <Pressable
                key={r.key}
                testID={`tab-${r.name}`}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  tabAgain(r.name, active);
                  if (active) return;
                  tap();
                  navigation.navigate(r.name);
                }}
                style={{ width: slot, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                {home ? <Feather size={14} color={ink} /> : compact ? <Ionicons name={ICONS[r.name] || tab.icon || 'ellipse'} size={18} color={ink} /> : null}
                {compact ? null : <Text variant="eyebrow" style={{ color: ink }}>{label}</Text>}
              </Pressable>
            );
          })}
        </View>
      </View>
    </Fader>
  );
}
