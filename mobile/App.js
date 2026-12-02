import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme, useKinbarFonts } from './src/theme';
import { AppTabs } from './src/navigation/AppTabs';
import { DataProvider, getAppStore } from './src/data';
import { bindHaptics } from './src/device/haptics';
import { bindRestSound, getRestTimer, useRestTicker } from './src/workout/appRest';

// Keep the native splash (Progress bar mark) up until fonts and saved data are ready, then fade it out.
SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 250, fade: true }); // not supported in Expo Go

export default function App({ store = getAppStore() }) {
  const { ready: fontsReady, loaded } = useKinbarFonts();
  const [dataReady, setDataReady] = useState(store.isLoaded());
  useEffect(() => {
    let live = true;
    if (!store.isLoaded()) store.load().finally(() => live && setDataReady(true));
    return () => {
      live = false;
    };
  }, [store]);
  // Haptics and the rest-timer sound follow the saved settings.
  useEffect(() => {
    bindRestSound(store);
    return bindHaptics(store);
  }, [store]);
  const ready = fontsReady && dataReady;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#0B0C0E' }} />;
  return (
    <SafeAreaProvider>
      <DataProvider store={store}>
        <ThemeProvider fontsLoaded={loaded}>
          <Shell />
        </ThemeProvider>
      </DataProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const t = useTheme();
  useRestTicker(getRestTimer());
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
      <AppTabs />
    </View>
  );
}
