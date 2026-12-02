// Safe-area insets are measured natively; use the library's Jest mock so screens render.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// SQLite storage is native; tests use an in-memory key-value store with the same API.
jest.mock('expo-sqlite/kv-store', () => {
  const mem = new Map();
  const api = {
    getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: async (k, v) => void mem.set(k, v),
    removeItem: async (k) => void mem.delete(k),
    clear: async () => mem.clear(),
  };
  return { __esModule: true, default: api, Storage: api, AsyncStorage: api };
});
