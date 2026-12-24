import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BuildOwn } from '../program/BuildOwn';
import { emptyDraft } from '../program/own';
import { RULES } from '../plan/rules';
import { defaults, meetWeeks, needsSetup } from '../setup/model';
import { toUnit } from '../transfer/model';
import { LIFTS, aheadModel, blocks, liftShape, num, suggested, weekShape } from './model';
import { Ahead, chartH, chartOf } from './Ahead';
import { Days } from './Days';
import { Goal, ShortSheet, goalPlan } from './Goal';
import { ImportSheet } from './ImportSheet';
import { Lifts } from './Lifts';
import { LineCanvas, useLine } from './Line';
import { Login, loginError } from './Login';
import { Program, steps, stepsH } from './Program';
import { cardPts, dockPts, ease, fadeIn, fadeOut, liftAhead, linePoints, move, NOW } from './geo';
import { C, RoomContext, Toast } from './parts';

const LINEAR = { easing: Easing.linear };

// One screen of the flow. It reads its part (coming in or going out) from `stage` on the UI
// thread, so a screen being swapped never blinks: a new one stays unseen until the move starts.
function Stage({ id, stage, fade, style, ...rest }) {
  const seen = useAnimatedStyle(() => {
    const { from, to } = stage.get();
    const t = ease(fade.get());
    return { opacity: to === id ? fadeIn(t) : from === id ? fadeOut(t) : 0 };
  });
  return <Animated.View style={[StyleSheet.absoluteFill, style, seen]} {...rest} />;
}

// Login and setup as one flow with one line running through it (Nheil, 2026-12-23: exactly the
// interactive design, ui-redesign/onboarding). start: 'login', or 'goal' for a new plan later on.
//   onLogin()   logs in: { ok } | { cancelled } | { error, code }
//   onReady()   logged in and there's a plan already: go to the app
//   onDone(a)   save the answers and start the plan
//   onClose     set when the flow was opened from inside the app
export const Onboarding = React.forwardRef(function Onboarding({ coach, store, today, start = 'goal', onLogin, onReady, onDone, onClose }, ref) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [size, setSize] = useState({ w: win.width, h: win.height });
  const W = size.w - 48;
  const [typing, setTyping] = useState(false); // the number pad is up
  // Tallest seen at this width: the number pad takes height away but doesn't make the phone small.
  const tall = useRef(size);
  if (size.w !== tall.current.w || size.h > tall.current.h) tall.current = size;
  const small = tall.current.h < 700;
  const room = useMemo(() => ({ small, typing }), [small, typing]);
  const line = useLine();
  const { still } = line;

  const fresh = useCallback(() => ({ ...defaults(coach, today), kind: null, meet: suggested(today) }), [coach, today]);
  const [a, setA] = useState(fresh);
  const [view, setView] = useState(start);
  const [prev, setPrev] = useState(null);
  const [login, setLogin] = useState({ state: 'idle', err: '' });
  const [marks, setMarks] = useState(null);
  const [cardLine, setCardLine] = useState(null); // the goal card whose own line is on the move
  const [madeHide, setMadeHide] = useState(false);
  const [progHide, setProgHide] = useState(false);
  const [sheet, setSheet] = useState(null); // 'short' | 'import'
  const [from, setFrom] = useState(null); // what the last import found: { app, u, m }
  const [faded, setFaded] = useState(null); // the number box an import is filling
  const [toast, setToast] = useState('');
  const [build, setBuild] = useState(false);
  const [draft] = useState(() => emptyDraft('My program'));
  const [busy, setBusy] = useState(false);
  const own = a.kind === 'own';

  const open = useSharedValue(1); // goal cards: 1 tall, 0 small
  const fade = useSharedValue(1); // between two screens
  const stage = useSharedValue({ from: null, to: start });
  const rows = useSharedValue(1);
  const ty = useSharedValue(win.height); // the sheet, out of sight until it's asked for
  const dim = useSharedValue(0);

  const root = useRef(null);
  const refs = { hero: useRef(null), meet: useRef(null), off: useRef(null), goal: useRef(null), short: useRef(null), lifts: useRef(null), days: useRef(null), chart: useRef(null), graph: useRef(null), sheet: useRef(null) };
  const scroll = useRef(null);
  const lifts = useRef(null);
  const ahead = useRef(null);
  const run = useRef(0); // each step raises it, so a wait from the step before does nothing
  const timers = useRef(new Set());
  const next = useRef(null); // runs once the coming render is laid out
  const frames = useRef(0);
  const waiting = useRef(0); // the frame a move is about to start on
  const gone = useRef(null); // takes the old screen away once it has faded
  const reach = useRef(NOW);
  const now = useRef({});
  now.current = { a, view, sheet, login, h: size.h };

  const later = (ms, f) => {
    if (still) {
      f();
      return;
    }
    const r = run.current;
    const id = setTimeout(() => {
      timers.current.delete(id);
      if (r === run.current) f();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach(clearTimeout);
      clearTimeout(gone.current);
    };
  }, []);
  // Runs once what was just rendered is on the glass. Motion that starts any earlier loses its
  // first, fastest frames to the work of putting the new screen up, and seems to jump.
  const drawn = (f, ok) => {
    if (still) {
      f();
      return;
    }
    const r = run.current;
    const id = ++frames.current;
    waiting.current = id;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (waiting.current === id) waiting.current = 0;
      if (ok ? ok() : r === run.current) f();
    }));
  };
  const say = (text) => {
    setToast(text);
    clearTimeout(say.id.current);
    say.id.current = setTimeout(() => setToast(''), 2200);
  };
  say.id = useRef(null);
  useEffect(() => () => clearTimeout(say.id.current), []); // eslint-disable-line react-hooks/exhaustive-deps

  const box = (r) => {
    try {
      const x = r.current.getBoundingClientRect();
      const p = root.current.getBoundingClientRect();
      return { x: x.left - p.left, y: x.top - p.top, w: x.width, h: x.height };
    } catch {
      return { x: 24, y: 0, w: W, h: 48 }; // tests have no layout
    }
  };
  const ms = (n, v, to) => v.set(still ? to : withTiming(to, { duration: n, ...LINEAR }));

  // ---------- where the line belongs on each screen
  const heroBox = () => {
    const b = box(refs.hero);
    return { ...b, w: b.w + b.x };
  };
  const model = useMemo(() => (['made', 'program'].includes(view) || prev === 'made' ? aheadModel(a, today) : null), [a, today, view, prev]);
  const dockLine = (x) => {
    const p = goalPlan(x, today);
    return p ? dockPts(p.B, box(refs.goal)) : null;
  };
  const liftLine = (x) => linePoints({ k: 'lift', a: liftShape(x.maxes), b: liftShape(x.maxes), box: box(refs.lifts) }, 1);
  const weekLine = (x) => {
    const s = weekShape(x.days, x.len);
    return linePoints({ k: 'week', a: s, b: s, box: box(refs.days) }, 1);
  };
  const chartLine = () => {
    const M = aheadModel(now.current.a, today);
    const b = box(refs.chart);
    return move(chartOf(M, W + 48, chartH(M, small)).curve(), b.x, b.y);
  };
  // The short-prep sheet's line, where it will be once the sheet has slid up.
  const shortLine = (x) => {
    const b = box(refs.short);
    const s = box(refs.sheet);
    return dockPts(goalPlan(x, today).B, { ...b, y: now.current.h - s.h + b.y - s.y });
  };
  const planLine = () => {
    const M = aheadModel(now.current.a, today);
    const b = box(refs.graph);
    return move(steps(M, W - 32, stepsH(M)).pts, b.x, b.y);
  };
  const goalDot = (x) => (x.kind === 'off' ? C.ink : C.lime);
  const liftDot = (x) => (liftShape(x.maxes)[0] === 3 ? C.lime : C.ink);

  // The room changed (another phone size, the keyboard): the line keeps to its place.
  const settle = () => {
    if (waiting.current) return; // the move measures for itself when it starts
    const { a: x, view: v, sheet: s } = now.current;
    const goalLine = () => (s === 'short' ? shortLine(x) : dockLine(x));
    const left = line.left();
    if (v === 'login') {
      const b = heroBox();
      line.scene(b);
      markHero(b);
      line.morph('graph', reach.current, b, left);
      return;
    }
    if (left) {
      const to = { goal: () => (x.kind && !own ? goalLine() : null), lifts: () => liftLine(x), days: () => (own ? null : weekLine(x)), made: chartLine, program: planLine }[v]();
      if (to) line.flow(to, left);
      return;
    }
    if (v === 'goal' && x.kind && !own) line.draw(goalLine());
    if (v === 'lifts') line.morph('lift', liftShape(x.maxes), box(refs.lifts));
    if (v === 'days' && !own) line.morph('week', weekShape(x.days, x.len), box(refs.days));
  };
  const markHero = (b) => {
    const n = line.today(b);
    const m = line.meetDay(b);
    setMarks({ now: [n[0] - b.x, n[1] - b.y], meet: [m[0] - b.x, m[1] - b.y], right: b.w - m[0] + 16 });
  };

  useLayoutEffect(() => {
    const f = next.current;
    next.current = null;
    if (f) f();
  });

  const settleNow = useRef(settle);
  settleNow.current = settle;
  // While you type, the graph folds away and the line with it; both come back with the room.
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const at = (v) => () => {
      if (v && !['lifts', 'days'].includes(now.current.view)) return;
      next.current = next.current || (() => settleNow.current());
      setTyping(v);
    };
    const subs = [Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', at(true)), Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', at(false))];
    return () => subs.forEach((s) => s.remove());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- login
  const started = useRef(false);
  const onHero = () => {
    if (now.current.view !== 'login') return;
    const b = heroBox();
    line.scene(b);
    markHero(b);
    if (started.current) {
      line.morph('graph', reach.current, b, line.left());
      return;
    }
    started.current = true;
    line.paint(C.gain);
    line.ahead(null, 1);
    line.ring(1);
    line.show(true);
    line.morph('graph', 0, b);
    line.morph('graph', NOW, b, 900);
  };
  const grow = (to, n) => {
    reach.current = to;
    line.morph('graph', to, heroBox(), n);
  };
  const google = async () => {
    run.current++;
    setLogin({ state: 'busy', err: '' });
    grow(NOW + 0.2, 900);
    const r = await onLogin();
    if (r.ok) {
      run.current++;
      const back = !needsSetup(store.get());
      setLogin({ state: back ? 'back' : 'done', err: '' });
      grow(1, 700);
      later(700, () => {
        line.paint(C.gain, C.lime);
        later(500, () => (back ? onReady() : toGoal()));
      });
      return;
    }
    setLogin({ state: 'idle', err: r.cancelled ? '' : loginError(r) });
    grow(NOW, 300);
  };

  // ---------- moving between screens: the old one fades, the new one fades in, the line travels
  // first: runs with the new screen's own first frame, before anything moves.
  const go = (to, n, then, first) => {
    const was = now.current.view;
    run.current++;
    Keyboard.dismiss();
    setTyping(false);
    setPrev(was);
    setView(to);
    setSheet(null);
    clearTimeout(gone.current);
    next.current = () => {
      if (first) first();
      drawn(() => {
        stage.set({ from: was, to });
        fade.set(still ? 1 : 0);
        then();
        ms(n, fade, 1);
        if (still) setPrev(null);
        else gone.current = setTimeout(() => setPrev(null), Math.max(n, line.left()) + 50); // nothing left to disturb
      }, () => now.current.view === to); // whatever else happens, the new screen must show
    };
  };
  function toGoal() {
    const x = fresh(); // the account may have brought your numbers along
    setA(x);
    open.set(1);
    setCardLine('meet');
    go('goal', 560, () => {
      const b = box(refs.meet);
      line.ahead(null, 0);
      line.ring(0);
      line.paint(C.ink, C.lime);
      line.flow(cardPts('meet', W - 32, b.x, b.y), 560);
      later(560, () => {
        setCardLine(null);
        handOver();
      });
    });
  }
  // A screen's own copy of the line is back: the travelling one goes once that copy is drawn.
  const handOver = () => drawn(() => line.show(false));
  const pick = (k) => {
    const x0 = now.current.a;
    if (x0.kind === k) return;
    const first = !x0.kind;
    const b = first ? box(refs[k]) : null;
    const x = { ...x0, kind: k };
    run.current++;
    setA(x);
    if (first) setCardLine(k);
    next.current = () => {
      if (first) line.draw(cardPts(k, W - 32, b.x, b.y));
      line.show(true);
      line.paint(C.ink, goalDot(x));
      drawn(() => {
        line.flow(dockLine(x), first ? 520 : 420);
        if (first) open.set(still ? 0 : withTiming(0, { duration: 420, easing: Easing.out(Easing.poly(4)) }));
        if (small && scroll.current) scroll.current.scrollTo({ y: 48, animated: !still });
      });
    };
  };
  const pickMeet = (meet) => {
    const x = { ...now.current.a, meet };
    setA(x);
    next.current = () => line.flow(dockLine(x), 420);
  };
  const goalNext = () => {
    const x = now.current.a;
    if (x.kind === 'meet' && meetWeeks(today, x.meet) < RULES.shortMeet) return openShort();
    return toLifts();
  };
  const liftsIn = (x, n) => {
    const s = liftShape(x.maxes);
    line.ring(0);
    line.ahead(null, 0);
    line.ahead(liftAhead({ k: 'lift', a: s, b: s, box: box(refs.lifts) }, 1), 0);
    line.ahead(null, 1, n * 0.915, n * 0.085); // with the screen's own fade
    line.paint(C.ink, liftDot(x));
    shapes.current.lift = s;
  };
  const toLifts = (kind = now.current.a.kind) => {
    const had = goalPlan(now.current.a, today);
    const x = { ...now.current.a, kind };
    setA(x);
    go('lifts', 520, () => {
      liftsIn(x, 520);
      if (had) line.flow(liftLine(x), 520);
      else {
        line.draw(liftLine(x));
        line.show(false);
        line.show(true, 520);
      }
    });
  };
  const liftsBack = () => {
    const x = own ? { ...a, kind: null } : a;
    if (own) {
      setA(x);
      setCardLine(null);
      open.set(1);
    }
    go('goal', 420, () => {
      line.ahead([], 0);
      if (x.kind) {
        line.paint(C.ink, goalDot(x));
        line.flow(dockLine(x), 420);
      } else line.show(false, 170);
    });
  };
  const toDays = () =>
    go('days', 520, () => {
      line.ahead([], 0);
      line.paint(C.ink);
      shapes.current.week = weekShape(a.days, a.len);
      if (own) line.show(false, 200);
      else line.flow(weekLine(a), 520);
    });
  const daysBack = () =>
    go('lifts', 420, () => {
      liftsIn(a, 420);
      if (own) {
        line.draw(liftLine(a));
        line.show(true, 420);
      } else line.flow(liftLine(a), 420);
    });
  const toMade = () => {
    if (own) {
      Keyboard.dismiss();
      setBuild(true);
      return;
    }
    setMadeHide(true);
    go('made', 620, () => {
      line.paint(C.ink);
      line.show(true);
      line.flow(chartLine(), 900);
      if (ahead.current) ahead.current.reveal();
      later(900, landMade);
    });
  };
  // The travelling line hands over to the screen's own, which scrolls with the page.
  const landMade = () => {
    setMadeHide(false);
    handOver();
  };
  const landPlan = () => {
    setProgHide(false);
    handOver();
  };
  // The travelling line takes the place of the screen's own, just before it leaves.
  const takeOver = (P) => {
    line.draw(P);
    line.show(true);
    line.paint(C.ink);
  };
  const madeBack = () => {
    const P = chartLine();
    setMadeHide(true);
    go('days', 420, () => {
      shapes.current.week = weekShape(a.days, a.len);
      line.flow(weekLine(a), 420);
      later(420, () => setMadeHide(false));
    }, () => takeOver(P));
  };
  const toPlan = () => {
    const P = chartLine();
    setMadeHide(true);
    setProgHide(true);
    rows.set(still ? 1 : 0);
    go('program', 420, () => {
      line.flow(planLine(), 640);
      ms(760, rows, 1);
      later(640, () => {
        landPlan();
        setMadeHide(false);
      });
    }, () => takeOver(P));
  };
  const planBack = () => {
    const P = planLine();
    setProgHide(true);
    setMadeHide(true);
    rows.set(1);
    go('made', 420, () => {
      line.flow(chartLine(), 420);
      later(420, () => {
        landMade();
        setProgHide(false);
      });
    }, () => takeOver(P));
  };
  const finish = async (x) => {
    if (busy) return;
    setBusy(true);
    try {
      await onDone(x);
    } catch {
      say('That didn’t save. Try again.');
    }
    setBusy(false);
  };

  // ---------- the line follows what you type and tap
  const shapes = useRef({ lift: null, week: null });
  const climb = useRef(420);
  const liftKey = liftShape(a.maxes).join();
  useLayoutEffect(() => {
    if (now.current.view !== 'lifts' || !shapes.current.lift) return;
    const s = liftShape(a.maxes);
    if (s.join() === shapes.current.lift.join()) return;
    line.paint(C.ink, liftDot(a));
    line.ahead(null, 1);
    line.morph('lift', s, box(refs.lifts), climb.current, shapes.current.lift);
    shapes.current.lift = s;
  }, [liftKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (now.current.view !== 'days' || own || !shapes.current.week) return;
    const s = weekShape(a.days, a.len);
    if (s.join() === shapes.current.week.join()) return;
    line.morph('week', s, box(refs.days), 420, shapes.current.week);
    shapes.current.week = s;
  }, [a.days, a.len]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- the two sheets
  const lift = (n) => {
    const h = box(refs.sheet).h;
    ty.set(h);
    dim.set(0);
    slideTo(0, n);
    ms(n, dim, 1);
  };
  const slideTo = (to, n) => ty.set(still ? to : withTiming(to, { duration: n, easing: Easing.out(Easing.poly(4)) }));
  const drop = (n, then) => {
    slideTo(box(refs.sheet).h, n);
    ms(n, dim, 0);
    later(n, () => {
      setSheet(null);
      ty.set(now.current.h); // so the next one doesn't show before it slides up
      if (then) then();
    });
  };
  const openShort = () => {
    run.current++;
    setSheet('short');
    next.current = () => drawn(() => {
      line.flow(shortLine(now.current.a), 420);
      lift(420);
    });
  };
  const closeShort = (then) => {
    run.current++;
    line.flow(dockLine(now.current.a), 320);
    drop(320, then);
  };
  const openImport = () => {
    run.current++;
    Keyboard.dismiss();
    setSheet('import');
    next.current = () => drawn(() => {
      line.show(false, 420);
      lift(420);
    });
  };
  const closeImport = (then) => {
    run.current++;
    line.show(true, 320);
    drop(320, then);
  };
  const swapH = useRef(0);
  const swap = (f) => {
    swapH.current = box(refs.sheet).h;
    f();
  };
  const swapped = () => {
    if (!swapH.current) return;
    ty.set(box(refs.sheet).h - swapH.current);
    swapH.current = 0;
    slideTo(0, 320);
  };
  // A number you typed stays. The import fills the empty boxes, one lift after another.
  const imported = (got, count) =>
    closeImport(() => {
      setFrom(got);
      setA((x) => ({ ...x, maxSrc: 'est' }));
      const todo = LIFTS.filter((k) => got.m[k] && !num(now.current.a.maxes[k]));
      climb.current = 380;
      const fill = (i) => {
        if (i === todo.length) {
          climb.current = 420;
          setFaded(null);
          if (count) say(`${count.toLocaleString('en-US')} ${count === 1 ? 'workout' : 'workouts'} added to History`);
          return;
        }
        const k = todo[i];
        setA((x) => ({ ...x, maxes: { ...x.maxes, [k]: String(toUnit(got.m[k].v, got.u, x.unit)) } }));
        setFaded(k);
        later(260, () => fill(i + 1));
      };
      fill(0);
    });

  // ---------- Back, on screen and on Android
  const back = () => {
    if (build) setBuild(false);
    else if (sheet === 'short') closeShort();
    else if (sheet === 'import') closeImport();
    else if (view === 'lifts') liftsBack();
    else if (view === 'days') daysBack();
    else if (view === 'made') madeBack();
    else if (view === 'program') planBack();
    else if (view === 'goal' && onClose) onClose();
    else return false;
    return true;
  };
  useImperativeHandle(ref, () => ({ back }));
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => backRef.current());
    return () => s.remove();
  }, []);

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: ty.get() }] }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: 0.6 * ease(dim.get()) }));

  const screens = {
    login: () => <Login state={login.state} err={login.err} heroRef={refs.hero} marks={marks} onHero={onHero} onGoogle={google} onToast={say} />,
    goal: () => <Goal a={a} today={today} W={W} open={open} hideLine={cardLine} slotRef={refs.goal} optsRefs={refs} scrollRef={scroll} onBack={onClose} onKind={pick} onMeet={pickMeet} onOwn={() => toLifts('own')} onNext={goalNext} onToast={say} still={still} />,
    lifts: () => <Lifts ref={lifts} a={a} set={setA} today={today} W={W} from={from} faded={faded} slotRef={refs.lifts} onBack={liftsBack} onNext={toDays} onImport={store ? openImport : null} onToast={say} still={still} />,
    days: () => <Days a={a} set={setA} own={own} slotRef={refs.days} onBack={daysBack} onNext={toMade} still={still} />,
    made: () => <Ahead ref={ahead} M={model} a={a} W={W} small={small} chartRef={refs.chart} hideLine={madeHide} onScroll={() => { if (madeHide) { run.current++; landMade(); } }} onBack={madeBack} onNext={toPlan} still={still} />,
    program: () => <Program M={model} a={a} today={today} W={W} graphRef={refs.graph} hideLine={progHide} rows={rows} onScroll={() => { if (progHide) { run.current++; setMadeHide(false); landPlan(); } }} onBack={planBack} onStart={() => finish(a)} busy={busy} />,
  };
  const shown = prev && prev !== view ? [prev, view] : [view];
  return (
    <RoomContext.Provider value={room}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
        <View
          ref={root}
          collapsable={false}
          testID="onboarding"
          style={{ flex: 1, overflow: 'hidden' }}
          onLayout={(e) => {
            const { width: w, height: h } = e.nativeEvent.layout;
            if (w === size.w && h === size.h) return;
            setSize({ w, h });
            next.current = next.current || settle;
          }}
        >
          {shown.map((v) => (
            <Stage key={v} id={v} stage={stage} fade={fade} pointerEvents={v === view ? 'auto' : 'none'} accessibilityElementsHidden={v !== view || !!sheet} importantForAccessibility={v === view && !sheet ? 'auto' : 'no-hide-descendants'} style={{ paddingTop: insets.top + 16, paddingHorizontal: 24, paddingBottom: typing ? 12 : insets.bottom + 24 }}>
              {screens[v]()}
            </Stage>
          ))}
          {sheet ? (
            <View style={StyleSheet.absoluteFill}>
              <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, dimStyle]}>
                <Pressable style={{ flex: 1 }} onPress={() => (sheet === 'short' ? closeShort() : closeImport())} accessibilityRole="button" accessibilityLabel="Close" testID="short-dim" />
              </Animated.View>
              <Animated.View ref={refs.sheet} collapsable={false} style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: size.h - insets.top - 16, backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: C.chip, overflow: 'hidden' }, sheetStyle]}>
                {sheet === 'short' ? (
                  <ShortSheet a={a} today={today} slotRef={refs.short} bottom={insets.bottom} onOk={() => closeShort(() => toLifts())} onClose={() => closeShort()} />
                ) : (
                  <ImportSheet coach={coach} store={store} guess={a.unit} today={today} bottom={insets.bottom} swap={swap} onSwapped={swapped} onClose={() => closeImport()} onDone={imported} />
                )}
              </Animated.View>
            </View>
          ) : null}
          <LineCanvas line={line} hidden={typing} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 24, right: 24, bottom: typing ? 12 : insets.bottom + 24 }}><Toast text={toast} /></View>
          {build ? <BuildOwn coach={coach} draft={draft} today={today} onClose={() => setBuild(false)} onSave={(d) => { setBuild(false); return finish({ ...a, own: d }); }} /> : null}
        </View>
      </KeyboardAvoidingView>
    </RoomContext.Provider>
  );
});
