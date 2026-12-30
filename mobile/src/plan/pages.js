import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useTabSpace } from '../navigation/GlassTabBar';
import { useStable } from '../onboard/parts';
import { useToast } from '../workout/LiftOrder';
import { Toast } from '../workout/TabCards';
import { GrowLayer, Held, Layer } from './move';
import { DockCtx } from './parts';

// Pages one over the other: the plan's, the free sessions' and History's (move.js says how
// each comes and goes). A page that is covered stays as it was, so going back finds it where you
// left it. first: [page, more] of what it opens on, or null. ask(page): Back wants to leave it; true
// when it is taken care of. onCover: the tab behind is hidden. onReveal(news): it is
// about to be seen again.
export function usePages({ first, front, ask, onBack, onCover, onReveal }) {
  const count = useRef(0);
  const make = (page, more) => ({ key: `${page}${++count.current}`, page, how: 'rise', ...more });
  const [pages, setPages] = useState(() => (first ? [make(...first)] : []));
  const layers = useRef({});
  const toast = useToast(5000);
  const say = useStable((text, undo) => (undo ? toast.show(text, 'Undo', () => { toast.hide(); undo(); }) : toast.show(text)));
  const top = [...pages].reverse().find((p) => !p.leaving);
  const push = useStable((page, more) => {
    if (top && top.page === page) return; // a double tap
    toast.hide();
    setPages((ps) => [...ps.filter((p) => !p.leaving), make(page, more)]);
  });
  const drop = (key) => setPages((ps) => ps.filter((p) => p.key !== key));
  // Leaves the page on top, for the one under it or for `page` further down; from the first page,
  // for the Workout tab, which then hears `news`.
  const pop = useStable((page, news) => {
    if (!top) return;
    const at = pages.indexOf(top);
    const under = page ? pages.findIndex((p) => p.page === page) : at - 1;
    if (page === 'tab' || under < 0) {
      onReveal(news);
      setPages([{ ...top, leaving: true }]);
      layers.current[top.key].leave(() => onBack());
      return;
    }
    if (top.how === 'slide') {
      drop(top.key);
      layers.current[pages[under].key].enter(-1);
      return;
    }
    setPages([...pages.slice(0, under + 1), { ...top, leaving: true }]);
    layers.current[top.key].leave(() => drop(top.key));
  });
  const back = useStable(() => { if (!(top && ask && ask(top))) pop(); });
  const some = pages.length > 0;
  useEffect(() => {
    if (!front || !some) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  }, [front, some, back]);
  return { pages, setPages, top, push, pop, back, say, toast, count, layers, onCover };
}

export function Pages({ nav, draw }) {
  const { pages, setPages, top, layers, toast, onCover } = nav;
  const tabs = useTabSpace();
  const [docks, setDocks] = useState({});
  return (
    <>
      {pages.map((p, i) => {
        const over = pages.slice(i + 1).filter((x) => !x.leaving);
        const covered = !over.length ? false : over.some((x) => x.open || x.how === 'slide') ? 'gone' : true;
        const Kind = p.how === 'grow' ? GrowLayer : Layer;
        return (
          <Kind
            key={p.key}
            from={p.from}
            ready={p.ready}
            ref={(r) => { if (r) layers.current[p.key] = r; else delete layers.current[p.key]; }}
            how={p.how}
            dir={p.how === 'slide' ? 1 : 0}
            covered={covered || !!p.leaving}
            onOpen={() => {
              setPages((ps) => ps.map((x) => (x.key === p.key ? { ...x, open: true } : x)));
              if (!i) onCover();
            }}
          >
            <Docked id={p.key} onDock={setDocks}><Held hold={!!covered || !!p.leaving}>{draw(p, i)}</Held></Docked>
          </Kind>
        );
      })}
      <View pointerEvents="box-none" collapsable={false} style={StyleSheet.absoluteFill}><Toast toast={toast.toast} bottom={tabs + ((top && docks[top.key]) || 0)} /></View>
    </>
  );
}

// Tells how tall this page's dock is.
function Docked({ id, onDock, children }) {
  const tell = useCallback((h) => onDock((d) => (d[id] === h ? d : { ...d, [id]: h })), [id, onDock]);
  return <DockCtx.Provider value={tell}>{children}</DockCtx.Provider>;
}
