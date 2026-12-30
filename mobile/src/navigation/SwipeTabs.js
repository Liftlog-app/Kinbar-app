import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { TabRouter, createNavigatorFactory, useNavigationBuilder } from '@react-navigation/native';
import { useTheme } from '../theme';

// Swipe tabs (Nheil, 2026-12-03): Home, Workout and More sit side by side in one paging
// scroller, so you can swipe left or right to the next tab and the page follows your
// finger. The scroll offset is one Animated value (native driver), which the floating tab
// bar reads to slide its bubble in step with the swipe. Tapping a tab slides the pages
// the same way. Screens opened from More (Program, History) cover the pager while open.
// Routing itself is React Navigation's TabRouter, so navigate('Workout'), back history
// and Android back keep working as before.
function SwipeTabNavigator({ id, initialRouteName, backBehavior, children, screenOptions, barNames, tabBar }) {
  const t = useTheme();
  const { state, navigation, descriptors, NavigationContent } = useNavigationBuilder(TabRouter, {
    id,
    initialRouteName,
    backBehavior,
    children,
    screenOptions,
  });
  const { width: W } = useWindowDimensions();
  const bar = useMemo(() => state.routes.filter((r) => barNames.includes(r.name)), [state.routes, barNames]);
  const focused = state.routes[state.index];
  const barIdx = bar.findIndex((r) => r.key === focused.key);

  // The pager stays on the last bar tab while a More screen is open.
  const lastBar = useRef(barIdx >= 0 ? barIdx : 0);
  if (barIdx >= 0) lastBar.current = barIdx;
  const page = lastBar.current;

  const scrollX = useRef(new Animated.Value(page * W)).current;
  const ref = useRef(null);
  const at = useRef(page); // the page the scroller is on (or heading to)

  // Pages mount the first time they're shown; once the pager has been laid out on a
  // phone, all three mount so a swipe never shows an empty page.
  const [mounted, setMounted] = useState(() => new Set([focused.key]));
  const mountAll = () => {
    if (bar.every((r) => mounted.has(r.key))) return;
    setMounted(new Set([...mounted, ...bar.map((r) => r.key)]));
  };
  if (!mounted.has(focused.key)) setMounted(new Set([...mounted, focused.key]));

  // Tapped a tab, or something called navigate(): slide to that page.
  useEffect(() => {
    if (barIdx < 0 || at.current === barIdx) return;
    at.current = barIdx;
    if (ref.current && ref.current.scrollTo) ref.current.scrollTo({ x: barIdx * W, animated: true });
  }, [barIdx, W]);
  // Rotation / resize: stay on the same page.
  useEffect(() => {
    if (ref.current && ref.current.scrollTo) ref.current.scrollTo({ x: at.current * W, animated: false });
  }, [W]);

  // A swipe came to rest on a page: that tab is now the focused one.
  const settle = (x) => {
    const i = Math.max(0, Math.min(bar.length - 1, Math.round(x / W)));
    at.current = i;
    const r = bar[i];
    const cur = navigation.getState();
    // History was opened while the pages were still sliding: it covers the pager, so stay on it.
    if (!barNames.includes(cur.routes[cur.index].name)) return;
    if (r && cur.routes[cur.index].key !== r.key) navigation.navigate(r.name);
  };
  // The web has no momentum-end event; settle shortly after scrolling stops instead.
  const webTimer = useRef(null);
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
        listener:
          Platform.OS === 'web'
            ? (e) => {
                const x = e.nativeEvent.contentOffset.x;
                clearTimeout(webTimer.current);
                webTimer.current = setTimeout(() => settle(x), 140);
              }
            : undefined,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scrollX, W, bar],
  );
  useEffect(() => () => clearTimeout(webTimer.current), []);

  const hidden = barIdx < 0 ? focused : null;
  // (No live blur on Android: the tab pill is solid since the bento look, 2026-12-19.)
  const blurTarget = useRef(null);

  return (
    <NavigationContent>
      <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
        <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
        <Animated.ScrollView
          ref={ref}
          testID="tab-pager"
          horizontal
          pagingEnabled
          bounces={false}
          overScrollMode="never"
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          contentOffset={{ x: page * W, y: 0 }}
          onScroll={onScroll}
          onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}
          onLayout={mountAll}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
        >
          {/* collapsable={false}: a page's accessibility changes when its tab does, and without this
              Android takes the page's native view away or puts it back then. That detaches everything
              on it, so a Modal open on it closes and opens again (Home flashed through the start
              animation, Nheil 2026-12-27). */}
          {bar.map((r) => (
            <View key={r.key} collapsable={false} style={{ width: W, flex: 1 }} accessibilityElementsHidden={r.key !== focused.key} importantForAccessibility={r.key === focused.key ? 'auto' : 'no-hide-descendants'}>
              {mounted.has(r.key) ? descriptors[r.key].render() : null}
            </View>
          ))}
        </Animated.ScrollView>
        {/* History draws its own black: it grows out of what was tapped, over the tab, and fades back to it. */}
        {hidden ? <View collapsable={false} style={[StyleSheet.absoluteFill, hidden.name === 'History' ? null : { backgroundColor: t.colors.bg }]}>{descriptors[hidden.key].render()}</View> : null}
        </View>
        {tabBar({ state, navigation, descriptors, bar, scrollX, pageW: W, page, blurTarget })}
      </View>
    </NavigationContent>
  );
}

export const createSwipeTabNavigator = createNavigatorFactory(SwipeTabNavigator);
