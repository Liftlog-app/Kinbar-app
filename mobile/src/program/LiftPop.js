import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { Pop } from '../components/Pop';
import { LiftSheet } from './LiftSheet';
import { liftOf, likeOf, showName } from './liftLibrary';

// Lifts you typed in yourself, from your workouts and free sessions: the pop-up lists them again.
export function ownLifts(data) {
  const out = new Set();
  for (const s of Object.values((data && data.sessions) || {})) for (const n of Object.keys((s && s.ex) || {})) if (!liftOf(n)) out.add(n);
  for (const r of ((data && data.profile) || {}).routines || []) for (const e of r.ex || []) if (!liftOf(e.n)) out.add(e.n);
  return [...out];
}
// What the pop-up asks when lift n makes way. orig: the lift the plan has there.
export const swapAsk = (coach, n, { has = [], orig } = {}) => {
  const like = likeOf(n);
  return { title: `Swap ${showName(n)}`, one: true, cur: n, has: has.filter((x) => x !== n), sug: like.length ? like : coach.alts(orig || n), top: orig && orig !== n ? [orig, 'In your plan'] : null };
};

// The one add and swap pop-up, over any page. ask: what LiftSheet needs (title, one, has, cur …), or
// null when it should be gone; it slides away by itself then.
export function LiftPop({ ask, coach, data, onPick, onClose }) {
  const [up, setUp] = useState(null);
  const pop = useRef(null);
  const told = useRef(false); // the page took it down itself, so it needn't hear about it
  const picked = useRef(false);
  const [keys, setKeys] = useState(0);
  if (ask && !up) {
    picked.current = false;
    setUp(ask);
  }
  const on = !!ask;
  useEffect(() => {
    if (on || !up) return;
    told.current = true;
    if (pop.current) pop.current.close();
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKeys((e.endCoordinates && e.endCoordinates.height) || 0));
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  if (!up) return null;
  const closed = () => {
    const mine = !told.current;
    told.current = false;
    setUp(null);
    if (mine) onClose();
  };
  return (
    <Pop ref={pop} height={up.only ? undefined : 0.88} padBottom={keys ? keys + 12 : 24} label={up.title} onClosed={closed} testID="lib-sheet">
      <View style={up.only ? { flexShrink: 1 } : { flex: 1 }}>
        <LiftSheet
          {...up}
          coach={coach}
          own={ownLifts(data)}
          onPick={(v) => {
            if (picked.current) return;
            picked.current = true;
            onPick(v);
            Keyboard.dismiss();
          }}
          onClose={() => { Keyboard.dismiss(); pop.current.close(); }}
        />
      </View>
    </Pop>
  );
}
