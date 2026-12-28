import React, { useRef, useState } from 'react';
import { Pages, usePages } from '../plan/pages';
import { useStable } from '../onboard/parts';
import { FreeList } from './FreeList';
import { RoutineEdit } from './RoutineEdit';
import { addRoutine, editRoutine, listRoutines, removeRoutine, routineById, routineKey } from './logic';
import { undoOf } from '../workout/edits';

// Free session, over the Workout tab: the list -> a routine's lifts, or an empty workout. With no
// routines yet it opens on the empty workout. A routine saves as you change it; a new one is only
// kept once it has a lift, and an empty workout only when you start it.
export function FreeFlow({ coach, data, store, clock, today, from, front, live, onBack, onCover, onReveal, onStart, onLive }) {
  const [none] = useState(() => !listRoutines(data).length);
  const blank = (temp) => addRoutine(store.get(), { name: temp ? 'Quick workout' : `Routine ${listRoutines(store.get()).length + 1}`, temp }).routine;
  const nav = usePages({ first: none ? ['new', { fly: from }] : ['list', { fly: from }], front, onBack, onCover, onReveal });
  const { push, pop, say, toast } = nav;
  const [draft, setDraft] = useState(() => (none ? blank(true) : null)); // not saved yet
  const [sel, setSel] = useState(null);
  const latest = useRef(null);
  latest.current = draft;
  const make = (temp, fly) => {
    const r = blank(temp);
    setDraft(r);
    push(temp ? 'new' : 'edit', { id: r.id, isNew: true, fly });
  };
  // fn: the routine changed. Read from the store each time, so two quick taps both count.
  const put = useStable((id, fn) => {
    const now = store.get();
    if (routineById(now, id)) return store.putProfile(editRoutine(now, id, fn));
    if (!latest.current || latest.current.id !== id) return undefined; // deleted meanwhile
    const next = fn(latest.current);
    if (!next.temp && next.ex.length) {
      setDraft(null);
      setSel(id);
      return store.putProfile({ routines: [...((now.profile || {}).routines || []), next] });
    }
    latest.current = next;
    return setDraft(next);
  });
  const start = async (id, box) => {
    toast.hide();
    // Only one unsaved empty workout at a time.
    const now = store.get();
    if (!routineById(now, id)) await store.putProfile({ routines: [...((now.profile || {}).routines || []).filter((r) => !r.temp), latest.current] });
    onStart(routineKey(id), box ? { button: box } : null);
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
  const draw = (p, i) => {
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
          onEdit={(id, fly, add) => { setSel(id); push('edit', { id, fly, start: add ? 'add' : null }); }}
          onEmpty={(b) => make(true, b)}
          onNew={(b) => make(false, b)}
          onStart={start}
          onLive={onLive}
        />
      );
    }
    const r = routineById(data, p.id) || (draft && (!p.id || draft.id === p.id) ? draft : null);
    if (!r) return null;
    return (
      <RoutineEdit
        coach={coach}
        clock={clock}
        data={data}
        r={r}
        put={(fn) => put(r.id, fn)}
        temp={!!r.temp}
        isNew={p.isNew}
        start={p.start}
        fly={p.fly}
        back={i ? 'Free session' : 'Workout'}
        live={name}
        say={say}
        onBack={nav.back}
        onStart={(b) => start(r.id, b)}
        onDelete={() => del(r.id)}
        onLive={onLive}
      />
    );
  };
  return <Pages nav={nav} draw={draw} />;
}
