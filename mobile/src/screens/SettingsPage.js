import React, { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { resetRestTimer } from '../workout/appRest';
import { ImportExport } from '../transfer/ImportExport';
import { useAccountState, wipedData } from '../account';
import { AccountCard } from './AccountCard';
import { BuildLabel } from '../components/BuildLabel';
import { appNow } from '../device/clock';
import { Modal } from '../components/Modal';

const BARS = { kg: [15, 20, 25], lb: [35, 45, 55] };
const PLATES = { kg: [0.25, 0.5, 1.25, 2.5], lb: [0.5, 1.25, 2.5, 5] };
const MAIN = [[120, '2:00'], [180, '3:00'], [240, '4:00'], [300, '5:00']];
const REST = [[60, '1:00'], [90, '1:30'], [120, '2:00'], [180, '3:00']];
const DEFAULT_PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };

// The plate list for a smallest plate: the usual big plates, and small ones down to it.
export function platesFrom(unit, small) {
  const all = [...new Set([...DEFAULT_PLATES[unit], ...PLATES[unit]])].sort((a, b) => b - a);
  return all.filter((p) => p >= small);
}

// Settings (wireframe 42): opened from More. Taps save at once; bodyweight saves when you
// leave the field. Plan things (days, meet date, comp style) stay under the plan's ⚙.
export function SettingsPage({ coach, store, data, error, onClose, onWiped }) {
  const t = useTheme();
  const c = t.colors;
  const insets = useSafeAreaInsets();
  const pr = data.profile || {};
  const unit = pr.unit === 'kg' ? 'kg' : 'lb';
  const tm = coach.tm();
  const gear = coach.gear();
  const [bw, setBw] = useState(null); // text while typing, else the saved one
  const [wipe, setWipe] = useState(false);
  const [impx, setImpx] = useState(false);
  const { user } = useAccountState();
  const count = Object.keys(data.sessions).length;
  const saveBw = () => {
    const v = parseFloat(String(bw).replace(',', '.'));
    if (bw != null && v >= 20 && v <= 999) store.putProfile({ bw: Math.round(v * 10) / 10 });
    setBw(null);
  };
  const timer = (patch) => store.putProfile({ timer: { ...tm, ...patch } });
  const putGear = (patch) => store.putProfile({ gear: { ...(pr.gear || {}), [unit]: { ...((pr.gear || {})[unit] || {}), ...patch } } });
  const smallest = Math.min(...gear.plates);
  const close = () => {
    saveBw();
    onClose();
  };

  const pick = (label, items, value, onPick, prefix) => (
    <View style={{ marginTop: 16 }}>
      <Text variant="body" style={{ marginBottom: 8 }}>{label}</Text>
      <Segmented items={items} value={value} onPick={onPick} testIDPrefix={prefix} />
    </View>
  );
  const toggle = (label, on, onPick, id) => (
    <Pressable
      onPress={() => {
        tap();
        onPick(!on);
      }}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: !!on }}
      testID={id}
      style={{ minHeight: 48, marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
    >
      <Text variant="body" style={{ flex: 1 }}>{label}</Text>
      <View style={{ width: 48, height: 28, borderRadius: 14, padding: 4, backgroundColor: on ? c.text : c.border, alignItems: on ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: on ? c.bg : c.textMuted }} />
      </View>
    </Pressable>
  );
  const pillBtn = (label, onPress, id, red) => (
    <Pressable onPress={onPress} accessibilityRole="button" testID={id} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: red ? 0 : 1, borderColor: c.border, backgroundColor: red ? c.drop : 'transparent', justifyContent: 'center' }}>
      <Text variant="caption" style={red ? { color: '#fff' } : undefined}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: c.bg }} testID="settings-page">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: t.layout.edge, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, gap: t.layout.between }}>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Back to More" testID="settings-back" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text variant="body" tone="muted">‹ More</Text>
          </Pressable>
          <Text variant="title" accessibilityRole="header">Settings</Text>

          <Card>
            <Cap>You</Cap>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, marginTop: 8 }}>
              <Text variant="body">Bodyweight</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  value={bw != null ? bw : pr.bw ? String(pr.bw) : ''}
                  onChangeText={(v) => setBw(v.replace(/[^\d.,]/g, '').slice(0, 5))}
                  onBlur={saveBw}
                  onSubmitEditing={saveBw}
                  keyboardType="decimal-pad"
                  placeholder="—"
                  placeholderTextColor={c.textMuted}
                  selectionColor={c.accent}
                  accessibilityLabel={`Bodyweight in ${unit}`}
                  testID="set-bw"
                  style={[t.type('bodyStrong'), { width: 88, minHeight: 44, textAlign: 'right', color: c.text, backgroundColor: c.surfaceAlt, borderRadius: 12, paddingHorizontal: 12 }]}
                />
                <Text variant="caption" tone="muted">{unit}</Text>
              </View>
            </View>
            {pick('Scored as', [['M', 'Men'], ['F', 'Women']], pr.sex === 'F' ? 'F' : 'M', (v) => store.putProfile({ sex: v }), 'set-sex-')}
          </Card>

          <Card>
            <Cap>Units</Cap>
            <Segmented items={[['lb', 'lb'], ['kg', 'kg']]} value={unit} onPick={(u) => { setBw(null); store.setUnit(u); }} testIDPrefix="units-" style={{ marginTop: 12 }} />
            <Text variant="caption" tone="muted" style={{ marginTop: 8 }}>Switching converts your logged weights, maxes and bodyweight.</Text>
          </Card>

          <Card>
            <Cap>Gym</Cap>
            {pick(`Bar (${unit})`, BARS[unit].map((v) => [v, String(v)]), gear.bar, (v) => putGear({ bar: v }), 'set-bar-')}
            {pick(`Smallest plate (${unit})`, PLATES[unit].map((v) => [v, String(v)]), smallest, (v) => putGear({ plates: platesFrom(unit, v) }), 'set-plate-')}
          </Card>

          <Card>
            <Cap>Rest timer</Cap>
            {toggle('Start after each set', tm.auto, (v) => timer({ auto: v }), 'set-rest-auto')}
            {pick('Main lifts', MAIN, tm.main, (v) => timer({ main: v }), 'set-main-')}
            {pick('Other lifts', REST, tm.rest, (v) => timer({ rest: v }), 'set-rest-')}
            {toggle('Longer after hard sets', tm.adapt, (v) => timer({ adapt: v }), 'set-rest-adapt')}
            {toggle('Sound when rest ends', tm.sound, (v) => timer({ sound: v }), 'set-rest-sound')}
          </Card>

          <AccountCard onGone={() => resetRestTimer(null)} />

          <Card>
            <Cap>Data</Cap>
            <Text variant="caption" testID="data-status" tone={error ? 'danger' : 'muted'} style={{ marginTop: 8 }}>
              {error ? 'Could not save on this device.' : `Saved on this device · ${count} ${count === 1 ? 'workout' : 'workouts'}`}
            </Text>
            <Pressable onPress={() => { tap(); setImpx(true); }} accessibilityRole="button" testID="settings-impx" style={{ minHeight: 48, marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="body">Import · export</Text>
              <Text variant="caption" tone="muted">Strong, Hevy, CSV ›</Text>
            </Pressable>
            {wipe ? (
              <View style={{ marginTop: 12, gap: 12 }}>
                <Text variant="body" testID="wipe-ask">{user ? "Delete all your workouts and your plan, on this phone and in your backup, and start setup again? Your account stays. This can't be undone." : "Delete everything and start setup again? This can't be undone."}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {pillBtn('Cancel', () => setWipe(false), 'wipe-cancel')}
                  {pillBtn('Delete', async () => {
                    tap();
                    resetRestTimer(null);
                    await store.replaceAll(wipedData(store.get(), appNow()), { quiet: false });
                    onWiped();
                  }, 'wipe-confirm', true)}
                </View>
              </View>
            ) : (
              <Pressable onPress={() => setWipe(true)} accessibilityRole="button" testID="wipe" style={{ minHeight: 44, marginTop: 8, justifyContent: 'center' }}>
                <Text variant="body" style={{ color: c.drop }}>Delete all data</Text>
              </Pressable>
            )}
          </Card>
          <View style={{ alignItems: 'center', opacity: 0.6 }}><BuildLabel testID="settings-build" /></View>
        </ScrollView>
        {impx ? <ImportExport coach={coach} store={store} data={data} onClose={() => setImpx(false)} /> : null}
      </View>
    </Modal>
  );
}
