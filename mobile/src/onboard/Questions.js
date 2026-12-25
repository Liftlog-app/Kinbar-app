import React from 'react';
import { View } from 'react-native';
import { accCount } from '../plan/meet';
import { COMP_CHOICES } from '../setup/model';
import { heavyLine, plural } from './model';
import { Option, Pills, Step } from './frame';
import { Btn, C, Card, H, Seg, T } from './parts';

const Next = (p) => <Btn label="Next" testID="setup-next" {...p} />;

export function Units({ unit, onUnit, onNext }) {
  return (
    <Step testID="step-units" dock={<Next onPress={onNext} />}>
      <H testID="setup-question">Which units do you use?</H>
      <View accessibilityRole="radiogroup" style={{ gap: 12, marginTop: 24 }}>
        <Option title="Kilograms" sub="kg" on={unit === 'kg'} onPress={() => onUnit('kg')} testID="setup-unit-kg" />
        <Option title="Pounds" sub="lb" on={unit === 'lb'} onPress={() => onUnit('lb')} testID="setup-unit-lb" />
      </View>
    </Step>
  );
}

// The names saved with a plan stay ("Medium grip"); the screen only needs the short one.
const SHORT = { medium: 'Medium' };
export function Style({ comp, onComp, onNext }) {
  return (
    <Step testID="step-style" dock={<Next onPress={onNext} />}>
      <H testID="setup-question">How do you lift?</H>
      {[['squat', 'Squat'], ['bench', 'Bench'], ['dl', 'Deadlift']].map(([k, name], i) => (
        <Card key={k} style={{ marginTop: i ? 12 : 24 }}>
          <T s={20} w={800} lh={24} ls={-0.03} style={{ marginBottom: 12 }}>{name}</T>
          <Pills items={COMP_CHOICES[k].map(([v, lab]) => [v, SHORT[v] || lab])} value={comp[k]} onPick={(v) => onComp(k, v)} label={`${name} style`} prefix={`setup-comp-${k}-`} />
        </Card>
      ))}
    </Step>
  );
}

export function Days({ days, len, onDays, onLen, onNext }) {
  return (
    <Step testID="step-days" dock={<Next onPress={onNext} />}>
      <H testID="setup-question">How often do you train?</H>
      <Card style={{ marginTop: 24 }}>
        <T c={C.soft} style={{ marginBottom: 12 }}>Days a week</T>
        <Seg items={[3, 4, 5, 6].map((d) => [d, String(d)])} value={days} onPick={onDays} label="Training days a week" prefix="setup-days-" h={56} size={20} weight={800} />
      </Card>
      <Card style={{ marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <T c={C.soft}>Session length</T>
          <T c={C.mute} testID="setup-extra">{`${plural(accCount(len), 'extra lift')} a day`}</T>
        </View>
        <Seg items={[[60, '60 min'], [75, '75 min'], [90, '90+ min']]} value={len} onPick={onLen} label="Session length" prefix="setup-len-" />
      </Card>
      <T c={C.soft} style={{ marginTop: 16 }} accessibilityLiveRegion="polite" testID="setup-heavy">{heavyLine(days).replace('Heavy ', 'Heavy: ')}</T>
    </Step>
  );
}
