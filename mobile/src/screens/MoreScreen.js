import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DARK_ONLY, useTheme, useAppearance } from '../theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Cap, Card, Feather, Text } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { moreModel } from '../home/logic';
import { MORE_LINKS } from '../navigation/tabs';
import { tap } from '../device/haptics';
import Constants from 'expo-constants';
import { useTabSpace } from '../navigation/GlassTabBar';
import { resetRestTimer } from '../workout/appRest';
import { Modal } from 'react-native';
import { meetSummary } from '../meet/model';
import { MeetCard } from '../meet/MeetCards';

const SCHEMES = [
  ['system', 'System'],
  ['dark', 'Dark'],
  ['light', 'Light'],
];
const UNITS = [
  ['lb', 'lb'],
  ['kg', 'kg'],
];

// A small glass segmented switch (radio group): the picked segment is a brighter pill.
function Segments({ label, items, value, onPick, testID }) {
  const t = useTheme();
  const dark = t.mode === 'dark';
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID={testID}
      style={{ flexDirection: 'row', borderRadius: t.radius.pill, padding: 3, backgroundColor: t.colors.surfaceAlt }}
    >
      {items.map(([k, text]) => {
        const on = value === k;
        return (
          <Pressable
            key={k}
            onPress={() => {
              if (on) return;
              tap();
              onPick(k);
            }}
            accessibilityRole="radio"
            accessibilityLabel={text}
            accessibilityState={{ checked: on }}
            testID={testID ? `${testID}-${k}` : undefined}
            hitSlop={4}
            style={{
              minHeight: 38,
              minWidth: 44,
              paddingHorizontal: t.space.md,
              borderRadius: t.radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? t.colors.text : 'transparent',
              boxShadow: on ? (dark ? 'inset 0 1px 0 rgba(255,255,255,0.18)' : '0 1px 3px rgba(0,0,0,0.12)') : undefined,
            }}
          >
            <Text variant="caption" style={{ color: on ? t.colors.bg : t.colors.textSoft }}>{text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// More tab, "Simplest" (Nheil, 2026-12-03): no lines and no icon chips. A big light
// title, Program and History as large words with where you are right beside them
// ("Week 3 of 15", "8 workouts"), then three quiet settings rows. Background is the
// "Chalk mist" Nheil picked: a soft white haze from the top (faint grey in light mode).
export function MoreScreen({ tab, now = () => Date.now() }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const nav = useNavigation();
  const { scheme, setScheme } = useAppearance();
  const { data, error } = useData();
  const store = useStore();
  // Delete all data (Settings 42; Nheil 2026-12-20, for testing): asks once, then wipes
  // workouts and profile and goes to Home, where setup 1-4 starts again.
  const [wipe, setWipe] = useState(false);
  const [meetsOpen, setMeetsOpen] = useState(false);
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data });
  let model = { program: '', history: '' };
  try {
    model = moreModel(coach);
  } catch (e) {
    model = { program: '', history: '' };
  }
  const detail = { Program: model.program, History: model.history };
  const unit = (data.profile && data.profile.unit) === 'kg' ? 'kg' : 'lb';
  const count = Object.keys(data.sessions).length;
  const dark = t.mode === 'dark';
  const row = { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: t.space.md };

  const link = (key, title, sub, onPress, label) => (
    <Card key={key} onPress={() => { tap(); onPress(); }} accessibilityLabel={label || (sub ? `${title}, ${sub}` : title)} testID={`more-${key}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        <Text variant="body">{title}</Text>
        {sub ? <Text variant="caption" tone="muted" testID={`more-${key}-detail`}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={t.colors.textMuted} />
    </Card>
  );

  // More (wireframe 16, bento render more.png): History and Your programs, then settings.
  return (
    <View testID={`screen-${tab.name}`} style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: t.layout.edge, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl + tabSpace, gap: t.layout.between }}
      >
        <Text variant="hero" accessibilityRole="header" style={{ marginBottom: t.space.xs }}>{tab.title}</Text>
        {MORE_LINKS.map((l) => link(l.name, l.title, detail[l.name], () => nav.navigate(l.name)))}
        {link('programs', 'Your programs', model.program, () => nav.navigate('Program'))}
        {link('meets', 'Meets', meetsLine(data.profile), () => setMeetsOpen(true))}

        <Cap style={{ marginTop: t.space.lg }}>Settings</Cap>
        <Card style={{ paddingVertical: t.space.sm }}>
          {/* Dark only at launch (Nheil, 2026-12-09): the Appearance switch comes back with light mode. */}
          {DARK_ONLY ? null : (
            <View style={row}>
              <Text variant="body" style={{ flex: 1 }}>Appearance</Text>
              <Segments label="Appearance" items={SCHEMES} value={scheme} onPick={setScheme} />
            </View>
          )}
          <View style={row}>
            <Text variant="body" style={{ flex: 1 }}>Units</Text>
            <Segments label="Units" items={UNITS} value={unit} onPick={(u) => store.setUnit(u)} testID="units" />
          </View>
          <View style={[row, { borderTopWidth: 1, borderColor: t.colors.border }]}>
            <Text variant="body">Your data</Text>
            <Text variant="caption" testID="data-status" tone={error ? 'danger' : 'muted'} style={{ flex: 1, textAlign: 'right' }}>
              {error ? 'Could not save on this device.' : `Saved on this device · ${count} ${count === 1 ? 'workout' : 'workouts'}`}
            </Text>
          </View>
          <View style={[row, { borderTopWidth: 1, borderColor: t.colors.border, flexWrap: 'wrap' }]}>
            {wipe ? (
              <>
                <Text variant="body" style={{ flex: 1, minWidth: 160 }} testID="wipe-ask">Delete everything and start setup again? This can't be undone.</Text>
                <View style={{ flexDirection: 'row', gap: t.space.sm }}>
                  <Pressable onPress={() => setWipe(false)} accessibilityRole="button" testID="wipe-cancel" style={{ minHeight: 44, paddingHorizontal: t.space.lg, borderRadius: 999, borderWidth: 1, borderColor: t.colors.border, justifyContent: 'center' }}>
                    <Text variant="caption">Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={async () => {
                      tap();
                      setWipe(false);
                      resetRestTimer(null);
                      await store.replaceAll({ profile: {}, sessions: {} }, { quiet: false });
                      nav.navigate('Home');
                    }}
                    accessibilityRole="button"
                    testID="wipe-confirm"
                    style={{ minHeight: 44, paddingHorizontal: t.space.lg, borderRadius: 999, backgroundColor: t.colors.drop, justifyContent: 'center' }}
                  >
                    <Text variant="caption" style={{ color: '#fff' }}>Delete</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Pressable onPress={() => setWipe(true)} accessibilityRole="button" testID="wipe" style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
                <Text variant="body" style={{ color: t.colors.drop }}>Delete all data</Text>
              </Pressable>
            )}
          </View>
        </Card>

        <View style={{ alignItems: 'center', marginTop: t.space.xl, gap: t.space.sm, opacity: 0.6 }}>
          <Feather size={20} color={t.colors.textMuted} />
          <Text variant="label" tone="muted" testID="build-label">{buildLabel()}</Text>
        </View>
      </ScrollView>
      {meetsOpen ? <MeetsPage profile={data.profile || {}} onClose={() => setMeetsOpen(false)} /> : null}
    </View>
  );
}

// "Kinbar V2 · build 7" on phones built by CI, so a tester can tell builds apart.
export function buildLabel() {
  const n = Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.buildN;
  return n ? `Kinbar V2 · build ${n}` : 'Kinbar V2 · test build';
}

const meetsLine = (pr) => {
  const n = ((pr && pr.meets) || []).length;
  return n ? `${n} meet${n === 1 ? '' : 's'}` : 'Your meet results land here';
};

// More → Meets (wireframe 16 "Meets"): every saved meet result, newest first.
function MeetsPage({ profile, onClose }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const meets = profile.meets || [];
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.colors.bg }} testID="meets-page">
        <ScrollView contentContainerStyle={{ paddingHorizontal: t.layout.edge, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, gap: t.layout.between }}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Back to More" testID="meets-back" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text variant="body" tone="muted">‹ More</Text>
          </Pressable>
          <Text variant="title" accessibilityRole="header">Meets</Text>
          {meets.length ? (
            meets.map((x, i) => <MeetCard key={x.date} m={meetSummary(profile, x)} testID={`meet-${i}`} />)
          ) : (
            <Text variant="body" tone="muted" testID="meets-empty">No meets yet. After a meet, log it from your Meet plan → Meet day · results.</Text>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
