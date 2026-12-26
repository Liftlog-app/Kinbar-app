// The debug menu (test builds only). index.js wraps the app in it; metro.config.js swaps this
// whole folder for src/debugOff.js in the store app, so none of it ships there.
import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import Constants from 'expo-constants';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { ThemeProvider } from '../theme';
import { GoButton, OutlinePill } from '../components/Launch';
import { Text } from '../components/Text';
import { Modal } from '../components/Modal';
import { Ended } from '../onboard/Sell';
import { useReducedMotion } from '../device/motion';
import { setHold, setOverlay } from '../device/seams';
import * as W from './world';
import { Menu, perform } from './Menu';
import { Tag } from './Tag';
import { nameOf, setRoot } from './drive';
import { note, noteError, watch } from './log';
import { copy, report } from './report';
import { say, ui, useUi } from './ui';

export const TEST_ID = 'com.nheil.kinbar.V2';
// The second check, in the running app: only the test app may open the menu.
export const allowed = () => {
  const id = ((Constants.expoConfig || {}).extra || {}).appId;
  return id === TEST_ID;
};

const { world } = W;
// The tag sits outside the app's own providers, so it brings the theme along.
const Overlay = () => <ThemeProvider fontsLoaded><Tag /></ThemeProvider>;

export function withDebug(App) {
  if (!allowed()) return App;
  class DebugRoot extends React.Component {
    state = { ready: false, on: false, n: 0, up: true, error: null };

    async componentDidMount() {
      this.mounted = true;
      setRoot(this);
      watch();
      setHold(() => ui.set({ open: true }));
      world.attach({ hide: () => this.show(false), show: () => this.show(true) });
      let on = false;
      try {
        on = await W.readFlag();
        if (on) await W.open();
      } catch (e) {
        noteError(e);
        if (on) this.setState({ error: e });
      }
      if (!this.mounted) return;
      if (on) setOverlay(Overlay);
      note('open', on ? 'test mode' : 'normal');
      this.setState({ ready: true, on });
    }
    componentWillUnmount() {
      this.mounted = false;
      setRoot(null);
      setHold(null);
      setOverlay(null);
      world.attach(null);
    }
    // Take the app off the screen, or start it afresh on whatever the store is now.
    show(up) {
      return new Promise((done) => this.setState((s) => ({ up, n: s.n + (up ? 1 : 0), error: null }), () => setTimeout(done, 30)));
    }
    static getDerivedStateFromError(error) {
      return { error };
    }
    componentDidCatch(e) {
      noteError(e, true);
    }

    down = (e) => { const t = e.nativeEvent; this.at = { x: t.pageX, y: t.pageY }; };
    // What was tapped, by the name in the code: never what it says or what was typed.
    lift = (e) => {
      const t = e.nativeEvent;
      const a = this.at;
      if (a && Math.abs(t.pageX - a.x) + Math.abs(t.pageY - a.y) > 10) return;
      const id = nameOf(e.target);
      if (id && !/^debug-/.test(id)) note('tap', id);
    };

    render() {
      const { ready, on, n, up, error } = this.state;
      const black = <View style={{ flex: 1, backgroundColor: '#000' }} />;
      if (!ready && !error) return black;
      if (error && !on && this.state.ready) throw error; // a real crash of the real app stays one
      const app = on ? <App key={n} store={world.store()} account={world.account()} /> : <App key={n} />;
      return (
        <View style={{ flex: 1, backgroundColor: '#000' }} onTouchStartCapture={this.down} onTouchEndCapture={this.lift}>
          {error ? <Broken error={error} /> : up ? app : black}
          {on ? <Overlay /> : null}
          <ThemeProvider fontsLoaded>
            <Menu onEnter={W.enter} />
            {on ? <Preview /> : null}
          </ThemeProvider>
        </View>
      );
    }
  }
  return DebugRoot;
}

// The app crashed on what is in the test profile: a way out that doesn't need the app.
function Broken({ error }) {
  React.useEffect(() => { SplashScreen.hideAsync().catch(() => {}); }, []);
  return (
    <ThemeProvider fontsLoaded>
      <View style={{ flex: 1, padding: 24, paddingTop: 96, gap: 16 }} testID="debug-broken">
        <Text variant="title">Kinbar crashed</Text>
        <Text variant="body">{String((error && error.message) || error)}</Text>
        <Text variant="caption" tone="muted">This happened in the test profile. Your real data is untouched.</Text>
        <GoButton label="Copy bug report" icon={null} onPress={() => { copy(report()); say('Bug report copied.'); }} testID="debug-broken-copy" />
        <OutlinePill label="Undo the last debug action" onPress={() => perform('Undo', () => W.undo())} testID="debug-broken-undo" />
        <OutlinePill label="Reset test profile" onPress={() => perform('Reset', () => W.reset())} testID="debug-broken-reset" />
        <OutlinePill label="Exit test mode" onPress={() => perform('Exit test mode', () => W.exit())} testID="debug-broken-exit" />
      </View>
    </ThemeProvider>
  );
}

// "Trial ended" is built but nothing in the app opens it yet, so it is shown on its own.
function Preview() {
  const { preview } = useUi();
  const still = useReducedMotion();
  const { width } = useWindowDimensions();
  const close = () => ui.set({ preview: null });
  if (!preview) return null;
  return (
    <Modal visible animationType="none" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
        <SafeAreaProvider>
          <View style={{ flex: 1, width }} testID="debug-preview">
            <Ended key={preview} state={preview} gain={7.5} unit="kg" sessions={preview === 'idle' ? 1 : 8} weeks={11} end="Meet day" still={still} onKeep={async () => world.state().buy === 'ok'} onDone={() => setTimeout(close, 1200)} onHistory={close} />
          </View>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}
