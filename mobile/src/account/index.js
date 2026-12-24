import React, { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { getAppStore } from '../data';
import { createAccount } from './account';
import { createApi } from './api';
import { google } from './google';

export { createAccount, wipedData } from './account';

let appAccount = null;
export function getAppAccount() {
  if (!appAccount) appAccount = createAccount({ store: getAppStore(), storage: Storage, api: createApi(), google });
  return appAccount;
}

const AccountContext = createContext(null);
const none = { loaded: true, user: null, last: 0, syncing: false, error: null };
const noSub = () => () => {};

// Backs up when the app comes to the front, and right away when it goes to the background.
export function AccountProvider({ account, children }) {
  useEffect(() => {
    if (!account) return undefined;
    const s = AppState.addEventListener('change', (v) => {
      if (v === 'active' || (v === 'background' && account.waiting())) account.sync();
    });
    return () => s.remove();
  }, [account]);
  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}
export const useAccount = () => useContext(AccountContext);
export function useAccountState(account) {
  const fromTree = useContext(AccountContext);
  const x = account || fromTree;
  return useSyncExternalStore(x ? x.subscribe : noSub, x ? x.snapshot : () => none, x ? x.snapshot : () => none);
}
