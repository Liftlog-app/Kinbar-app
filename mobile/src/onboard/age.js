import Storage from 'expo-sqlite/kv-store';

// 18 and over: asked once on a phone, before the first login (Nheil, 2026-12-25). It belongs to
// the phone, not the account: before a login nobody knows whose account it will be.
export const AGE_KEY = 'kinbar.age18.v1';
export const agreed = async () => {
  try {
    return (await Storage.getItem(AGE_KEY)) === '1';
  } catch {
    return false;
  }
};
export const agree = () => Storage.setItem(AGE_KEY, '1').catch(() => {});
