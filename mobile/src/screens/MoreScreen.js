import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, useAppearance } from '../theme';
import { Text } from '../components';
import { useData } from '../data';
import { MORE_LINKS } from '../navigation/tabs';
import { tap } from '../device/haptics';
import { useTabSpace } from '../navigation/GlassTabBar';

const SCHEMES = [
  ['system', 'System'],
  ['dark', 'Dark'],
  ['light', 'Light'],
];

// Icon chip colour per linked screen (plate colours, like the Workout day colours).
const LINK_TINT = { Program: 'pull', History: 'legs' };

// More tab, Open style (2026-12-02): a big light title, small spaced section labels and
// rows split by hairlines. Training links to Program and History, which left the tab bar.
// Settings keeps the appearance switch from S1 and the data line from S3.
export function MoreScreen({ tab }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const nav = useNavigation();
  const { scheme, setScheme } = useAppearance();
  const { data, error } = useData();
  const count = Object.keys(data.sessions).length;
  const line = { borderBottomWidth: 1, borderBottomColor: t.colors.border };
  return (
    <ScrollView
      testID={`screen-${tab.name}`}
      style={{ flex: 1, backgroundColor: t.colors.bg }}
      contentContainerStyle={{ paddingHorizontal: t.space.xl, paddingTop: insets.top + t.space.xxl, paddingBottom: t.space.xxl + tabSpace }}
    >
      <Text variant="hero">{tab.title}</Text>

      <Text variant="eyebrow" tone="muted" style={{ marginTop: t.space.xxl, marginBottom: t.space.sm }}>Training</Text>
      <View style={{ borderTopWidth: 1, borderTopColor: t.colors.border }}>
        {MORE_LINKS.map((l) => {
          const tint = t.plates[LINK_TINT[l.name]] || t.colors.text;
          return (
            <Pressable
              key={l.name}
              onPress={() => {
                tap();
                nav.navigate(l.name);
              }}
              accessibilityRole="button"
              accessibilityLabel={l.title}
              testID={`more-${l.name}`}
              style={({ pressed }) => [line, { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: t.space.lg, opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: tint + '33', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={`${l.icon}-outline`} size={20} color={tint} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="name" style={{ fontSize: 19 }}>{l.title}</Text>
                <Text variant="eyebrow" tone="muted">{l.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={t.colors.hint} />
            </Pressable>
          );
        })}
      </View>

      <Text variant="eyebrow" tone="muted" style={{ marginTop: t.space.xxl, marginBottom: t.space.sm }}>Settings</Text>
      <View style={[line, { borderTopWidth: 1, borderTopColor: t.colors.border, minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: t.space.md }]}>
        <Text variant="name" style={{ fontSize: 19, flex: 1 }}>Appearance</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.pill, padding: 3 }}>
          {SCHEMES.map(([k, label]) => {
            const on = scheme === k;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  tap();
                  setScheme(k);
                }}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: on }}
                hitSlop={4}
                style={{ minHeight: 38, paddingHorizontal: t.space.md, borderRadius: t.radius.pill, justifyContent: 'center', backgroundColor: on ? t.colors.primary : 'transparent' }}
              >
                <Text variant="caption" style={{ color: on ? t.colors.onPrimary : t.colors.textMuted }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={[line, { minHeight: 68, justifyContent: 'center', paddingVertical: t.space.sm }]}>
        <Text variant="name" style={{ fontSize: 19 }}>Your data</Text>
        <Text variant="eyebrow" testID="data-status" tone={error ? 'danger' : 'muted'}>
          {error ? 'Could not save on this device.' : `Saved on this device · ${count} ${count === 1 ? 'workout' : 'workouts'}`}
        </Text>
      </View>
      <Text variant="eyebrow" tone="muted" style={{ marginTop: t.space.xl }}>Kinbar dev build</Text>
    </ScrollView>
  );
}
