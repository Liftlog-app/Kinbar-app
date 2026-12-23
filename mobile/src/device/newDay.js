import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

// Android keeps the app open for days. When it comes back on another day than the one on
// screen, draw again, so "today", the meet and a missed week are about the real today.
export function useNewDay(now = () => Date.now()) {
  const [, redraw] = useState(0);
  const day = useRef('');
  day.current = new Date(now()).toDateString();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && new Date(now()).toDateString() !== day.current) redraw((n) => n + 1);
    });
    return () => sub.remove();
  }, [now]);
}
