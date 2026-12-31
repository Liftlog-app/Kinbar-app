import React, { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { buzz } from '../device/haptics';
import { Go, Line } from '../home/parts';
import { num } from '../home/today';
import { C, T } from '../onboard/parts';
import { Choice, FoldRow, Page, Switch } from '../plan/parts';
import { fonts } from '../theme';
import { BARS, MAIN, PLATES, REST, clock, platesFrom } from './logic';
import { HealthAsk } from '../health/HealthAsk';
import { hasHealthAnswers, healthOk, healthPatch } from '../health/consent';
import { appNow } from '../device/clock';
import { Ask, Group, Lands, Tap, line, useShow } from './parts';

// Settings, from the interactive design (#settings). A tap saves at once; the bodyweight saves when you
// leave its box or the page.
const Side = ({ title, children }) => (
  <View style={[line, { marginHorizontal: -16, paddingHorizontal: 16, minHeight: 60 }]}>
    {title === 'Bodyweight' ? null : <Line />}
    <T w={600} style={{ flexShrink: 1 }}>{title}</T>
    {children}
  </View>
);
const Flip = ({ title, on, onPick, testID }) => (
  <Pressable onPress={() => { buzz(10); onPick(!on); }} accessibilityRole="switch" accessibilityLabel={title} accessibilityState={{ checked: !!on }} testID={testID} style={[line, { marginHorizontal: -16, paddingHorizontal: 16, minHeight: 52 }]}>
    <Line />
    <T w={600} style={{ flexShrink: 1 }}>{title}</T>
    <Switch on={!!on} />
  </Pressable>
);
export const Face = ({ of }) => (of ? <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.chip, alignItems: 'center', justifyContent: 'center' }}><T s={16} w={700} maxFontSizeMultiplier={1.3}>{of[0].toUpperCase()}</T></View> : null);

export function Settings({ coach, store, data, error, who, onBack, onAccount, onTransfer }) {
  const pr = data.profile || {};
  const unit = pr.unit === 'kg' ? 'kg' : 'lb';
  const tm = coach.tm();
  const gear = coach.gear();
  const [bw, setBw] = useState(null); // the text while typing, else the saved one shows
  const [focus, setFocus] = useState(false);
  const [open, setOpen] = useState(null);
  const [picks, setPicks] = useState({}); // how often each was changed: its new value lands
  const [flips, setFlips] = useState(0); // the units changed: your bodyweight lands in its new one
  const [health, setHealth] = useState(null); // 'on': the question again | 'off': delete the answers?
  const { scroll, onScroll, show, stop } = useShow();
  const rows = useRef({}).current;
  const typed = useRef(null);
  typed.current = bw;
  const saveBw = () => {
    const v = parseFloat(String(typed.current).replace(',', '.'));
    if (typed.current != null && v >= 20 && v <= 999) store.putProfile({ bw: Math.round(v * 10) / 10 });
    typed.current = null;
    setBw(null);
  };
  const leave = useRef(null);
  leave.current = saveBw;
  useEffect(() => () => { if (typed.current != null) leave.current(); }, []);
  const healthOff = () => store.putProfile(healthPatch(false, appNow())); // the store deletes the answers with it
  const flipHealth = (on) => { if (on) setHealth('on'); else if (hasHealthAnswers(data)) setHealth('off'); else healthOff(); };
  const timer = (patch) => store.putProfile({ timer: { ...tm, ...patch } });
  const putGear = (patch) => store.putProfile({ gear: { ...(pr.gear || {}), [unit]: { ...((pr.gear || {})[unit] || {}), ...patch } } });
  const setUnit = (u) => {
    saveBw();
    store.setUnit(u);
    setFlips((n) => n + 1);
  };
  const fold = (id, title, items, value, text, onPick, prefix, first) => (
    <View ref={(r) => { rows[id] = r; }} collapsable={false}>
      <FoldRow
        first={first}
        title={title}
        open={open === id}
        onPress={() => { const on = open !== id; setOpen(on ? id : null); if (on) show({ current: rows[id] }); else stop(); }}
        testID={`set-${id}`}
        side={<Lands at={picks[id] || 0}><T c={C.soft} num="proportional" testID={`set-${id}-value`}>{text}</T></Lands>}
      >
        <View style={{ paddingBottom: 16 }}><Choice items={items} value={value} onPick={(v) => { onPick(v); setPicks((x) => ({ ...x, [id]: (x[id] || 0) + 1 })); }} label={title} prefix={prefix} /></View>
      </FoldRow>
    </View>
  );
  const smallest = Math.min(...gear.plates);
  return (
    <Page back="More" onBack={() => { saveBw(); onBack(); }} title="Settings" testID="settings-page" backID="settings-back" top={8} scroll={scroll} onScroll={onScroll}>
      {error ? <T c={C.drop} num="proportional" testID="data-status" accessibilityLiveRegion="polite" style={{ marginBottom: 12 }}>Could not save on this phone.</T> : null}
      <Tap onPress={onAccount} say={who ? `Account, ${who}` : 'Account'} testID="settings-account" style={{ ...line, minHeight: 64 }}>
        <Face of={who} />
        <View style={{ flex: 1 }}>
          <T s={16} w={600}>Account</T>
          {who ? <T c={C.soft} num="proportional" numberOfLines={1}>{who}</T> : null}
        </View>
        <Go />
      </Tap>
      <Group title="You" style={{ marginTop: 12 }}>
        <Side title="Bodyweight">
          <Lands at={flips} style={{ width: 112, height: 44 }}>
            <TextInput
              value={bw != null ? bw : pr.bw ? num(Math.round(pr.bw * 10) / 10) : ''}
              onChangeText={(v) => setBw(v.replace(/[^\d.,]/g, '').slice(0, 5))}
              onFocus={() => setFocus(true)}
              onBlur={() => { setFocus(false); saveBw(); }}
              onSubmitEditing={saveBw}
              keyboardType="decimal-pad"
              returnKeyType="done"
              selectTextOnFocus
              selectionColor={C.lime}
              maxFontSizeMultiplier={1.2}
              accessibilityLabel={`Bodyweight in ${unit}`}
              testID="set-bw"
              style={{ position: 'relative', width: 112, height: 44, paddingVertical: 0, paddingLeft: 14, paddingRight: 38, borderWidth: 1.5, borderColor: focus ? C.ink : '#6a6a66', borderRadius: 14, backgroundColor: '#0a0a0a', color: C.ink, fontFamily: fonts.semibold, fontSize: 16, fontVariant: ['tabular-nums'], outlineStyle: 'none' }}
            />
            <View pointerEvents="none" style={{ position: 'absolute', right: 15, top: 0, bottom: 0, justifyContent: 'center' }}><T c={C.soft}>{unit}</T></View>
          </Lands>
        </Side>
        <Side title="Scored as"><Choice items={[['M', 'Men'], ['F', 'Women']]} value={pr.sex === 'F' ? 'F' : 'M'} onPick={(v) => store.putProfile({ sex: v })} label="Scored as" prefix="set-sex-" style={{ width: 156 }} /></Side>
        <Side title="Units"><Choice items={[['kg', 'kg'], ['lb', 'lb']]} value={unit} onPick={setUnit} label="Units" prefix="units-" style={{ width: 156 }} /></Side>
        <Flip title="Health answers" on={healthOk(pr)} onPick={flipHealth} testID="set-health" />
      </Group>
      <Group title="Gym" style={{ marginTop: 12 }}>
        {fold('bar', 'Bar', BARS[unit].map((v) => [v, String(v)]), gear.bar, `${gear.bar} ${unit}`, (v) => putGear({ bar: v }), 'set-bar-', true)}
        {fold('plate', 'Smallest plate', PLATES[unit].map((v) => [v, String(v)]), smallest, `${smallest} ${unit}`, (v) => putGear({ plates: platesFrom(unit, v) }), 'set-plate-')}
      </Group>
      <Group title="Rest timer" style={{ marginTop: 12 }}>
        {fold('main', 'Main lifts', MAIN.map((v) => [v, clock(v)]), tm.main, clock(tm.main), (v) => timer({ main: v }), 'set-main-', true)}
        {fold('rest', 'Other lifts', REST.map((v) => [v, clock(v)]), tm.rest, clock(tm.rest), (v) => timer({ rest: v }), 'set-rest-')}
        <Flip title="Start after each set" on={tm.auto} onPick={(v) => timer({ auto: v })} testID="set-rest-auto" />
        <Flip title="Longer after hard sets" on={tm.adapt} onPick={(v) => timer({ adapt: v })} testID="set-rest-adapt" />
        <Flip title="Sound when rest ends" on={tm.sound} onPick={(v) => timer({ sound: v })} testID="set-rest-sound" />
      </Group>
      <View style={{ marginTop: 12 }}>
        <Tap onPress={onTransfer} say="Import and export" testID="settings-impx" style={{ ...line, minHeight: 64 }}><T s={16} w={600}>Import and export</T><Go /></Tap>
      </View>
      {health === 'on' ? <HealthAsk store={store} onDone={() => setHealth(null)} /> : null}
      {health === 'off' ? <Ask title="Turn off health answers?" text="Your sleep, soreness, energy and pain answers are deleted. This can’t be undone." label="Turn off and delete" onYes={(close) => { healthOff(); close(); }} onClosed={() => setHealth(null)} testID="health-off" yesID="health-off-yes" /> : null}
    </Page>
  );
}
