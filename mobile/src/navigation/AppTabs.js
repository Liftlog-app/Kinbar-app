import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { BottomTabBar, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { Text } from '../components';
import { PlaceholderScreen } from '../screens/PlaceholderScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { WorkoutScreen } from '../workout/WorkoutScreen';
import { HomeScreen } from '../home/HomeScreen';
import { ProgramScreen } from '../program/ProgramScreen';
import { TABS } from './tabs';
import { MiniBar } from '../workout/MiniBar';
import { resetFocus } from '../workout/nav';

const Tab = createBottomTabNavigator();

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
function BackBar({ children }) {
  const t = useTheme();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <View style={{ paddingTop: insets.top + t.space.xs, paddingHorizontal: t.space.sm }}>
        <Pressable
          onPress={() => nav.navigate('More')}
          accessibilityRole="button"
          accessibilityLabel="Back to More"
          testID="back-More"
          hitSlop={4}
          style={({ pressed }) => ({ minHeight: t.tap, flexDirection: 'row', alignItems: 'center', gap: t.space.xs, alignSelf: 'flex-start', paddingHorizontal: t.space.sm, opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name="arrow-back" size={22} color={t.colors.text} />
          <Text variant="eyebrow" tone="muted">More</Text>
        </Pressable>
      </View>
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>{children}</SafeAreaInsetsContext.Provider>
    </View>
  );
}

function screenFor(tab) {
  const Screen = { More: MoreScreen, Workout: WorkoutScreen, Home: HomeScreen, Program: ProgramScreen }[tab.name] || PlaceholderScreen;
  if (tab.hidden) {
    return function SubScreen() {
      return <BackBar><Screen tab={tab} /></BackBar>;
    };
  }
  return function TabScreen() {
    return <Screen tab={tab} />;
  };
}
const SCREENS = Object.fromEntries(TABS.map((tab) => [tab.name, screenFor(tab)]));

// The tab bar, with the running-workout mini bar on top of it on every tab but Workout
// (Workout has its own "Back to workout" button).
function TabBarWithMini(props) {
  const route = props.state.routes[props.state.index];
  return (
    <View>
      {route && route.name !== 'Workout' ? <MiniBar onOpen={() => props.navigation.navigate('Workout')} /> : null}
      <BottomTabBar {...props} />
    </View>
  );
}

export function AppTabs() {
  // A fresh app starts with focus mode closed (the workout itself lives in the data).
  useState(() => resetFocus());
  const t = useTheme();
  const theme = useMemo(() => navTheme(t), [t]);
  const label = t.type('eyebrow');
  return (
    <NavigationContainer theme={theme}>
      <Tab.Navigator
        initialRouteName="Home"
        backBehavior="history"
        tabBar={(props) => <TabBarWithMini {...props} />}
        screenOptions={({ route }) => {
          const tab = TABS.find((x) => x.name === route.name);
          return {
            headerShown: false,
            // Open-style bar: on the page background, a hairline on top, thin outline
            // icons, small spaced capitals; the active tab in Chalk (Iron in light mode).
            tabBarActiveTintColor: t.colors.text,
            tabBarInactiveTintColor: t.colors.hint,
            tabBarStyle: { backgroundColor: t.colors.bg, borderTopColor: t.colors.border, borderTopWidth: 1, elevation: 0 },
            tabBarItemStyle: tab.hidden ? { display: 'none' } : { minHeight: t.tap },
            ...(tab.hidden ? { tabBarButton: () => null } : null),
            tabBarLabelStyle: {
              fontSize: 11,
              lineHeight: 14,
              letterSpacing: 1.4,
              textTransform: 'uppercase',
              ...(t.fontsLoaded ? { fontFamily: label.fontFamily } : { fontWeight: '600' }),
            },
            tabBarAllowFontScaling: false,
            tabBarButtonTestID: `tab-${tab.name}`,
            tabBarIcon: ({ color }) => <Ionicons name={`${tab.icon}-outline`} size={24} color={color} />,
          };
        }}
      >
        {TABS.map((tab) => (
          <Tab.Screen key={tab.name} name={tab.name} component={SCREENS[tab.name]} />
        ))}
      </Tab.Navigator>
    </NavigationContainer>
  );
}
