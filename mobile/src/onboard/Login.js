import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { fonts, useTheme } from '../theme';
import { Feather } from '../components';
import { tap } from '../device/haptics';
import { agree, agreed } from './age';
import { Sheet } from './frame';
import { NOW, ease, fadeIn, fadeOut, flatPts, graphPt, CURVE } from './geo';
import { LineCanvas, useLine } from './Line';
import { Btn, C, H, Quiet, T } from './parts';
import { emailOn } from './trial';
import { BuildLabel } from '../components/BuildLabel';

const G = () => (
  <Svg width={20} height={20} viewBox="0 0 48 48">
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </Svg>
);

const SPLASH = 350; // the splash's fade, and the first frames of a cold start

export const LOGIN_COPY = {
  idle: ['Every set builds your total', 'Powerlifting plans that adjust to every set you log. Free for 14 days, then a subscription.'],
  done: ['You’re in', 'Next, tell Kinbar what you’re training for.'],
};
export function loginError(r) {
  if (r.error === 'offline') return 'No internet. Connect once to log in, then Kinbar works offline.';
  if (r.error === 'play') return 'Google Play services needs an update on this phone before you can log in.';
  if (r.error === 'unavailable') return 'Google login only works in the installed app.';
  return `Google login didn’t go through. Try again.${r.code ? ` (${r.code})` : ''}`;
}
export const mailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

const Msg = ({ text, style, testID }) => (
  <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={[{ flexDirection: 'row', gap: 8, marginTop: 16 }, style]}>
    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: C.drop }}><T s={14} w={800} lh={20} c="#000" center>!</T></View>
    <T style={{ flex: 1 }} testID={testID}>{text}</T>
  </View>
);
const Link = ({ label, onPress, s = 12, off, testID }) => (
  <Pressable onPress={onPress} disabled={off} accessibilityRole="link" accessibilityState={{ disabled: !!off }} testID={testID} style={{ minHeight: 44, justifyContent: 'center' }}>
    <T s={s} c={off ? C.mute : '#c9c9c4'} style={off ? null : { textDecorationLine: 'underline' }}>{label}</T>
  </Pressable>
);
const Back = ({ label, onPress }) => (
  <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID="login-back" style={{ height: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 16, marginTop: -8, marginBottom: 24 }}>
    <Svg width={8} height={14} viewBox="0 0 8 14"><Path d="M7 1L1 7l6 6" fill="none" stroke={C.soft} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
    <T c={C.soft}>{label}</T>
  </Pressable>
);

function Fade({ id, stage, t, children, active, style }) {
  const s = useAnimatedStyle(() => {
    const { from, to } = stage.get();
    const e = ease(t.get());
    return { opacity: to === id ? (from ? fadeIn(e) : 1) : from === id ? fadeOut(e) : 0 };
  });
  return <Animated.View style={[StyleSheet.absoluteFill, style, s]} pointerEvents={active ? 'auto' : 'none'} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}>{children}</Animated.View>;
}

// Everything before the questions: the login, and an email with its 6-digit code. One line runs
// through all of it: the climb, then the rule under the field, then how much of the code is in.
//   onLogin({ code })  logs in: { ok, … } | { cancelled } | { error, code }
//   onCode(email)      sends a code: { ok } | { error }
//   onIn(result)       logged in, and the line has reached meet day
export const Login = React.forwardRef(function Login({ onLogin, onCode, onIn, onToast }, ref) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const win = useWindowDimensions();
  const line = useLine();
  const { still } = line;
  const [view, setView] = useState('start'); // start | email | code
  const [prev, setPrev] = useState(null);
  const [state, setState] = useState('idle'); // idle | busy | done
  const [err, setErr] = useState('');
  const [marks, setMarks] = useState(null);
  const [asking, setAsking] = useState(null); // what to do once they agree
  const [mail, setMail] = useState('');
  const [mailErr, setMailErr] = useState('');
  const [digits, setDigits] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [left, setLeft] = useState(0);
  const [focus, setFocus] = useState(false);
  const [sending, setSending] = useState(false);

  const root = useRef(null);
  const hero = useRef(null);
  const rule = { email: useRef(null), code: useRef(null) };
  const age = useRef(null);
  const codeIn = useRef(null);
  const reach = useRef(NOW);
  const isGraph = useRef(false);
  const run = useRef(0);
  const now = useRef({});
  now.current = { view, digits };
  const stage = useSharedValue({ from: null, to: 'start' });
  const t = useSharedValue(1);
  const timers = useRef(new Set());
  useEffect(() => { const all = timers.current; return () => all.forEach(clearTimeout); }, []);
  const later = (ms, f) => {
    if (still) return f();
    const r = run.current;
    const id = setTimeout(() => { timers.current.delete(id); if (r === run.current) f(); }, ms);
    timers.current.add(id);
    return undefined;
  };
  const box = (r) => {
    try {
      const x = r.current.getBoundingClientRect();
      const p = root.current.getBoundingClientRect();
      return { x: x.left - p.left, y: x.top - p.top, w: x.width, h: x.height };
    } catch {
      return { x: 24, y: 80, w: win.width - 48, h: 260 }; // tests have no layout
    }
  };
  const heroBox = () => { const b = box(hero); return { ...b, w: b.w + b.x }; };
  const scene = () => {
    const b = heroBox();
    line.scene(b);
    const n = graphPt(NOW, b, CURVE);
    const m = graphPt(1, b, CURVE);
    setMarks({ now: [n[0] - b.x, n[1] - b.y], meet: m[1] - b.y, right: b.w - m[0] + 16, end: b.y + b.h + 8 });
    return b;
  };
  const graph = (to, ms = 0, wait = 0) => { const b = heroBox(); if (!isGraph.current) line.graph(reach.current, b); isGraph.current = true; reach.current = to; line.graph(to, b, ms, wait); };
  const flat = (id, part, ms) => { isGraph.current = false; const P = flatPts(box(rule[id]), part); if (ms) line.flow(P, ms); else line.draw(P); };

  // First seen: the line climbs to today, once the splash is off the screen.
  const began = useRef(false);
  const onHero = () => {
    if (now.current.view !== 'start') return;
    scene();
    if (began.current) {
      if (isGraph.current) line.graph(reach.current, heroBox(), line.left());
      return;
    }
    began.current = true;
    line.paint(C.gain);
    line.ahead(true);
    reach.current = 0;
    graph(0);
    graph(NOW, 900, SPLASH);
  };
  const settle = () => { // the phone turned, or the text grew
    const v = now.current.view;
    if (v !== 'start' && !line.left()) flat(v, v === 'email' ? 1 : now.current.digits.length / 6);
  };

  // ---------- between the three
  const next = useRef(null);
  useLayoutEffect(() => { const f = next.current; next.current = null; if (f) f(); });
  const go = (to) => {
    const from = now.current.view;
    const ms = to === 'start' ? 360 : 460;
    run.current++;
    setErr(''); setMailErr(''); setCodeErr('');
    if (to === 'code') { setDigits(''); setLeft(30); }
    if (to === 'start') Keyboard.dismiss();
    setPrev(from);
    setView(to);
    next.current = () => {
      stage.set({ from, to });
      t.set(still ? 1 : 0);
      const start = () => {
        t.set(still ? 1 : withTiming(1, { duration: ms, easing: Easing.linear }));
        line.paint(to === 'start' ? C.gain : C.ink);
        line.dot(to === 'start');
        if (to === 'start') {
          reach.current = NOW;
          const b = scene();
          isGraph.current = false;
          line.flow(line.graphPts(NOW, b), ms);
          line.ahead(true, ms);
        } else {
          line.ahead(false, from === 'start' ? 55 : 0);
          flat(to, to === 'email' ? 1 : 0, ms);
        }
      };
      if (still) start();
      else requestAnimationFrame(() => requestAnimationFrame(start));
      later(ms + 60, () => setPrev(null));
    };
  };
  // Signed in: the line reaches meet day.
  const enter = (r) => {
    run.current++;
    setState('done');
    graph(1, 700);
    later(700, () => {
      line.paint(C.gain, C.lime);
      later(450, () => onIn(r));
    });
  };

  // ---------- 18 and over, then Google or email
  const ask = async (then) => {
    setErr('');
    if (await agreed()) then();
    else setAsking(() => then);
  };
  const google = async () => {
    run.current++;
    setErr('');
    setState('busy');
    graph(NOW + 0.2, 900);
    const r = await onLogin({});
    if (r.ok) {
      enter(r);
      return;
    }
    setState('idle');
    setErr(r.cancelled ? '' : loginError(r));
    graph(NOW, 300);
  };

  const send = async () => {
    const bad = !mail.trim() ? 'Type your email first.' : mailOk(mail) ? '' : 'That email looks incomplete. Check for a typo.';
    if (bad) { line.paint(C.drop); line.dot(false); setMailErr(bad); return; }
    if (sending) return;
    setSending(true);
    const r = await onCode(mail.trim());
    setSending(false);
    if (r.error) {
      line.paint(C.drop);
      setMailErr(r.error === 'offline' ? 'No internet. Check your connection and send again.' : 'That didn’t send. Try again.');
      return;
    }
    go('code');
  };
  const typed = (v) => {
    const d = v.replace(/\D/g, '').slice(0, 6);
    run.current++;
    setCodeErr('');
    setDigits(d);
    line.paint(C.ink);
    flat('code', d.length / 6, 180);
    if (d.length < 6) return;
    later(320, async () => {
      const r = await onLogin({ code: { email: mail.trim(), code: d } });
      if (r.ok) {
        reach.current = NOW;
        setState('done');
        go('start');
        later(400, () => enter(r));
        return;
      }
      line.paint(C.drop);
      setCodeErr(r.error === 'offline' ? 'No internet. Check your connection and try again.' : 'That code doesn’t match. Check it or send a new one.');
      later(500, () => { setDigits(''); flat('code', 0, 300); });
    });
  };
  useEffect(() => {
    if (view !== 'code' || left <= 0) return undefined;
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [view, left]);
  const again = async () => {
    const r = await onCode(mail.trim());
    onToast(r.error ? 'That didn’t send. Try again.' : 'New code sent');
    if (!r.error) setLeft(30);
  };
  useImperativeHandle(ref, () => ({
    back: () => {
      if (asking) age.current.close();
      else if (view === 'code') go('email');
      else if (view === 'email') go('start');
      else return false;
      return true;
    },
  }));

  const over = state === 'done';
  const busy = state === 'busy';
  const [head, sub] = LOGIN_COPY[over ? 'done' : 'idle'];
  const pad = { paddingTop: insets.top + 16, paddingHorizontal: 24, paddingBottom: insets.bottom + 24 };
  const input = [{ padding: 0, height: 52, color: C.ink, fontSize: 20, letterSpacing: -0.2 }, theme.fontsLoaded ? { fontFamily: fonts.semibold } : null];
  const shown = (v) => view === v || prev === v;
  return (
    <View ref={root} collapsable={false} style={{ flex: 1 }} testID="login" onLayout={settle}>
      {shown('start') ? (
        <Fade id="start" stage={stage} t={t} active={view === 'start'} style={pad}>
          <View style={{ height: 24, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather size={20} color={C.ink} />
            <T s={12} w={600} style={{ letterSpacing: 1.6 }}>KINBAR</T>
          </View>
          <View ref={hero} onLayout={onHero} collapsable={false} accessible accessibilityRole="image" accessibilityLabel={over ? 'The line has reached meet day' : 'A line climbing from today to meet day'} style={{ flex: 1, minHeight: 96, marginTop: 24, marginBottom: 32, marginRight: -24 }}>
            {marks ? (
              <>
                <Animated.View style={{ position: 'absolute', left: marks.now[0] - 16, top: marks.now[1] + 16, opacity: over ? 0 : 1, transitionProperty: 'opacity', transitionDuration: 250 }}>
                  <T s={12} c={C.mute}>Today</T>
                </Animated.View>
                <View style={{ position: 'absolute', right: marks.right, top: marks.meet - 9 }}>
                  <T s={12} c={C.mute}>Meet day</T>
                </View>
              </>
            ) : null}
          </View>
          <Animated.View key={over ? 'over' : 'idle'} style={over && !still ? { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: 300 } : null}>
            <H testID="login-head">{head}</H>
            {err ? <Msg text={err} testID="login-error" style={{ marginTop: 8, minHeight: 45 }} /> : <T s={16} lh={22} c={C.soft} style={{ marginTop: 8, minHeight: 45 }} testID="login-sub">{sub}</T>}
          </Animated.View>
          <View pointerEvents={over || busy ? 'none' : 'auto'} style={{ opacity: over ? 0 : 1 }} importantForAccessibility={over ? 'no-hide-descendants' : 'auto'}>
            <Btn kind="google" icon={<G />} label={busy ? 'Connecting to Google' : 'Continue with Google'} disabled={busy} onPress={() => ask(google)} testID="login-google" style={{ marginTop: 32 }} />
            <Animated.View style={{ opacity: busy ? 0.4 : 1, transitionProperty: 'opacity', transitionDuration: 200 }}>
              {emailOn() ? <Btn kind="quiet" label="Continue with email" onPress={() => ask(() => go('email'))} testID="login-email" style={{ marginTop: 12 }} /> : null}
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24, marginTop: 4 }}>
                <Link label="Terms" onPress={() => onToast('The terms aren’t written yet')} testID="login-terms" />
                <Link label="Privacy Policy" onPress={() => onToast('The privacy policy isn’t written yet')} testID="login-privacy" />
              </View>
            </Animated.View>
          </View>
        </Fade>
      ) : null}
      {shown('email') ? (
        <Fade id="email" stage={stage} t={t} active={view === 'email'} style={pad}>
          <Back label="Back" onPress={() => go('start')} />
          <H>What’s your email?</H>
          <T s={16} lh={22} c={C.soft} style={{ marginTop: 8 }}>We’ll send a 6-digit code. No password to remember.</T>
          <T c={C.mute} style={{ marginTop: 32 }}>Email</T>
          <TextInput autoFocus value={mail} onChangeText={(v) => { setMail(v); if (mailErr) { setMailErr(''); line.paint(C.ink); } }} onSubmitEditing={send} submitBehavior="submit" keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} spellCheck={false} returnKeyType="send" placeholder="you@example.com" placeholderTextColor="#6f6f6b" selectionColor={C.lime} maxFontSizeMultiplier={1.3} accessibilityLabel="Email" testID="email-in" style={input} />
          <View ref={rule.email} collapsable={false} style={{ height: 2, borderRadius: 1, backgroundColor: '#333' }} />
          {mailErr ? <Msg text={mailErr} testID="email-error" /> : null}
          <Btn label="Send code" off={!mailOk(mail) || sending} onPress={send} testID="email-send" style={{ marginTop: 24 }} />
        </Fade>
      ) : null}
      {shown('code') ? (
        <Fade id="code" stage={stage} t={t} active={view === 'code'} style={pad}>
          <Back label="Change email" onPress={() => go('email')} />
          <H>Enter the code</H>
          <T s={16} lh={22} c={C.soft} style={{ marginTop: 8 }}>Sent to <T s={16} w={600} lh={22}>{mail.trim()}</T></T>
          <T c={C.mute} style={{ marginTop: 32 }}>6-digit code</T>
          <View style={{ height: 56 }}>
            <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <View key={i} style={{ flex: 1, height: 56, justifyContent: 'center' }}>
                  <T s={28} w={800} lh={56} center maxFontSizeMultiplier={1.2}>{digits[i] || ''}</T>
                  {focus && i === digits.length ? <Animated.View style={{ position: 'absolute', left: '50%', top: 14, width: 2, height: 28, marginLeft: -1, backgroundColor: C.lime, ...(still ? null : { animationName: { '0%': { opacity: 1 }, '49%': { opacity: 1 }, '50%': { opacity: 0 }, '100%': { opacity: 0 } }, animationDuration: 1100, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }) }} /> : null}
                </View>
              ))}
            </View>
            <TextInput ref={codeIn} autoFocus caretHidden value={digits} onChangeText={typed} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} accessibilityLabel="6-digit code" testID="code-in" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 56, opacity: 0.02, color: 'transparent' }} />
          </View>
          <View ref={rule.code} collapsable={false} style={{ height: 2, borderRadius: 1, backgroundColor: '#333' }} />
          {codeErr ? <Msg text={codeErr} testID="code-error" /> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginTop: 4 }}>
            <T c={C.mute} style={{ flexShrink: 1 }}>Check spam if it’s not there.</T>
            <Link s={14} off={left > 0} label={left > 0 ? `New code in ${left}s` : 'Send a new code'} onPress={again} testID="code-again" />
          </View>
        </Fade>
      ) : null}
      {view === 'start' ? <View style={{ position: 'absolute', zIndex: 4, right: 16, top: insets.top + 6, opacity: 0.6 }}><BuildLabel login testID="login-build" /></View> : null}
      <LineCanvas line={line} height={emailOn() ? 0 : marks ? marks.end : 1} />
      {asking ? (
        <Sheet ref={age} inMs={420} outMs={240} bg={C.card} padTop={32} padBottom={16} onClosed={() => setAsking(null)} label="Terms and Conditions" testID="age-sheet">
          <H ls={-0.03}>Terms and Conditions</H>
          <T s={16} lh={24} c="#c9c9c4" style={{ marginTop: 12 }}>
            By continuing, you confirm you’re 18 or older and agree to the <T s={16} lh={24} onPress={() => onToast('The terms aren’t written yet')} accessibilityRole="link" testID="age-terms" style={{ textDecorationLine: 'underline' }}>Terms</T>.
          </T>
          <Btn label="Continue" onPress={() => { agree(); const then = asking; age.current.close(); then(); }} testID="age-ok" style={{ marginTop: 32 }} />
          <Quiet label="Go back" onPress={() => age.current.close()} testID="age-no" />
        </Sheet>
      ) : null}
    </View>
  );
});
