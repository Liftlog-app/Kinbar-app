import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, View } from 'react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import { setTrialReminder } from '../device/trialReminder';
import { RULES } from '../plan/rules';
import { totalWeeks } from '../program/builder';
import { draftWeeks, edit, rawWeek } from '../program/own';
import { defaults, meetWeeks, needsSetup } from '../setup/model';
import { toUnit } from '../transfer/model';
import { Back } from './Back';
import { Bar, Note, OUT4, STEP_MS, Sheet, Slide } from './frame';
import { DateStep, Goal, ShortSheet } from './Goal';
import { ImportSheet } from './ImportSheet';
import { Lifts } from './Lifts';
import { Login } from './Login';
import { LiftSheet, Made } from './Made';
import { LIFTS, aheadModel, longD, num, plural, suggested } from './model';
import { Own, OwnDay, emptyDay, starter } from './Own';
import { C } from './parts';
import { Plan } from './Plan';
import { Days, Style, Units } from './Questions';
import { Remind, Trial } from './Sell';
import { endsOn, remindOn, trialOn } from './trial';
import { useFace } from './skFont';
import { Weight } from './Weight';
import { useReducedMotion } from '../device/motion';
import { useOpener } from '../device/seams';

// Every screen in order; a move to a later one comes in from the right, to an earlier one from
// the left.
export const STEPS = ['login', 'goal', 'own', 'oday', 'date', 'units', 'lifts', 'style', 'days', 'weight', 'made', 'program', 'trial', 'remind', 'back'];
const SELL = ['trial', 'remind'];
const NO_BAR = ['login', 'back', ...SELL];
// The screens one lifter goes through. Your own program already answers the date, style and days.
export function pathOf(kind, trial = trialOn()) {
  const p = kind === 'own' ? ['goal', 'own', 'units', 'lifts', 'weight', ...SELL] : ['goal', 'date', 'units', 'lifts', 'style', 'days', 'weight', 'made', 'program', ...SELL];
  return p.filter((k) => (k !== 'date' || kind !== 'off') && (trial || !SELL.includes(k)));
}
// Phones set to the United States, Canada, Liberia or Myanmar start on pounds.
export function localUnit() {
  let l = globalThis.__kinbarLocale;
  if (!l) try { l = Intl.DateTimeFormat().resolvedOptions().locale; } catch { l = ''; }
  return /[-_](US|CA|LR|MM)\b/i.test(l || '') ? 'lb' : 'kg';
}
// "Up next: Bench, week 6 of 11", from the plan that just came back.
export function upNext(coach, store) {
  coach.set({ data: store.get() });
  const p = coach.prog();
  const day = p && p.days.find((d) => d.k === coach.nextDay());
  if (!day) return null;
  const all = p.v === 2 ? totalWeeks(p) : 0;
  const wk = all ? rawWeek(coach) : 0;
  return { name: day.n, week: wk >= 1 && wk <= all ? `Week ${wk} of ${all}` : '' };
}

// Login and setup as one flow, built from the interactive design (ui-redesign/onboarding).
// start: 'login', or 'goal' for a new plan later on.
//   account     { login, sendCode, restore, endRestore, logout }, only needed from 'login'
//   onReady()   logged in and there's a plan already: go to the app
//   onDone(a)   save the answers and start the plan
//   onClose     set when the flow was opened from inside the app
//   onBuy(period)  starts the trial with Google Play: { ok }. Nothing starts a trial without it.
export const Onboarding = React.forwardRef(function Onboarding({ coach, store, today, start = 'goal', account, onReady, onDone, onClose, onBuy }, ref) {
  const still = useReducedMotion();
  useFace(600); // the rulers' and wheels' numbers, read before they are needed
  useFace(800);
  const fresh = useCallback(() => {
    const d = defaults(coach, today);
    const pr = coach.__data().profile || {};
    return { ...d, kind: null, meet: suggested(today), unit: pr.unit || localUnit() };
  }, [coach, today]);
  const [a, setA] = useState(fresh);
  const [draft, setDraft] = useState(starter);
  const [bi, setBi] = useState(0); // the block and the day of your own program on screen
  const [di, setDi] = useState(0);
  const [ownDate, setOwnDate] = useState(null);
  const [view, setView] = useState(start);
  const [prev, setPrev] = useState(null);
  const [sheet, setSheet] = useState(null); // 'short' | 'import' | 'lifts'
  const [from, setFrom] = useState(null); // what the last import found: { app, u, m }
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(null); // someone back: { total, dates }
  const [next, setNext] = useState(null);
  const own = a.kind === 'own';
  const set = (p) => setA((x) => ({ ...x, ...p }));

  const refs = { login: useRef(null), own: useRef(null), oday: useRef(null), lifts: useRef(null), weight: useRef(null), made: useRef(null), sheet: useRef(null), imp: useRef(null) };
  const now = useRef({});
  now.current = { a, view, draft, bi, di };

  // ---------- messages
  const noteT = useRef(null);
  useEffect(() => () => clearTimeout(noteT.current), []);
  const tell = (n, ms) => {
    clearTimeout(noteT.current);
    setNote(n);
    noteT.current = setTimeout(() => setNote(null), ms);
  };
  const say = (text) => tell({ text }, 2200);
  const sayUndo = (text, undo) => tell({ text, action: 'Undo', onAction: () => { setNote(null); undo(); } }, 4500);

  // ---------- from screen to screen
  const move = useSharedValue({ from: null, to: start, dir: 1, still });
  const t = useSharedValue(1);
  const out = useSharedValue(1);
  const gone = useRef(null);
  const starting = useRef(null);
  useEffect(() => () => clearTimeout(gone.current), []);
  const go = (to, then) => {
    const was = now.current.view;
    if (was === to) return;
    Keyboard.dismiss();
    clearTimeout(noteT.current);
    setNote(null);
    setSheet(null);
    // The old screen starts to leave with the tap, while the new one is still being made.
    const dir = STEPS.indexOf(to) >= STEPS.indexOf(was) ? 1 : -1;
    move.set({ from: was, to, dir, still });
    t.set(still ? 1 : 0);
    out.set(still ? 1 : 0);
    if (!still) out.set(withTiming(1, { duration: STEP_MS, easing: OUT4 }));
    setPrev(was);
    setView(to);
    now.current.view = to;
    clearTimeout(gone.current);
    starting.current = () => {
      const play = () => { if (to === 'made' && refs.made.current) refs.made.current.reveal(); };
      if (still) {
        setPrev(null);
        play();
        if (then) then();
        return;
      }
      // Motion waits until the new screen is on the glass, or its first frames are lost.
      requestAnimationFrame(() => {
        if (now.current.view !== to) return;
        t.set(withTiming(1, { duration: STEP_MS, easing: OUT4 }));
        play();
        gone.current = setTimeout(() => { setPrev(null); if (then) then(); }, STEP_MS + 40);
      });
    };
  };
  useLayoutEffect(() => {
    const f = starting.current;
    starting.current = null;
    if (f) f();
  });
  const path = pathOf(a.kind);
  const step = (d) => {
    const k = path[path.indexOf(now.current.view) + d];
    if (k) go(k);
    else if (d > 0) finish();
  };

  // ---------- saving
  const saving = useRef(false);
  const finish = async () => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    const x = now.current.a;
    try {
      await onDone(x.kind === 'own' ? { ...x, own: now.current.draft } : x);
    } catch {
      say('That didn’t save. Try again.');
    }
    saving.current = false;
    setBusy(false);
  };

  // ---------- login, and someone back on a new phone
  const inside = (r) => {
    if (!needsSetup(store.get())) {
      if (!r.back) {
        onReady();
        return;
      }
      setFound(r.back);
      setNext(upNext(coach, store));
      go('back');
      return;
    }
    coach.set({ data: store.get() });
    setA(fresh()); // the account may have brought your numbers along
    go('goal');
    // A new account says so once, in case they logged in the wrong way and their plan sits
    // under another address.
    if (r.email) tell({ text: `New account: ${r.email}`, action: 'Switch', top: true, onAction: async () => { setNote(null); await account.logout(); go('login'); } }, 5000);
  };
  const bringBack = useCallback(async (onStep) => {
    const r = await account.restore((n) => { setNext(upNext(coach, store)); onStep(n); });
    if (r.ok) setNext(upNext(coach, store));
    return r;
  }, [account, coach, store]);

  // ---------- answers
  // Changing the unit later converts what is already there.
  const pickUnit = (to) => setA((x) => {
    if (x.unit === to) return x;
    const c = (v) => (num(v) ? String(toUnit(num(v), x.unit, to)) : v);
    return { ...x, unit: to, maxes: Object.fromEntries(LIFTS.map((k) => [k, c(x.maxes[k])])), bw: c(x.bw) };
  });
  const dateNext = () => {
    if (own) {
      setDraft((d) => ({ ...d, meet: ownDate }));
      go('own');
    } else if (meetWeeks(today, a.meet) < RULES.shortMeet) setSheet('short');
    else step(1);
  };
  const ownNext = () => {
    const gap = emptyDay(draft);
    if (!gap) {
      step(1);
      return;
    }
    say(`Add a lift to day ${gap.d + 1} first`);
    refs.own.current.shake(gap);
  };
  const openDay = (i, empty) => {
    setDi(i);
    now.current.di = i;
    go('oday', empty ? () => refs.oday.current && refs.oday.current.pick() : null);
  };
  // A day left with nothing on it goes away again.
  const leaveDay = () => {
    const { draft: d, bi: b, di: i } = now.current;
    if (!d.blocks[b].days[i].ex.length && d.blocks[b].days.length > 1) setDraft(edit.removeDay(d, b, i));
    go('own');
  };
  const removeDay = () => {
    const { draft: old, bi: b, di: i } = now.current;
    setDraft(edit.removeDay(old, b, i));
    setDi(0);
    go('own');
    sayUndo(`Day ${i + 1} removed`, () => { setDraft(old); setBi(b); setDi(i); go('oday'); });
  };
  const imported = (got, count) => {
    setSheet(null);
    setFrom(got);
    set({ maxSrc: 'est' });
    refs.lifts.current.fill(got, () => { if (count) say(`${count.toLocaleString('en-US')} ${count === 1 ? 'workout' : 'workouts'} added to History`); });
  };
  const startTrial = async (period) => {
    if (busy) return;
    setBusy(true);
    const r = onBuy ? await onBuy(period).catch(() => ({})) : {};
    setBusy(false);
    if (r.ok) go('remind');
    else if (!r.cancelled) say('The trial isn’t ready yet');
  };
  const remindMe = async () => {
    if (!(await setTrialReminder(remindOn(today), longD(endsOn(today))))) say('Notifications are off for Kinbar');
    finish();
  };

  // ---------- Back, on screen and on Android
  const stepBack = () => {
    if (view === 'lifts' && refs.lifts.current.back()) return true;
    if (view === 'oday') leaveDay();
    else if (view === 'date' && own) go('own');
    else if (view === 'trial') step(-1);
    else if (view === 'goal') {
      if (!onClose) return false;
      onClose();
    } else if (NO_BAR.includes(view)) return view !== 'login';
    else step(-1);
    return true;
  };
  const back = () => {
    if (busy) return true;
    if (sheet === 'import') refs.imp.current.back();
    else if (sheet) refs.sheet.current.close();
    else if (['login', 'own', 'oday', 'weight'].includes(view) && refs[view].current && refs[view].current.back()) return true;
    else return stepBack();
    return true;
  };
  useImperativeHandle(ref, () => ({ back }));
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => backRef.current());
    return () => s.remove();
  }, []);

  useOpener('onboard', ({ to, answers, own: mine }) => {
    if (answers) setA((x) => ({ ...x, ...answers }));
    if (mine) setDraft(mine);
    if (to === 'back') { setFound({ total: 0, dates: [] }); setNext(upNext(coach, store)); }
    go(to);
  });

  const model = useMemo(() => (['made', 'program', 'trial'].includes(view) || ['made', 'program'].includes(prev)) && !own ? aheadModel(a, today) : null, [a, today, view, prev, own]);
  const pass = () => {
    if (own) return [draft.name, `${plural(draftWeeks(draft), 'week')} of training`];
    return model.g === 'off' ? ['Your off-season plan', '12 weeks to your max test'] : ['Your meet plan', `${plural(model.W, 'week')} to ${longD(model.D)}`];
  };
  const screens = {
    login: () => <Login ref={refs.login} onLogin={(o) => account.login({ ...o, step: true })} onCode={account.sendCode} onIn={inside} onToast={say} />,
    goal: () => <Goal kind={a.kind} onKind={(kind) => set({ kind })} onOwn={() => { set({ kind: 'own' }); go('own'); }} onNext={() => step(1)} onToast={say} />,
    own: () => (
      <Own
        ref={refs.own}
        draft={draft}
        bi={bi}
        still={still}
        onDraft={setDraft}
        onBlock={setBi}
        onDay={(i) => openDay(i, !draft.blocks[bi].days[i].ex.length)}
        onAddDay={() => { setDraft(edit.addDay(draft, bi)); openDay(draft.blocks[bi].days.length, true); }}
        onMeet={() => { setOwnDate(draft.meet || suggested(today)); go('date'); }}
        onNext={ownNext}
        say={sayUndo}
      />
    ),
    oday: () => (draft.blocks[bi] && draft.blocks[bi].days[di] ? <OwnDay ref={refs.oday} coach={coach} draft={draft} bi={bi} di={di} still={still} onDraft={setDraft} onDone={leaveDay} onRemoveDay={removeDay} say={sayUndo} /> : null),
    date: () => <DateStep meet={own ? ownDate : a.meet} today={today} own={own} onMeet={own ? setOwnDate : (meet) => set({ meet })} onNext={dateNext} still={still} />,
    units: () => <Units unit={a.unit} onUnit={pickUnit} onNext={() => step(1)} />,
    lifts: () => <Lifts ref={refs.lifts} maxes={a.maxes} unit={a.unit} maxSrc={a.maxSrc} from={from} today={today} still={still} onMax={(k, v) => setA((x) => ({ ...x, maxes: { ...x.maxes, [k]: v } }))} onSrc={(maxSrc) => set({ maxSrc })} onNext={() => step(1)} onImport={store ? () => setSheet('import') : null} onToast={say} />,
    style: () => <Style comp={a.comp} onComp={(k, v) => setA((x) => ({ ...x, comp: { ...x.comp, [k]: v } }))} onNext={() => step(1)} />,
    days: () => <Days days={a.days} len={a.len} onDays={(days) => set({ days })} onLen={(len) => set({ len })} onNext={() => step(1)} />,
    weight: () => <Weight ref={refs.weight} bw={a.bw} sex={a.sex} unit={a.unit} still={still} onBw={(bw) => set({ bw })} onSex={(sex) => set({ sex })} onNext={() => step(1)} />,
    made: () => <Made ref={refs.made} M={model} still={still} onNext={() => step(1)} onMore={() => setSheet('lifts')} />,
    program: () => <Plan M={model} a={a} today={today} still={still} busy={busy} onStart={() => step(1)} />,
    trial: () => { const [name, line] = pass(); return <Trial name={name} line={line} today={today} still={still} busy={busy} onStart={startTrial} onClose={() => go(own ? 'own' : 'program')} />; },
    remind: () => <Remind today={today} still={still} onOn={remindMe} onLater={finish} />,
    back: () => <Back total={found.total} dates={found.dates} today={today} next={next} still={still} onRestore={bringBack} onNext={onReady} onSkip={() => { account.endRestore(); onReady(); }} />,
  };
  const at = path.filter((k) => !SELL.includes(k));
  const place = at.indexOf(view === 'oday' || (own && view === 'date') ? 'own' : view) + 1;
  const shown = prev && prev !== view ? [prev, view] : [view];
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <View testID="onboarding" style={{ flex: 1, overflow: 'hidden', backgroundColor: C.bg }}>
        <View style={{ flex: 1 }} accessibilityElementsHidden={!!sheet} importantForAccessibility={sheet ? 'no-hide-descendants' : 'auto'}>
          {shown.map((v) => <Slide key={v} id={v} move={move} t={t} out={out} active={v === view}>{screens[v]()}</Slide>)}
          <Bar at={place} of={at.length} hidden={NO_BAR.includes(view)} onBack={view !== 'goal' || onClose ? stepBack : null} />
        </View>
        {sheet === 'short' ? (
          <Sheet ref={refs.sheet} inMs={420} outMs={240} onClosed={() => setSheet(null)} label="Short prep">
            <ShortSheet meet={a.meet} today={today} onOk={() => refs.sheet.current.close(() => step(1))} onClose={() => refs.sheet.current.close()} />
          </Sheet>
        ) : null}
        {sheet === 'lifts' ? (
          <Sheet ref={refs.sheet} inMs={420} outMs={280} onClosed={() => setSheet(null)} label="Lift by lift">
            <LiftSheet M={model} a={a} onClose={() => refs.sheet.current.close()} />
          </Sheet>
        ) : null}
        {sheet === 'import' ? <ImportSheet ref={refs.imp} coach={coach} store={store} guess={a.unit} today={today} onClosed={() => setSheet(null)} onDone={imported} /> : null}
        <Note note={note} />
      </View>
    </KeyboardAvoidingView>
  );
});
