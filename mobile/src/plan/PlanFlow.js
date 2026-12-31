import React, { useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { boxOf } from '../device/box';
import { useTabSpace } from '../navigation/GlassTabBar';
import { longD, shortD } from '../onboard/model';
import { PlanSetup } from '../setup/PlanSetup';
import { setupPatch } from '../setup/model';
import { PlanScreen } from './PlanScreen';
import { PlanSettings } from './PlanSettings';
import { Advanced } from './Advanced';
import { NextBlock } from './NextBlock';
import { MeetDate } from './MeetDate';
import { DayEdit } from './DayEdit';
import { flyTo as fly } from './move';
import { Pages, usePages } from './pages';
import { changePatch, planLive, programsModel, startsMonday } from './settings';
import { addOwnPatch, againPatch, blockOf, changeOwnPatch, deletePatch, findOwn, renamePatch, resumePlanPatch } from '../program/plans';
import { draftGap, draftOf, edit, emptyDraft, isOwn, toProgram } from '../program/own';
import { Day, Days, LeaveSheet, Week } from '../program/Builder';
import { Programs } from '../program/Programs';
import { afterMeetPatch, lifeModel, ownMeetDone } from './life';
import { planOf } from './view';
import { planPage } from './page';
import { num } from '../home/today';
import { AttemptsScreen, ResultsScreen } from '../meet/MeetScreens';

// The plan and the pages off it, one over the other over the Workout tab:
//   plan -> edit a day | settings -> advanced, meet date, next block (End block early)
//   plan -> attempts, meet results | the title -> your programs -> days a week -> the week -> a day
// A program of your own has the same week and day pages for its settings and its days.
// start opens straight on a page (from Home or a card); Back then leaves the plan. A page that is
// covered stays as it was, so going back finds it where you left it.
const NAMES = { settings: 'Plan settings', next: 'Next block', programs: 'Your programs', days: 'Days a week' };
const OWN = ['days', 'build', 'bday']; // the builder's pages: they show the draft
const draftFor = (p) => { const d = draftOf(p); return { d, was: JSON.stringify(d), pid: p.pid, bi: 0 }; };
// One day of it, opened on its own: Update there saves the program.
const soloDraft = (p, d) => { const x = draftOf(p); return { ...draftFor(p), bi: d.bi, di: d.di, solo: true, day: { d: x, di: d.di, mark: JSON.stringify(x) } }; };
// What takes a patch back.
const before = (pr, patch) => Object.fromEntries(Object.keys(patch).map((k) => [k, pr[k]]));

// from: the Workout card's bar, which travels. shots: the attempts on that card, which travel too. first: what a page opens on after Undo. home: it stands over another tab than Workout, which it
// is called by (Meets), and opens out of `grow`. onCover: the
// tab behind is hidden. day: start is 'day', the pencil on the Workout tab: the editor of that day of
// this week, and back to the tab. onReveal(news): it is about to be seen again; news is what it should say.
export function PlanFlow({ coach, data, store, clock, today, start: asked, from, shots, first, day, home, grow, front, onBack, onDay, onCover, onReveal }) {
  const pad = useRef(null); // the number pad of the attempts and the results: Back closes it first
  const guard = useRef(null); // Edit a day asks before it lets you go
  const pr = coach.__data().profile || {};
  const own = isOwn(pr.program); // a program you built is running
  const none = !own && !planOf(pr); // an older kind of program: only Your programs
  // A day that can't be changed (any more) opens the plan instead.
  const [only] = useState(() => {
    if (asked !== 'day') return null;
    const v = planPage(coach, today, clock());
    const d = v && v.week(v.cur).days.find((x) => x.k === day && x.edit);
    return d ? { week: v.cur + 1, k: d.k, name: d.name, now: d.now, here: d.here, live: d.live, W: d.W, bi: d.bi, di: d.di } : null;
  });
  const start = asked === 'day' && !only ? undefined : asked;
  // The program being built or changed: { d, was (as it was, for "changed"), pid (null: a new one),
  // bi (the block shown), di and solo (a day opened from the plan page), from,
  // day: { d, di, mark } the program as it was when the day opened, for Cancel }.
  const [work, setWork] = useState(() => (own && only ? soloDraft(pr.program, only) : start === 'edit' && own ? draftFor(pr.program) : null));
  const dirty = !!work && JSON.stringify(work.d) !== work.was;
  const [leave, setLeave] = useState(false);
  const ask = (p) => {
    if ((p.page === 'day' || p.page === 'bday') && guard.current) return guard.current() || true;
    if (p.page === 'attempts' || p.page === 'results') return !!(pad.current && pad.current.shut());
    if (!work || p.page !== 'build') return false;
    if (dirty) setLeave(true);
    return dirty;
  };
  const first1 = start === 'setup' ? null : only ? [own ? 'bday' : 'day', { day: only, fly: from }] : start === 'edit' && own ? ['build', { meet: true }] : none ? ['programs'] : [start && start !== 'edit' ? start : 'plan', { how: grow ? 'grow' : !start && from ? 'bar' : start === 'results' ? 'fade' : 'rise', from: grow, shots }];
  const nav = usePages({ first: first1, front, ask, onBack, onCover, onReveal });
  const { pages, setPages, top, push, pop, back: goBack, say, toast, count } = nav;
  const tabs = useTabSpace();
  const { height } = useWindowDimensions();
  // What flies to the Workout tab stays where it is when that tab isn't the one behind.
  const flyTo = (x) => { if (!home || !x.to.startsWith('wk-')) fly(x); };
  const [setup, setSetup] = useState(start === 'setup');
  const [pick, setPick] = useState(null); // the program picked on Your programs
  const [nope, setNope] = useState(null); // the block that still needs a lift
  const nameBox = useRef(null);
  const meet = own ? pr.program.meet : (pr.plan || {}).meet;
  // The results of a meet that is already logged can be changed while its recovery lasts.
  const after = !own && !meet ? (pr.plan || {}).after : null;
  const raced = meet || ((pr.meets || []).some((x) => x.date === after) ? after : null);
  const planName = own ? pr.program.name : 'Plan';
  const put = (patch) => store.putProfile(patch);
  useEffect(() => {
    if (!nope) return undefined;
    const x = setTimeout(() => setNope(null), 900);
    return () => clearTimeout(x);
  }, [nope]);

  // The plan can change on Home while a page here is still open behind it ("I didn't compete"
  // after opening the results): a page about a meet or a day that is gone gives way to the plan.
  const plan = own || none ? null : planOf(pr);
  const isGone = (p) => {
    if (p.leaving || p.page === 'plan' || p.page === 'programs' || OWN.includes(p.page)) return false;
    if (p.page === 'results') return !raced;
    if (p.page === 'attempts') return !meet;
    if (p.page === 'day') return !(plan && plan.weeks[p.day.week - 1] && plan.weeks[p.day.week - 1].days.some((d) => d.k === p.day.k));
    return !plan;
  };
  const gone = pages.some(isGone) || (none && pages.some((p) => p.page === 'plan'));
  useEffect(() => {
    if (!gone || none) return;
    guard.current = null;
    if (pages[0].page === 'plan') setPages(pages.slice(0, 1));
    else onBack();
  }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- what the pages do ----------
  const life = plan ? lifeModel(coach, today) : null;
  const live = coach.liveSess();
  const change = (ch, text) => {
    const patch = changePatch(coach, ch, today);
    const was = before(pr, patch);
    put(patch);
    if (text) say(text, () => put(was));
  };
  const startBlock = (o, box) => {
    const patch = changePatch(coach, { next: o.k }, today);
    const wait = startsMonday(coach, { next: o.k }, today);
    const was = before(pr, patch);
    if (box) flyTo({ to: 'wk-block', key: o.k + count.current, text: o.name, from: box, s: 20, w: 700, lh: 26, ls: -0.02, size: 12, max: height - tabs });
    put(patch);
    pop('tab', { text: `${o.name} ${wait ? 'starts Monday' : 'started'}`, undo: was, page: 'next', first: o.k });
  };
  const setMeet = (iso, box) => {
    const patch = changePatch(coach, { kind: 'meet', meet: iso }, today);
    const was = before(pr, patch);
    const text = `Meet ${pr.plan.kind === 'meet' ? 'moved to' : 'set for'} ${longD(iso)}`;
    const under = pages[pages.length - 2];
    const home = !under || under.page === 'next'; // it lands on the Workout card, else on the plan
    if (box) flyTo({ to: home ? 'wk-meet' : 'plan-meet', key: iso + count.current, text: shortD(iso), from: box, s: 16, w: 600, lh: 24, size: home ? 16 : 14, right: true, max: height - tabs });
    put(patch);
    if (home) pop('tab', { text, undo: was, page: 'move', first: iso });
    else {
      pop('plan');
      say(text, () => put(was));
    }
  };
  // A meet's results. Logged on or after meet day, the recovery week is next (or your own program goes
  // on without a date); before it, or once more later on, only the results change.
  const saveMeet = (patch, box) => {
    const over = meet && today >= meet;
    const next = !over ? {} : own ? ownMeetDone(coach) : afterMeetPatch(coach, today);
    const all = { ...patch, ...next };
    const was = before(pr, all);
    if (box && !own) flyTo({ to: 'wk-total', key: `${raced}|${count.current++}`, text: num(patch.meets[0].total), from: box, s: 40, w: 800, lh: 44, ls: -0.04, size: 40, max: height - tabs });
    if (!over && pages.indexOf(top) > 0) {
      pop();
      say('Results saved', () => put(was));
    } else pop('tab', { text: 'Results saved', undo: was, page: 'results' });
    put(all);
  };
  // ---------- your programs ----------
  const busy = (pid) => !!planLive(coach) && own && pid === pr.program.pid && (say('Finish your workout first'), true);
  const goProgram = (x, fresh, box) => {
    const patch = x.st === 'done' ? againPatch(coach) : resumePlanPatch(coach, x.pid, { fresh });
    if (!patch) return;
    const was = before(pr, patch);
    if (box) flyTo({ to: 'wk-name', key: x.pid + count.current, text: x.name, from: box, s: 16, w: 600, lh: 22, size: 16, max: height - tabs });
    pop('tab', { text: `${x.name} is running`, undo: was });
    put(patch);
  };
  const renameOwn = (pid, name) => {
    const patch = renamePatch(coach, pid, name);
    if (patch) put(patch);
  };
  const deleteOwn = (pid) => {
    const patch = deletePatch(coach, pid);
    if (!patch) return;
    const x = (pr.plans || []).find((y) => y.pid === pid);
    const was = before(pr, patch);
    if (pick === pid) setPick(null);
    put(patch);
    say(`${x.name} deleted`, () => put(was));
  };
  const editOwn = (pid, box) => {
    const p = findOwn(coach, pid);
    if (!p || busy(pid)) return;
    setWork(draftFor(p));
    push('build', { fly: box });
  };

  // ---------- building ----------
  const putD = (next) => setWork((w) => (w ? { ...w, d: typeof next === 'function' ? next(w.d) : next } : w));
  const startNew = (d, box) => {
    setWork({ d, was: JSON.stringify(d), pid: null, bi: 0, from: box || null });
    push('build', { how: box ? 'swap' : 'rise' });
  };
  const opened = (d, di, was = d) => ({ d: was, di, mark: JSON.stringify(d) });
  // was: the program before a day was added to it.
  const goDay = (di, box, add, was) => {
    setWork((w) => ({ ...w, di, day: opened(w.d, di, was) }));
    push('bday', { fly: box, start: add ? 'add' : null });
  };
  // Back to the week. A day left empty isn't kept.
  function doneDay() {
    const { d, bi, di } = work;
    if (!d.blocks[bi].days[di].ex.length && d.blocks[bi].days.length > 1) putD(edit.removeDay(d, bi, di));
    pop();
  }
  // Cancel: the day as it was, also after you copied or removed one.
  const dropDay = () => {
    setWork((w) => ({ ...w, d: w.day.d, di: Math.min(w.day.di, w.day.d.blocks[w.bi].days.length - 1) }));
    pop();
  };
  const removeDay = () => {
    const { d, bi, di } = work;
    putD(edit.removeDay(d, bi, di));
    if (work.solo) setWork((w) => ({ ...w, di: 0 }));
    else pop();
    say(`Day ${di + 1} removed`, () => setWork((w) => (w ? { ...w, d, bi, di: w.solo ? di : w.di } : w)));
  };
  const saveOwn = () => {
    const { pid, solo, d } = work;
    const gap = draftGap(d);
    if (gap >= 0) {
      const b = d.blocks[gap];
      if (solo) setWork((w) => ({ ...w, solo: false, bi: gap }));
      else setWork((w) => ({ ...w, bi: gap }));
      if (solo) push('build');
      setNope({ bi: gap, n: ++count.current });
      say(d.blocks.length > 1 ? `Add a lift to ${b.name} first` : 'Add a lift first');
      return;
    }
    const list = pages.some((p) => p.page === 'programs' && !p.leaving);
    if (!pid) {
      const a = addOwnPatch(coach, toProgram(d));
      const box = boxOf(nameBox, 0);
      if (box) flyTo({ to: `prog-${a.pid}`, key: a.pid, text: a.patch.plans[0].name, from: { x: box.x + 12, y: box.y + 5 }, s: 28, w: 800, lh: 38, ls: -0.04, size: 16, max: height - tabs });
      put(a.patch);
      setPick(a.pid);
      if (list) pop('programs');
      else pop();
      return;
    }
    const p = findOwn(coach, pid);
    if (!p || busy(pid)) return;
    const same = JSON.stringify(d) === work.was;
    const patch = same ? null : changeOwnPatch(coach, pid, toProgram(d, p, blockOf(coach, pid)));
    const was = patch && before(pr, patch);
    if (patch) put(patch);
    if (pages.indexOf(top) > 0) {
      pop();
      if (patch) say('Changes saved', () => put(was));
    } else pop('tab', patch ? { text: 'Changes saved', undo: was } : undefined);
  };
  const openDay = (d, fly) => {
    // A workout already under way on that day opens instead: its sets belong to the lifts it started with.
    if (d.live) onDay(d.k);
    else if (own) {
      if (busy(pr.program.pid)) return;
      setWork(soloDraft(pr.program, d));
      push('bday', { fly });
    }
    else push('day', { day: d, fly });
  };

  const draw = (p, i) => {
    const under = pages[i - 1];
    const label = !under ? home || 'Workout' : under.page === 'plan' ? planName : NAMES[under.page] || 'Back';
    if (isGone(p) || (none && p.page !== 'programs' && !OWN.includes(p.page))) return null;
    if ((p.page === 'build' || p.page === 'bday') && !work) return null;
    switch (p.page) {
      case 'settings': return <PlanSettings coach={coach} today={today} onBack={goBack} onMove={() => push('move')} onEnd={() => push('next')} onAdvanced={() => push('advanced', { how: 'slide' })} onChange={(ch) => change(ch, ch.daysPerWeek && (pr.plan.edits || []).length ? 'Your day edits are cleared' : '')} />;
      case 'advanced': return <Advanced coach={coach} today={today} onBack={goBack} onLengths={(ch) => change(ch, 'Block lengths saved')} onChange={change} onProfile={put} />;
      case 'next': return <NextBlock coach={coach} today={today} ended={life && life.kind === 'block' ? life.ended : null} first={first} back={label} onBack={goBack} onPrograms={() => push('programs')} onMeet={() => push('move')} onStart={startBlock} />;
      case 'move': return <MeetDate coach={coach} today={today} first={i ? null : first} back={label} say={say} onBack={goBack} onSet={setMeet} />;
      case 'day': return (
        <DayEdit
          coach={coach}
          data={data}
          store={store}
          clock={clock}
          day={p.day}
          fly={p.fly}
          guard={guard}
          say={say}
          hush={toast.hide}
          onBack={(text, undo) => {
            if (!i) return pop('tab', text ? { text, undo } : undefined);
            pop();
            if (text) say(text, undo);
            else toast.hide();
            return undefined;
          }}
        />
      );
      case 'attempts': return <AttemptsScreen ref={pad} coach={coach} store={store} today={today} meet={meet} back={label} onBack={goBack} say={say} shots={p.shots} />;
      case 'results': return (
        <ResultsScreen ref={pad} coach={coach} store={store} today={today} meet={raced} back={label} onBack={goBack} onSave={saveMeet} />
      );
      case 'programs': return <Programs coach={coach} data={data} today={today} back={label} pick={pick} onPick={setPick} onBack={goBack} onGo={goProgram} onEdit={editOwn} onRename={renameOwn} onDelete={deleteOwn} onCreate={() => push('days')} onKinbar={() => setSetup(true)} />;
      case 'days': return <Days back={label} programs={programsModel(coach, today).rows.filter((x) => x.own)} onBack={goBack} onUse={startNew} onEmpty={() => startNew(emptyDraft('My program'))} onCopy={(pid) => { const d = draftOf(findOwn(coach, pid)); startNew({ ...d, name: `${d.name} 2`.slice(0, 30) }); }} />;
      case 'build': return (
        <Week
          key={work.pid || 'new'}
          d={work.d}
          put={putD}
          bi={work.bi}
          onBlock={(bi) => setWork((w) => ({ ...w, bi }))}
          isNew={!work.pid}
          today={today}
          back={under && under.page === 'plan' ? 'Program' : label}
          nope={nope}
          from={work.from}
          fly={p.fly}
          openMeet={p.meet}
          nameBox={nameBox}
          say={say}
          onBack={goBack}
          onDay={(di, box) => goDay(di, box, !work.d.blocks[work.bi].days[di].ex.length)}
          onAddDay={() => { const di = work.d.blocks[work.bi].days.length; putD(edit.addDay(work.d, work.bi)); goDay(di, null, true, work.d); }}
          onSave={saveOwn}
        />
      );
      case 'bday': return (
        <Day
          coach={coach}
          data={data}
          store={store}
          d={work.d}
          put={putD}
          bi={work.bi}
          di={work.di}
          dirty={JSON.stringify(work.d) !== work.day.mark}
          start={p.start}
          fly={p.fly}
          guard={guard}
          say={say}
          hush={toast.hide}
          onDone={work.solo ? saveOwn : doneDay}
          onDrop={dropDay}
          onCopy={() => { const n = work.d.blocks[work.bi].days.length; setWork((w) => ({ ...w, d: edit.copyDay(w.d, w.bi, w.di), di: n })); say(`Copied to day ${n + 1}`); }}
          onRemoveDay={removeDay}
        />
      );
      default: return <PlanScreen back={home || 'Workout'} coach={coach} data={data} today={today} now={clock} from={from} onBack={goBack} onEdit={openDay} onTrain={(k, b) => onDay(k, b ? { button: b } : null)} onSettings={() => (own ? editOwn(pr.program.pid) : push('settings'))} onSwitch={() => push('programs')} onMove={() => push('move')} onAttempts={() => push('attempts')} onResults={() => push('results', { how: 'fade' })} />;
    }
  };

  return (
    <>
      <Pages nav={nav} draw={draw} />
      {leave && work ? (
        <LeaveSheet
          isNew={!work.pid}
          gap={draftGap(work.d) >= 0}
          onSave={saveOwn}
          onDrop={() => pop()}
          onClosed={() => setLeave(false)}
        />
      ) : null}
      {setup ? (
        <PlanSetup
          coach={coach}
          visible
          today={today}
          onClose={() => (start === 'setup' ? onBack() : setSetup(false))}
          onDone={async (a) => {
            await put(setupPatch(coach, a, today));
            setSetup(false);
            if (start === 'setup' || pages[0].page !== 'plan') return onBack();
            return setPages(pages.slice(0, 1));
          }}
        />
      ) : null}
    </>
  );
}
