import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { makeTheme } from './tokens';

const ThemeContext = createContext(makeTheme('dark'));

// scheme: 'dark' | 'light' | 'system' (default). Follows the phone setting unless forced.
// Dark is the default when the phone gives no preference.
export function ThemeProvider({ scheme = 'system', fontsLoaded = false, children }) {
  const phone = useColorScheme();
  const resolved = scheme === 'system' ? (phone === 'light' ? 'light' : 'dark') : scheme;
  const theme = useMemo(() => makeTheme(resolved, fontsLoaded), [resolved, fontsLoaded]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
