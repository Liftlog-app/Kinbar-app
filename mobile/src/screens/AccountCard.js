import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Cap, Card, Text } from '../components';
import { tap } from '../device/haptics';
import { useAccount, useAccountState } from '../account';
import { appNow } from '../device/clock';

const DAY = 864e5;
const pad = (n) => String(n).padStart(2, '0');
// "just now", "12 min ago", "today 18:05", "3 days ago"
export function ago(at, now) {
  if (!at) return '';
  const m = Math.floor((now - at) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const a = new Date(at);
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const time = `${a.getHours()}:${pad(a.getMinutes())}`;
  if (at >= midnight) return `today ${time}`;
  if (at >= midnight - DAY) return `yesterday ${time}`;
  return `${Math.ceil((midnight - at) / DAY)} days ago`;
}
export function backupLine({ syncing, error, last }, waiting, now) {
  if (error === 'auth') return 'Log in again to keep backing up. Everything is still saved on this phone.';
  if (syncing) return 'Backing up…';
  const when = last ? `Last backup ${ago(last, now)}` : 'Not backed up yet';
  if (error === 'offline') return `${when}. No internet, so it tries again by itself.`;
  if (error) return `${when}. The last try didn’t work, so it tries again by itself.`;
  return waiting && last ? `${when}. New changes go up in a moment.` : when;
}

// Settings > Account: who is logged in, the last backup, log out and delete account.
export function AccountCard({ now = () => appNow(), onGone }) {
  const t = useTheme();
  const c = t.colors;
  const account = useAccount();
  const s = useAccountState();
  const [ask, setAsk] = useState(null); // 'out' (not backed up) | 'delete'
  const [busy, setBusy] = useState(null); // 'out' | 'delete' | 'login'
  const [msg, setMsg] = useState('');
  if (!account || !s.user) return null;

  const work = async (k, fn) => {
    if (busy) return;
    tap();
    setBusy(k);
    setMsg('');
    try {
      await fn();
    } catch {
      setMsg('That didn’t work. Try again.');
    }
    setBusy(null);
  };
  const leave = async () => {
    if (onGone) onGone();
    await account.logout();
  };
  // Back up first. If that isn't possible, say so and let them choose.
  const out = () =>
    work('out', async () => {
      const r = await account.sync();
      if (account.waiting() || !r.ok) setAsk('out');
      else await leave();
    });
  const remove = () =>
    work('delete', async () => {
      const r = await account.remove();
      if (r.ok) {
        if (onGone) onGone();
        return;
      }
      setMsg(r.error === 'offline' ? 'No internet. Nothing was deleted. Connect and try again.' : r.error === 'auth' ? 'Log in again first, then delete. Nothing was deleted.' : 'That didn’t work. Nothing was deleted. Try again.');
    });
  const again = () =>
    work('login', async () => {
      const r = await account.login();
      if (r.error) setMsg(r.error === 'offline' ? 'No internet. Try again when you’re connected.' : 'Google login didn’t go through. Try again.');
    });

  const pill = (label, onPress, id, red) => (
    <Pressable onPress={onPress} disabled={!!busy} accessibilityRole="button" testID={id} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: red ? 0 : 1, borderColor: c.border, backgroundColor: red ? c.drop : 'transparent', justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
      <Text variant="caption" style={red ? { color: '#fff' } : undefined}>{label}</Text>
    </Pressable>
  );
  const row = (label, onPress, id, red) => (
    <Pressable onPress={onPress} disabled={!!busy} accessibilityRole="button" testID={id} style={{ minHeight: 44, justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
      <Text variant="body" style={red ? { color: c.drop } : undefined}>{label}</Text>
    </Pressable>
  );
  return (
    <Card testID="account-card">
      <Cap>Account</Cap>
      <Text variant="body" style={{ marginTop: 12 }} numberOfLines={1} testID="account-email">{s.user.email || s.user.name || 'Google account'}</Text>
      <Text variant="caption" tone="muted" style={{ marginTop: 4 }} accessibilityLiveRegion="polite" testID="account-backup">{backupLine(s, account.waiting(), now())}</Text>
      {msg ? <Text variant="caption" style={{ marginTop: 8 }} accessibilityLiveRegion="polite" testID="account-msg">{msg}</Text> : null}
      {ask === 'out' ? (
        <View style={{ marginTop: 12, gap: 12 }}>
          <Text variant="body" testID="logout-ask">Your latest changes aren’t backed up yet. They stay on this phone and go up the next time you log in here.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {pill('Stay logged in', () => setAsk(null), 'logout-cancel')}
            {pill('Log out anyway', () => work('out', leave), 'logout-confirm')}
          </View>
        </View>
      ) : ask === 'delete' ? (
        <View style={{ marginTop: 12, gap: 12 }}>
          <Text variant="body" testID="delete-ask">Delete your account? Your login, your backup and everything on this phone are deleted. This can’t be undone. To keep a copy, export your workouts first.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {pill('Cancel', () => { setAsk(null); setMsg(''); }, 'delete-cancel')}
            {pill(busy === 'delete' ? 'Deleting…' : 'Delete account', remove, 'delete-confirm', true)}
          </View>
        </View>
      ) : (
        <View style={{ marginTop: 8 }}>
          {s.error === 'auth' ? row('Log in again', again, 'account-login') : null}
          {row(busy === 'out' ? 'Backing up first…' : 'Log out', out, 'logout')}
          {row('Delete account', () => { tap(); setMsg(''); setAsk('delete'); }, 'delete-account', true)}
        </View>
      )}
    </Card>
  );
}
