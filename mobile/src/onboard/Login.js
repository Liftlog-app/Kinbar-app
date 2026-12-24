import React from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Feather } from '../components';
import { Btn, C, H, T } from './parts';

const G = () => (
  <Svg width={20} height={20} viewBox="0 0 48 48">
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </Svg>
);

export const LOGIN_COPY = {
  idle: ['Every set builds your total', 'Kinbar plans each session. Your account backs up every set you log.'],
  done: ['You’re in', 'Next, tell Kinbar what you’re training for.'],
  back: ['You’re in', 'Your plan and workouts are here.'],
};
export function loginError(r) {
  if (r.error === 'offline') return 'No internet. Connect once to log in, then Kinbar works offline.';
  if (r.error === 'play') return 'Google Play services needs an update on this phone before you can log in.';
  if (r.error === 'unavailable') return 'Google login only works in the installed app.';
  return `Google login didn’t go through. Try again.${r.code ? ` (${r.code})` : ''}`;
}

// Screen 1. state: idle | busy | done | back (done, and this account already has a plan).
export function Login({ state, err, heroRef, marks, onHero, onGoogle, onToast }) {
  const [head, sub] = LOGIN_COPY[state === 'busy' ? 'idle' : state];
  const over = state === 'done' || state === 'back';
  const busy = state === 'busy';
  return (
    <View style={{ flex: 1 }} testID="login">
      <View style={{ height: 24, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather size={20} color={C.ink} />
        <T s={12} w={600} style={{ letterSpacing: 1.6 }}>KINBAR</T>
      </View>
      <View ref={heroRef} onLayout={onHero} collapsable={false} accessible accessibilityRole="image" accessibilityLabel={over ? 'The line has reached meet day' : 'A line climbing from today to meet day'} style={{ flex: 1, minHeight: 96, marginTop: 24, marginBottom: 32, marginRight: -24 }}>
        {marks ? (
          <>
            <Animated.View style={{ position: 'absolute', left: marks.now[0] - 16, top: marks.now[1] + 16, opacity: over ? 0 : 1, transitionProperty: 'opacity', transitionDuration: 250 }}>
              <T s={12} c={C.mute}>Today</T>
            </Animated.View>
            <View style={{ position: 'absolute', right: marks.right, top: marks.meet[1] - 9 }}>
              <T s={12} c={C.mute}>Meet day</T>
            </View>
          </>
        ) : null}
      </View>
      <Animated.View key={over ? 'over' : 'idle'} style={over ? { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: 300 } : null}>
        <H testID="login-head">{head}</H>
        {err ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flexDirection: 'row', gap: 8, marginTop: 8, minHeight: 45 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: C.drop }}><T s={14} w={800} lh={20} c="#000" center>!</T></View>
            <T style={{ flex: 1 }} testID="login-error">{err}</T>
          </View>
        ) : (
          <T s={16} lh={22} c={C.soft} style={{ marginTop: 8, minHeight: 45 }}>{sub}</T>
        )}
      </Animated.View>
      <View pointerEvents={over || busy ? 'none' : 'auto'} style={{ opacity: over ? 0 : 1 }} importantForAccessibility={over ? 'no-hide-descendants' : 'auto'}>
        <Btn kind="google" icon={<G />} label={busy ? 'Connecting to Google' : 'Continue with Google'} disabled={busy} onPress={onGoogle} testID="login-google" style={{ marginTop: 32 }} />
        <Animated.View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 16, opacity: busy ? 0.4 : 1, transitionProperty: 'opacity', transitionDuration: 200 }}>
          <T s={12} c={C.mute}>By continuing you agree to the </T>
          <LegalLink label="Terms" onPress={() => onToast('The terms aren’t written yet')} />
          <T s={12} c={C.mute}> and </T>
          <LegalLink label="Privacy Policy" onPress={() => onToast('The privacy policy isn’t written yet')} />
          <T s={12} c={C.mute}>.</T>
        </Animated.View>
      </View>
    </View>
  );
}
const LegalLink = ({ label, onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="link" hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }}>
    <T s={12} c="#c9c9c4" style={{ textDecorationLine: 'underline' }}>{label}</T>
  </Pressable>
);
