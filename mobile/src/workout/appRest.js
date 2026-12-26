import { useEffect } from 'react';
import { createRestTimer } from './rest';
import { scheduleRestAlert, cancelRestAlert } from '../device/restAlert';
import { alarm } from '../device/haptics';
import { appNow, clockRate } from '../device/clock';

// The app's one rest timer, wired to the phone: a lock-screen notification is scheduled
// for when rest ends (and moved or cancelled on −15 / +15 / Skip), and when rest runs out
// with the app open the phone buzzes. Both follow the "beep and vibrate" setting
// (profile.timer.sound), like the HTML app.
let appTimer = null;
let soundOn = () => true;

export function getRestTimer() {
  if (!appTimer) {
    appTimer = createRestTimer({
      onChange(T) {
        const left = (T.end - appNow()) / 1000 / clockRate();
        if (T.end && left > 0) scheduleRestAlert(left, { sound: soundOn() });
        else cancelRestAlert();
      },
      onEnd() {
        if (soundOn()) alarm();
      },
    });
  }
  return appTimer;
}

// Tests can start from a clean timer.
export function resetRestTimer(timer = null) {
  appTimer = timer;
}

// Read the sound switch from the saved profile (the HTML app's tm().sound, default on).
export function bindRestSound(store) {
  soundOn = () => {
    const p = store.get().profile;
    return !(p && p.timer && p.timer.sound === false);
  };
}

// Run the timer's clock app-wide, so rest ends (and buzzes) on any tab.
export function useRestTicker(timer, ms = 250) {
  useEffect(() => {
    const h = setInterval(() => timer.tick(), ms);
    return () => clearInterval(h);
  }, [timer, ms]);
}
