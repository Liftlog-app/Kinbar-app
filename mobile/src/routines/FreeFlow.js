import React, { useRef, useState } from 'react';
import { Pages, usePages } from '../plan/pages';
import { useStable } from '../onboard/parts';
import { FreeList } from './FreeList';
import { RoutineEdit } from './RoutineEdit';
import { addRoutine, editRoutine, listRoutines, removeRoutine, routineById, routineKey } from './logic';
import { undoOf } from '../workout/edits';

// What Update compares: the name and the lifts.
const markOf = ({ name, ex }) => JSON.stringify({ name, ex });

// Free session, over the Workout tab: the list -> a routine's lifts, or an empty workout. With no
// routines yet it opens on the empty workout. What you change is a copy until Update saves it; an
// empty workout is only kept once you start it.
export function FreeFlow({ coach, data, store, clock, today, from, front, live, onBack, onCover, onReveal, onStart, onLive }) {
  const guard = useRef(null); // the editor asks before it lets you go
  const [none] = useState(() => !listRoutines(data).length);
  const blank = (temp) => addRoutine(store.get(), { name: temp ? 'Quick workout' : `Routine ${listRoutines(store.get()).length + 1}`, temp }).routine;
  const nav = usePages({ first: none ? ['new', { fly: from }] : ['list', { fly: from }], front, ask: (p) => p.page !== 'list' && !!guard.current && guard.current(), onBack, onCover, onReveal });
  const { push, pop, say, toast } = nav;
  const copy = (r, isNew) => ({ r, isNew, was: markOf(r) });
  const [draft, setDraft] = useState(() => (none ? copy(blank(true), true) : null)); // the one being edited
  const [sel, setSel] = useState(null);
  const make = (temp, fly) => {
    setDraft(copy(blank(temp), true));
    push(temp ? 'new' : 'edit', { fly });
  };
  const put = useStable((fn) => setDraft((d) => ({ ...d, r: fn(d.r) })));
  const begin = (id, box) => {
    toast.hide();
    onStart(routineKey(id), box ? { button: box } : null);
  };
  const save = async (box) => {
    const { r, isNew } = draft;
    const now = store.get();
    const all = (now.profile || {}).routines || [];
    if (r.temp) {
      if (live) return say('Finish your workout first');
      // Only one unsaved empty workout at a time.
      await store.putProfile({ routines: [...all.filter((x) => !x.temp), r] });
      return begin(r.id, box);
    }
    const old = routineById(now, r.id);
    if (!isNew && !old) return pop();
    const name = r.name.trim().slice(0, 40) || (old || JSON.parse(draft.was)).name;
    const patch = isNew ? { routines: [...all, { ...r, name }] } : editRoutine(now, r.id, (q) => ({ ...q, name, ex: r.ex }));
    const was = undoOf(now.profile, patch);
    setSel(r.id);
    pop('list');
    say(`${name} ${isNew ? 'saved' : 'updated'}`, () => store.putProfile(was));
    return store.putProfile(patch);
  };
  const del = (id) => {
    const now = store.get();
    const r = routineById(now, id);
    const patch = removeRoutine(now, id);
    const was = undoOf(now.profile, patch);
    const text = `${r.name} deleted`;
    if (listRoutines(now).length > 1) {
      pop('list');
      say(text, () => { store.putProfile(was); setSel(id); });
    } else pop('tab', { text, undo: was });
    store.putProfile(patch);
  };
  const name = live ? live[1].dn || 'Workout' : null;
  const draw = (p) => {
    if (p.page === 'list') {
      return (
        <FreeList
          coach={coach}
          clock={clock}
          data={data}
          today={today}
          sel={sel}
          live={name}
          fly={p.fly}
          onBack={nav.back}
          onPick={setSel}
          onEdit={(id, fly, add) => { setSel(id); setDraft(copy(routineById(store.get(), id), false)); push('edit', { fly, start: add ? 'add' : null }); }}
          onEmpty={(b) => make(true, b)}
          onNew={(b) => make(false, b)}
          onStart={begin}
          onLive={onLive}
        />
      );
    }
    if (!draft) return null;
    const { r, isNew, was } = draft;
    return (
      <RoutineEdit
        coach={coach}
        clock={clock}
        data={data}
        store={store}
        r={r}
        put={put}
        dirty={markOf(r) !== was}
        temp={!!r.temp}
        isNew={isNew}
        start={p.start}
        fly={p.fly}
        guard={guard}
        say={say}
        hush={toast.hide}
        onDrop={() => pop()}
        onSave={save}
        onDelete={() => del(r.id)}
      />
    );
  };
  return <Pages nav={nav} draw={draw} />;
}
