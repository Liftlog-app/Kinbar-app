import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

// "Your trial ends in 2 days", at 10 in the morning two days before the first payment. Only
// asked for on the reminder screen, which is off until the trial itself is on.
const CH = 'trial';
const ID = 'kinbar-trial';

export async function cancelTrialReminder() {
  await Notifications.cancelScheduledNotificationAsync(ID).catch(() => {});
}
// day: 'YYYY-MM-DD'. True when the reminder is set.
export async function setTrialReminder(day, payDay) {
  try {
    const cur = await Notifications.getPermissionsAsync();
    const ok = cur.granted || (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } })).granted;
    if (!ok) return false;
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CH, { name: 'Trial reminder', importance: Notifications.AndroidImportance.DEFAULT });
    await cancelTrialReminder();
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: 'Your trial ends in 2 days', body: `You pay nothing until ${payDay}.`, data: { kind: 'trial' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(`${day}T10:00:00`), channelId: CH },
    });
    return true;
  } catch {
    return false;
  }
}
