import React, { useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { createCoach } from '../coach';
import { useAccount, useAccountState } from '../account';
import { useStore } from '../data';
import { saveSetup } from '../setup/model';
import { Onboarding } from './Onboarding';
import { fakeOf } from '../device/seams';

// An account is required (Nheil, 2026-12-23). Without a login the app is the login screen, and a
// new lifter goes straight on to setup. After that it opens offline: only the first login needs
// the internet, and a login that has run out never locks anyone out (Settings asks for it).
export function LoginGate({ children, now }) {
  const account = useAccount();
  const store = useStore();
  const { user } = useAccountState();
  const [open, setOpen] = useState(!user); // stays up through setup, after the login itself
  if (!user && !open) setOpen(true);
  const coach = useMemo(() => createCoach(now ? { now } : undefined), [now, open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return children;
  coach.set({ data: store.get() });
  const today = coach.iso(coach.today());
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <StatusBar style="light" />
      <Onboarding
        coach={coach}
        store={store}
        today={today}
        start="login"
        account={account}
        onReady={() => setOpen(false)}
        onBuy={fakeOf('buy')}
        onDone={async (a) => {
          coach.set({ data: store.get() });
          await saveSetup(coach, store, a, today);
          setOpen(false);
        }}
      />
    </View>
  );
}
