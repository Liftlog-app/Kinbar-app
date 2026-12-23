import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Card, GoButton, Pill, Text } from '../components';
import { useTabSpace } from '../navigation/GlassTabBar';
import { PlanSetup, Pick } from '../setup/PlanSetup';
import { COMP_CHOICES, DOW, LENGTHS, fmtDay, nextMeet, setMeetDay, setupPatch, shiftMeet } from '../setup/model';
import { DEFAULT_COMP } from './meet';
import { weeksOut } from './rules';
import { PlanScreen } from './PlanScreen';
import { Advanced } from './Advanced';
import { DayEdit } from './DayEdit';
import { blockNow, changePatch, defaultMeet, movePreview, nextBlockModel, switchModel } from './settings';
import { bentoModel } from '../home/bento';
import { resumePlanPatch } from '../program/plans';
import { afterMeetPatch, lifeModel } from './life';
import { planOf } from './view';
import { AttemptsScreen, ResultsScreen } from '../meet/MeetScreens';

// Kinbar's plan and the pages off it: Meet / Block plan (08 / 32) → ⚙ Plan settings (26 / 36)
// → Move date (09) or Add a meet, or (off-season) End block early → Next block (14);
// title ⌄ → Your programs sheet (34).
export function PlanFlow({ coach, store, today, start, onBack, onDay }) {
  const [page, setPage] = useState(start || 'plan');
  const [day, setDay] = useState(null); // { week, k, now } the day open in Edit a day
  const own = !planOf(coach.__data().profile || {}); // one of your own programs is running
  const [sheet, setSheet] = useState(own);
  const [setup, setSetup] = useState(false);
  const pr = coach.__data().profile || {};
  const put = (patch) => store.putProfile(patch);

  // Opened straight on a page (from Home or a card): Back leaves the plan.
  const up = (to) => (start === page ? onBack() : setPage(to));
  const life = own ? null : lifeModel(coach, today);

  let body;
  if (own) body = <View style={{ flex: 1 }} />;
  else if (page === 'settings') body = <PlanSettings coach={coach} today={today} onBack={() => setPage('plan')} onMove={() => setPage('move')} onEnd={() => setPage('next')} onAdvanced={() => setPage('advanced')} onChange={(ch) => put(changePatch(coach, ch, today))} />;
  else if (page === 'advanced') body = <Advanced coach={coach} today={today} Page={Page} onBack={() => setPage('settings')} onChange={(ch) => put(changePatch(coach, ch, today))} onProfile={put} />;
  else if (page === 'next') {
    body = (
      <NextBlock
        coach={coach}
        today={today}
        ended={life && life.kind === 'block' ? life.ended : null}
        back={start === 'next' ? 'Workout' : 'Plan settings'}
        onBack={() => up('settings')}
        onPrograms={() => setSheet(true)}
        onMeet={() => setPage('move')}
        onStart={async (k) => {
          await put(changePatch(coach, { next: k }, today));
          setPage('plan');
        }}
      />
    );
  }
  else if (page === 'move') {
    body = (
      <MoveDate
        spec={pr.plan}
        today={today}
        back={start === 'move' ? 'Workout' : 'Plan settings'}
        onBack={() => up('settings')}
        onRebuild={async (meet) => {
          await put(changePatch(coach, { kind: 'meet', meet }, today));
          setPage('plan');
        }}
      />
    );
  } else if (page === 'day' && day) {
    body = <DayEdit coach={coach} store={store} week={day.week} dayK={day.k} Page={Page} onBack={() => setPage('plan')} onStart={day.now && onDay ? () => onDay(day.k) : null} />;
  } else if (page === 'attempts') body = <AttemptsScreen coach={coach} store={store} today={today} meet={pr.plan.meet} Page={Page} onBack={() => up('plan')} />;
  else if (page === 'results') {
    body = (
      <ResultsScreen
        coach={coach}
        store={store}
        today={today}
        meet={pr.plan.meet}
        Page={Page}
        onBack={() => up('plan')}
        onSaved={async () => {
          // Logged on or after meet day: the recovery week is next (29).
          if (today < pr.plan.meet) return setPage('plan');
          // Leave this page first: the new plan has no meet for it to show.
          onBack('Meet saved.');
          return put(afterMeetPatch(coach, today));
        }}
      />
    );
  } else {
    body = (
      <PlanScreen
        coach={coach}
        today={today}
        onBack={onBack}
        onDay={(d) => {
          // A workout already under way on that day opens instead: its sets belong to the lifts it started with.
          if (d.now && Object.values(coach.__data().sessions || {}).some((x) => x && x.live && x.s === d.k)) return onDay(d.k);
          setDay(d);
          return setPage('day');
        }}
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
          onClose={() => (own ? onBack() : setSheet(false))}
          onResume={async (pid) => {
            setSheet(false);
            const patch = resumePlanPatch(coach, pid);
            if (patch) await put(patch);
            onBack();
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
          onClose={() => (own ? onBack() : setSetup(false))}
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
function PlanSettings({ coach, today, onBack, onMove, onEnd, onAdvanced, onChange }) {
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
      <Card onPress={onAdvanced} testID="ps-advanced" accessibilityLabel="Advanced: blocks and targets">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <Text variant="body">Advanced</Text>
          <Text variant="caption" tone="muted">Blocks, targets ›</Text>
        </View>
      </Card>
      {meet ? null : <EndRow spec={s} today={today} onPress={onEnd} />}
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }}>
        {meet ? 'Changing days or the meet date reshapes the weeks left. Weeks done stay as they are.' : 'Changing days reshapes the weeks left. Weeks done stay as they are.'}
        {(s.edits || []).length ? ' Changing days also clears your day edits.' : ''}
      </Text>
    </Page>
  );
}

function EndRow({ spec, today, onPress }) {
  const b = blockNow(spec, today);
  return (
    <Card onPress={onPress} testID="ps-end" accessibilityLabel="End block early">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Text variant="body">End block early</Text>
        <Text variant="caption" tone="muted" testID="ps-end-value">{`${b.name} · week ${b.week} of ${b.of} ›`}</Text>
      </View>
    </Card>
  );
}

// Next block (14): pick the block that starts this week. Done weeks stay; weights come from
// today's maxes. Or run one of your programs, or set a meet date instead.
function NextBlock({ coach, today, ended, back, onBack, onPrograms, onMeet, onStart }) {
  const t = useTheme();
  const c = t.colors;
  const pr = coach.__data().profile || {};
  const unit = coach.unit();
  let up = null;
  try {
    const b = bentoModel(coach);
    const seed = ['Squat', 'Bench', 'Deadlift'].reduce((a, k) => a + (+((pr.maxes || {})[k]) || 0), 0);
    if (b.total && seed) up = Math.round((b.total - seed) * 2) / 2;
  } catch (e) {
    up = null;
  }
  const m = nextBlockModel(pr.plan, today, up ? `${up} ${unit}` : null, ended);
  const [pick, setPick] = useState(m.suggested);
  const chosen = m.options.find((o) => o.k === pick);
  return (
    <Page
      back={back}
      onBack={onBack}
      title="Pick your next block"
      testID="next-page"
      footer={<GoButton label={`Start ${chosen.name} block`} icon={null} size="lg" onPress={() => onStart(pick)} testID="nb-start" />}
    >
      <View style={{ gap: 4 }}>
        <Text variant="label" tone="muted">{`Off-season · ${ended ? `${ended} ended` : m.now.name}`}</Text>
        <Text variant="body" tone="muted" testID="nb-line">{m.line}</Text>
      </View>
      {m.options.map((o) => {
        const on = o.k === pick;
        return (
          <Card key={o.k} onPress={() => setPick(o.k)} testID={`nb-opt-${o.k}`} accessibilityLabel={`${o.name}${on ? ', selected' : ''}`} style={on ? { borderWidth: 2, borderColor: c.text } : { borderWidth: 2, borderColor: 'transparent' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? c.text : '#444' }} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{`${o.name} · ${o.weeks} wk`}</Text>
                <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{o.line}</Text>
              </View>
              {o.k === m.suggested ? <Pill>Suggested</Pill> : null}
            </View>
          </Card>
        );
      })}
      <Card>
        <Pressable onPress={onPrograms} accessibilityRole="button" testID="nb-programs" style={{ minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="body">Run one of your programs</Text>
          <Text variant="caption" tone="muted">Your programs ›</Text>
        </Pressable>
        <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
        <Pressable onPress={onMeet} accessibilityRole="button" testID="nb-meet" style={{ minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="body">Or set a meet date</Text>
          <Text variant="caption" tone="muted">Add meet ›</Text>
        </Pressable>
      </Card>
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }}>Weeks you've done stay. The new block starts this week from today's maxes.</Text>
    </Page>
  );
}

// Move date (09) / Add a meet: pick the date, see the plan before and after, Rebuild plan.
const wks = (n) => `${n} week${n === 1 ? '' : 's'}`;
function MoveDate({ spec, today, back, onBack, onRebuild }) {
  const t = useTheme();
  const c = t.colors;
  const L = t.layout;
  const adding = spec.kind !== 'meet';
  const [meet, setMeet] = useState(adding ? defaultMeet(today) : nextMeet(spec.meet, today));
  const v = movePreview(spec, meet, today);
  const dow = (new Date(meet + 'T00:00:00Z').getUTCDay() + 6) % 7;
  return (
    <Page
      back={back}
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
        <Bars label={`${adding ? "Now" : "Before"} · ${wks(v.before.length)}`} bars={v.before} meet={!adding} />
        <View style={{ height: L.edge }} />
        <Bars label={`After · ${wks(v.after.length)}`} bars={v.after} meet testID="move-after" />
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
// and build a fresh Kinbar plan. Switching deletes nothing.
function SwitchSheet({ coach, today, onClose, onResume, onRebuild }) {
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
        <Card onPress={onRebuild} testID="switch-rebuild" accessibilityLabel="Build a new Kinbar plan">
          <Text variant="body">Build a new Kinbar plan</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>Starts setup again. Your lifts and history stay.</Text>
        </Card>
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>Switching doesn't delete anything.</Text>
      </View>
    </Modal>
  );
}
