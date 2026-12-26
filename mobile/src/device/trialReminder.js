import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { toReal } from './clock';
import { storagePrefix } from './storage';

// "Your trial ends in 2 days", at 10 in the morning two days before the first payment. Only
// asked for on the reminder screen, which is off until the trial itself is on.
const CH = 'trial';
const ID = () => `${storagePrefix()}kinbar-trial`; // test mode has its own

export async function cancelTrialReminder() {
  await Notifications.cancelScheduledNotificationAsync(ID()).catch(() => {});
}
// day: 'YYYY-MM-DD'. at: another moment than 10 that morning. True when the reminder is set.
export async function setTrialReminder(day, payDay, at = new Date(`${day}T10:00:00`).getTime()) {
  try {
    const cur = await Notifications.getPermissionsAsync();
    const ok = cur.granted || (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } })).granted;
    if (!ok) return false;
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CH, { name: 'Trial reminder', importance: Notifications.AndroidImportance.DEFAULT });
    await cancelTrialReminder();
    await Notifications.scheduleNotificationAsync({
      identifier: ID(),
      content: { title: 'Your trial ends in 2 days', body: `You pay nothing until ${payDay}.`, data: { kind: 'trial', at } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(toReal(at)), channelId: CH },
    });
    return true;
  } catch {
    return false;
  }
}
