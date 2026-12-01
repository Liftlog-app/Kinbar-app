// Local "rest done" notification. No push, no server, no tokens.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

let asked = false;
let allowed = false;

// While the app is open, the in-app timer and haptics handle the end of rest,
// so a notification arriving in the foreground is not shown again.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// Called at the first rest. Android 13+ only shows the prompt once a channel exists.
export async function ensurePermission() {
  if (asked) return allowed;
  asked = true;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('rest', {
        name: 'Rest timer',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 150, 250],
        sound: 'default',
      });
    }
    const cur = await Notifications.getPermissionsAsync();
    allowed = cur.granted || (await Notifications.requestPermissionsAsync()).granted;
  } catch (e) {
    allowed = false;
  }
  return allowed;
}

// Schedules the notification for the moment rest ends. Returns its id, or null.
export async function scheduleRestDone(endMs) {
  if (!allowed) return null;
  try {
    return await Notifications.scheduleNotificationAsync({
      content: { title: 'Rest done', body: 'Next set. Never lift alone.', sound: 'default' },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: endMs,
        channelId: 'rest',
      },
    });
  } catch (e) {
    return null;
  }
}

export async function cancelRestDone(id) {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch (e) {
    // already fired or gone
  }
}
