import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Pop } from '../components/Pop';
import { Card, Down, Line, Push, ROW_PRESS } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { C, EASE, T } from '../onboard/parts';
import { DAYS, dow } from '../home/lifts';
import { shortD } from '../onboard/model';
import { LiftPop, swapAsk } from '../program/LiftPop';
import { rowName as showName, useStill } from '../workout/TabCards';
import { Top } from '../workout/LogSheets';
import { MAX_SETS, MIN_SETS, secondOptions } from './edits';
import { addEdits, editsPatch } from './settings';
import { asEdits, draftDay, push } from './dayDraft';
import { Fold, Page, Quiet, Rise, Steps, WeightBox } from './parts';
import { buildSpec } from './view';

// Edit a day, from the interactive design: sets on every lift, swap the second lift or an accessory,
// your own weight on an accessory, add and remove. The competition lifts stay. Nothing is saved
// until you leave; then one question: from now on, or just this day.
const IN = { from: { opacity: 0, transform: [{ translateY: -12 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

// A row that folds away before it is taken out.
function Leaving({ gone, onGone, fresh, children }) {
  const still = useStill();
  const h = useRef(0);
  const [z, setZ] = useState(null);
  useEffect(() => {
    if (!gone) return undefined;
    if (still || !h.current) {
      onGone();
      return undefined;
    }
    setZ(h.current);
    let f = requestAnimationFrame(() => { f = requestAnimationFrame(() => setZ(0)); });
    const x = setTimeout(onGone, 280);
    return () => { cancelAnimationFrame(f); clearTimeout(x); };
  }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View
      onLayout={(e) => { if (z == null) h.current = e.nativeEvent.layout.height; }}
      style={[{ marginHorizontal: -16, paddingHorizontal: 16, overflow: 'hidden' }, z == null ? null : { height: z, opacity: z ? 1 : 0, transitionProperty: ['height', 'opacity'], transitionDuration: 240, transitionTimingFunction: EASE }, fresh && !still && !gone ? { animationName: IN, animationDuration: 320, animationTimingFunction: EASE } : null]}
    >
      {children}
    </Animated.View>
  );
}

function LiftRow({ l, first, open, gone, onGone, fresh, tight, unit, step, auto, onOpen, onSets, onSwap, onRemove, onKg, box }) {
  const id = `de-${l.n}`;
  const name = showName(l.n);
  const words = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tight ? 4 : 8 }}>
        <T s={16} w={600} num="proportional" style={{ flexShrink: 1 }}>{name}</T>
        {l.comp ? null : <Down open={open} />}
      </View>
      <T c={C.soft} testID={`${id}-line`}>{l.line}</T>
    </>
  );
  const col = { flex: 1, minHeight: 60, justifyContent: 'center', paddingVertical: 8 };
  return (
    <Leaving gone={gone} onGone={onGone} fresh={fresh}>
      {first ? null : <Line />}
      <View ref={box} collapsable={false} testID={id}>
        <View style={{ minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: tight ? 4 : 8 }}>
          {l.comp ? <View style={col}>{words}</View> : <Pressable onPress={() => { buzz(10); onOpen(l.n); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${name}, ${l.line}`} testID={`${id}-open`} style={col}>{words}</Pressable>}
          <Steps text={`${l.sets} × ${l.reps}`} wide={tight ? 48 : 56} less={l.sets > MIN_SETS} more={l.sets < MAX_SETS} onStep={(d) => onSets(l, d)} name={name} unit="set" prefix={id} tight={tight} />
        </View>
        {l.comp ? null : (
          <Fold open={open}>
            <View style={{ paddingBottom: 16 }}>
              {l.slot === 'acc' && open ? <WeightBox value={l.w} auto={auto} unit={unit} name={name} step={step} from={step} onSet={(v) => onKg(l, v)} /> : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Quiet label="Swap" onPress={() => onSwap(l)} testID={`${id}-swap`} style={{ flex: 1 }} />
                {l.slot === 'acc' ? <Quiet label="Remove" onPress={() => onRemove(l)} testID={`${id}-remove`} style={{ flex: 1 }} /> : null}
              </View>
            </View>
          </Fold>
        )}
      </View>
    </Leaving>
  );
}

// day: { week, k, W, now, here, name }. onLeave(then) is set as the way out for Back and the phone's
// own Back button. onStart(at, asked): start this day's session.
export function DayEdit({ coach, data, store, clock, day, fly, guard, say, hush, onBack, onStart }) {
  const { width, height } = useWindowDimensions();
  const tabs = useTabSpace();
  const still = useStill();
  const [draft, setDraft] = useState([]);
  const [open, setOpen] = useState(null);
  const [ask, setAsk] = useState(null); // what the lift pop-up is for
  const [fresh, setFresh] = useState([]);
  const [going, setGoing] = useState(null); // the lift folding away
  const [warn, setWarn] = useState(null); // taper week: what waits for "Add anyway"
  const [leave, setLeave] = useState(null); // "Keep these changes?": where to go after
  const okd = useRef(false);
  const pop = useRef(null);
  const scroll = useRef(null);
  const at = useRef(0);
  const boxes = useRef({});
  const live = !!coach.liveSess();
  const m = useMemo(() => draftDay(coach, clock, day, draft), [coach, data, clock, day, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => buildSpec(coach.__data().profile.plan), [coach, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const w = plan.weeks[day.week - 1];
  const date = w.days.find((d) => d.k === day.k).date;
  const taper = plan.kind === 'meet' && w.phase === 'taper';
  const last = day.week === plan.weeks.length;
  const auto = useMemo(() => {
    const l = open && m.lifts.find((x) => x.n === open);
    return l && l.slot === 'acc' ? m.auto(open) : null;
  }, [m, open]);

  const risky = (go) => (taper && !okd.current ? setWarn({ go }) : go());
  const put = (more) => setDraft((d) => [].concat(more).reduce(push, d));
  const undo = (was) => () => { hush(); setDraft(was); };
  const sets = (l, d) => {
    const go = () => put({ op: 'sets', lift: l.n, sets: Math.max(MIN_SETS, Math.min(MAX_SETS, l.sets + d)) });
    if (d > 0) risky(go);
    else go();
  };
  const remove = (l) => {
    setGoing(l.n);
    setOpen(null);
  };
  const removed = (l) => {
    setGoing(null);
    const was = draft;
    put({ op: 'remove', lift: l.n });
    say(`${showName(l.n)} removed`, undo(was));
  };
  const has = m.lifts.map((l) => l.n);
  const swap = (l) => {
    const kin = l.slot === 'second' ? secondOptions(l).map((o) => o.n).filter((n) => !has.includes(n)) : [];
    setAsk({ ...swapAsk(coach, l.n, { has }), ...(kin.length ? { only: kin } : null), lift: l.n });
  };
  const picked = (v) => {
    const was = draft;
    const from = ask.lift;
    setAsk(null);
    setOpen(null);
    if (from) {
      if (v === from || has.includes(v)) return;
      put({ op: 'swap', lift: from, n: v });
      setFresh([v]);
      say(`${showName(v)} instead of ${showName(from)}`, undo(was));
      return;
    }
    const list = v.filter((n) => !has.includes(n));
    if (!list.length) return;
    risky(() => {
      put(list.map((n) => ({ op: 'add', n })));
      setFresh(list);
      say(list.length > 1 ? `${list.length} lifts added` : `${showName(list[0])} added`, undo(was));
    });
  };
  const unfold = (n) => {
    setOpen((o) => (o === n ? null : n));
    if (open === n) return;
    // What unfolded under the dock or the tab bar comes up.
    setTimeout(() => {
      const b = boxOf(boxes.current[n] || {}, 0);
      const over = b ? b.y + b.h + 12 - (height - tabs - (dock ? 50 : 0)) : 0;
      if (over > 0 && scroll.current) scroll.current.scrollTo({ y: at.current + over, animated: !still });
    }, still ? 0 : 300);
  };

  // ---------- leaving ----------
  const keep = (scope, go) => {
    const was = (coach.__data().profile.plan || {}).edits || [];
    store.putProfile(addEdits(coach, asEdits(draft, day, scope)));
    setDraft([]);
    go(scope === 'on' ? 'Saved from now on' : day.now ? 'Saved for today' : 'Saved for this day', () => store.putProfile(editsPatch(coach, was)));
  };
  const out = (go) => {
    if (!m.dirty) go();
    else if (last) keep('today', go);
    else setLeave({ go });
  };
  guard.current = () => { out(onBack); };
  useEffect(() => () => { guard.current = null; }, [guard]);
  const begin = (b) => out(() => onStart(b ? { button: b } : null));
  const train = day.here && !day.now && !live && !m.dirty;
  const dock = day.now && !live ? (
    <Push key="go" top={0} label="Start session" onPress={begin} testID="de-start" />
  ) : m.dirty ? (
    <Rise key="done"><Push top={0} label="Done" onPress={() => out(onBack)} testID="de-done" /></Rise>
  ) : train ? (
    <Push key="instead" top={0} lime={false} label="Train today instead" onPress={begin} testID="de-start" />
  ) : null;

  return (
    <View style={{ flex: 1 }} collapsable={false}>
      <Page back="Plan" onBack={() => guard.current()} title={day.name} sub={day.now ? 'Today' : `${DAYS[dow(date)]}, ${shortD(date)}`} top={24} fly={fly} dock={dock} testID="day-edit" scroll={scroll} onScroll={(e) => { at.current = e.nativeEvent.contentOffset.y; }}>
        <Card style={{ paddingVertical: 0, overflow: 'hidden' }}>
          {m.lifts.map((l, i) => (
            <LiftRow
              key={l.n}
              l={l}
              first={!i}
              open={open === l.n}
              gone={going === l.n}
              onGone={() => removed(l)}
              fresh={fresh.includes(l.n)}
              tight={width <= 340}
              unit={coach.unit()}
              step={coach.unit() === 'kg' ? 2.5 : 5}
              auto={open === l.n ? auto : null}
              onOpen={unfold}
              onSets={sets}
              onSwap={swap}
              onRemove={remove}
              onKg={(x, v) => put({ op: 'kg', lift: x.n, v })}
              box={(boxes.current[l.n] = boxes.current[l.n] || React.createRef())}
            />
          ))}
          <Pressable onPress={() => { buzz(10); setAsk({ title: 'Add lifts', has }); }} accessibilityRole="button" testID="de-add" style={({ pressed }) => ({ minHeight: 52, marginHorizontal: -16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: pressed ? ROW_PRESS : 'transparent' })}>
            {m.lifts.length ? <Line /> : null}
            <Svg width={16} height={16} viewBox="0 0 16 16"><Path d="M8 2v12M2 8h12" stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg>
            <T w={600}>Add lifts</T>
          </Pressable>
        </Card>
      </Page>
      <LiftPop ask={ask} coach={coach} data={data} onPick={picked} onClose={() => setAsk(null)} />
      {warn ? (
        <Pop ref={pop} label="It’s taper week" onClosed={() => setWarn(null)} testID="taper-sheet">
          <Top title="It’s taper week" onClose={() => pop.current.close()} />
          <T c={C.soft} style={{ marginTop: 4 }}>Extra work now can leave you tired on meet day.</T>
          <Push top={24} label="Keep it light" onPress={() => pop.current.close()} testID="taper-keep" />
          <Push top={8} lime={false} label="Add anyway" onPress={() => pop.current.close(() => { okd.current = true; warn.go(); })} testID="taper-add" />
        </Pop>
      ) : null}
      {leave ? (
        <Pop ref={pop} label="Keep these changes?" onClosed={() => setLeave(null)} testID="keep-sheet">
          <Top title="Keep these changes?" onClose={() => pop.current.close()} />
          <Push top={12} label="Keep from now on" onPress={() => pop.current.close(() => keep('on', leave.go))} testID="keep-on" />
          <Push top={8} lime={false} label={day.now ? 'Just today' : 'Just this day'} onPress={() => pop.current.close(() => keep('today', leave.go))} testID="keep-today" />
          <Pressable onPress={() => pop.current.close(() => { setDraft([]); leave.go(); })} accessibilityRole="button" testID="keep-drop" style={{ height: 44, marginTop: 8, alignItems: 'center', justifyContent: 'center' }}>
            <T w={600} c={C.soft}>Discard changes</T>
          </Pressable>
        </Pop>
      ) : null}
    </View>
  );
}
