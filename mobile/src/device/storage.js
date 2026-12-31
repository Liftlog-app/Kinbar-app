import Storage from 'expo-sqlite/kv-store';

// What the phone keeps, for everything outside the store and the account. The debug menu's test
// mode puts a prefix on every key (test builds only), so the real ones are never touched.
let prefix = '';
const keysOf = async (p) => (await Storage.getAllKeys()).filter((k) => k.startsWith(p)).map((k) => k.slice(p.length));
export const setStoragePrefix = (p) => { prefix = p || ''; };
export const storagePrefix = () => prefix;
export const prefixed = (p) => ({
  getItem: (k) => Storage.getItem(p + k),
  setItem: (k, v) => Storage.setItem(p + k, v),
  removeItem: (k) => Storage.removeItem(p + k),
  getAllKeys: () => keysOf(p),
});
const AppStorage = {
  getItem: (k) => Storage.getItem(prefix + k),
  setItem: (k, v) => Storage.setItem(prefix + k, v),
  removeItem: (k) => Storage.removeItem(prefix + k),
  getAllKeys: () => keysOf(prefix),
};
export default AppStorage;
