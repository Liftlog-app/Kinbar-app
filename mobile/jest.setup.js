// Safe-area insets are measured natively; use the library's Jest mock so screens render.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
