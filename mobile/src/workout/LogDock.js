import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Push, Row } from '../home/parts';
import { C, T } from '../onboard/parts';
import { OUT4 } from '../onboard/frame';
import { buzz } from '../device/haptics';
import { clockRate } from '../device/clock';
import { restView } from './rest';
import { num, setName } from './logCard';
import { Chev, boxText } from './FocusList';

// What the log stands on (the interactive design's #gdock): the next set with its lime button, the
// rest timer, the number pad, or Finish. One dark block that slides between their heights.

// "25·20" for the plates on each side, '' when it isn't a barbell or nothing goes on.
export function perSide(coach, name, w) {
  if (!(+w > 0) || !coach.isBarbell(name)) return '';
  const m = /^([\d. +]+) per side/.exec(coach.plateText(+w));
  return m ? m[1].replace(/ \+ /g, '·') : /^Just/.test(coach.plateText(+w)) ? 'empty bar' : '';
}
// "195 kg × 3", "10 reps", "195 kg as missed".
export function setText(r, unit) {
  const w = r.w !== '' ? r.w : r.phW;
  const n = r.r !== '' ? r.r : r.phR;
  const kg = +w > 0 ? `${num(w)} ${unit}` : '';
  if (n !== '' && +n === 0) return `${kg ? `${kg} ` : ''}as missed`;
  return kg ? `${kg} × ${n || '–'}` : `${n || '–'} rep${+n === 1 ? '' : 's'}`;
}
const TONE = { gain: C.gain, drop: C.drop };

// A key or a round button that gives a little under the thumb.
function Key({ style, bg = '#242424', press = '#3a3a3a', onPress, label, testID, children, hard = 10 }) {
  const [down, setDown] = useState(false);
  return (
    <Animated.View style={[{ backgroundColor: down ? press : bg, transform: [{ translateY: down ? 1 : 0 }, { scale: down ? 0.96 : 1 }], transitionProperty: ['transform', 'backgroundColor'], transitionDuration: [90, 100], transitionTimingFunction: 'ease-out' }, style]}>
      <Pressable onPressIn={() => { if (hard) buzz(hard); setDown(true); }} onPressOut={() => setDown(false)} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

// ---------- rest ----------
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function Left({ timer, now }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const h = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(h);
  }, []);
  const left = restView(timer.get(), now()).left;
  return <T s={40} w={800} lh={44} ls={-0.04} num="tabular" maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="timer" accessibilityLabel={`Rest, ${left} seconds left`} testID="rest-left">{mmss(left)}</T>;
}
// The line on top drains by itself on the UI thread; it is only set again when the time changes.
function Drain({ T: R, now }) {
  const t = useSharedValue(restView(R, now()).frac);
  useEffect(() => {
    const v = restView(R, now());
    t.set(v.frac);
    t.set(withTiming(0, { duration: Math.max(1, (R.end - now()) / clockRate()), easing: Easing.linear, reduceMotion: ReduceMotion.Never })); // it shows time, so it always runs
  }, [R.end, R.dur]); // eslint-disable-line react-hooks/exhaustive-deps
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: t.get() }] }));
  return <Animated.View pointerEvents="none" testID="rest-fill" style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 3, backgroundColor: C.ink, transformOrigin: 'left' }, bar]} />;
}

// ---------- number pad ----------
// The sixteen keys. onKey gets '0'-'9', 'dot', 'del', 'minus', 'plus', 'next' or 'done'. doneBuzz: how
// hard the lime one buzzes as it goes down; 0 when what it does has a buzz of its own. quiet: that key
// is white, on a page with a lime button of its own. range: "to" (8 to 12) in place of the point.
export function Keys({ step, small, onKey, done, doneBuzz = 0, quiet, range }) {
  const face = (k) => {
    if (k === 'minus' || k === 'plus') return <T w={600} num="proportional" maxFontSizeMultiplier={1.2}>{`${k === 'minus' ? '−' : '+'}${step}`}</T>;
    if (k === 'next') return <T w={600} maxFontSizeMultiplier={1.2}>Next</T>;
    if (k === 'done') return <Svg width={22} height={22} viewBox="0 0 20 20"><Path d="M4.5 10.5l3.8 3.8 7.2-8.3" fill="none" stroke={C.onLime} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
    if (k === 'del') return <Svg width={22} height={16} viewBox="0 0 22 16"><Path d="M7 1.5h13.5v13H7L1.5 8zM11 5.5l5 5M16 5.5l-5 5" fill="none" stroke={C.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
    if (k === 'to') return <T w={600} maxFontSizeMultiplier={1.2}>to</T>;
    return <T s={20} w={700} maxFontSizeMultiplier={1.2}>{k === 'dot' ? '.' : k}</T>;
  };
  const say = { minus: `Minus ${step}`, plus: `Plus ${step}`, next: 'Next', done, del: 'Delete', dot: 'Point', to: 'To, for a range such as 8 to 12' };
  const go = quiet ? C.ink : C.lime;
  return (
    <View style={{ marginTop: 12, gap: small ? 4 : 8 }}>
      {[['1', '2', '3', 'minus'], ['4', '5', '6', 'plus'], ['7', '8', '9', 'next'], [range ? 'to' : 'dot', '0', 'del', 'done']].map((r) => (
        <View key={r[0]} style={{ flexDirection: 'row', gap: small ? 4 : 8 }}>
          {r.map((k) => (
            <Key key={k} hard={k === 'done' ? doneBuzz : 10} onPress={() => onKey(k)} label={say[k] || k} testID={`key-${k}`} bg={k === 'done' ? go : '#242424'} press={k === 'done' ? go : '#3a3a3a'} style={{ flex: 1, height: small ? 44 : 48, borderRadius: 16 }}>{face(k)}</Key>
          ))}
        </View>
      ))}
    </View>
  );
}
const FIELD = [['w', 1.5], ['r', 1], ['e', 1]];
// title and fields: for a past workout or meet (History), where only some of it is typed.
function Pad({ pad, card, row, coach, unit, step, small, on, title, fields, done }) {
  const val = boxText({ ...row, w: pad.w !== '' ? pad.w : row.w }, pad, 'w');
  const plates = pad.f === 'w' ? perSide(coach, card.x.n, val.v ?? val.hint) : '';
  return (
    <View testID="keypad">
      <View style={{ marginTop: -12, minHeight: 44, flexDirection: 'row', alignItems: 'center' }}>
        <T c={C.soft} num="proportional" numberOfLines={1} testID="keypad-label" style={{ flex: 1 }}>{`${title || `${card.x.n} · ${setName(row, false)}`}${plates ? ` · each side ${plates}` : ''}`}</T>
        {row.done ? (
          <Pressable onPress={on.del} accessibilityRole="button" accessibilityLabel="Remove set" testID="key-trash" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={18} height={18} viewBox="0 0 18 18"><Path d="M2.5 4.5h13M7 4.5v-2h4v2M4 4.5l.8 11h8.4l.8-11" fill="none" stroke={C.drop} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
        ) : null}
        <Pressable onPress={on.close} accessibilityRole="button" accessibilityLabel="Close number pad" testID="key-close" style={{ width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' }}><Chev /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        {FIELD.filter(([f]) => !fields || fields.includes(f)).map(([f, grow]) => {
          const b = boxText(row, pad, f);
          const at = pad.f === f;
          return (
            <Pressable key={f} onPress={() => { buzz(10); on.field(f); }} accessibilityRole="button" accessibilityState={{ selected: at }} accessibilityLabel={`${f === 'w' ? 'Weight' : f === 'r' ? 'Reps' : 'RPE'}, ${b.v ?? b.hint}`} testID={`pad-${f}`} style={{ flex: grow, flexBasis: 0, minWidth: 0, height: 52, borderRadius: 16, backgroundColor: '#0a0a0a', borderWidth: at ? 2 : 1, borderColor: at ? C.lime : '#62625e', paddingHorizontal: at ? 10 : 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
              <T s={20} w={700} c={b.v == null ? C.mute : C.ink} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} testID={at ? 'keypad-value' : undefined} style={{ flexShrink: 1 }}>{b.v ?? b.hint}</T>
              <T s={12} c={C.mute} maxFontSizeMultiplier={1.2}>{f === 'w' ? unit : f === 'r' ? 'reps' : 'RPE'}</T>
            </Pressable>
          );
        })}
      </View>
      <Keys step={step} small={small} onKey={on.key} done={done || (row.done ? 'Save set' : 'Log set')} doneBuzz={done ? 10 : 0} />
    </View>
  );
}

// ---------- the block itself ----------
// what: { kind: 'log' | 'rest' | 'pad' | 'end' | 'own', … } (own: body, whatever stands on it). onHeight tells the list how much it covers.
export const LogDock = React.forwardRef(function LogDock({ what, coach, unit, timer, now, still, bottom, onHeight, on }, ref) {
  const { width, height } = useWindowDimensions();
  const small = height <= 700;
  const side = width <= 380 ? 16 : 24;
  const box = useRef(null);
  const last = useRef(0);
  const y = useSharedValue(0);
  // Its new content is laid out at once; the whole block then slides from its old top edge to the
  // new one, so nothing is laid out again while it moves.
  const measure = (h) => {
    if (!(h > 0) || h === last.current) return;
    const from = last.current;
    last.current = h;
    onHeight(h);
    if (!from || still) return;
    y.set(h - from);
    y.set(withTiming(0, { duration: 280, easing: OUT4 }));
  };
  useLayoutEffect(() => {
    let h = 0;
    try { h = box.current.getBoundingClientRect().height; } catch { /* no layout here: tests */ }
    measure(h);
  });
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }], zIndex: y.get() ? 1 : 2 }));
  const { row, card, verdict: v } = what;
  const said = v ? (
    <Row style={{ minHeight: 20 }}>
      <T w={600} num="proportional" testID="log-said">{v.name} logged</T>
      <T c={TONE[v.tone] || C.soft} num="proportional" numberOfLines={1} accessibilityLiveRegion="polite" testID="log-verdict" style={{ flexShrink: 1 }}>{v.text}</T>
    </Row>
  ) : null;
  let body = null;
  if (what.kind === 'pad') body = <Pad pad={what.pad} card={card} row={row} coach={coach} unit={unit} step={what.step} small={small} on={on} title={what.title} fields={what.fields} done={what.done} />;
  else if (what.kind === 'own') body = what.body;
  else if (what.kind === 'rest') {
    const time = (d, id) => <Key onPress={() => timer.adjust(d)} label={`15 seconds ${d < 0 ? 'less' : 'more'}`} testID={id} press="#333333" style={{ width: 52, height: 48, borderRadius: 24 }}><T w={600} num="proportional" maxFontSizeMultiplier={1.2}>{d < 0 ? '−15' : '+15'}</T></Key>;
    body = (
      <View testID="rest-bar">
        {said}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: said ? 16 : 0 }}>
          <View style={{ flex: 1 }}><Left timer={timer} now={now} /></View>
          {time(-15, 'rest-minus')}
          {time(15, 'rest-plus')}
          <Key onPress={() => timer.stop()} label="Skip rest" testID="rest-skip" bg={C.ink} press="#cfcfca" style={{ width: 72, height: 48, borderRadius: 24 }}><T w={600} c="#000" maxFontSizeMultiplier={1.2}>Skip</T></Key>
        </View>
        <T c={C.soft} num="proportional" numberOfLines={2} accessibilityLiveRegion="polite" testID="rest-why" style={{ marginTop: 8 }}>{what.rest.why || (row ? `Next: ${card.x.n} ${setText(row, unit)}` : ' ')}</T>
      </View>
    );
  } else if (what.kind === 'end') body = <View>{said}<Push top={12} label="Finish workout" onPress={on.finish} testID="finish" /></View>;
  else if (row) {
    const plates = perSide(coach, card.x.n, row.w !== '' ? row.w : row.phW);
    const of = card.rows.filter((r) => !r.tag).length;
    body = (
      <View>
        <Row style={{ minHeight: 20 }}>
          <T w={600} num="proportional" numberOfLines={1} style={{ flexShrink: 1 }}>{`${card.x.n} · ${setName(row, false)}${row.tag ? '' : ` of ${of}`}`}</T>
          <T c={C.soft} num="proportional" numberOfLines={1} testID="dock-side">{what.over ? 'Rest over' : plates ? `Each side ${plates}` : rowRpe(row)}</T>
        </Row>
        <View ref={ref} collapsable={false} style={{ marginTop: 12 }}>
          <Push top={0} quiet label={`Log ${what.known ? setText(row, unit) : setName(row, false)}`} onPress={on.log} testID="log-next" />
        </View>
      </View>
    );
  }
  return (
    <Animated.View testID="log-dock" style={[{ position: 'absolute', left: 0, right: 0, bottom: 0 }, move]}>
      <View ref={box} collapsable={false} onLayout={(e) => measure(e.nativeEvent.layout.height)} style={{ paddingTop: 16, paddingHorizontal: side, paddingBottom: (small ? 16 : 24) + bottom, backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: '#2a2a2a', overflow: 'hidden' }}>
        {what.kind === 'rest' ? <Drain T={what.rest} now={now} /> : null}
        {body}
      </View>
      {/* More of the block under the screen's edge, for when it comes down from a taller one. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '100%', height: 420, backgroundColor: C.card }} />
    </Animated.View>
  );
});
const rowRpe = (r) => (r.e || r.phE ? `RPE ${r.e || r.phE}` : '');
