// Kinbar Proto: the live workout screen as a native Expo app, to compare with the HTML app.
// Prototype only. Data lives in memory and is gone when the app closes.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, AppState, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useFonts } from 'expo-font';
// Per-weight imports so only these five font files ship (the package index pulls in all 36).
import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { Barlow_700Bold } from '@expo-google-fonts/barlow/700Bold';
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { PLAN, startWorkout, nextSet, logSet, summary } from './workout';
import { ensurePermission, scheduleRestDone, cancelRestDone } from './restNotify';

const RPES = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];

const THEMES = {
  dark: { bg: '#000', card: '#111', line: '#2c2c2c', text: '#fff', muted: '#a3a3a3', inv: '#fff', onInv: '#000', field: '#1b1b1b' },
  light: { bg: '#fff', card: '#f3f3f3', line: '#d4d4d4', text: '#000', muted: '#555', inv: '#000', onInv: '#fff', field: '#fff' },
};

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

function useReduceMotion() {
  const [rm, setRm] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => live && setRm(!!v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setRm(!!v));
    return () => { live = false; sub && sub.remove && sub.remove(); };
  }, []);
  return rm;
}

export default function App() {
  const [loaded, fontErr] = useFonts({
    Barlow_400Regular, Barlow_600SemiBold, Barlow_700Bold, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold,
  });
  const [mode, setMode] = useState('dark');
  const [screen, setScreen] = useState('start');
  const [wo, setWo] = useState(null);
  const [done, setDone] = useState(null);
  const fonts = loaded && !fontErr;
  const c = THEMES[mode];
  const s = useMemo(() => makeStyles(c, fonts), [c, fonts]);
  if (!loaded && !fontErr) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <SafeAreaProvider>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {screen === 'start' && (
        <Start s={s} mode={mode} setMode={setMode}
          onStart={() => { setWo(startWorkout()); setScreen('workout'); }} />
      )}
      {screen === 'workout' && wo && (
        <Workout s={s} c={c} wo={wo} setWo={setWo}
          onFinish={(end) => { setDone(summary(wo, end)); setScreen('summary'); }} />
      )}
      {screen === 'summary' && done && (
        <Summary s={s} r={done} onBack={() => { setWo(null); setDone(null); setScreen('start'); }} />
      )}
    </SafeAreaProvider>
  );
}

function Screen({ s, children, footer }) {
  const ins = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.scroll, { paddingTop: ins.top + 12, paddingBottom: ins.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={{ paddingBottom: ins.bottom }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

function Btn({ s, label, onPress, kind = 'primary', hint, style, small }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
      style={({ pressed }) => [s.btn, kind === 'primary' ? s.btnP : s.btnS, small && s.btnSm, pressed && { opacity: 0.7 }, style]}>
      <Text style={[s.btnT, kind === 'primary' ? s.btnTP : s.btnTS]}>{label}</Text>
    </Pressable>
  );
}

function Start({ s, mode, setMode, onStart }) {
  return (
    <Screen s={s}>
      <Text style={s.brand} accessibilityRole="header">KINBAR</Text>
      <Text style={s.slogan}>Never lift alone</Text>
      <View style={s.card}>
        <Text style={s.kicker}>Sample · Week 3</Text>
        <Text style={s.h2}>Push A</Text>
        {PLAN.map((x) => (
          <Text key={x.n} style={s.body}>{x.n} · {x.sets} × {x.reps} @ RPE {x.rpe}</Text>
        ))}
        <Text style={[s.meta, { marginTop: 8 }]}>Two earlier Push A sessions are loaded so suggestions and PRs work.</Text>
      </View>
      <Btn s={s} label="Start workout" onPress={onStart} style={{ marginTop: 16 }} />
      <View style={[s.row, { marginTop: 24 }]} accessibilityRole="radiogroup">
        {['dark', 'light'].map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="radio" accessibilityState={{ checked: mode === m }}
            accessibilityLabel={`${m === 'dark' ? 'Dark' : 'Light'} mode`}
            style={[s.chip, mode === m && s.chipOn, { flex: 1 }]}>
            <Text style={[s.chipT, mode === m && s.chipTOn]}>{m === 'dark' ? 'Dark' : 'Light'}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[s.meta, { marginTop: 16 }]}>Prototype. Nothing is saved.</Text>
    </Screen>
  );
}

function Workout({ s, c, wo, setWo, onFinish }) {
  useKeepAwake();
  const reduceMotion = useReduceMotion();
  const [now, setNow] = useState(Date.now());
  const [rest, setRest] = useState(null); // {end, dur, why}
  const [flash, setFlash] = useState(null); // {text, pr}
  const notif = useRef({ id: null, gen: 0 });
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setNow(Date.now()));
    return () => { clearInterval(t); sub.remove(); };
  }, []);

  const cancelNotif = useCallback(() => {
    notif.current.gen += 1;
    const id = notif.current.id;
    notif.current.id = null;
    cancelRestDone(id);
  }, []);

  const scheduleNotif = useCallback(async (end) => {
    cancelNotif();
    const gen = notif.current.gen;
    const ok = await ensurePermission();
    if (!ok || gen !== notif.current.gen) return;
    const id = await scheduleRestDone(end);
    if (gen !== notif.current.gen) cancelRestDone(id); // rest was skipped or replaced while scheduling
    else notif.current.id = id;
  }, [cancelNotif]);

  useEffect(() => () => cancelNotif(), [cancelNotif]);

  const left = rest ? Math.ceil((rest.end - now) / 1000) : 0;
  useEffect(() => {
    if (rest && !rest.over && left <= 0) {
      setRest({ ...rest, over: true });
      notif.current.id = null; // it has fired (or is firing) by now
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    if (rest && rest.over && left <= -5) setRest(null);
  }, [left, rest]);

  const startRest = (sec, why) => {
    const end = Date.now() + sec * 1000;
    setRest({ end, dur: sec, why });
    setNow(Date.now());
    scheduleNotif(end);
  };
  const addRest = () => {
    if (!rest) return;
    const end = Math.max(rest.end, Date.now()) + 30000;
    setRest({ end, dur: rest.dur + 30, why: rest.why });
    scheduleNotif(end);
  };
  const skipRest = () => { cancelNotif(); setRest(null); };

  const onLog = (i, input) => {
    const res = logSet(wo, i, input);
    if (res.error) return res.error;
    setWo(res.wo);
    if (res.pr) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      setFlash({ text: `New PR: ${PLAN[i].n} ${res.set.w} × ${res.set.r} (e1RM ${Math.round(res.e1rm)}, was ${Math.round(res.prev)})`, pr: true });
      if (!reduceMotion) {
        pop.setValue(0.85);
        Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start();
      }
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setFlash(null);
    }
    startRest(res.rest.sec, res.rest.why); // replaces (and cancels) any running rest
    return null;
  };

  const elapsed = Math.floor((now - wo.start) / 1000);
  const total = PLAN.reduce((a, x) => a + (wo.sets[x.n] || []).length, 0);

  const footer = rest ? (
    <View style={s.rest} accessibilityLiveRegion="polite">
      <View style={{ flex: 1, minWidth: 120 }}>
        <Text style={s.kicker}>{rest.over ? 'Rest done' : 'Rest'}{rest.why && !rest.over ? ` · ${rest.why}` : ''}</Text>
        <Text style={s.timer} maxFontSizeMultiplier={1.6} accessibilityLabel={rest.over ? 'Rest done' : `${left} seconds of rest left`}>
          {rest.over ? 'Go' : mmss(left)}
        </Text>
        <View style={s.bar}><View style={[s.barFill, { width: `${Math.max(0, Math.min(100, (left / rest.dur) * 100))}%` }]} /></View>
      </View>
      {!rest.over && <Btn s={s} kind="secondary" small label="+30 s" hint="Adds 30 seconds of rest" onPress={addRest} />}
      <Btn s={s} small label={rest.over ? 'Close' : 'Skip'} hint="Ends the rest timer" onPress={skipRest} />
    </View>
  ) : null;

  return (
    <Screen s={s} footer={footer}>
      <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
        <View style={{ flexShrink: 1 }}>
          <Text style={s.kicker}>Push A · {mmss(elapsed)}</Text>
          <Text style={s.h1} accessibilityRole="header">Workout</Text>
        </View>
        <Btn s={s} small label="Finish" hint="Ends the workout and shows the summary"
          onPress={() => { cancelNotif(); setRest(null); onFinish(Date.now()); }} />
      </View>
      <Text style={s.meta}>{total} set{total === 1 ? '' : 's'} logged</Text>
      {flash && (
        <Animated.View style={[s.prBox, { transform: [{ scale: pop }] }]} accessibilityLiveRegion="assertive">
          <Text style={s.prText}>{flash.text}</Text>
        </Animated.View>
      )}
      {PLAN.map((x, i) => <ExerciseCard key={x.n} s={s} c={c} wo={wo} i={i} onLog={onLog} />)}
    </Screen>
  );
}

function ExerciseCard({ s, c, wo, i, onLog }) {
  const x = PLAN[i];
  const sets = wo.sets[x.n] || [];
  const nx = nextSet(wo, i);
  const [w, setW] = useState('');
  const [r, setR] = useState('');
  const [e, setE] = useState(null);
  const [err, setErr] = useState('');
  const submit = () => {
    const msg = onLog(i, { w, r, e });
    if (msg) { setErr(msg); return; }
    setErr(''); setW(''); setR(''); setE(null);
  };
  const lastTxt = nx.last ? nx.last.sets.map((z) => `${z.w}×${z.r}`).join(', ') : '';
  return (
    <View style={s.card}>
      <Text style={s.h2}>{x.n}</Text>
      <Text style={s.body}>{sets.length}/{x.sets} sets · {x.sets} × {x.reps} @ RPE {nx.rpe}</Text>
      {nx.w !== '' ? (
        <Text style={s.sug}>
          Suggested: <Text style={s.bold}>{nx.w} {nx.unit}</Text> × {nx.reps}
          {nx.plates ? `\n${nx.plates}` : ''}
        </Text>
      ) : null}
      {lastTxt ? <Text style={s.meta}>Last time ({nx.last.date}): {lastTxt}</Text> : null}

      {sets.map((z, k) => (
        <View key={k} style={s.setRow} accessible accessibilityLabel={`Set ${k + 1}: ${z.w} ${nx.unit} for ${z.r} reps${z.e ? ` at RPE ${z.e}` : ''}${z.pr ? ', personal record' : ''}`}>
          <Text style={s.setN}>{k + 1}</Text>
          <Text style={[s.body, { flex: 1 }]}>{z.w} {nx.unit} × {z.r}{z.e ? ` @ ${z.e}` : ''}</Text>
          {z.pr ? <Text style={s.prTag}>PR</Text> : null}
        </View>
      ))}

      <Text style={[s.kicker, { marginTop: 12 }]}>Set {nx.k + 1}</Text>
      <View style={[s.row, { flexWrap: 'wrap' }]}>
        <Field s={s} c={c} label={`Weight (${nx.unit})`} value={w} onChange={setW} placeholder={String(nx.w || '')} kb="decimal-pad" />
        <Field s={s} c={c} label="Reps" value={r} onChange={setR} placeholder={String(nx.reps || '')} kb="number-pad" />
      </View>
      <Text style={[s.meta, { marginTop: 8 }]}>RPE (how hard it felt; 10 = nothing left)</Text>
      <View style={[s.row, { flexWrap: 'wrap' }]} accessibilityRole="radiogroup">
        {RPES.map((v) => (
          <Pressable key={v} onPress={() => setE(e === v ? null : v)} accessibilityRole="radio"
            accessibilityState={{ checked: e === v }} accessibilityLabel={`RPE ${v}`}
            style={[s.chip, e === v && s.chipOn]}>
            <Text style={[s.chipT, e === v && s.chipTOn]}>{v}</Text>
          </Pressable>
        ))}
      </View>
      {err ? <Text style={s.err} accessibilityLiveRegion="assertive">{err}</Text> : null}
      <Btn s={s} label={`Done · set ${nx.k + 1}`} onPress={submit} style={{ marginTop: 10 }}
        hint="Saves the set and starts the rest timer. Blank fields use the suggestion." />
    </View>
  );
}

function Field({ s, c, label, value, onChange, placeholder, kb }) {
  return (
    <View style={{ flex: 1, minWidth: 140 }}>
      <Text style={s.meta}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.muted}
        keyboardType={kb} accessibilityLabel={label} style={s.input} returnKeyType="done" />
    </View>
  );
}

function Summary({ s, r, onBack }) {
  const tiles = [
    ['Duration', `${r.mins} min`],
    ['Sets', String(r.sets)],
    ['Volume', `${r.volume.toLocaleString()} lb`],
    ['PRs', String(r.prs.length)],
  ];
  return (
    <Screen s={s}>
      <Text style={s.kicker}>Push A · done</Text>
      <Text style={s.h1} accessibilityRole="header">Summary</Text>
      <View style={[s.row, { flexWrap: 'wrap' }]}>
        {tiles.map(([k, v]) => (
          <View key={k} style={[s.card, s.tile]} accessible accessibilityLabel={`${k}: ${v}`}>
            <Text style={s.meta}>{k}</Text>
            <Text style={s.big}>{v}</Text>
          </View>
        ))}
      </View>
      {r.prs.length ? (
        <View style={s.card}>
          <Text style={s.h2}>New records</Text>
          {r.prs.map((p) => <Text key={p.n} style={s.body}>{p.n}: {p.w} × {p.r} (e1RM {p.e1rm})</Text>)}
        </View>
      ) : <Text style={s.meta}>No PRs this time. Consistency builds them.</Text>}
      <Btn s={s} label="Back to start" onPress={onBack} style={{ marginTop: 16 }} />
    </Screen>
  );
}

function makeStyles(c, fonts) {
  const f = (name, weight) => (fonts ? { fontFamily: name } : { fontWeight: weight });
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    scroll: { paddingHorizontal: 16, gap: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    brand: { color: c.text, fontSize: 48, letterSpacing: 4, ...f('BarlowCondensed_700Bold', '800') },
    slogan: { color: c.muted, fontSize: 18, marginBottom: 8, ...f('Barlow_600SemiBold', '600') },
    h1: { color: c.text, fontSize: 34, ...f('BarlowCondensed_700Bold', '800') },
    h2: { color: c.text, fontSize: 22, marginBottom: 2, ...f('BarlowCondensed_600SemiBold', '700') },
    kicker: { color: c.muted, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', ...f('Barlow_600SemiBold', '600') },
    body: { color: c.text, fontSize: 16, lineHeight: 22, ...f('Barlow_400Regular', '400') },
    bold: { ...f('Barlow_700Bold', '700') },
    meta: { color: c.muted, fontSize: 14, lineHeight: 20, ...f('Barlow_400Regular', '400') },
    sug: { color: c.text, fontSize: 16, lineHeight: 22, marginTop: 6, ...f('Barlow_400Regular', '400') },
    big: { color: c.text, fontSize: 28, ...f('BarlowCondensed_700Bold', '800') },
    card: { backgroundColor: c.card, borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 14 },
    tile: { flexGrow: 1, flexBasis: '45%', padding: 12 },
    btn: { minHeight: 52, minWidth: 64, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
    btnSm: { minHeight: 48 },
    btnP: { backgroundColor: c.inv },
    btnS: { borderWidth: 2, borderColor: c.inv },
    btnT: { fontSize: 18, letterSpacing: 0.5, textAlign: 'center', ...f('BarlowCondensed_700Bold', '800') },
    btnTP: { color: c.onInv },
    btnTS: { color: c.text },
    chip: { minHeight: 44, minWidth: 48, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
    chipOn: { backgroundColor: c.inv, borderColor: c.inv },
    chipT: { color: c.text, fontSize: 16, ...f('Barlow_600SemiBold', '600') },
    chipTOn: { color: c.onInv },
    input: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, color: c.text, fontSize: 20, paddingHorizontal: 12, marginTop: 4, ...f('Barlow_600SemiBold', '600') },
    setRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderBottomWidth: 1, borderBottomColor: c.line },
    setN: { color: c.muted, width: 24, fontSize: 16, ...f('BarlowCondensed_700Bold', '800') },
    prTag: { color: c.onInv, backgroundColor: c.inv, borderRadius: 6, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 2, fontSize: 13, ...f('Barlow_700Bold', '700') },
    prBox: { backgroundColor: c.inv, borderRadius: 14, padding: 14 },
    prText: { color: c.onInv, fontSize: 17, lineHeight: 23, ...f('Barlow_700Bold', '700') },
    err: { color: c.text, marginTop: 8, fontSize: 15, textDecorationLine: 'underline', ...f('Barlow_600SemiBold', '600') },
    rest: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 16, paddingVertical: 10 },
    timer: { color: c.text, fontSize: 40, ...f('BarlowCondensed_700Bold', '800') },
    bar: { height: 4, backgroundColor: c.line, borderRadius: 2, marginTop: 4, overflow: 'hidden' },
    barFill: { height: 4, backgroundColor: c.inv },
  });
}
