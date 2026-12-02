import { useEffect } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

const TAG = 'kinbar-workout';

// Keep the screen on while `on` (a live workout or a running rest timer), so the phone
// doesn't lock between sets. Released as soon as it turns off or the screen closes.
export function useKeepAwakeWhile(on) {
  useEffect(() => {
    if (!on) return undefined;
    activateKeepAwakeAsync(TAG).catch(() => {});
    return () => {
      try {
        deactivateKeepAwake(TAG);
      } catch {
        // Already released.
      }
    };
  }, [on]);
}
