import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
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
import { BuildLabel } from '../components/BuildLabel';
import { useTabSpace } from '../navigation/GlassTabBar';
import { meetSummary } from '../meet/model';
import { MeetCard } from '../meet/MeetCards';
import { SettingsPage } from './SettingsPage';
import { appNow } from '../device/clock';
import { boxOf } from '../device/box';
import { askHistory } from '../history/nav';
import { Modal } from '../components/Modal';

// More tab, "Simplest" (Nheil, 2026-12-03): no lines and no icon chips. A big light
// title, History with how many workouts, Meets, then Settings (its own page, 42). Background is the
// "Chalk mist" Nheil picked: a soft white haze from the top (faint grey in light mode).
export function MoreScreen({ tab, now = () => appNow() }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const nav = useNavigation();
  const hist = useRef(null);
  const { width } = useWindowDimensions();
  const { data, error } = useData();
  const store = useStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [meetsOpen, setMeetsOpen] = useState(false);
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data });
  let model = { history: '' };
  try {
    model = moreModel(coach);
  } catch (e) {
    model = { history: '' };
  }
  const detail = { History: model.history };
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

  // More (wireframe 16, bento render more.png): History and Meets, then settings.
  return (
    <View testID={`screen-${tab.name}`} style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: t.layout.edge, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl + tabSpace, gap: t.layout.between }}
      >
        <Text variant="hero" accessibilityRole="header" style={{ marginBottom: t.space.xs }}>{tab.title}</Text>
        {MORE_LINKS.map((l) => <View key={l.name} ref={l.name === 'History' ? hist : undefined} collapsable={false}>{link(l.name, l.title, detail[l.name], () => { if (l.name === 'History') askHistory({ on: 'More', from: boxOf(hist, width) }); nav.navigate(l.name); })}</View>)}
        {link('meets', 'Meets', meetsLine(data.profile), () => setMeetsOpen(true))}

        {link('settings', 'Settings', `${unit} · rest timer · gym · data`, () => setSettingsOpen(true))}

        <View style={{ alignItems: 'center', marginTop: t.space.xl, gap: t.space.sm, opacity: 0.6 }}>
          <Feather size={20} color={t.colors.textMuted} />
          <BuildLabel />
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
