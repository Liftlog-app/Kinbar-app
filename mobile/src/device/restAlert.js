import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

// "Rest over" notification for a locked phone (rebuild step S6).
//
// Android: the app does not ask for the exact-alarm permission (Google Play only allows
// it for alarm-clock and calendar apps), so expo-notifications schedules with
// setAndAllowWhileIdle. That fires on time while the phone is in use or just locked, and
// may be a little late only in deep sleep (Doze), which a phone between sets rarely reaches.
// iOS: a normal local notification.
//
// Two Android channels because a channel's sound can't change after it is made:
// "rest" beeps and vibrates, "rest-quiet" does neither (the "sound" switch off).
const CH = { loud: 'rest', quiet: 'rest-quiet' };
let channelsReady = null;
let pendingId = null;
let gen = 0; // bumps on every schedule or cancel, so a late schedule can tell it is stale
let asked = false;

// While the app is open the in-app bar and haptics already show it; only play the sound.
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const d = (n && n.request && n.request.content && n.request.content.data) || {};
    return {
      shouldShowBanner: d.kind !== 'rest',
      shouldShowList: d.kind !== 'rest',
      shouldPlaySound: d.kind === 'rest' ? d.sound !== false : true,
      shouldSetBadge: false,
    };
  },
});

function ensureChannels() {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelsReady) {
    channelsReady = Promise.all([
      Notifications.setNotificationChannelAsync(CH.loud, {
        name: 'Rest timer',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 120, 250, 120, 400],
        sound: 'default',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      }),
      Notifications.setNotificationChannelAsync(CH.quiet, {
        name: 'Rest timer (silent)',
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: null,
        enableVibrate: false,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      }),
    ]).catch(() => {
      channelsReady = null;
    });
  }
  return channelsReady;
}

// Ask once, the first time a rest timer starts. Saying no only means no lock-screen alert;
// the in-app timer still works.
async function allowed() {
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted || (cur.ios && cur.ios.status === Notifications.IosAuthorizationStatus.PROVISIONAL)) return true;
    if (asked || cur.canAskAgain === false) return false;
    asked = true;
    const res = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
    return !!res.granted;
  } catch {
    return false;
  }
}

export async function cancelRestAlert() {
  gen += 1;
  const id = pendingId;
  pendingId = null;
  if (id) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

// Replace any pending alert with one that fires in `seconds`.
export async function scheduleRestAlert(seconds, { sound = true } = {}) {
  const old = pendingId;
  pendingId = null;
  gen += 1;
  const mine = gen;
  if (old) await Notifications.cancelScheduledNotificationAsync(old).catch(() => {});
  if (!(seconds >= 1)) return null;
  if (!(await allowed())) return null;
  await ensureChannels();
  if (mine !== gen) return null;
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Rest over',
        body: 'Next set!',
        sound: sound ? 'default' : undefined,
        data: { kind: 'rest', sound },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(seconds)),
        channelId: sound ? CH.loud : CH.quiet,
      },
    });
    // A newer schedule or a cancel came in while this one was being made: drop it.
    if (mine !== gen) {
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
      return null;
    }
    pendingId = id;
    return id;
  } catch {
    return null;
  }
}
