import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Text, deltaColor } from '../components';
import { tap } from '../device/haptics';
import { fmtDay } from '../setup/model';
import { againPatch, resumePlanPatch } from '../program/plans';
import { afterMeetPatch, ownMeetDone, pickUpPatch } from './life';
import { Modal } from '../components/Modal';

// The card that stands in for "Up next" when the plan needs something first or the week is
// different (life.js lifeModel): Welcome back (19), How did the meet go (20), Recovery week
// (29), and the next block when one ends (14). Used on Home and on the Workout tab.
export function LifeCard({ life, coach, store, today, hero, onStart, onPage, onAsk, testID = 'life-card' }) {
  const t = useTheme();
  const c = t.colors;
  const [pick, setPick] = useState('stay');
  if (life.kind === 'done') return <DoneCard life={life} coach={coach} store={store} onPage={onPage} testID={testID} />;
  if (life.kind === 'ask') {
    return (
      <Card testID={testID}>
        <Cap>{fmtDay(life.meet)}</Cap>
        <Text variant="title" style={{ marginTop: t.space.sm }}>How did the meet go?</Text>
        <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>{life.own ? 'Log it to update your maxes.' : "Log it and Kinbar sets up what's next."}</Text>
        <GoButton label="Tell Kinbar" icon={null} onPress={onAsk} testID="life-ask" style={{ marginTop: t.space.lg }} />
      </Card>
    );
  }
  if (life.kind === 'block') {
    return (
      <Card testID={testID}>
        <Cap>{life.ended === 'Recovery' ? 'After the meet' : 'Off-season'}</Cap>
        <Text variant="title" style={{ marginTop: t.space.sm }} testID="life-block-title">{life.ended === 'Recovery' ? 'Recovery week done' : `${life.ended} block done`}</Text>
        <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>{`Suggested next: ${life.next}.`}</Text>
        <GoButton label="Pick your next block" icon={null} onPress={() => onPage('next')} testID="life-next" style={{ marginTop: t.space.lg }} />
      </Card>
    );
  }
  if (life.kind === 'meetday' || life.kind === 'ready') {
    const on = life.kind === 'meetday';
    return (
      <Card testID={testID}>
        <Cap>{on ? fmtDay(life.meet) : 'Meet week'}</Cap>
        <Text variant="title" style={{ marginTop: t.space.sm }} testID="life-meet-title">{on ? 'Meet day' : 'Training done'}</Text>
        <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>{on ? 'No session today. Your attempts are ready.' : `Rest up until your meet on ${fmtDay(life.meet)}.`}</Text>
        <GoButton label="See my attempts" icon={null} onPress={() => onPage('attempts')} testID="life-attempts" style={{ marginTop: t.space.lg }} />
      </Card>
    );
  }
  if (life.kind === 'rest' || life.kind === 'recovery') {
    const rest = life.kind === 'rest';
    return (
      <>
        <Card testID={testID}>
          <Cap>After the meet</Cap>
          <Text variant="title" style={{ marginTop: t.space.sm }} testID="life-recovery-title">{rest ? 'Rest up' : life.done ? 'Recovery done' : 'Recovery week'}</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>
            {rest ? `No sessions for now. Your recovery week starts ${fmtDay(life.from)}.` : life.done ? 'All 3 easy sessions are in. Rest until your next block.' : '3 easy sessions. Comp lifts around 60%, nothing above RPE 7. Let your joints and back recover.'}
          </Text>
          {!rest && !life.done && hero && hero.kind === 'today' ? (
            <>
              <Cap style={{ marginTop: t.space.lg }}>{hero.doneLine ? 'Done today' : 'Up next'}</Cap>
              <Text variant="bodyStrong" style={{ marginTop: t.space.xs }}>{hero.name}</Text>
              {hero.doneLine ? null : <GoButton label="Start" onPress={onStart} testID="life-start" style={{ marginTop: t.space.lg }} />}
            </>
          ) : null}
        </Card>
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <Text variant="body" style={{ flexShrink: 1 }}>Then pick your next block</Text>
            <Text variant="caption" tone="muted" testID="life-then">{fmtDay(life.then)}</Text>
          </View>
          <Pressable onPress={() => { tap(); onPage('next'); }} accessibilityRole="button" testID="life-skip" style={{ minHeight: 44, marginTop: t.space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="body" tone="muted">{life.done ? 'Pick it now' : 'Skip recovery'}</Text>
            <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
          </Pressable>
        </Card>
      </>
    );
  }
  // missed
  const wk = pick === 'up' && life.pickUp ? life.pickUp : life.week;
  const lighter = life.light ? ' Weights start a little lighter for the first session.' : '';
  const meetLine = life.meet ? (life.light ? ' Peak and Taper stay as planned.' : ` ${life.block} stays as planned.`) : '';
  const Option = ({ k, title, text }) => {
    const on = pick === k;
    return (
      <Pressable
        onPress={() => { tap(); setPick(k); }}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${title}. ${text}`}
        testID={`life-${k}`}
        style={{ marginTop: t.space.md, borderRadius: 16, padding: t.space.lg, backgroundColor: c.surfaceAlt, borderWidth: 2, borderColor: on ? c.text : 'transparent' }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="bodyStrong">{title}</Text>
          {on ? <Ionicons name="checkmark" size={20} color={c.text} /> : null}
        </View>
        <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>{text}</Text>
      </Pressable>
    );
  };
  return (
    <Card testID={testID}>
      <Cap>Welcome back</Cap>
      <Text variant="title" style={{ marginTop: t.space.sm }} testID="life-missed">{`You missed ${life.missed} days`}</Text>
      <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }}>
        {life.meet ? `Your meet is still ${fmtDay(life.meet)}. Here's how you get back in.` : "Here's how you get back in."}
      </Text>
      <Option k="stay" title="Stay on schedule" text={`Back in at week ${life.week}, this week.${lighter}${meetLine}`} />
      {life.pickUp ? <Option k="up" title="Pick up where you left off" text={`Back to week ${life.pickUp}. The rest of the plan moves later.${lighter}`} /> : null}
      {life.meet ? <Text variant="caption" tone="muted" style={{ marginTop: t.space.md }}>Your meet date is fixed, so the plan can't wait.</Text> : null}
      <GoButton
        label={`Back in at week ${wk}`}
        icon={null}
        onPress={() => store.putProfile((pick === 'up' && pickUpPatch(coach, today, life.last)) || { backAt: life.last })}
        testID="life-back"
        style={{ marginTop: t.space.lg }}
      />
    </Card>
  );
}

// Your own program is finished (40, bento): what it did, then back to Kinbar's plan, run it
// again, or pick another.
function DoneCard({ life, coach, store, onPage, testID }) {
  const t = useTheme();
  const c = t.colors;
  const [pick, setPick] = useState('kin');
  const diff = life.from && life.to ? life.to - life.from : 0;
  const opts = [
    ['kin', life.kin ? "Back to Kinbar's plan" : 'Get a Kinbar plan', life.kin ? life.kin.line : 'Blocks planned for you, or a peak for your meet.'],
    ['again', 'Run it again', "Week 1 with today's maxes."],
  ];
  const go = async () => {
    if (pick === 'again') return store.putProfile(againPatch(coach));
    if (!life.kin) return onPage('setup');
    return store.putProfile(resumePlanPatch(coach, life.kin.pid));
  };
  return (
    <>
      <Card testID={testID}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Cap style={{ flexShrink: 1 }}>{`${life.name} · done`}</Cap>
          <Cap>{`${life.weeks} of ${life.weeks} wk`}</Cap>
        </View>
        <Text variant="title" style={{ marginTop: t.space.sm }} testID="life-done-title">Program finished</Text>
        <Text variant="caption" tone="muted" style={{ marginTop: t.space.xs }} testID="life-done-line">
          {`${life.sessions} session${life.sessions === 1 ? '' : 's'}`}
          {life.from && life.to ? ` · est. total ${life.from} → ` : ''}
          {life.from && life.to ? <Text variant="caption" style={{ color: deltaColor(t, diff) }}>{`${life.to} ${life.unit}`}</Text> : null}
        </Text>
      </Card>
      <Cap style={{ marginTop: 4, paddingHorizontal: 8 }}>What next?</Cap>
      {opts.map(([k, title, text]) => <Radio key={k} on={pick === k} title={title} text={text} onPress={() => setPick(k)} testID={`life-done-${k}`} />)}
      <Card onPress={() => onPage('programs')} accessibilityLabel="Pick another program" testID="life-done-other" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="body">Pick another program</Text>
        <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
      </Card>
      <GoButton label="Continue" icon={null} size="lg" onPress={go} testID="life-done-go" />
    </>
  );
}

// One choice in a list: white outline and dot when picked (render bento-resume.png).
export function Radio({ on, title, text, onPress, testID }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${title}. ${text}`}
      testID={testID}
      style={{ minHeight: 64, borderRadius: 24, padding: 16, backgroundColor: c.surface, borderWidth: 2, borderColor: on ? c.text : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{text}</Text>
      </View>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? c.text : c.textMuted }} />
    </Pressable>
  );
}

// "How did it go?" (20) the day after the meet: log results, didn't compete, or it moved.
export function MeetAskSheet({ coach, store, today, meet, own, onPage, onClose }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const [pick, setPick] = useState('results');
  const opts = [
    ['results', 'Log my results', '9 attempts, total, DOTS and IPF GL'],
    ['none', "I didn't compete", 'Scratched or skipped. No results needed.'],
    ['move', 'The meet moved', own ? 'Set the new date in your program' : 'Set the new date and the plan rebuilds'],
  ];
  const go = async () => {
    onClose();
    if (pick === 'none') await store.putProfile(own ? ownMeetDone(coach) : afterMeetPatch(coach, today));
    else onPage(own && pick === 'move' ? 'edit' : pick);
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={onClose} accessibilityLabel="Close" testID="ask-dim" />
      <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: t.layout.edge, paddingTop: t.layout.edge, paddingBottom: insets.bottom + t.layout.edge, gap: t.layout.between }} testID="ask-sheet">
        <Cap>{fmtDay(meet)}</Cap>
        <Text variant="title" accessibilityRole="header">How did your meet go?</Text>
        {opts.map(([k, title, text]) => (
          <Card key={k} onPress={() => setPick(k)} accessibilityLabel={`${title}${pick === k ? ', selected' : ''}`} testID={`ask-${k}`} style={{ borderWidth: 2, borderColor: pick === k ? c.text : 'transparent' }}>
            <Text variant="bodyStrong">{title}</Text>
            <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{text}</Text>
          </Card>
        ))}
        <Text variant="caption" tone="muted">{own ? 'Results or not, your program carries on.' : 'Results or not, next comes a recovery week, then you pick your next block.'}</Text>
        <GoButton label="Continue" icon={null} size="lg" onPress={go} testID="ask-go" />
      </View>
    </Modal>
  );
}
