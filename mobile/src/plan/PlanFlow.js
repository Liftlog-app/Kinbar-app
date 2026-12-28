import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Text } from '../components';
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
import { flyTo, usePageMove } from './move';
import { Pages, usePages } from './pages';
import { changePatch, startsMonday } from './settings';
import { addOwnPatch, changeOwnPatch, findOwn, resumePlanPatch } from '../program/plans';
import { draftOf, emptyDraft, isOwn, toProgram } from '../program/own';
import { BuildOwn } from '../program/BuildOwn';
import { AllPrograms, ResumeSheet, SwitchSheet } from '../program/ProgramSheets';
import { afterMeetPatch, lifeModel, ownMeetDone } from './life';
import { planOf } from './view';
import { AttemptsScreen, ResultsScreen } from '../meet/MeetScreens';

// The plan and the pages off it, one over the other over the Workout tab:
//   plan -> edit a day | settings -> advanced, meet date, next block (End block early)
//   plan -> attempts, meet results | the title -> your programs (sheets) -> all programs
// start opens straight on a page (from Home or a card); Back then leaves the plan. A page that is
// covered stays as it was, so going back finds it where you left it.
const BLANK = ['setup', 'edit']; // these are pop-ups over the tab, not pages
const NAMES = { settings: 'Plan settings', next: 'Next block' };
// What takes a patch back.
const before = (pr, patch) => Object.fromEntries(Object.keys(patch).map((k) => [k, pr[k]]));

// from: the Workout card's bar, which travels. first: what a page opens on after Undo. onCover: the
// tab behind is hidden. onReveal(news): it is about to be seen again; news is what it should say.
export function PlanFlow({ coach, data, store, clock, today, start, from, first, front, onBack, onDay, onCover, onReveal }) {
  const guard = useRef(null); // Edit a day asks before it lets you go
  const nav = usePages({ first: BLANK.includes(start) ? null : [start || 'plan', { how: !start && from ? 'bar' : 'rise' }], front, ask: (p) => (p.page === 'day' && guard.current ? (guard.current(), true) : false), onBack, onCover, onReveal });
  const { pages, setPages, top, push, pop, back: goBack, say, toast, count } = nav;
  const tabs = useTabSpace();
  const { height } = useWindowDimensions();
  const pr = coach.__data().profile || {};
  const own = isOwn(pr.program); // a program you built is running
  const none = !own && !planOf(pr); // an older kind of program: only the switcher
  const [sheet, setSheet] = useState(none && !start);
  const [setup, setSetup] = useState(start === 'setup');
  const [to, setTo] = useState(null); // the program to switch to (35)
  const [build, setBuild] = useState(start === 'edit' && own ? { pid: pr.program.pid, draft: draftOf(pr.program) } : null);
  const meet = own ? pr.program.meet : (pr.plan || {}).meet;
  const planName = own ? pr.program.name : 'Plan';
  const put = (patch) => store.putProfile(patch);

  // The plan can change on Home while a page here is still open behind it ("I didn't compete"
  // after opening the results): a page about a meet or a day that is gone gives way to the plan.
  const plan = own || none ? null : planOf(pr);
  const isGone = (p) => {
    if (p.leaving || p.page === 'plan' || p.page === 'programs') return false;
    if (p.page === 'results' || p.page === 'attempts') return !meet;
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
  const create = () => {
    setSheet(false);
    setBuild({ draft: emptyDraft('My program') });
  };
  const edit = (pid) => {
    const p = findOwn(coach, pid);
    if (p) setBuild({ pid, draft: draftOf(p) });
  };
  const saveOwn = async (d) => {
    if (build.pid) {
      const p = findOwn(coach, build.pid);
      if (p) await put(changeOwnPatch(coach, build.pid, toProgram(d, p)));
      setBuild(null);
      if (start === 'edit') onBack();
      return;
    }
    const { pid, patch } = addOwnPatch(coach, toProgram(d));
    await put(patch);
    setBuild(null);
    setTo(pid); // saved; start it now?
  };
  const openDay = (d, fly) => {
    // A workout already under way on that day opens instead: its sets belong to the lifts it started with.
    if (d.live) onDay(d.k);
    else if (own) setBuild({ pid: pr.program.pid, draft: draftOf(pr.program), at: { bi: d.bi, di: d.di }, k: d.here && !live ? d.k : null });
    else push('day', { day: d, fly });
  };

  const draw = (p, i) => {
    const under = pages[i - 1];
    const label = !under ? 'Workout' : under.page === 'plan' ? planName : NAMES[under.page] || 'Back';
    if (isGone(p) || (none && p.page !== 'programs')) return null;
    switch (p.page) {
      case 'settings': return <PlanSettings coach={coach} today={today} onBack={goBack} onMove={() => push('move')} onEnd={() => push('next')} onAdvanced={() => push('advanced', { how: 'slide' })} onChange={(ch) => change(ch, ch.daysPerWeek && (pr.plan.edits || []).length ? 'Your day edits are cleared' : '')} />;
      case 'advanced': return <Advanced coach={coach} today={today} onBack={goBack} onLengths={(ch) => change(ch, 'Block lengths saved')} onChange={change} onProfile={put} />;
      case 'next': return <NextBlock coach={coach} today={today} ended={life && life.kind === 'block' ? life.ended : null} first={first} back={label} onBack={goBack} onPrograms={() => setSheet(true)} onMeet={() => push('move')} onStart={startBlock} />;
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
            pop();
            if (text) say(text, undo);
            else toast.hide();
          }}
          onStart={(at) => onDay(p.day.k, at)}
        />
      );
      case 'attempts': return <AttemptsScreen coach={coach} store={store} today={today} meet={meet} Page={Page} back={label} onBack={goBack} />;
      case 'results': return (
        <ResultsScreen
          coach={coach}
          store={store}
          today={today}
          meet={meet}
          Page={Page}
          back={label}
          onBack={goBack}
          onSaved={async () => {
            // Logged on or after meet day: the recovery week is next (29).
            if (today < meet) return pop();
            // Leave this page first: the new plan has no meet for it to show.
            onBack('Meet saved.');
            return put(own ? ownMeetDone(coach) : afterMeetPatch(coach, today));
          }}
        />
      );
      case 'programs': return <AllPrograms coach={coach} store={store} today={today} Page={Page} back={label} onBack={goBack} onSwitch={setTo} onEdit={edit} onCreate={create} />;
      default: return <PlanScreen coach={coach} data={data} today={today} now={clock} from={from} onBack={goBack} onEdit={openDay} onSettings={() => (own ? edit(pr.program.pid) : push('settings'))} onSwitch={() => setSheet(true)} onMove={() => push('move')} onAttempts={() => push('attempts')} onResults={() => push('results')} />;
    }
  };

  return (
    <>
      <Pages nav={nav} draw={draw} />
      {sheet ? (
        <SwitchSheet
          coach={coach}
          today={today}
          onClose={() => (none ? onBack() : setSheet(false))}
          onSwitch={(pid) => {
            setSheet(false);
            setTo(pid);
          }}
          onAll={() => {
            setSheet(false);
            push('programs');
          }}
          onCreate={create}
          onRebuild={() => {
            setSheet(false);
            setSetup(true);
          }}
        />
      ) : null}
      {to ? (
        <ResumeSheet
          key={to}
          coach={coach}
          today={today}
          pid={to}
          onClose={() => {
            setTo(null);
            if (none && !(top && top.page === 'programs')) onBack();
          }}
          onGo={async (fresh) => {
            const patch = resumePlanPatch(coach, to, { fresh });
            setTo(null);
            // Leave first: this page belongs to the plan that is being paused.
            onBack();
            if (patch) await put(patch);
          }}
        />
      ) : null}
      {build ? (
        <BuildOwn
          key={`${build.pid || 'new'}${build.at ? build.at.di : ''}`}
          coach={coach}
          data={data}
          today={today}
          draft={build.draft}
          title={build.pid ? 'Edit program' : undefined}
          back={build.pid ? 'Program' : 'Your programs'}
          at={build.at}
          locked={!!live && !!build.pid && own && build.pid === pr.program.pid}
          onStart={build.k && onDay ? () => onDay(build.k) : null}
          onSave={saveOwn}
          onClose={() => {
            setBuild(null);
            if (start === 'edit' || (none && !(top && top.page === 'programs'))) onBack();
          }}
        />
      ) : null}
      {setup ? (
        <PlanSetup
          coach={coach}
          visible
          today={today}
          onClose={() => (none || start === 'setup' ? onBack() : setSetup(false))}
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

// The frame of the pages that keep their older look for now: attempts, results, all programs.
function Page({ back, onBack, title, children, footer, testID }) {
  const t = useTheme();
  const L = t.layout;
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const m = usePageMove();
  return (
    <View style={{ flex: 1 }} testID={testID} collapsable={false}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.bg }, m.back]} />
      <Animated.View style={[{ flex: 1 }, m.parts]}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: L.edge, paddingTop: insets.top + 8, paddingBottom: 32 + tabSpace, gap: L.between }}>
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={`Back to ${back}`} testID={`${testID}-back`} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text variant="body" tone="muted">{`‹ ${back}`}</Text>
          </Pressable>
          <Text variant="title" accessibilityRole="header">{title}</Text>
          {children}
          {footer ? <View style={{ marginTop: 12 }}>{footer}</View> : null}
        </ScrollView>
      </Animated.View>
    </View>
  );
}
