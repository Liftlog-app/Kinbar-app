import React, { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Card, GoButton, Pill, Text } from '../components';
import { tap } from '../device/haptics';
import { Radio } from '../plan/LifeCards';
import { switchModel, switchTo } from '../plan/settings';
import { deletePatch, renamePatch } from './plans';
import { Modal } from '../components/Modal';

function Sheet({ onClose, children, testID }) {
  const t = useTheme();
  const c = t.colors;
  const L = t.layout;
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={onClose} accessibilityLabel="Close" testID="switch-dim" />
      <ScrollView
        style={{ flexGrow: 0, maxHeight: '88%', backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}
        contentContainerStyle={{ paddingHorizontal: L.edge, paddingTop: L.edge, paddingBottom: insets.bottom + L.edge, gap: L.between }}
        testID={testID}
      >
        {children}
      </ScrollView>
    </Modal>
  );
}

// Kinbar's plan always comes first, then what is running, then the rest.
function rowsOf(m) {
  const all = [{ ...m.now, running: true, when: m.now.meta }, ...m.paused];
  return [...all.filter((x) => x.kinbar), ...all.filter((x) => !x.kinbar)];
}

function ProgramRow({ x, onPress, right, testID, children }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Card onPress={onPress} testID={testID} accessibilityLabel={onPress ? `Switch to ${x.name}` : undefined} style={{ borderWidth: 2, borderColor: x.running ? c.text : 'transparent' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={1}>{x.name}</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{x.when}</Text>
        </View>
        {x.running ? <Pill>Running</Pill> : null}
        {right || (onPress ? <Ionicons name="chevron-forward" size={20} color={c.textMuted} /> : null)}
      </View>
      {children}
    </Card>
  );
}

// Your programs (34): Kinbar's plan first, what's running, up to 3 more, then all of them or a
// new one. Tapping one asks how to switch (35). Switching deletes nothing.
const SHOWN = 3;
export function SwitchSheet({ coach, today, onClose, onSwitch, onAll, onCreate, onRebuild }) {
  const rows = rowsOf(switchModel(coach, today));
  let n = 0;
  const shown = rows.filter((x) => x.running || x.kinbar || ++n <= SHOWN);
  return (
    <Sheet onClose={onClose} testID="switch-sheet">
      <Text variant="heading">Your programs</Text>
      {shown.map((x) => (
        <ProgramRow key={x.pid || 'now'} x={x} onPress={x.running ? undefined : () => onSwitch(x.pid)} testID={x.running ? 'switch-now' : `switch-${x.pid}`} />
      ))}
      {rows.some((x) => !x.kinbar) ? (
        <LinkRow label={rows.length > 1 ? `See all ${rows.length} programs` : 'All programs'} sub="Rename, edit or delete" onPress={onAll} testID="switch-all" />
      ) : null}
      <LinkRow label="Create a new program" sub="Your own blocks, days and targets" onPress={onCreate} testID="switch-create" />
      <LinkRow label="Build a new Kinbar plan" sub="Starts setup again. Your lifts and history stay." onPress={onRebuild} testID="switch-rebuild" />
      <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>Switching doesn't delete anything.</Text>
    </Sheet>
  );
}

function LinkRow({ label, sub, onPress, testID }) {
  const t = useTheme();
  return (
    <Card onPress={onPress} testID={testID} accessibilityLabel={label}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="body">{label}</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>{sub}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={t.colors.textMuted} />
      </View>
    </Card>
  );
}

// Resume or start over (35, render bento-resume.png). Kinbar's plan only picks up from today.
export function ResumeSheet({ coach, today, pid, onClose, onGo }) {
  const t = useTheme();
  const c = t.colors;
  const [m] = useState(() => switchTo(coach, today, pid)); // stays put while the switch saves
  const [pick, setPick] = useState(m && m.options ? m.options[0].k : 'resume');
  if (!m) return null;
  const one = m.options && m.options.length === 1 ? m.options[0] : null;
  return (
    <Sheet onClose={onClose} testID="resume-sheet">
      <View>
        <Text variant="title" accessibilityRole="header">{m.neu ? `Start ${m.name}?` : `Switch to ${m.name}`}</Text>
        {m.kinbar ? null : <Text variant="caption" tone="muted" style={{ marginTop: 4 }} testID="resume-when">{m.when}</Text>}
      </View>
      {m.kinbar ? <Card><Text variant="body" testID="resume-kinbar">{m.line}</Text></Card> : null}
      {(m.options || []).map((o) => <Radio key={o.k} on={pick === o.k} title={o.title} text={o.text} onPress={() => setPick(o.k)} testID={`resume-${o.k}`} />)}
      {m.warn ? <Card testID="resume-warn"><Text variant="body" style={{ color: c.drop }}>{m.warn}</Text></Card> : null}
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }}>{m.live ? 'Finish your workout first, then switch.' : `Weights come from your maxes today. ${m.from}`}</Text>
      <GoButton label={m.warn ? 'Switch anyway' : one ? one.title : 'Switch'} icon={null} size="lg" disabled={m.live} onPress={() => onGo(pick === 'fresh')} testID="resume-go" />
      <Pressable onPress={onClose} accessibilityRole="button" testID="resume-cancel" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Text variant="body" tone="muted">{m.neu ? 'Not now' : 'Cancel'}</Text>
      </Pressable>
    </Sheet>
  );
}

// All programs (39, render bento-programs.png): every program, newest first. ⋯ opens Edit,
// Rename and Delete. Deleting a program never deletes its workouts.
export function AllPrograms({ coach, store, today, Page, back, onBack, onSwitch, onEdit, onCreate }) {
  const t = useTheme();
  const c = t.colors;
  const [open, setOpen] = useState(null); // pid with its ⋯ open
  const [mode, setMode] = useState(null); // 'name' | 'delete'
  const [name, setName] = useState('');
  const rows = rowsOf(switchModel(coach, today));
  const shut = () => {
    setOpen(null);
    setMode(null);
  };
  const action = (label, id, onPress, bad) => (
    <Pressable key={id} onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID={id} style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt }}>
      <Text variant="caption" style={{ color: bad ? c.drop : c.text }}>{label}</Text>
    </Pressable>
  );
  return (
    <Page back={back} onBack={onBack} title="Your programs" testID="programs-page">
      {rows.map((x) => {
        const can = !!x.pid && !x.kinbar && (x.own || !x.running);
        const on = can && open === x.pid;
        return (
          <ProgramRow
            key={x.pid || 'now'}
            x={x}
            onPress={x.running ? undefined : () => onSwitch(x.pid)}
            testID={`prog-${x.kinbar ? 'kinbar' : x.pid}`}
            right={can ? (
              <Pressable onPress={() => { tap(); setMode(null); setOpen(on ? null : x.pid); }} accessibilityRole="button" accessibilityLabel={`${x.name} options`} accessibilityState={{ expanded: on }} testID={`prog-${x.pid}-more`} hitSlop={4} style={{ width: 44, height: 44, marginVertical: -4, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="ellipsis-horizontal" size={20} color={c.text} />
              </Pressable>
            ) : null}
          >
            {on && !mode ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                {x.own ? action('Edit', `prog-${x.pid}-edit`, () => { shut(); onEdit(x.pid); }) : null}
                {x.own ? action('Rename', `prog-${x.pid}-rename`, () => { setName(x.name); setMode('name'); }) : null}
                {x.running ? null : action('Delete', `prog-${x.pid}-delete`, () => setMode('delete'), true)}
              </View>
            ) : null}
            {on && mode === 'name' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
                <TextInput value={name} onChangeText={setName} maxLength={30} autoFocus selectTextOnFocus accessibilityLabel="Program name" testID={`prog-${x.pid}-name`} selectionColor={c.accent} style={[t.type('body'), { flex: 2, minHeight: 44, paddingVertical: 0, paddingHorizontal: 16, borderRadius: 16, color: c.text, backgroundColor: c.surfaceAlt }]} />
                {action('Save', `prog-${x.pid}-name-save`, async () => {
                  const patch = renamePatch(coach, x.pid, name);
                  if (patch) await store.putProfile(patch);
                  shut();
                })}
              </View>
            ) : null}
            {on && mode === 'delete' ? (
              <View style={{ marginTop: 12, gap: 12 }}>
                <Text variant="caption" tone="muted">Delete this program? Your workouts stay in History.</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {action('Keep', `prog-${x.pid}-keep`, shut)}
                  {action('Delete', `prog-${x.pid}-delete-yes`, async () => {
                    const patch = deletePatch(coach, x.pid);
                    if (patch) await store.putProfile(patch);
                    shut();
                  }, true)}
                </View>
              </View>
            ) : null}
          </ProgramRow>
        );
      })}
      <LinkRow label="Create a new program" sub="Your own blocks, days and targets" onPress={onCreate} testID="programs-create" />
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }}>Deleting a program never deletes its workouts.</Text>
    </Page>
  );
}
