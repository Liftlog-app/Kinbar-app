import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Card, Feather, Text } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { moreModel } from '../home/logic';
import { MORE_LINKS } from '../navigation/tabs';
import { tap } from '../device/haptics';
import Constants from 'expo-constants';
import { useTabSpace } from '../navigation/GlassTabBar';
import { Modal } from 'react-native';
import { meetSummary } from '../meet/model';
import { MeetCard } from '../meet/MeetCards';
import { SettingsPage } from './SettingsPage';

// More tab, "Simplest" (Nheil, 2026-12-03): no lines and no icon chips. A big light
// title, Program and History as large words with where you are right beside them
// ("Week 3 of 15", "8 workouts"), then Settings (its own page, 42). Background is the
// "Chalk mist" Nheil picked: a soft white haze from the top (faint grey in light mode).
export function MoreScreen({ tab, now = () => Date.now() }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const nav = useNavigation();
  const { data, error } = useData();
  const store = useStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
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

        {link('settings', 'Settings', `${unit} · rest timer · gym · data`, () => setSettingsOpen(true))}

        <View style={{ alignItems: 'center', marginTop: t.space.xl, gap: t.space.sm, opacity: 0.6 }}>
          <Feather size={20} color={t.colors.textMuted} />
          <Text variant="label" tone="muted" testID="build-label">{buildLabel()}</Text>
        </View>
      </ScrollView>
      {settingsOpen ? (
        <SettingsPage
          coach={coach}
          store={store}
          data={data}
          error={error}
          onClose={() => setSettingsOpen(false)}
          onWiped={() => {
            setSettingsOpen(false);
            nav.navigate('Home');
          }}
        />
      ) : null}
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
