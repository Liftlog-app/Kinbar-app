import React, { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useAccount, useAccountState, wipedData } from '../account';
import { clearLeftovers } from '../account/leftovers';
import { appNow } from '../device/clock';
import { buzz } from '../device/haptics';
import Storage from '../device/storage';
import { PRIVACY_URL, openWeb } from '../device/web';
import { C, T } from '../onboard/parts';
import { GoRow, Page } from '../plan/parts';
import { Card, Push } from '../home/parts';
import { resetRestTimer } from '../workout/appRest';
import { Ask, Group, Lands, Tick } from './parts';
import { Face } from './Settings';
import { backupState, lastBackup } from './logic';

// Your account, from the interactive design (#account): the backup, log out, and the two deletes.
// The design's Kinbar Pro card comes with Google Play billing (onboard/trial.js): there is no
// subscription yet, so there is nothing true to show.
const Link = ({ label, onPress, testID }) => <Pressable onPress={onPress} accessibilityRole="link" testID={testID} style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}><T c={C.mute}>{label}</T></Pressable>;

export function Account({ store, say, onBack, onWiped }) {
  const account = useAccount();
  const s = useAccountState();
  const [ask, setAsk] = useState(null); // 'out' (not backed up) | 'wipe' | 'gone'
  const [busy, setBusy] = useState(null); // 'out' | 'gone' | 'login' | 'wipe'
  const [err, setErr] = useState('');
  const [when, setWhen] = useState(false); // the last backup's time instead of "Backed up"
  const [again, setAgain] = useState(0);
  const at = useRef(null); // one at a time, also for a quick second tap
  const user = account && s.user;
  const state = user ? backupState(s, account.waiting()) : null;
  const work = async (k, fn) => {
    if (at.current) return;
    at.current = k;
    setBusy(k);
    setErr('');
    try {
      await fn();
    } catch {
      if (k === 'gone') setErr('That didn’t work. Try again.');
      else say('That didn’t work. Try again.');
    }
    at.current = null;
    setBusy(null);
  };
  const leave = async () => {
    resetRestTimer(null);
    await account.logout();
  };
  // Back up first. If that isn't possible, say so and let them choose.
  const out = () => work('out', async () => {
    const r = await account.sync();
    if (account.waiting() || !r.ok) setAsk('out');
    else await leave();
  });
  const login = () => work('login', async () => {
    const r = await account.login();
    if (r.cancelled) return;
    if (r.error) say(r.error === 'offline' ? 'No internet. Try again when you’re connected.' : 'Google login didn’t go through. Try again.');
    else {
      setAgain((n) => n + 1);
      say('Logged in again');
    }
  });
  const remove = () => work('gone', async () => {
    const r = await account.remove();
    if (r.ok) resetRestTimer(null);
    else setErr(r.error === 'offline' ? 'No internet. Nothing was deleted. Connect and try again.' : r.error === 'auth' ? 'Log in again first, then delete. Nothing was deleted.' : 'That didn’t work. Nothing was deleted. Try again.');
  });
  const wipe = () => work('wipe', async () => {
    resetRestTimer(null);
    await store.replaceAll(wipedData(store.get(), appNow()), { quiet: false });
    await clearLeftovers(Storage);
    onWiped();
  });
  const open = (k) => { setErr(''); setAsk(k); };
  const shut = () => setAsk(null);
  return (
    <Page back="Settings" onBack={onBack} title="Account" testID="account-page" top={8} fill>
      <View style={{ flexGrow: 1 }}>
        {user ? (
          <Card testID="account-card">
            <Pressable onPress={() => { buzz(10); setWhen(!when); }} disabled={!s.last || !state.ok} accessibilityHint="Shows when the last backup was" testID="account-when" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Face of={s.user.email || s.user.name || 'Google account'} />
              <View style={{ flex: 1 }}>
                <T w={600} numberOfLines={1} num="proportional" testID="account-email">{s.user.email || s.user.name || 'Google account'}</T>
                <Lands at={again} knock={30} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {state.ok ? <Tick /> : null}
                  <T c={state.ok ? C.gain : C.mute} num="proportional" accessibilityLiveRegion="polite" testID="account-backup" style={{ flexShrink: 1 }}>{when && state.ok ? lastBackup(s, appNow()) : state.text}</T>
                </Lands>
              </View>
            </Pressable>
            {s.error === 'auth' ? <Push label="Log in again" onPress={login} testID="account-login" /> : null}
          </Card>
        ) : null}
        <Group style={{ marginTop: user ? 12 : 0 }}>
          {user ? <GoRow first title={busy === 'out' && !ask ? 'Backing up first…' : 'Log out'} onPress={out} testID="logout"><View /></GoRow> : null}
          <GoRow first={!user} title="Delete all data" ink={C.drop} onPress={() => open('wipe')} testID="wipe"><View /></GoRow>
          {user ? <GoRow title="Delete account" ink={C.drop} onPress={() => open('gone')} testID="delete-account"><View /></GoRow> : null}
        </Group>
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, paddingTop: 32 }}>
          <Link label="Terms" onPress={() => say('The terms aren’t written yet')} testID="account-terms" />
          <Link label="Privacy" onPress={async () => { if (!(await openWeb(PRIVACY_URL))) say('Couldn’t open it. Go to kinbar.app/privacy.html'); }} testID="account-privacy" />
        </View>
      </View>
      {ask === 'out' ? <Ask title="Log out before backing up?" text="Your latest changes stay on this phone. They back up when you log in again." label="Log out anyway" kind="quiet" onYes={(close) => close(() => work('out', leave))} onClosed={shut} testID="logout-ask" yesID="logout-confirm" /> : null}
      {ask === 'wipe' ? <Ask title="Delete all data?" text={user ? 'Your workouts and plan are deleted, on this phone and in your backup. This can’t be undone.' : 'Your workouts and plan are deleted. This can’t be undone.'} label="Delete all data" onYes={(close) => close(wipe)} onClosed={shut} testID="wipe-ask" yesID="wipe-confirm" /> : null}
      {ask === 'gone' ? <Ask title="Delete your account?" text="Your login, backup and workouts are deleted. This can’t be undone." err={err} label={busy === 'gone' ? 'Deleting…' : 'Delete account'} busy={busy === 'gone'} onYes={remove} onClosed={shut} testID="delete-ask" yesID="delete-confirm" /> : null}
    </Page>
  );
}
