import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { makeTheme } from './tokens';

const ThemeContext = createContext(makeTheme('dark'));
const AppearanceContext = createContext({ scheme: 'system', setScheme: () => {} });

// scheme: 'dark' | 'light' | 'system' (default). Follows the phone setting unless forced.
// Dark is the default when the phone gives no preference. The prop is the starting
// choice; screens change it with useAppearance().setScheme.
export function ThemeProvider({ scheme: initial = 'system', fontsLoaded = false, children }) {
  const [scheme, setScheme] = useState(initial);
  useEffect(() => setScheme(initial), [initial]);
  const phone = useColorScheme();
  const resolved = scheme === 'system' ? (phone === 'light' ? 'light' : 'dark') : scheme;
  const theme = useMemo(() => makeTheme(resolved, fontsLoaded), [resolved, fontsLoaded]);
  const appearance = useMemo(() => ({ scheme, setScheme }), [scheme]);
  return (
    <AppearanceContext.Provider value={appearance}>
      <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
    </AppearanceContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function useAppearance() {
  return useContext(AppearanceContext);
}
