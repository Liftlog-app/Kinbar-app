import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Text } from '../components';
import { PlaceholderScreen } from '../screens/PlaceholderScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { WorkoutScreen } from '../workout/WorkoutScreen';
import { HomeScreen } from '../home/HomeScreen';
import { ProgramScreen } from '../program/ProgramScreen';
import { HistoryScreen } from '../history/HistoryScreen';
import { BAR_TABS, TABS } from './tabs';
import { createSwipeTabNavigator } from './SwipeTabs';
import { GlassTabBar } from './GlassTabBar';
import { resetFocus } from '../workout/nav';

const Tab = createSwipeTabNavigator();
const BAR_NAMES = BAR_TABS.map((x) => x.name);

// React Navigation theme built from the Kinbar tokens, so the navigator's own
// backgrounds match the app and nothing flashes white between tabs in dark mode.
export function navTheme(t) {
  const base = t.mode === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: t.mode === 'dark',
    colors: {
      ...base.colors,
      primary: t.colors.primary,
      background: t.colors.bg,
      card: t.colors.surface,
      text: t.colors.text,
      border: t.colors.border,
      notification: t.colors.danger,
    },
  };
}

// Screens opened from More (not in the tab bar) get a back row on top. The screen
// below sees no top inset, since the back row already sits under the status bar.
// overlay: the back row floats over the screen (no band of its own), so a screen's
// own background (Program's chalk mist) runs to the top; the screen's top inset then
// covers the back row instead.
function BackBar({ children, overlay = false, to = 'More' }) {
  const t = useTheme();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const top = overlay ? insets.top + t.space.xs + t.tap : 0;
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      {overlay ? <SafeAreaInsetsContext.Provider value={{ ...insets, top }}>{children}</SafeAreaInsetsContext.Provider> : null}
      <View style={[{ paddingTop: insets.top + t.space.xs, paddingHorizontal: t.space.sm }, overlay && { position: 'absolute', top: 0, left: 0 }]}>
        <Pressable
          onPress={() => nav.navigate(to)}
          accessibilityRole="button"
          accessibilityLabel={`Back to ${to}`}
          testID={`back-${to}`}
          hitSlop={4}
          style={({ pressed }) => ({ minHeight: t.tap, flexDirection: 'row', alignItems: 'center', gap: t.space.xs, alignSelf: 'flex-start', paddingHorizontal: t.space.sm, opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name="arrow-back" size={22} color={t.colors.text} />
          <Text variant="eyebrow" tone="muted">{to}</Text>
        </Pressable>
      </View>
      {overlay ? null : <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>{children}</SafeAreaInsetsContext.Provider>}
    </View>
  );
}

function screenFor(tab) {
  const Screen = { More: MoreScreen, Workout: WorkoutScreen, Home: HomeScreen, Program: ProgramScreen, History: HistoryScreen }[tab.name] || PlaceholderScreen;
  // History draws its own back row (it has pages of its own: a workout, Records, Search).
  if (tab.hidden && tab.name !== 'History') {
    return function SubScreen() {
      return <BackBar overlay={tab.name === 'Program'} to={tab.from || 'More'}><Screen tab={tab} /></BackBar>;
    };
  }
  return function TabScreen() {
    return <Screen tab={tab} />;
  };
}
const SCREENS = Object.fromEntries(TABS.map((tab) => [tab.name, screenFor(tab)]));

export function AppTabs() {
  // A fresh app starts with focus mode closed (the workout itself lives in the data).
  useState(() => resetFocus());
  const t = useTheme();
  const theme = useMemo(() => navTheme(t), [t]);
  return (
    <NavigationContainer theme={theme}>
      <Tab.Navigator
        initialRouteName="Home"
        backBehavior="history"
        barNames={BAR_NAMES}
        tabBar={(props) => <GlassTabBar {...props} tabs={TABS} />}
        screenOptions={({ route }) => ({ title: route.name })}
      >
        {TABS.map((tab) => (
          <Tab.Screen key={tab.name} name={tab.name} component={SCREENS[tab.name]} />
        ))}
      </Tab.Navigator>
    </NavigationContainer>
  );
}
