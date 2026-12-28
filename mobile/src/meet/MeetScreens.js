import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { dayText } from '../home/lifts';
import { num } from '../home/today';
import { Card, Down, Label, Line, Push, Unit } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { OUT4 } from '../onboard/frame';
import { C, EASE, T } from '../onboard/parts';
import { clamp01, useMove, usePageMove } from '../plan/move';
import { Choice, Fold, Page } from '../plan/parts';
import { dayNum } from '../plan/rules';
import { weightClass } from '../setup/model';
import { useStill } from '../workout/TabCards';
import { LIFTS, MODE_NAMES, attemptsModel, blankResult, maxesToBeat, other, resultModel, resultPatch, savedResult, stepOf, useWeight as fitted } from './model';
import { Heads, Roll, WeightCell, WeightPad, usePad, useTable } from './WeightPad';

// Attempts and Meet results, from the interactive design. Both are one table of nine weights over
// the number pad in WeightPad.js.
const ORD = ['Opener', '2nd', '3rd'];
const MODES = Object.fromEntries(MODE_NAMES);
const kg = (v) => (v > 0 ? num(v) : '–');
const lowest = (unit) => (unit === 'lb' ? 45 : 20);

// "DOTS and IPF GL": the scores, behind a tap.
function Scores({ title, rows, none, onOpen, testID }) {
  const [open, setOpen] = useState(false);
  return (
    <Card style={{ paddingVertical: 0, marginTop: 12, overflow: 'hidden' }}>
      <Pressable onPress={() => { buzz(10); onOpen(!open); setOpen(!open); }} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={testID} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <T w={600} num="proportional">{title}</T>
        <Down open={open} />
      </Pressable>
      <Fold open={open}>
        <View style={{ paddingBottom: 8 }}>
          {rows.map(([label, value, id]) => (
            <View key={label} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Line />
              <T c={C.soft} num="proportional">{label}</T>
              <T w={600} num="proportional" testID={id}>{value}</T>
            </View>
          ))}
          {none ? <T c={C.soft} num="proportional" style={{ paddingVertical: 12 }}>{none}</T> : null}
        </View>
      </Fold>
    </Card>
  );
}
const NO_BW = 'Add your bodyweight in Settings to see DOTS and IPF GL.';
const score = (v) => (v ? v.toFixed(1) : '–');

// A weight in the table that comes from the card you tapped: it travels from there (shot) to its
// box while the rest of the page fades in around it.
function Travel({ shot, children }) {
  const { width } = useWindowDimensions();
  const { t, out, still } = useMove();
  const me = useRef(null);
  const gap = useSharedValue(null);
  useLayoutEffect(() => {
    if (!shot || still) return;
    const b = boxOf(me, width);
    if (b) gap.set({ x: shot.x + shot.w / 2 - (b.x + b.w / 2), y: shot.y + shot.h / 2 - (b.y + b.h / 2) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => {
    const x = t.get();
    const g = gap.get();
    const o = clamp01(1 - out.get() * 2.4);
    if (x >= 1) return { opacity: o, zIndex: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    if (!g) return { opacity: clamp01((x - 0.3) / 0.5) * o, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    return { opacity: 1, transform: [{ translateX: g.x * (1 - x) }, { translateY: g.y * (1 - x) }, { scale: 0.75 + 0.25 * x }] };
  });
  return <Animated.View ref={me} collapsable={false} style={style}>{children}</Animated.View>;
}

const Warn = () => (
  <Svg width={16} height={16} viewBox="0 0 16 16" style={{ marginTop: 2 }}>
    <Path d="M8 1.8l6.6 11.7H1.4z" fill="none" stroke={C.drop} strokeWidth={1.6} strokeLinejoin="round" />
    <Path d="M8 6.2v3.4M8 11.4v.3" stroke={C.drop} strokeWidth={1.6} strokeLinecap="round" />
  </Svg>
);
const Choose = ({ label, light, onPress, testID }) => (
  <Pressable onPressIn={() => buzz(10)} onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: 22, backgroundColor: light ? C.ink : C.key, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
    <T w={600} num="proportional" c={light ? '#000' : C.ink} numberOfLines={1}>{label}</T>
  </Pressable>
);
// What needs a look, one thing at a time. It stays written while it folds away.
function Flag({ flag, label, onUse, onKeep }) {
  const last = useRef(flag);
  if (flag) last.current = flag;
  const f = last.current;
  return (
    <Fold open={!!flag}>
      {f ? (
        <View style={{ paddingTop: 12, paddingBottom: 4 }} testID={flag ? `att-${label}-flag-${f.i}` : undefined}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Warn />
            <T num="proportional" accessibilityLiveRegion="polite" style={{ flex: 1 }} testID={`att-${label}-flag-text`}>{f.text}</T>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Choose light label={`Use ${num(f.use)}`} onPress={() => flag && onUse(f)} testID={`att-${label}-use-${f.i}`} />
            <Choose label="Keep mine" onPress={() => flag && onKeep(f)} testID={`att-${label}-keep-${f.i}`} />
          </View>
        </View>
      ) : null}
    </Fold>
  );
}

// Safe / Normal / Bold from your maxes and recent top sets; tap a weight to change it. Changes save
// as you go (profile.attempts, for this meet date). shots: where the openers (or all nine) stood on
// the card this page was opened from. ref.shut(): closes the number pad; true when it was open.
export const AttemptsScreen = React.forwardRef(function AttemptsScreen({ coach, store, today, meet, back, onBack, say, shots }, ref) {
  const pr = coach.__data().profile || {};
  const saved = pr.attempts && pr.attempts.meet === meet ? pr.attempts : { meet, mode: 'normal' };
  const m = attemptsModel(coach, today, saved);
  const lifts = Object.fromEntries(m.lifts.map((l) => [l.label, l]));
  const t = useTable();
  const move = usePageMove();
  const still = useStill();
  const { height, width } = useWindowDimensions();
  const tabs = useTabSpace();
  const step = stepOf(m.unit);
  // The latest that was saved, also between a tap and the next drawing.
  const latest = () => { const a = (store.get().profile || {}).attempts; return a && a.meet === meet ? a : { meet, mode: 'normal' }; };
  const save = (patch) => store.putProfile({ attempts: { ...latest(), ...patch, meet } });
  const now = (label) => (latest().edits || {})[label] || lifts[label].att;
  const put = (label, i, w) => {
    const att = fitted(now(label), i, w);
    save({ edits: { ...(latest().edits || {}), [label]: att } });
    return att;
  };
  const pad = usePad({ step, min: lowest(m.unit), valueOf: (label, i) => now(label)[i], onSave: put });
  useImperativeHandle(ref, () => ({ shut: pad.shut }), [pad.shut]);
  const edited = m.lifts.some((l) => l.edited);
  const setMode = (mode) => {
    pad.shut();
    const was = latest();
    const lost = Object.keys(was.edits || {}).length > 0;
    if (mode === (was.mode || 'normal') && !lost) return;
    save({ mode, edits: {}, kept: {} });
    if (lost) say('Your changes were replaced', () => store.putProfile({ attempts: was }));
  };
  // A weight that needs a look: its card comes above the tab bar once the pad is down.
  const flagged = m.lifts.filter((l) => l.flags.some((x) => !x.kept)).map((l) => l.label).join();
  const wasUp = useRef(null);
  useEffect(() => {
    const label = wasUp.current;
    wasUp.current = pad.at ? pad.at.label : null;
    if (pad.up || !label || !flagged.split(',').includes(label)) return undefined;
    const h = setTimeout(() => {
      const b = boxOf({ current: cards.current[label] }, width);
      const over = b ? b.y + b.h - (height - tabs + 8) : 0;
      if (over > 0 && pad.scroll.current) pad.scroll.current.scrollTo({ y: pad.y.current + over, animated: !still });
    }, 340);
    return () => clearTimeout(h);
  }, [pad.at, flagged]); // eslint-disable-line react-hooks/exhaustive-deps
  const cards = useRef({});
  const days = dayNum(meet) - dayNum(today);
  const e = pad.at;
  const el = e && lifts[e.label];
  const top = el && el.heavy;
  return (
    <>
      <Page back={back} onBack={() => { pad.shut(); onBack(); }} title="Attempts" sub={[dayText(meet), days > 0 ? `${days} day${days === 1 ? '' : 's'} to go` : days === 0 ? 'today' : null].filter(Boolean).join(' · ')} testID="attempts-page" top={12} plain {...pad.page}>
        <Animated.View style={move.parts}>
          <Card testID="att-total">
            <Label>Total if 3rds go</Label>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 8 }}>
              <Roll value={m.total} text={kg} s={40} w={800} lh={44} ls={-0.04} testID="att-total-n" />
              <Unit>{m.unit}</Unit>
            </View>
            <Choice items={MODE_NAMES} value={m.mode} again={edited} onPick={setMode} label="How bold" prefix="att-mode-" style={{ marginTop: 16 }} />
            {edited ? <T c={C.soft} num="proportional" accessibilityLiveRegion="polite" style={{ marginTop: 12 }} testID="att-hint">{`${MODES[m.mode]}, with your changes.`}</T> : null}
          </Card>
        </Animated.View>
        <View style={{ padding: 16, marginTop: 12 }}>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, move.light]}><Card style={{ flex: 1 }} /></Animated.View>
          <Animated.View style={move.parts}><Heads names={ORD} t={t} /></Animated.View>
          {m.lifts.map((l, n) => {
            const flags = l.flags.filter((x) => !x.kept);
            const note = !l.max ? 'Log a heavy set first, or type your own.' : l.locked ? 'Your opener stays at a weight you’ve lifted in the last 3 weeks.' : l.rough && !l.edited ? 'Your max is a guess, so your 3rd stops there until 2 heavy sets confirm it.' : '';
            return (
              <View key={l.label} ref={(r) => { cards.current[l.label] = r; }} collapsable={false} style={{ paddingTop: n ? 12 : 8 }}>
                <View ref={(r) => { pad.rows.current[l.label] = r; }} collapsable={false} style={{ flexDirection: 'row', gap: t.gap, alignItems: 'center' }}>
                  <Animated.View style={[{ width: t.name }, move.parts]}><T w={600} num="proportional" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{l.label}</T></Animated.View>
                  {l.att.map((w, i) => {
                    const id = `${l.label}|${i}`;
                    return (
                      <WeightCell
                        key={i}
                        h={52}
                        t={t}
                        frame={move.light}
                        e={e && e.label === l.label && e.i === i ? e : null}
                        edge={flags.some((x) => x.i === i)}
                        edgeID={`att-${l.label}-${i}-warn`}
                        label={`${l.label} ${ORD[i]}, ${kg(w)} ${m.unit}. Change`}
                        onPress={() => pad.open(l.label, i)}
                        testID={`att-${l.label}-${i}`}
                      >
                        <Travel shot={shots && shots[id]}>
                          <Roll value={w} jump={pad.typed && pad.typed.id === id ? pad.typed.w : null} step={step} text={kg} s={t.size} w={700} lh={t.size + 2} ls={-0.02} maxFontSizeMultiplier={1.2} numberOfLines={1} testID={`att-${l.label}-${i}-w`} />
                        </Travel>
                      </WeightCell>
                    );
                  })}
                </View>
                <Flag flag={flags[0]} label={l.label} onUse={(x) => { pad.shut(); put(l.label, x.i, x.use); }} onKeep={(x) => { pad.shut(); const k = latest().kept || {}; save({ kept: { ...k, [l.label]: { ...(k[l.label] || {}), [x.i]: x.w } } }); }} />
                {note ? <Animated.View style={move.parts}><T c={C.soft} num="proportional" style={{ marginTop: 8 }} testID={`att-${l.label}-${!l.max ? 'none' : l.locked ? 'locked' : 'rough'}`}>{note}</T></Animated.View> : null}
              </View>
            );
          })}
        </View>
        <Animated.View style={move.parts}>
          <Scores title="DOTS and IPF GL" rows={[['DOTS', score(m.dots), 'att-dots'], ['IPF GL', score(m.gl), 'att-gl']]} none={m.dots ? null : NO_BW} testID="att-scores" onOpen={(o) => { pad.shut(); if (o) setTimeout(() => pad.scroll.current && pad.scroll.current.scrollToEnd({ animated: !still }), 260); }} />
        </Animated.View>
      </Page>
      <WeightPad
        pad={pad}
        step={step}
        title={e ? `${e.label} ${ORD[e.i].toLowerCase()}` : ''}
        side={e ? other(+e.s || 0, m.unit) : ''}
        under={el ? [el.best > 0 ? `Best ${el.rough ? '~' : ''}${num(el.best)}` : null, top ? `Top set ${num(top.w)} × ${top.r}${top.rpe ? ` @ ${num(top.rpe)}` : ''}` : null].filter(Boolean).join(' · ') : ''}
      />
    </>
  );
});

// ---------- the meet's results ----------
// A tick or a cross. It draws itself from the left when it changes, and one after the other as the
// page opens (wait).
function Mark({ good, wait, still }) {
  const t = useSharedValue(still ? 1 : 0);
  const first = useRef(true);
  useEffect(() => {
    if (still) return;
    t.set(0);
    t.set(withDelay(first.current ? wait : 0, withTiming(1, { duration: first.current ? 240 : 220, easing: OUT4 })));
    first.current = false;
  }, [good]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -20 * (1 - t.get()) }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateX: 20 * (1 - t.get()) }] }));
  return (
    <Animated.View style={[{ width: 20, height: 20, overflow: 'hidden' }, a]}>
      <Animated.View style={b}>
        <Svg width={20} height={20} viewBox="0 0 16 16"><Path d={good ? 'M3 8.6l3.3 3.3L13 4.6' : 'M4 4l8 8M12 4l-8 8'} fill="none" stroke={good ? C.gain : C.drop} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Animated.View>
    </Animated.View>
  );
}
const SHORT = ['1st', '2nd', '3rd'];
// What you marked and haven't saved yet, so leaving the page doesn't lose it: { meet, unit, lifts }.
// over: the saved result it changes; another one there by now, and it no longer counts.
const drafts = new WeakMap();
const entryOf = (pr, meet) => JSON.stringify((pr.meets || []).find((x) => x.date === meet) || null);

// Each attempt from your attempts; tap a mark for a miss, a weight to fix it. onSave(patch, box): the
// profile's changes and where the total stands. next: what comes after this meet.
export const ResultsScreen = React.forwardRef(function ResultsScreen({ coach, store, today, meet, back, onBack, onSave, next }, ref) {
  const { width } = useWindowDimensions();
  const still = useStill();
  const t = useTable();
  const pr = coach.__data().profile || {};
  const unit = coach.unit();
  const [lifts, setLifts] = useState(() => {
    const d = drafts.get(store);
    if (d && d.meet === meet && d.unit === unit && d.over === entryOf(pr, meet)) return d.lifts;
    const old = savedResult(pr, unit, meet);
    if (old) return old;
    const saved = pr.attempts && pr.attempts.meet === meet ? pr.attempts : { meet, mode: 'normal' };
    return blankResult(Object.fromEntries(attemptsModel(coach, today, saved).lifts.map((l) => [l.label, l.att])));
  });
  const now = useRef(lifts); // the latest, also between a tap and the next drawing
  const [beat] = useState(() => maxesToBeat(coach, today, meet));
  const set = (label, i, patch) => {
    now.current = { ...now.current, [label]: now.current[label].map((a, j) => (j === i ? { ...a, ...patch } : a)) };
    drafts.set(store, { meet, unit, over: entryOf(pr, meet), lifts: now.current });
    setLifts(now.current);
    return now.current[label].map((a) => a.w);
  };
  const step = unit === 'lb' ? 0.5 : 2.5;
  // The number pad's − and + go by plates; what is typed keeps half pounds (meets are run in kilos).
  const pad = usePad({ step, jump: stepOf(unit), min: lowest(unit), valueOf: (label, i) => now.current[label][i].w, onSave: (label, i, w) => set(label, i, { w }) });
  useImperativeHandle(ref, () => ({ shut: pad.shut }), [pad.shut]);
  const r = resultModel({ ...pr, meets: (pr.meets || []).filter((x) => x.date !== meet) }, unit, lifts);
  const total = useRef(null);
  const e = pad.at;
  const line = r.out ? `You need one good ${r.out.toLowerCase()}` : r.pr ? `+${num(r.pr)} ${unit} meet PR` : '';
  const go = () => {
    pad.shut();
    const patch = resultPatch(pr, unit, { date: meet }, now.current);
    onSave(patch, boxOf(total, width));
  };
  return (
    <>
      <Page
        back={back}
        onBack={() => { pad.shut(); onBack(); }}
        title="Meet results"
        sub={[dayText(meet), +pr.bw > 0 ? `${num(+pr.bw)} ${unit}` : null, weightClass(pr.bw, unit, pr.sex)].filter(Boolean).join(' · ')}
        testID="results-page"
        top={12}
        dock={<Push top={0} label="Save results" onPress={go} testID="res-save" />}
        {...pad.page}
      >
        <Card testID="res-total">
          <Label>Total</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 8, minHeight: 44 }}>
              {r.bombed ? <T s={28} w={800} lh={40} ls={-0.02} testID="res-total-n">No total</T> : (
                <>
                  <View ref={total} collapsable={false}><Roll value={r.total} s={40} w={800} lh={44} ls={-0.04} testID="res-total-n" /></View>
                  <Unit>{unit}</Unit>
                </>
              )}
            </View>
            {line ? <T w={r.out ? 500 : 600} num="proportional" c={r.out ? C.ink : C.gain} accessibilityLiveRegion="polite" testID={r.out ? 'res-need' : 'res-pr'}>{line}</T> : null}
          </View>
        </Card>
        <Card style={{ marginTop: 12 }} testID="res-table">
          <Heads names={SHORT} t={t} />
          {LIFTS.map(([label], n) => {
            const best = r.best[label];
            return (
              <View key={label} ref={(x) => { pad.rows.current[label] = x; }} collapsable={false} style={{ paddingTop: n ? 12 : 8 }}>
                <View style={{ flexDirection: 'row', gap: t.gap, alignItems: 'center' }}>
                  <View style={{ width: t.name }}><T w={600} num="proportional" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</T></View>
                  {lifts[label].map((a, i) => (
                    <WeightCell key={i} h={48} t={t} e={e && e.label === label && e.i === i ? e : null} label={`${label} ${SHORT[i]}, ${kg(a.w)} ${unit}. Change the weight`} onPress={() => pad.open(label, i)} testID={`res-${label}-${i}-w`}>
                      <View>
                        <T s={t.size} w={700} lh={t.size + 2} ls={-0.02} c={a.good ? C.ink : '#a5a5a0'} maxFontSizeMultiplier={1.2} numberOfLines={1} testID={`res-${label}-${i}-n`}>{kg(a.w)}</T>
                        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -2, right: -2, top: '50%', marginTop: -1, height: 2, backgroundColor: C.drop, transformOrigin: 'left', transform: [{ scaleX: a.good ? 0 : 1 }], opacity: a.good ? 0 : 1, transitionProperty: ['transform', 'opacity'], transitionDuration: still ? 0 : [280, 60], transitionTimingFunction: EASE }} />
                      </View>
                    </WeightCell>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: t.gap, marginTop: 4 }}>
                  <View style={{ width: t.name }}>
                    {best > beat[label] ? <T s={12} w={600} lh={16} c={C.gain} num="proportional" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ marginTop: -8 }} testID={`res-${label}-new`}>New max</T> : null}
                  </View>
                  {lifts[label].map((a, i) => (
                    <Pressable
                      key={i}
                      onPressIn={() => buzz(10)}
                      onPress={() => { pad.shut(); set(label, i, { good: !a.good }); }}
                      accessibilityRole="button"
                      accessibilityLabel={`${label} ${SHORT[i]}: ${a.good ? 'good, tap for no lift' : 'no lift, tap for good'}`}
                      testID={`res-${label}-${i}`}
                      style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: 22, backgroundColor: pressed ? '#333' : '#242424', alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.96 : 1 }] })}
                    >
                      <Mark good={a.good} still={still} wait={160 + (n * 3 + i) * 45} />
                    </Pressable>
                  ))}
                </View>
              </View>
            );
          })}
        </Card>
        <Scores title="DOTS, IPF GL and good lifts" rows={[['DOTS', score(r.dots), 'res-dots'], ['IPF GL', score(r.gl), 'res-gl'], ['Good lifts', `${r.good} of 9`, 'res-good']]} none={+pr.bw > 0 ? null : NO_BW} testID="res-scores" onOpen={(o) => { pad.shut(); if (o) setTimeout(() => pad.scroll.current && pad.scroll.current.scrollToEnd({ animated: !still }), 260); }} />
        <T c={C.soft} num="proportional" style={{ paddingHorizontal: 16, marginTop: 12 }} testID="res-next">{next}</T>
      </Page>
      <WeightPad pad={pad} step={stepOf(unit)} title={e ? `${e.label} ${SHORT[e.i]}` : ''} side={e ? other(+e.s || 0, unit) : ''} />
    </>
  );
});
