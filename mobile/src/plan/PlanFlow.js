import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme';
import { Card, GoButton, Pill, Text } from '../components';
import { tap } from '../device/haptics';
import { useTabSpace } from '../navigation/GlassTabBar';
import { PlanSetup, Pick } from '../setup/PlanSetup';
import { COMP_CHOICES, DOW, LENGTHS, fmtDay, setMeetDay, setupPatch, shiftMeet } from '../setup/model';
import { DEFAULT_COMP } from './meet';
import { weeksOut } from './rules';
import { PlanScreen } from './PlanScreen';
import { changePatch, defaultMeet, movePreview, switchModel } from './settings';
import { resumePlanPatch } from '../program/plans';
import { AttemptsScreen, ResultsScreen } from '../meet/MeetScreens';

// Kinbar's plan and the pages off it: Meet / Block plan (08 / 32) → ⚙ Plan settings (26 / 36)
// → Move date (09) or Add a meet; title ⌄ → Your programs sheet (34).
export function PlanFlow({ coach, store, today, onBack, onDay }) {
  const nav = useNavigation();
  const [page, setPage] = useState('plan');
  const [sheet, setSheet] = useState(false);
  const [setup, setSetup] = useState(false);
  const pr = coach.__data().profile || {};
  const put = (patch) => store.putProfile(patch);

  let body;
  if (page === 'settings') body = <PlanSettings coach={coach} today={today} onBack={() => setPage('plan')} onMove={() => setPage('move')} onChange={(ch) => put(changePatch(coach, ch, today))} />;
  else if (page === 'move') {
    body = (
      <MoveDate
        spec={pr.plan}
        today={today}
        onBack={() => setPage('settings')}
        onRebuild={async (meet) => {
          await put(changePatch(coach, { kind: 'meet', meet }, today));
          setPage('plan');
        }}
      />
    );
  } else if (page === 'attempts') body = <AttemptsScreen coach={coach} store={store} today={today} meet={pr.plan.meet} Page={Page} onBack={() => setPage('plan')} />;
  else if (page === 'results') {
    body = (
      <ResultsScreen
        coach={coach}
        store={store}
        today={today}
        meet={pr.plan.meet}
        Page={Page}
        onBack={() => setPage('plan')}
        onSaved={() => {
          setPage('plan');
          setSetup(true);
        }}
      />
    );
  } else {
    body = (
      <PlanScreen
        coach={coach}
        today={today}
        onBack={onBack}
        onDay={onDay}
        onSettings={() => setPage('settings')}
        onSwitch={() => setSheet(true)}
        onAttempts={() => setPage('attempts')}
        onResults={() => setPage('results')}
      />
    );
  }

  return (
    <>
      {body}
      {sheet ? (
        <SwitchSheet
          coach={coach}
          today={today}
          onClose={() => setSheet(false)}
          onResume={async (pid) => {
            setSheet(false);
            const patch = resumePlanPatch(coach, pid);
            if (patch) await put(patch);
            onBack();
          }}
          onCreate={() => {
            setSheet(false);
            nav.navigate('Program');
          }}
          onRebuild={() => {
            setSheet(false);
            setSetup(true);
          }}
        />
      ) : null}
      {setup ? (
        <PlanSetup
          coach={coach}
          visible
          today={today}
          onClose={() => setSetup(false)}
          onDone={async (a) => {
            await put(setupPatch(coach, a, today));
            setSetup(false);
            setPage('plan');
          }}
        />
      ) : null}
    </>
  );
}

function Page({ back, onBack, title, children, footer, testID }) {
  const t = useTheme();
  const L = t.layout;
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }} testID={testID}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: L.edge, paddingTop: insets.top + 8, paddingBottom: 32 + tabSpace, gap: L.between }}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={`Back to ${back}`} testID={`${testID}-back`} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text variant="body" tone="muted">{`‹ ${back}`}</Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header">{title}</Text>
        {children}
        {footer ? <View style={{ marginTop: 12 }}>{footer}</View> : null}
      </ScrollView>
    </View>
  );
}

const LIFT_ROWS = [['Squat', 'squat'], ['Bench', 'bench'], ['Deadlift', 'dl']];

// Plan settings (26 meet / 36 off-season): days, session length, comp style, meet date.
// Taps apply at once; the weeks left reshape, done weeks stay.
function PlanSettings({ coach, today, onBack, onMove, onChange }) {
  const t = useTheme();
  const c = t.colors;
  const pr = coach.__data().profile || {};
  const s = pr.plan;
  const comp = { ...DEFAULT_COMP, ...(s.comp || {}) };
  const meet = s.kind === 'meet';
  return (
    <Page back={meet ? 'Meet plan' : 'Block plan'} onBack={onBack} title="Plan settings" testID="plan-settings-page">
      <Card>
        <Text variant="caption" tone="muted">Training days a week</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {[3, 4, 5, 6].map((d) => (
            <Pick key={d} big label={String(d)} on={s.daysPerWeek === d} onPress={() => s.daysPerWeek !== d && onChange({ daysPerWeek: d })} testID={`ps-days-${d}`} flex />
          ))}
        </View>
      </Card>
      <Card>
        <Text variant="caption" tone="muted">Session length</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {LENGTHS.map(([v, lab]) => (
            <Pick key={v} label={lab} on={(s.len || 75) === v} onPress={() => (s.len || 75) !== v && onChange({ len: v })} testID={`ps-len-${v}`} flex />
          ))}
        </View>
      </Card>
      <Card>
        <Text variant="caption" tone="muted">Comp style</Text>
        {LIFT_ROWS.map(([label, k]) => (
          <View key={k} style={{ marginTop: 12 }}>
            <Text variant="bodyStrong">{label}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {COMP_CHOICES[k].map(([v, lab]) => (
                <Pick key={v} label={lab} on={comp[k] === v} onPress={() => comp[k] !== v && onChange({ comp: { ...comp, [k]: v } })} testID={`ps-comp-${k}-${v}`} />
              ))}
            </View>
          </View>
        ))}
      </Card>
      <Card onPress={onMove} testID="ps-meet" accessibilityLabel={meet ? 'Meet date, move' : 'Add a meet'}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <Text variant="body">{meet ? 'Meet date' : 'Add a meet'}</Text>
          <Text variant="caption" tone="muted" testID="ps-meet-value">{meet ? `${fmtDay(s.meet)} · Move ›` : 'Peak for a date ›'}</Text>
        </View>
      </Card>
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }}>
        {meet ? 'Changing days or the meet date reshapes the weeks left. Weeks done stay as they are.' : 'Changing days reshapes the weeks left. Weeks done stay as they are.'}
      </Text>
    </Page>
  );
}

// Move date (09) / Add a meet: pick the date, see the plan before and after, Rebuild plan.
function MoveDate({ spec, today, onBack, onRebuild }) {
  const t = useTheme();
  const c = t.colors;
  const L = t.layout;
  const adding = spec.kind !== 'meet';
  const [meet, setMeet] = useState(adding ? defaultMeet(today) : spec.meet);
  const v = movePreview(spec, meet, today);
  const dow = (new Date(meet + 'T00:00:00Z').getUTCDay() + 6) % 7;
  return (
    <Page
      back="Plan settings"
      onBack={onBack}
      title={adding ? 'Add a meet' : 'Move meet date'}
      testID="move-page"
      footer={
        <>
          <GoButton label="Rebuild plan" icon={null} size="lg" disabled={!v.changed} onPress={() => onRebuild(meet)} testID="move-rebuild" />
          <Pressable onPress={onBack} accessibilityRole="button" testID="move-cancel" style={{ minHeight: 44, marginTop: 4, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="body" tone="muted">Cancel</Text>
          </Pressable>
        </>
      }
    >
      <Card>
        <Text variant="caption" tone="muted">{adding ? 'Meet date' : 'Meet moved'}</Text>
        <Text variant="heading" style={{ marginTop: 8 }} testID="move-dates">
          {adding ? `${fmtDay(meet)} · ${weeksOut(today, meet)} wk` : v.changed ? `${fmtDay(spec.meet)} → ${fmtDay(meet)}` : fmtDay(meet)}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Pick label="− 1 week" on={false} onPress={() => setMeet(shiftMeet(meet, -1, today))} testID="move-minus" flex />
          <Pick label="+ 1 week" on={false} onPress={() => setMeet(shiftMeet(meet, 1, today))} testID="move-plus" flex />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {[4, 5, 6].map((d) => (
            <Pick key={d} label={DOW[d]} on={dow === d} onPress={() => setMeet(setMeetDay(meet, d, today))} testID={`move-dow-${d}`} flex />
          ))}
        </View>
      </Card>
      <Card testID="move-preview">
        <Bars label={`${adding ? "Now" : "Before"} · ${v.before.length} weeks`} bars={v.before} meet={!adding} />
        <View style={{ height: L.edge }} />
        <Bars label={`After · ${v.after.length} weeks`} bars={v.after} meet testID="move-after" />
      </Card>
      <View style={{ paddingHorizontal: 8, gap: 4 }} testID="move-lines">
        {v.lines.map((x) => (
          <Text key={x} variant="caption" tone="muted">{x}</Text>
        ))}
      </View>
    </Page>
  );
}

function Bars({ label, bars, meet, testID }) {
  const t = useTheme();
  const c = t.colors;
  const H = 64;
  const many = bars.length > 14;
  const h = (p) => (p ? Math.max(6, ((Math.min(100, p) - 60) / 40) * H) : 4);
  return (
    <View testID={testID}>
      <Text variant="label" tone="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: many ? 2 : 4, height: H, marginTop: 12 }}>
        {bars.map((b) => (
          <View key={b.n} style={{ flex: 1, height: h(b.pct), borderRadius: many ? 3 : 6, backgroundColor: b.state === 'done' ? c.text : b.state === 'now' ? c.accent : '#3A3A38' }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
        <Text variant="label" tone="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>Week 1</Text>
        <Text variant="label" tone="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>{meet ? 'Meet' : `Week ${bars.length}`}</Text>
      </View>
    </View>
  );
}

// Your programs (34): Kinbar's plan running, your paused programs (tap to switch back),
// + Create a new program, and build a fresh Kinbar plan. Switching deletes nothing.
function SwitchSheet({ coach, today, onClose, onResume, onCreate, onRebuild }) {
  const t = useTheme();
  const c = t.colors;
  const L = t.layout;
  const insets = useSafeAreaInsets();
  const m = switchModel(coach, today);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={onClose} accessibilityLabel="Close" testID="switch-dim" />
      <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: L.edge, paddingTop: L.edge, paddingBottom: insets.bottom + L.edge, gap: L.between }} testID="switch-sheet">
        <Text variant="heading">Your programs</Text>
        <Card style={{ borderWidth: 2, borderColor: c.text }} testID="switch-now">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{m.now.name}</Text>
              <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{m.now.meta}</Text>
            </View>
            <Pill>Running</Pill>
          </View>
        </Card>
        {m.paused.map((x) => (
          <Card key={x.pid} onPress={() => onResume(x.pid)} testID={`switch-${x.pid}`} accessibilityLabel={`Switch to ${x.name}`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>{x.name}</Text>
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{x.when}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
            </View>
          </Card>
        ))}
        <Card onPress={onCreate} testID="switch-create" accessibilityLabel="Create a new program">
          <Text variant="body">+ Create a new program</Text>
        </Card>
        <Card onPress={onRebuild} testID="switch-rebuild" accessibilityLabel="Build a new Kinbar plan">
          <Text variant="body">Build a new Kinbar plan</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>Starts setup again. Your lifts and history stay.</Text>
        </Card>
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>Switching doesn't delete anything.</Text>
      </View>
    </Modal>
  );
}
