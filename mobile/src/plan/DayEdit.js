import React, { useMemo, useRef, useState } from 'react';
import { Pop } from '../components/Pop';
import { LiftEditor } from '../edit/LiftEditor';
import { bareSets, shift } from '../edit/numbers';
import { Push } from '../home/parts';
import { DAYS, dow } from '../home/lifts';
import { shortD } from '../onboard/model';
import { C, T } from '../onboard/parts';
import { swapAsk } from '../program/LiftPop';
import { Top } from '../workout/LogSheets';
import { secondOptions } from './edits';
import { addEdits, editsPatch } from './settings';
import { asEdits, draftDay, push, setOps } from './dayDraft';
import { buildSpec } from './view';

// Edit a day of Kinbar's plan, in the one lift editor. The competition lifts stay, and your plan sets
// the reps and weights of the main and second lifts. Update asks one thing: from now on, or just this
// day; the last week has nothing after it, so it asks nothing.
// day: { week, k, W, now, here, name }. guard: Back asks it before it leaves. onBack(text, undo).
export function DayEdit({ coach, data, store, clock, day, fly, guard, say, hush, onBack }) {
  const [draft, setDraft] = useState([]);
  const [warn, setWarn] = useState(null); // taper week: what waits for "Add anyway"
  const [keeping, setKeeping] = useState(false); // "Keep these changes?"
  const okd = useRef(false);
  const pop = useRef(null);
  const m = useMemo(() => draftDay(coach, clock, day, draft), [coach, data, clock, day, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => buildSpec(coach.__data().profile.plan), [coach, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const w = plan.weeks[day.week - 1];
  const date = w.days.find((d) => d.k === day.k).date;
  const taper = plan.kind === 'meet' && w.phase === 'taper';
  const names = m.lifts.map((l) => l.n);
  const latest = useRef(draft);
  latest.current = draft;
  const put = (more) => setDraft((d) => [].concat(more).reduce(push, d));

  const keep = (scope) => {
    const was = (coach.__data().profile.plan || {}).edits || [];
    store.putProfile(addEdits(coach, asEdits(draft, day, scope)));
    onBack(scope === 'on' ? 'Saved from now on' : day.now ? 'Saved for today' : 'Saved for this day', () => store.putProfile(editsPatch(coach, was)));
  };
  return (
    <LiftEditor
      coach={coach}
      data={data}
      store={store}
      lifts={m.lifts}
      dirty={m.dirty}
      guard={guard}
      say={say}
      hush={hush}
      fixed="Your plan sets this"
      risk={(go) => (taper && !okd.current ? setWarn({ go }) : go())}
      onDrop={() => onBack()}
      onSave={() => (day.week === plan.weeks.length ? keep('today') : setKeeping(true))}
      undoTo={() => { const was = latest.current; return () => setDraft(was); }}
      on={{
        sets: (i, sets) => put(m.lifts[i].del ? setOps(names[i], bareSets(m.lifts[i].sets), sets) : { op: 'sets', lift: names[i], sets: sets.length }),
        move: (a, b) => put({ op: 'order', names: shift(names, a, b) }),
        remove: (i) => put({ op: 'remove', lift: names[i] }),
        swap: (i, n) => put({ op: 'swap', lift: names[i], n }),
        add: (list) => put(list.map((n) => ({ op: 'add', n }))),
      }}
      ask={{
        add: () => ({ title: 'Add lifts', has: names }),
        // A second lift swaps inside its family; an accessory can become anything.
        swap: (i) => {
          const l = m.lifts[i];
          const kin = l.slot === 'second' ? secondOptions(l).map((o) => o.n).filter((n) => !names.includes(n)) : [];
          return { ...swapAsk(coach, l.n, { has: names }), ...(kin.length ? { only: kin } : null) };
        },
      }}
      page={{ title: day.name, sub: day.now ? 'Today' : `${DAYS[dow(date)]}, ${shortD(date)}`, top: 24, fly, testID: 'day-edit' }}
    >
      {warn ? (
        <Pop ref={pop} label="It’s taper week" onClosed={() => setWarn(null)} testID="taper-sheet">
          <Top title="It’s taper week" onClose={() => pop.current.close()} />
          <T c={C.soft} style={{ marginTop: 4 }}>Extra work now can leave you tired on meet day.</T>
          <Push top={24} label="Keep it light" onPress={() => pop.current.close()} testID="taper-keep" />
          <Push top={8} lime={false} label="Add anyway" onPress={() => pop.current.close(() => { okd.current = true; warn.go(); })} testID="taper-add" />
        </Pop>
      ) : null}
      {keeping ? (
        <Pop ref={pop} label="Keep these changes?" onClosed={() => setKeeping(false)} testID="keep-sheet">
          <Top title="Keep these changes?" onClose={() => pop.current.close()} />
          <Push top={12} label="Keep from now on" onPress={() => pop.current.close(() => keep('on'))} testID="keep-on" />
          <Push top={8} lime={false} label={day.now ? 'Just today' : 'Just this day'} onPress={() => pop.current.close(() => keep('today'))} testID="keep-today" />
        </Pop>
      ) : null}
    </LiftEditor>
  );
}
