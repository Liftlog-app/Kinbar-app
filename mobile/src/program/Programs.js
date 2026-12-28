import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { fonts, useTheme } from '../theme';
import { boxOf } from '../device/box';
import { buzz } from '../device/haptics';
import { Pop } from '../components/Pop';
import { Card, Push } from '../home/parts';
import { useTabSpace } from '../navigation/GlassTabBar';
import { shortD } from '../onboard/model';
import { C, T, useStable } from '../onboard/parts';
import { useLanding } from '../plan/move';
import { Choice, Dots, FIELD, Fold, GoRow, Leaving, Page, Rise, SheetRows } from '../plan/parts';
import { meetSoon, programsModel } from '../plan/settings';
import { Top } from '../workout/LogSheets';
import { useStill } from '../workout/TabCards';
import { useLand } from '../workout/land';

// Your programs, from the interactive design: one card each, the one that runs first. Pick one and
// the button below starts it. Switching deletes nothing.
const goLabel = (x, fresh) => (x.kinbar ? 'Switch to Kinbar’s plan' : x.st === 'fin' || x.st === 'done' ? 'Run it again' : x.st === 'new' ? 'Start program' : fresh ? 'Start from week 1' : `Resume week ${x.wk}`);

function Rename({ x, onDone }) {
  const t = useTheme();
  const [v, setV] = useState(x.name);
  const done = () => { Keyboard.dismiss(); onDone(v); };
  const [on, setOn] = useState(false);
  return (
    <View style={{ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <TextInput value={v} onChangeText={setV} onFocus={() => setOn(true)} onBlur={() => setOn(false)} maxLength={30} autoFocus selectTextOnFocus returnKeyType="done" onSubmitEditing={done} selectionColor={C.lime} maxFontSizeMultiplier={1.3} accessibilityLabel="Program name" testID="prog-name" style={[{ flex: 1, minWidth: 0, height: 48, paddingVertical: 0, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1.5, borderColor: on ? C.ink : '#6a6a66', backgroundColor: FIELD, color: C.ink, fontSize: 16 }, t.fontsLoaded ? { fontFamily: fonts.semibold } : { fontWeight: '600' }]} />
      <Pressable onPressIn={() => buzz(16)} onPress={done} accessibilityRole="button" testID="prog-name-save" style={({ pressed }) => ({ height: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: pressed ? '#333' : C.chip, justifyContent: 'center' })}><T w={600}>Save</T></Pressable>
    </View>
  );
}

function ProgramCard({ x, on, fresh, naming, onPick, onMore, onFresh, onName, spots }) {
  const still = useStill();
  const name = useRef(null);
  const land = useLand();
  const [hide, setHide] = useState(false);
  const place = useLanding(`prog-${x.pid}`, { onHide: setHide, onLand: () => land.land(48) });
  spots.current[x.pid] = name;
  const running = x.st === 'on';
  return (
    <Animated.View style={land.card}>
      <Card style={{ paddingVertical: 0, overflow: 'hidden' }} testID={`prog-card-${x.pid}`}>
        {naming ? <Rename x={x} onDone={onName} /> : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => { if (!on) buzz(10); onPick(x); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${x.name}, ${running ? 'running, ' : ''}${x.sub}`} testID={`prog-${x.pid}`} style={{ flex: 1, minHeight: 72, paddingVertical: 12, justifyContent: 'center' }}>
              <Animated.View style={[{ alignSelf: 'flex-start', transformOrigin: 'left' }, land.thing]}>
                <View ref={place} collapsable={false}><View ref={name} collapsable={false}><T s={16} w={600} lh={22} num="proportional" style={{ opacity: hide ? 0 : 1 }} testID={`prog-${x.pid}-title`}>{x.name}</T></View></View>
              </Animated.View>
              <T c={C.soft} num="proportional" testID={`prog-${x.pid}-sub`}>{running ? <T w={600}>Running</T> : null}{`${running ? ' · ' : ''}${x.sub}`}</T>
            </Pressable>
            {x.own || !(x.kinbar || running) ? (
              <Pressable onPress={() => { buzz(10); onMore(x); }} accessibilityRole="button" accessibilityLabel={`${x.name}, options`} testID={`prog-${x.pid}-more`} style={({ pressed }) => ({ width: 44, height: 44, marginRight: -12, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.chip : 'transparent' })}><Dots /></Pressable>
            ) : null}
          </View>
        )}
        {x.st === 'pause' ? (
          <Fold open={on && !naming}>
            <Choice h={44} r={22} items={[['on', `Week ${x.wk}`], ['new', 'Start over']]} value={fresh ? 'new' : 'on'} onPick={(v) => onFresh(v === 'new')} label="Where to start" prefix={on ? 'prog-from-' : `prog-${x.pid}-from-`} style={{ marginBottom: 16 }} />
          </Fold>
        ) : null}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 24, borderWidth: 2, borderColor: C.ink, opacity: on ? 1 : 0, transitionProperty: 'opacity', transitionDuration: still ? 0 : 200 }} />
      </Card>
    </Animated.View>
  );
}

// pick: the program picked, or null for the running one.
//   onGo(x, fresh, box)   start or resume x; box: where its name is
//   onEdit(pid, box) onRename(pid, name) onDelete(pid) onCreate() onKinbar()
export function Programs({ coach, data, today, back, pick, onPick, onBack, onGo, onEdit, onRename, onDelete, onCreate, onKinbar }) {
  const { width, height } = useWindowDimensions();
  const tabs = useTabSpace();
  const still = useStill();
  const { rows, live } = useMemo(() => programsModel(coach, today), [coach, data, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fresh, setFresh] = useState(false);
  const [naming, setNaming] = useState(null);
  const [going, setGoing] = useState(null);
  const [more, setMore] = useState(null); // the program its options are open for
  const [warn, setWarn] = useState(null); // its meet is close: the date
  const pop = useRef(null);
  const scroll = useRef(null);
  const at = useRef(0);
  const boxes = useRef({});
  const x = rows.find((r) => r.pid === pick) || rows[0];
  const on = (x.st === 'done' || x !== rows[0]) && !naming && going !== x.pid;
  useEffect(() => setFresh(false), [x.pid]);
  const spot = (pid) => boxOf(boxes.current[pid] || {}, width);
  const choose = useStable((r) => {
    setNaming(null);
    if (r.pid === x.pid) return;
    onPick(r.pid);
    // A card that unfolds behind the button comes up.
    setTimeout(() => {
      const b = spot(r.pid);
      const over = b ? b.y + (r.st === 'pause' ? 124 : 64) + 12 - (height - tabs - (r === rows[0] && r.st !== 'done' ? 0 : 50)) : 0;
      if (over > 0 && scroll.current) scroll.current.scrollTo({ y: at.current + over, animated: !still });
    }, still ? 0 : 300);
  });
  const go = () => onGo(x, fresh, spot(x.pid));
  const start = () => {
    const meet = rows[0].kinbar ? meetSoon(coach, today) : null;
    if (meet) setWarn(meet);
    else go();
  };
  const act = (fn) => () => pop.current.close(fn);
  return (
    <View style={{ flex: 1 }} collapsable={false}>
      <Page
        back={back}
        onBack={() => (naming ? setNaming(null) : onBack())}
        title="Your programs"
        top={24}
        testID="programs-page"
        scroll={scroll}
        onScroll={(e) => { at.current = e.nativeEvent.contentOffset.y; }}
        dock={on ? <Rise><Push top={0} off={live} label={live ? 'Finish your workout first' : goLabel(x, fresh)} onPress={live ? () => {} : start} testID="prog-go" /></Rise> : null}
      >
        <View accessibilityRole="radiogroup" accessibilityLabel="Your programs">
          {rows.map((r, i) => (
            <Leaving key={r.pid} apart gone={going === r.pid} onGone={() => { setGoing(null); onDelete(r.pid); }}>
              <View style={{ paddingTop: i ? 12 : 0 }}>
                <ProgramCard x={r} on={r.pid === x.pid} fresh={fresh && r.pid === x.pid} naming={naming === r.pid} onPick={choose} onMore={setMore} onFresh={setFresh} onName={(v) => { setNaming(null); if (v.trim() && v.trim() !== r.name) onRename(r.pid, v); }} spots={boxes} />
              </View>
            </Leaving>
          ))}
        </View>
        <Card style={{ marginTop: 12, paddingVertical: 0, overflow: 'hidden' }}>
          <GoRow first title="Create a program" onPress={onCreate} testID="programs-create" />
          <GoRow title="New Kinbar plan" onPress={onKinbar} testID="programs-kinbar" />
        </Card>
      </Page>
      {more ? (
        <Pop ref={pop} label={more.name} onClosed={() => setMore(null)} testID="prog-sheet">
          <Top title={more.name} onClose={() => pop.current.close()} />
          <SheetRows
            rows={[
              ...(more.own ? [['Edit', act(() => onEdit(more.pid, spot(more.pid))), 'prog-edit'], ['Rename', act(() => setNaming(more.pid)), 'prog-rename']] : []),
              ...(more.pid === rows[0].pid ? [] : [['Delete', act(() => setGoing(more.pid)), 'prog-delete', true]]),
            ]}
          />
        </Pop>
      ) : null}
      {warn ? (
        <Pop ref={pop} label={`Your meet is ${shortD(warn)}`} onClosed={() => setWarn(null)} testID="prog-warn">
          <Top title={`Your meet is ${shortD(warn)}`} onClose={() => pop.current.close()} />
          <T c={C.soft} style={{ marginTop: 4 }}>Switching now can cost you on meet day.</T>
          <Push top={24} label="Stay on the meet plan" onPress={() => pop.current.close()} testID="prog-stay" />
          <Push top={8} lime={false} label="Switch anyway" onPress={act(go)} testID="prog-anyway" />
        </Pop>
      ) : null}
    </View>
  );
}
