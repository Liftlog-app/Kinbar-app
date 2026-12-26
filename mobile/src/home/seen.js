import Storage from 'expo-sqlite/kv-store';

// The last workout Home has celebrated. It stays on the phone: it says what this screen has
// already shown, so the backup has nothing to do with it.
export const SEEN_KEY = 'kinbar.homeSeen.v1';
export const readSeen = async () => {
  try {
    return (await Storage.getItem(SEEN_KEY)) || '';
  } catch {
    return '';
  }
};
export const saveSeen = (id) => Storage.setItem(SEEN_KEY, id).catch(() => {});
