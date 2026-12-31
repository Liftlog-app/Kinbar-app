import Storage from '../device/storage';

// The last workout whose day has landed on the calendar. It stays on the phone, like Home's.
export const HIST_SEEN_KEY = 'kinbar.histSeen.v1';
export const readHistSeen = async () => {
  try { return (await Storage.getItem(HIST_SEEN_KEY)) || ''; } catch { return ''; }
};
export const saveHistSeen = (id) => Storage.setItem(HIST_SEEN_KEY, id).catch(() => {});
