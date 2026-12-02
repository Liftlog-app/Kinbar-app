import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme, useKinbarFonts } from './src/theme';
import { Button, Card, Chip, Input, Sheet, Text } from './src/components';

// S1: component gallery so the theme can be checked on a phone. Tabs replace this in S2.
export default function App() {
  const { ready, loaded } = useKinbarFonts();
  const [scheme, setScheme] = useState('system');
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#0B0C0E' }} />;
  return (
    <SafeAreaProvider>
      <ThemeProvider scheme={scheme} fontsLoaded={loaded}>
        <Gallery scheme={scheme} setScheme={setScheme} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const SCHEMES = [
  ['system', 'System'],
  ['dark', 'Dark'],
  ['light', 'Light'],
];
const RPES = [7, 8, 9, 10];

export function Gallery({ scheme, setScheme }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [rpe, setRpe] = useState(8);
  const [weight, setWeight] = useState('100');
  const [sheet, setSheet] = useState(false);
  const bad = weight !== '' && !(Number(weight) > 0);
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={{
          padding: t.space.lg,
          paddingTop: insets.top + t.space.lg,
          paddingBottom: insets.bottom + t.space.xxl,
          gap: t.space.lg,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text variant="display">KINBAR</Text>
          <Text tone="muted">Dev build · theme and components</Text>
        </View>

        <View style={{ gap: t.space.sm }}>
          <Text variant="label" tone="muted">Appearance</Text>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: t.space.sm }}>
            {SCHEMES.map(([k, label]) => (
              <Chip key={k} label={label} role="radio" selected={scheme === k} onPress={() => setScheme(k)} style={{ flex: 1 }} />
            ))}
          </View>
        </View>

        <Card>
          <Text variant="title">Type</Text>
          <Text variant="heading">Heading · Barlow Condensed</Text>
          <Text>Body text in Barlow, 16 for easy reading between sets.</Text>
          <Text variant="caption" tone="muted">Caption · muted</Text>
          <Text variant="number">102.5 kg</Text>
        </Card>

        <View style={{ gap: t.space.sm }}>
          <Text variant="label" tone="muted">Buttons</Text>
          <Button label="Start workout" block onPress={() => {}} />
          <Button label="Secondary" variant="secondary" block onPress={() => {}} />
          <View style={{ flexDirection: 'row', gap: t.space.sm, flexWrap: 'wrap' }}>
            <Button label="Outline" variant="outline" size="sm" onPress={() => {}} />
            <Button label="Ghost" variant="ghost" size="sm" onPress={() => {}} />
            <Button label="Delete" variant="danger" size="sm" onPress={() => {}} />
            <Button label="Saving" size="sm" loading onPress={() => {}} />
            <Button label="Disabled" size="sm" disabled onPress={() => {}} />
          </View>
        </View>

        <View style={{ gap: t.space.sm }}>
          <Text variant="label" tone="muted">Cards with plate colours</Text>
          <Card accent="push"><Text variant="heading">Push A</Text><Text tone="muted">Bench · OHP · Dips</Text></Card>
          <Card accent="pull"><Text variant="heading">Pull A</Text><Text tone="muted">Row · Pull-up · Curl</Text></Card>
          <Card accent="legs" onPress={() => setSheet(true)} accessibilityLabel="Legs A, open details">
            <Text variant="heading">Legs A</Text>
            <Text tone="muted">Tap to open a sheet</Text>
          </Card>
        </View>

        <View style={{ gap: t.space.sm }}>
          <Input
            label="Weight"
            value={weight}
            onChangeText={setWeight}
            keyboardType="decimal-pad"
            suffix="kg"
            error={bad ? 'Enter a weight above 0' : undefined}
            hint="Type 0 to see the error state"
          />
          <Text variant="label" tone="muted">RPE</Text>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: t.space.sm }}>
            {RPES.map((r) => (
              <Chip key={r} label={String(r)} role="radio" selected={rpe === r} onPress={() => setRpe(r)} style={{ flex: 1 }} />
            ))}
          </View>
        </View>

        <Button label="Open sheet" variant="outline" block onPress={() => setSheet(true)} />
      </ScrollView>

      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Legs A"
        footer={<Button label="Done" block onPress={() => setSheet(false)} />}
      >
        <Text>Sheets slide up from the bottom. Tap outside, press back, or tap Close to dismiss.</Text>
        <Card accent="legs"><Text>Squat · 3 × 5 @ RPE 8</Text></Card>
      </Sheet>
    </View>
  );
}
