import React, { createContext, useContext, useSyncExternalStore } from 'react';

const StoreContext = createContext(null);

export function DataProvider({ store, children }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

// The store itself, for writes: const store = useStore(); store.putSession(id, doc).
export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside <DataProvider>');
  return store;
}

// { data, loaded, error }. Re-renders whenever the saved data changes.
export function useData() {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
}
