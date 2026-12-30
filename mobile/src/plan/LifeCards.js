import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card as Block, GoButton, Text } from '../components';
import { boxOf } from '../device/box';
import { buzz, tap } from '../device/haptics';
import { Card, Disc, Label, Line, Push, Row, TapRow, TickMark, deltaInk } from '../home/parts';
import { dayText } from '../home/lifts';
import { num, signed } from '../home/today';
import { OUT4 } from '../onboard/frame';
import { C, Chevron, EASE, T, useStable } from '../onboard/parts';
import { fmtDay } from '../setup/model';
import { againPatch, resumePlanPatch } from '../program/plans';
import { Title, useStill } from '../workout/TabCards';
import { lifeCard } from '../workout/tab';
import { useLand } from '../workout/land';
import { undoOf } from '../workout/edits';
import { useLanding } from './move';
import { afterMeetPatch, ownMeetDone, pickUpPatch } from './life';
import { Modal } from '../components/Modal';

// The card that stands in for the session when the plan needs something first or the week is
// different (life.js lifeModel; the facts come from workout/tab.js). Measured from the interactive
// Workout design; used on Home and on the Workout tab.

const P = (p) => <T c={C.soft} style={{ marginTop: 4 }} {...p} />;
const Top = ({ cap, side, title, text, testID, titleID }) => (
  <>
    <Row style={side ? { minHeight: 20 } : null}>
      <Label numberOfLines={1} style={{ flexShrink: 1 }}>{cap}</Label>
      {side ? <T testID={testID}>{side}</T> : null}
    </Row>
    <Title testID={titleID}>{title}</Title>
    {text ? <P>{text}</P> : null}
  </>
);
// The card itself: dip moves it a little when something lands on it.
const Wrap = ({ dip, box, testID, children }) => (
  <Animated.View style={dip}>
    <Card ref={box} collapsable={false} testID={testID} style={{ overflow: 'hidden' }}>{children}</Card>
  </Animated.View>
);
// Label on the left, value on the right, a hairline between rows.
export function Facts({ rows, top = 12 }) {
  return (
    <View style={{ marginTop: top }}>
      {rows.map(([label, value, id], i) => (
        <View key={label} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {i ? <Line /> : null}
          <T c={C.soft} style={{ flexShrink: 1 }}>{label}</T>
          {typeof value === 'string' ? <T w={600} num="proportional" style={{ flexShrink: 1, textAlign: 'right' }} testID={id}>{value}</T> : value}
        </View>
      ))}
    </View>
  );
}
function GoRow({ title, side, onPress, last, first, testID }) {
  return (
    <TapRow onPress={onPress} h={last ? 52 : 48} accessibilityLabel={side ? `${title}. ${side}` : title} testID={testID} style={{ marginTop: first ? 16 : 0, marginBottom: last ? -16 : 0 }}>
      <T w={600} num="proportional" style={{ flexShrink: 1 }}>{title}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {side ? <T c={C.soft}>{side}</T> : null}
        <Chevron />
      </View>
    </TapRow>
  );
}
// One choice of two: an ink ring and a tick when picked.
function Opt({ on, title, text, onPress, first, testID }) {
  return (
    <Pressable onPress={() => { if (!on) { buzz(10); onPress(); } }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${title}. ${text}`} testID={testID} style={{ marginTop: first ? 12 : 8, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: '#212121' }}>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 16, borderWidth: 2, borderColor: C.ink, opacity: on ? 1 : 0, transitionProperty: 'opacity', transitionDuration: 200, transitionTimingFunction: EASE }} />
      <View style={{ minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <T s={16} w={600} lh={22} style={{ flexShrink: 1 }}>{title}</T>
        <Animated.View style={{ opacity: on ? 1 : 0, transitionProperty: 'opacity', transitionDuration: 150, transitionTimingFunction: EASE }}>
          <Svg width={20} height={20} viewBox="0 0 20 20"><Path d="M4 10.5l4 4 8-9" fill="none" stroke={C.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Animated.View>
      </View>
      <T c={C.soft}>{text}</T>
    </Pressable>
  );
}

// A total that climbs half a kilo at a time and lands. A drop settles without a tick. Each card
// does it once: nothing moves on a later look.
const told = new Set();
function Climb({ id, from, to, play, land, thing, ink, testID }) {
  const still = useStill();
  const [v, setV] = useState(() => (still || told.has(id) || from === to ? to : from));
  useEffect(() => {
    if (still || told.has(id) || from === to) {
      setV(to);
      return undefined;
    }
    if (!play) return undefined;
    told.add(id);
    const d = to - from;
    const n = Math.max(1, Math.min(14, Math.round(Math.abs(d) / 0.5)));
    const ms = 240 + n * (d > 0 ? 110 : 50);
    const jobs = Array.from({ length: n }, (_, i) => setTimeout(() => {
      setV(i === n - 1 ? to : Math.round((from + (d * (i + 1)) / n) * 2) / 2);
      if (d > 0 && i < n - 1) buzz(11);
      if (d > 0 && i === n - 1) land();
    }, 260 + (ms * (i + 1)) / n));
    return () => jobs.forEach(clearTimeout);
  }, [id, from, to, play, still, land]);
  return <Animated.View style={[{ transformOrigin: 'left bottom' }, thing]}><T w={600} num="proportional" c={ink} testID={testID}>{num(v)}</T></Animated.View>;
}

// front: this tab is the one on the screen. say(text, undo): a note with Undo. onWeek(week | null):
// a choice moves the plan bar to that week. onStrike(box): a meet PR has just landed there.
export function LifeCard({ life: L, coach, store, today, hero, front = true, onStart, onPage, say, onWeek, onStrike, testID = 'life-card' }) {
  const life = useMemo(() => {
    try {
      return lifeCard(coach, today, L);
    } catch {
      return L;
    }
  }, [coach, today, L]);
  const [pick, setPick] = useState(life.kind === 'done' ? 'kin' : 'stay');
  const { land, thing, card } = useLand();
  const still = useStill();
  // The attempts travel to their page, and a saved meet total comes back from there.
  const spots = useRef({});
  const spot = (id) => (r) => { spots.current[id] = r; };
  const seeAttempts = () => onPage('attempts', { shots: Object.fromEntries(Object.entries(spots.current).map(([id, r]) => [id, boxOf({ current: r }, width)]).filter(([, b]) => b)) });
  const result = life.kind === 'rest' ? life.result : null;
  const best = !!(result && result.pr > 0);
  const [away, setAway] = useState(false);
  const meetLand = useLand({ up: best ? 1.16 : 1.08 });
  const strike = useRef(0);
  useEffect(() => () => clearTimeout(strike.current), []);
  const total = useLanding('wk-total', {
    on: front && !!(result && result.total),
    onHide: setAway,
    onLand: () => {
      meetLand.land(best ? [70, 40, 35] : 48);
      if (best && onStrike) strike.current = setTimeout(() => onStrike(boxOf(total, width)), 200);
    },
  });
  const o = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    o.set(withTiming(1, { duration: 240, easing: OUT4 }));
  }, [o]);
  const fade = useAnimatedStyle(() => ({ opacity: o.get() }));
  const box = useRef(null);
  const { width } = useWindowDimensions();
  const u = life.unit || coach.unit();
  const put = useCallback((patch) => store.putProfile(patch), [store]);
  const start = useStable((btn) => onStart({ card: boxOf(box, width), button: btn, lime: true }));
  const w = { dip: life.kind === 'rest' ? meetLand.card : card, box, testID };

  const body = () => {
    if (life.kind === 'ask') {
      const none = async () => {
        const patch = life.own ? ownMeetDone(coach) : afterMeetPatch(coach, today);
        const undo = undoOf(coach.__data().profile, patch);
        await put(patch);
        if (say) say('Marked as not competed', () => put(undo));
      };
      return (
        <Wrap {...w}>
          <Top cap={dayText(life.meet)} title="How did the meet go?" text={life.own ? 'Log it to update your maxes.' : 'Log it and Kinbar sets up what’s next.'} />
          <Push label="Log my results" onPress={() => onPage('results')} testID="life-results" />
          <GoRow first title="The meet moved" side="Set a new date" onPress={() => onPage(life.own ? 'edit' : 'move')} testID="life-moved" />
          <GoRow last title="I didn’t compete" side={life.own ? 'Carry on' : life.late ? 'Pick a block' : 'Go to recovery'} onPress={none} testID="life-none" />
        </Wrap>
      );
    }
    if (life.kind === 'block') {
      const rec = life.ended === 'Recovery';
      const d = life.from && life.to ? life.to - life.from : 0;
      return (
        <Wrap {...w}>
          <Top cap={rec ? 'After the meet' : 'Off-season'} side={!rec && life.weeks ? `${life.weeks} of ${life.weeks} weeks` : ''} title={rec ? 'Recovery week done' : `${life.ended} block done`} titleID="life-block-title" />
          <Facts rows={[
            ...(!rec && life.to ? [['Est. total', (
              <View key="t" style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <Climb id={`${today.slice(0, 7)}|${life.ended}|${life.to}`} from={life.from || life.to} to={life.to} play={front} land={land} thing={thing} testID="life-total" />
                <T w={600} num="proportional">{` ${u}`}</T>
                {d ? <T w={600} num="proportional" c={deltaInk(d)} style={{ marginLeft: 4 }} testID="life-total-delta">{signed(d)}</T> : null}
              </View>
            )]] : []),
            ['Suggested next', life.nextWeeks ? `${life.next} · ${life.nextWeeks} week${life.nextWeeks === 1 ? '' : 's'}` : life.next, 'life-next-block'],
          ]} />
          <Push label="Pick your next block" onPress={() => onPage('next')} testID="life-next" />
        </Wrap>
      );
    }
    if (life.kind === 'ready' || life.kind === 'meetday') {
      const on = life.kind === 'meetday';
      const A = life.attempts || [];
      return (
        <Wrap {...w}>
          <Top cap={on ? dayText(life.meet) : 'Meet week'} side={on || !life.days ? '' : `${life.days} day${life.days === 1 ? '' : 's'} to go`} title={on ? 'Meet day' : 'Training done'} titleID="life-meet-title" text={on ? 'No session today. Your attempts are ready.' : `Rest up until your meet on ${dayText(life.meet)}.`} />
          {!A.length ? null : on ? <Attempts list={A} unit={u} spot={spot} /> : <Facts rows={A.map((a) => [`${a[0]} opener`, <View key="v" ref={spot(`${a[0]}|0`)} collapsable={false}><T w={600} num="proportional" testID={`life-opener-${a[0]}`}>{`${num(a[1])} ${u}`}</T></View>])} />}
          <Push label="See my attempts" onPress={seeAttempts} testID="life-attempts" />
        </Wrap>
      );
    }
    if (life.kind === 'rest') {
      const r = life.result;
      return (
        <Wrap {...w}>
          <Top cap="After the meet" title="Rest up" titleID="life-recovery-title" text="No sessions for now." />
          {r ? (
            <View style={{ marginTop: 16 }}>
              <Row style={{ minHeight: 20 }}><Label>Meet total</Label><T>{`${r.good} of 9 good`}</T></Row>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 8 }}>
                <Animated.View style={[{ transformOrigin: 'left bottom' }, meetLand.thing]}>
                  <View ref={total} collapsable={false}><T s={r.total ? 40 : 28} w={800} lh={44} ls={-0.04} style={{ opacity: away ? 0 : 1 }} testID="life-meet-total">{r.total ? num(r.total) : 'No total'}</T></View>
                </Animated.View>
                {r.total ? <T s={12} w={600} lh={17} c={C.mute} num="proportional" style={{ marginLeft: 4 }}>{r.unit || u}</T> : null}
              </View>
              {r.pr > 0 ? <T w={600} num="proportional" c={C.gain} style={{ marginTop: 8 }}>{`+${num(r.pr)} ${r.unit || u} meet PR`}</T> : null}
            </View>
          ) : null}
          <Facts rows={[['Recovery week starts', dayText(life.from), 'life-from'], ['Your next block', dayText(life.then), 'life-then']]} />
          {r ? <GoRow title="Meet results" side="See or edit" onPress={() => onPage('results')} testID="life-see-results" /> : null}
          <GoRow last title="Skip recovery" side="Pick a block" onPress={() => onPage('next')} testID="life-skip" />
        </Wrap>
      );
    }
    if (life.kind === 'recovery') {
      if (life.done) {
        return (
          <Wrap {...w}>
            <Row style={{ minHeight: 20 }}><Label>After the meet</Label><T>{life.count ? life.count.count : ''}</T></Row>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Title testID="life-recovery-title">Recovery done</Title>
              <View style={{ width: 24, height: 24, marginTop: 4 }}><Disc /><View style={{ position: 'absolute' }}><TickMark /></View></View>
            </View>
            <P>Rest until your next block.</P>
            <Facts rows={[['Your next block', dayText(life.then), 'life-then']]} />
            <Push lime={false} label="Pick it now" onPress={() => onPage('next')} testID="life-skip" />
          </Wrap>
        );
      }
      // Home only: the Workout tab shows the week itself, with AfterCard under it.
      const up = hero && hero.kind === 'today';
      return (
        <>
          <Wrap {...w}>
            <Top cap="Recovery week" side={life.count ? life.count.count : ''} title={up ? hero.name : 'Recovery week'} titleID="life-recovery-title" text="Easy sessions, nothing above RPE 7." />
            {up && !hero.doneLine ? <Push play label="Start session" onPress={start} testID="life-start" /> : null}
          </Wrap>
          <AfterCard then={life.then} onPage={onPage} />
        </>
      );
    }
    if (life.kind === 'missed') {
      const wk = pick === 'up' && life.pickUp ? life.pickUp : life.week;
      const choose = (k) => {
        setPick(k);
        if (onWeek) onWeek(k === 'up' ? life.pickUp : null);
      };
      return (
        <Wrap {...w}>
          <Top cap="Welcome back" title={`You missed ${life.missed} days`} titleID="life-missed" text={life.meet ? `Your meet is still ${dayText(life.meet)}.` : life.pickUp ? 'No meet to hit, so you choose.' : ''} />
          {life.pickUp ? (
            <>
              <View accessibilityRole="radiogroup" accessibilityLabel="How to get back in">
                <Opt first on={pick === 'stay'} title="Stay on schedule" text={`Back in at week ${life.week}, this week.`} onPress={() => choose('stay')} testID="life-stay" />
                <Opt on={pick === 'up'} title="Pick up where you left off" text={`Back to week ${life.pickUp}. The rest moves later.`} onPress={() => choose('up')} testID="life-up" />
              </View>
              {life.light ? <T c={C.soft} style={{ marginTop: 12 }}>Either way, the first session is a little lighter.</T> : null}
            </>
          ) : <Facts rows={(life.facts || []).map((f) => [f.label, f.value])} />}
          <Push label={`Back in at week ${wk}`} onPress={() => { if (onWeek) onWeek(null); return put((pick === 'up' && pickUpPatch(coach, today, life.last)) || { backAt: life.last }); }} testID="life-back" />
        </Wrap>
      );
    }
    // Your own program is finished: what it did, then what's next.
    const go = () => {
      if (pick === 'again') return put(againPatch(coach));
      if (!life.kin) return onPage('setup');
      return put(resumePlanPatch(coach, life.kin.pid));
    };
    const d = life.from && life.to ? life.to - life.from : 0;
    return (
      <Wrap {...w}>
        <Top cap={life.name} side={`${life.weeks} of ${life.weeks} weeks`} title="Program finished" titleID="life-done-title" text={`${life.sessions} session${life.sessions === 1 ? '' : 's'} in ${life.weeks} weeks`} />
        {life.from && life.to ? (
          <Facts rows={[['Est. total', (
            <View key="t" style={{ flexDirection: 'row', alignItems: 'baseline' }} accessible accessibilityLabel={`Est. total ${life.from} to ${life.to} ${u}`} testID="life-done-line">
              {d ? <T w={600} num="proportional">{`${num(life.from)} to `}</T> : null}
              <Climb id={`own|${life.pid}|${life.to}`} from={life.from} to={life.to} play={front} land={land} thing={thing} ink={d ? deltaInk(d) : C.ink} testID="life-total" />
              <T w={600} num="proportional" c={d ? deltaInk(d) : C.ink}>{` ${u}`}</T>
            </View>
          )]]} />
        ) : null}
        <Label style={{ marginTop: 12 }}>What next?</Label>
        <View accessibilityRole="radiogroup" accessibilityLabel="What next">
          <Opt first on={pick === 'kin'} title={life.kin ? 'Back to Kinbar’s plan' : 'Get a Kinbar plan'} text={life.kin ? life.kin.short || life.kin.line : 'Blocks planned for you, or a peak for your meet.'} onPress={() => setPick('kin')} testID="life-done-kin" />
          <Opt on={pick === 'again'} title="Run it again" text="Week 1 with today’s maxes." onPress={() => setPick('again')} testID="life-done-again" />
        </View>
        <Push label="Continue" onPress={go} testID="life-done-go" />
        <GoRow first last title="Pick another program" onPress={() => onPage('programs')} testID="life-done-other" />
      </Wrap>
    );
  };
  return <Animated.View style={[{ gap: 12 }, fade]}>{body()}</Animated.View>;
}

// Openers, seconds and thirds for meet day.
function Attempts({ list, unit, spot }) {
  const { width } = useWindowDimensions();
  const cell = { width: width < 350 ? 56 : 64, textAlign: 'right' };
  return (
    <View style={{ marginTop: 12 }} testID="life-attempt-table">
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 24 }}>
        <T s={12} c={C.mute} num="proportional" style={{ flex: 1 }}>{unit}</T>
        {['Opener', 'Second', 'Third'].map((h) => <T key={h} s={12} c={C.mute} num="proportional" style={cell} numberOfLines={1}>{h}</T>)}
      </View>
      {list.map(([name, a, b, c]) => (
        <View key={name} accessible accessibilityLabel={`${name}: ${a}, ${b}, ${c} ${unit}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
          <Line />
          <T w={600} num="proportional" style={{ flex: 1 }}>{name}</T>
          {[a, b, c].map((v, i) => (
            <View key={i} style={{ width: cell.width, alignItems: 'flex-end' }}>
              <View ref={spot(`${name}|${i}`)} collapsable={false}>{i ? <T c={C.soft}>{num(v)}</T> : <T s={16} w={700} num="tabular">{num(v)}</T>}</View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// Under the recovery week: what comes after it, and the way past it.
export function AfterCard({ then, onPage }) {
  return (
    <Card style={{ paddingTop: 0, overflow: 'hidden' }} testID="life-after">
      <Facts top={0} rows={[['Then pick your next block', dayText(then), 'life-then']]} />
      <GoRow last title="Skip recovery" side="Pick a block" onPress={() => onPage('next')} testID="life-skip" />
    </Card>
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
          <Block key={k} onPress={() => setPick(k)} accessibilityLabel={`${title}${pick === k ? ', selected' : ''}`} testID={`ask-${k}`} style={{ borderWidth: 2, borderColor: pick === k ? c.text : 'transparent' }}>
            <Text variant="bodyStrong">{title}</Text>
            <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{text}</Text>
          </Block>
        ))}
        <Text variant="caption" tone="muted">{own ? 'Results or not, your program carries on.' : 'Results or not, next comes a recovery week, then you pick your next block.'}</Text>
        <GoButton label="Continue" icon={null} size="lg" onPress={go} testID="ask-go" />
      </View>
    </Modal>
  );
}
