import Storage from 'expo-sqlite/kv-store';
import { createStore } from './store';

export { createStore } from './store';
export { mergeData, sameData } from './merge';
export { STORAGE_KEY, emptyData, normalize, profileDefaults, mondayOf, isoDate } from './shape';
export { DataProvider, useData, useStore } from './DataProvider';

// The app's one store. SQLite key-value storage instead of AsyncStorage because
// AsyncStorage on Android caps the database at 6 MB and large single values can fail to
// read back; a lifting log grows for years in one key.
let appStore = null;
export function getAppStore() {
  if (!appStore) appStore = createStore({ storage: Storage });
  return appStore;
}
