// "Copy bug report": enough to find the problem, nothing about who you are.
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { buildLabel } from '../components/BuildLabel';
import { appNow, clockRate, clockState, realNow } from '../device/clock';
import { forcedMotion } from '../device/motion';
import { actions, clean, errors } from './log';
import { slowSpeed } from './motion';
import { pagesUp, tabNow } from './drive';
import { when } from './acts';
import { world } from './world';

export function phoneName() {
  const c = Platform.constants || {};
  const model = [c.Brand || c.Manufacturer, c.Model].filter(Boolean).join(' ') || Platform.OS;
  return `${model}, ${Platform.OS === 'android' ? `Android ${c.Release || Platform.Version}` : `${Platform.OS} ${Platform.Version || ''}`}`.trim();
}
export function report() {
  const st = world.state();
  const pages = pagesUp();
  const extra = world.isOn() ? [
    clockRate() !== 1 && `time ${clockRate()}x`,
    slowSpeed() !== 1 && `motion ${slowSpeed()}x`,
    forcedMotion() != null && `reduced motion ${forcedMotion() ? 'on' : 'off'}`,
    st.net !== 'ok' && `internet: ${st.net}`,
    st.login !== 'ok' && `login: ${st.login}`,
    st.trial && 'trial screens on',
  ].filter(Boolean) : [];
  return clean2([
    'Kinbar bug report',
    `App: ${buildLabel()} (${(Constants.expoConfig && Constants.expoConfig.version) || '?'})`,
    `Phone: ${phoneName()}`,
    `Mode: ${world.isOn() ? `test, lifter “${st.who}”` : 'normal'}`,
    `Date in the app: ${when(appNow())}${clockState() ? ` (really ${when(realNow())})` : ''}`,
    `Screen: ${[tabNow(), ...pages].filter(Boolean).join(' > ') || 'not known'}`,
    ...(extra.length ? [`Switches: ${extra.join(', ')}`] : []),
    '',
    `Last ${actions().length} things done:`,
    ...(actions().length ? actions() : ['none']),
    '',
    `Errors (${errors().length}):`,
    ...(errors().length ? errors() : ['none']),
  ]);
}
const clean2 = (lines) => lines.map((l) => clean(l)).join('\n');

// React Native still ships its own clipboard; a new package would need a new native build.
export function copy(text) {
  require('react-native/Libraries/Components/Clipboard/Clipboard').default.setString(text);
}
