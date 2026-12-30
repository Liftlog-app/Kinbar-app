import Storage from '../device/storage';

// The last workout whose day has landed on the calendar. It stays on the phone, like Home's.
const KEY = 'kinbar.histSeen.v1';
export const readHistSeen = async () => {
  try { return (await Storage.getItem(KEY)) || ''; } catch { return ''; }
};
export const saveHistSeen = (id) => Storage.setItem(KEY, id).catch(() => {});
