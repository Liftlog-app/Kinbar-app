import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { isRunningInExpoGo } from 'expo';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme, useKinbarFonts } from './src/theme';
import { AppTabs } from './src/navigation/AppTabs';
import { DataProvider, getAppStore } from './src/data';
import { AccountProvider, getAppAccount } from './src/account';
import { LoginGate } from './src/onboard/LoginGate';
import { bindHaptics } from './src/device/haptics';
import { bindRestSound, getRestTimer, useRestTicker } from './src/workout/appRest';

// Keep the native splash (Progress bar mark) up until fonts and saved data are ready, then fade it out.
SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 250, fade: true }); // not supported in Expo Go

export default function App({ store = getAppStore(), account = globalThis.__kinbarNoLogin ? null : getAppAccount() }) {
  const { ready: fontsReady, loaded } = useKinbarFonts();
  const [dataReady, setDataReady] = useState(store.isLoaded() && !account);
  useEffect(() => {
    let live = true;
    // The saved data first: the account compares it with the backup.
    const load = async () => {
      if (!store.isLoaded()) await store.load();
      if (account && !account.snapshot().loaded) await account.load();
    };
    if (!dataReady) load().finally(() => live && setDataReady(true));
    return () => {
      live = false;
    };
  }, [store, account]); // eslint-disable-line react-hooks/exhaustive-deps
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
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <DataProvider store={store}>
          <AccountProvider account={account}>
            <ThemeProvider fontsLoaded={loaded}>
              {account ? <LoginGate><Shell /></LoginGate> : <Shell />}
            </ThemeProvider>
          </AccountProvider>
        </DataProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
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
