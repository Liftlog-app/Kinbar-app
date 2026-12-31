import React, { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { LOOK, Pop } from '../components/Pop';
import { appNow } from '../device/clock';
import { HEALTH_URL, openWeb } from '../device/web';
import { Sheet } from '../onboard/frame';
import { Btn, C, H, T } from '../onboard/parts';
import { healthPatch } from './consent';

// "Use your health answers?": asked once, before the first check-in or pain check, and again only
// when someone who said no opens the pain check or turns it on in Settings. The words were approved
// by Nheil (2026-12-31); a new use of the answers needs a new question.
// inside: it is drawn in a Modal that is open already (starting a workout), else it brings its own.
// onDone('yes' | 'no' | null) once it is gone; null: closed without an answer, so nothing changed.
export function HealthAsk({ store, inside, onDone }) {
  const ref = useRef(null);
  const said = useRef(null);
  const [lost, setLost] = useState(false);
  const Box = inside ? Sheet : Pop;
  const answer = (ok) => {
    if (said.current) return;
    said.current = ok ? 'yes' : 'no';
    store.putProfile(healthPatch(ok, appNow()));
    ref.current.close();
  };
  return (
    <Box ref={ref} {...LOOK} padTop={32} padBottom={16} label="Use your health answers?" onClosed={() => onDone(said.current)} testID="health-ask">
      <H ls={-0.03}>Use your health answers?</H>
      <T s={16} lh={24} c="#c9c9c4" style={{ marginTop: 12 }}>Kinbar saves your sleep, soreness, energy and pain answers in your account to adjust your training. Supabase stores them for us. Nobody else gets them.</T>
      <T s={16} lh={24} c="#c9c9c4" style={{ marginTop: 12 }}>You can turn this off in Settings, which deletes them.</T>
      <Pressable onPress={async () => setLost(!(await openWeb(HEALTH_URL)))} accessibilityRole="link" testID="health-policy" style={{ minHeight: 44, marginTop: 4, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <T c={C.ink} style={{ textDecorationLine: 'underline' }}>Health data policy</T>
      </Pressable>
      {lost ? <T c={C.soft} accessibilityLiveRegion="polite">Couldn’t open it. Go to kinbar.app/health-privacy.html</T> : null}
      <View style={{ gap: 12, marginTop: 20 }}>
        <Btn label="Agree" onPress={() => answer(true)} testID="health-yes" />
        <Btn kind="quiet" label="Not now" onPress={() => answer(false)} testID="health-no" />
      </View>
    </Box>
  );
}
