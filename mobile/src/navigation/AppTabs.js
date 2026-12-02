import React, { useMemo } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../theme';
import { PlaceholderScreen } from '../screens/PlaceholderScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { WorkoutScreen } from '../workout/WorkoutScreen';
import { HomeScreen } from '../home/HomeScreen';
import { ProgramScreen } from '../program/ProgramScreen';
import { TABS } from './tabs';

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

function screenFor(tab) {
  const Screen = { More: MoreScreen, Workout: WorkoutScreen, Home: HomeScreen, Program: ProgramScreen }[tab.name] || PlaceholderScreen;
  return function TabScreen() {
    return <Screen tab={tab} />;
  };
}
const SCREENS = Object.fromEntries(TABS.map((tab) => [tab.name, screenFor(tab)]));

export function AppTabs() {
  const t = useTheme();
  const theme = useMemo(() => navTheme(t), [t]);
  const label = t.type('caption');
  return (
    <NavigationContainer theme={theme}>
      <Tab.Navigator
        initialRouteName="Home"
        screenOptions={({ route }) => {
          const tab = TABS.find((x) => x.name === route.name);
          return {
            headerShown: false,
            tabBarActiveTintColor: t.colors.text,
            tabBarInactiveTintColor: t.colors.textMuted,
            tabBarStyle: { backgroundColor: t.colors.surface, borderTopColor: t.colors.border },
            tabBarItemStyle: { minHeight: t.tap },
            tabBarLabelStyle: {
              fontSize: 12,
              ...(t.fontsLoaded ? { fontFamily: label.fontFamily } : null),
            },
            tabBarAllowFontScaling: false,
            tabBarButtonTestID: `tab-${tab.name}`,
            tabBarIcon: ({ focused, color, size }) => (
              <Ionicons name={focused ? tab.icon : `${tab.icon}-outline`} size={size} color={color} />
            ),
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
