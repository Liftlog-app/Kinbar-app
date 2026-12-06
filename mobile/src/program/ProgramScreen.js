import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Button, Card, Text } from '../components';
import { useData, useStore } from '../data';
import { createCoach } from '../coach';
import { ExercisePhoto, SwapSheet } from '../workout/parts';
import { endWeekModel, endWeekPatch, reopenWeekPatch } from '../home/logic';
import { EditField, IconBtn, RenameRow } from './fields';
import { ExerciseButton, ExercisePicker } from './ExercisePicker';
import { BuilderEditor } from './BuilderEditor';
import { SimpleProgram } from './SimpleProgram';
import { builderSwapPatch, canBuild, convertPatch, isBuilder } from './builder';
import { renameDayPatch, renamePlanPatch, edits, editorDays, headModel, nowWeek, presetList, programSwapPatch, switchPatch, timelineModel, weekViewModel } from './logic';
import { useTabSpace } from '../navigation/GlassTabBar';
import { useProgramView } from '../workout/nav';

const onColor = (c) => (/e0a800|e06a1a|eab|ffd/i.test(String(c)) ? '#13161b' : '#fff');

// Opens on the simple page (SimpleProgram, 2026-12-04); everything below is "Advanced".
// Program tab (rebuild step S10): the plan as it is today in the HTML app. Header with the
// 15-week progress and End week, the week timeline, each day's lifts for the picked week
// with what changes next week and swaps, the editor, and switching to a preset.
export function ProgramScreen({ now = () => Date.now() }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const store = useStore();
  const { data } = useData();
  const coach = useMemo(() => createCoach({ now }), [now]);
  coach.set({ data, view: { tab: 'program', date: coach.iso(coach.today()), k: null, W: null } });

  const [sel, setSel] = useState(null); // picked week, null = this week
  const [swap, setSwap] = useState(null); // { di, ei }
  const [armed, setArmed] = useState(null);
  const [ewMsg, setEwMsg] = useState('');
  const [pick, setPick] = useState(null);
  const [flash, setFlash] = useState('');
  // Your plans first; the day screen's ··· menu can ask for Advanced (2026-12-06).
  const pv = useProgramView();
  const [advanced, setAdvanced] = useState(pv.v === 'advanced');
  const seenPv = React.useRef(pv.seq);
  if (seenPv.current !== pv.seq) {
    seenPv.current = pv.seq;
    if (advanced !== (pv.v === 'advanced')) setAdvanced(pv.v === 'advanced');
  }

  let model;
  try {
    const head = headModel(coach);
    const N = head.per ? sel || head.now : 1;
    model = { head, N, week: weekViewModel(coach, N), tl: head.per ? timelineModel(coach, N) : null, days: editorDays(coach) };
  } catch {
    model = null;
  }
  const p = coach.prog();
  const save = async (patch) => {
    if (!patch) return;
    setFlash('');
    await store.putProfile(patch);
  };

  if (!model) {
    return (
      <ScrollView testID="screen-Program" style={{ flex: 1, backgroundColor: t.colors.bg }} contentContainerStyle={{ padding: t.space.lg, paddingTop: insets.top + t.space.lg, gap: t.space.lg }}>
        <Text variant="title">Program</Text>
        <Card testID="program-broken">
          <Text tone="danger">Your saved program couldn't be read. Your workouts are safe. Pick a program below to start fresh.</Text>
        </Card>
        <Presets coach={coach} pick={pick} setPick={setPick} armed={armed} setArmed={setArmed} onSwitch={(id) => save(switchPatch(coach, id))} />
      </ScrollView>
    );
  }
  if (!advanced) return <SimpleProgram coach={coach} save={save} onAdvanced={() => { setArmed(null); setAdvanced(true); }} />;
  const { head, N, week, tl } = model;
  const live = !!coach.liveSess();
  const ew = head.per ? endWeekModel(coach, coach.curW()) : null;
  const swapRow = swap && week.days[swap.di] && week.days[swap.di].rows[swap.ei];

  return (
    <ScrollView
      testID="screen-Program"
      style={{ flex: 1, backgroundColor: t.colors.bg }}
      contentContainerStyle={{ padding: t.space.lg, paddingTop: insets.top + t.space.lg, paddingBottom: t.space.xxl + tabSpace, gap: t.space.lg }}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={() => setAdvanced(false)} accessibilityRole="button" accessibilityLabel="Back to your plans" testID="program-simple-link" hitSlop={8} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
        <Ionicons name="chevron-back" size={20} color={t.colors.textMuted} />
        <Text variant="eyebrow" tone="muted">Your plans</Text>
      </Pressable>
      <Text variant="title">Program · Advanced</Text>

      <Card testID="program-head" style={{ gap: t.space.sm, borderTopWidth: 6, borderTopColor: head.per ? head.color : t.colors.text }}>
        <Text variant="label" tone="muted">{head.per ? head.eyebrow : 'Your plan'}</Text>
        <RenameRow key={'pn' + head.name} value={head.name} label="Rename plan" variant="title" maxLength={40} onCommit={(v) => save(renamePlanPatch(coach, v))} testID="program-name" />
        <Text tone="muted" testID="program-meta">{head.meta}</Text>
        {head.week ? <Text variant="bodyStrong" testID="program-b2-week">{head.week}</Text> : null}
        {head.per ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}>
              <Text variant="bodyStrong" testID="program-week">Week {head.now} of 15</Text>
              <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: t.colors.surfaceAlt, overflow: 'hidden' }} accessible accessibilityLabel={`${head.pct}% through the block`}>
                <View style={{ width: `${head.pct}%`, height: 8, backgroundColor: head.color }} />
              </View>
              <Text variant="caption" tone="muted">{head.pct}%</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.xs }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: head.nextColor }} />
              <Text tone="muted">{head.next}</Text>
            </View>
            {ewMsg ? <Text tone="muted" accessibilityLiveRegion="polite">{ewMsg}</Text> : null}
            {live ? (
              <Text tone="muted">Finish your workout to end the week.</Text>
            ) : (
              <Button
                label={armed === 'endw' ? ew.armedLabel : ew.endLabel}
                variant={armed === 'endw' ? 'danger' : 'outline'}
                block
                onPress={async () => {
                  if (armed !== 'endw') {
                    setArmed('endw');
                    setEwMsg('');
                    return;
                  }
                  setArmed(null);
                  const r = endWeekPatch(coach, ew.W);
                  setEwMsg(r.msg);
                  setSel(null);
                  await save(r.patch);
                }}
                testID="program-end-week"
              />
            )}
            {ew.undo ? (
              <Button
                label={ew.undo.label}
                variant="ghost"
                size="sm"
                onPress={async () => {
                  const r = reopenWeekPatch(coach, ew.undo.W);
                  setEwMsg(r.msg);
                  setSel(null);
                  await save(r.patch);
                }}
                testID="program-undo-week"
              />
            ) : null}
          </>
        ) : null}
      </Card>

      {tl ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.space.md }} accessibilityLabel="15-week timeline">
          {tl.map((g) => (
            <View key={g.b} style={{ gap: t.space.xs }}>
              <View style={{ flexDirection: 'row', gap: t.space.xs }}>
                {g.weeks.map((w) => (
                  <Pressable
                    key={w.w}
                    onPress={() => {
                      setSel(w.w);
                      setSwap(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={w.label}
                    accessibilityState={{ selected: w.sel }}
                    testID={`week-${w.w}`}
                    style={{
                      width: 48,
                      minHeight: 52,
                      borderRadius: t.radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: w.now ? 2 : 1,
                      borderColor: w.now ? t.colors.text : g.color,
                      backgroundColor: w.sel ? g.color : 'transparent',
                      opacity: w.past && !w.sel ? 0.6 : 1,
                    }}
                  >
                    <Text variant="bodyStrong" style={{ color: w.sel ? onColor(g.color) : t.colors.text }}>{w.w}</Text>
                    <Text variant="caption" style={{ color: w.sel ? onColor(g.color) : t.colors.textMuted }}>{w.sub || ' '}</Text>
                  </Pressable>
                ))}
              </View>
              <Text variant="caption" tone="muted">{g.name}</Text>
            </View>
          ))}
        </ScrollView>
      ) : null}

      <View style={{ gap: t.space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text variant="heading" testID="program-week-title">{week.title}</Text>
          <Text tone="muted">{week.tag}</Text>
        </View>
        {week.banner ? (
          <View testID="program-banner" style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm, padding: t.space.sm, borderRadius: t.radius.md, borderLeftWidth: 4, borderLeftColor: week.banner.color, backgroundColor: t.colors.surfaceAlt }}>
            <Text>{week.banner.text}</Text>
          </View>
        ) : null}
        {!week.days.length ? <Text tone="muted">No days in your program yet. Add one below.</Text> : null}
        {week.days.map((d) => (
          <Card key={d.k + d.di} testID={`pday-${d.di}`} style={{ gap: t.space.sm, borderLeftWidth: 6, borderLeftColor: d.color }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.sm }}>
              <RenameRow key={'pd' + d.name} value={d.name} label="Rename day" onCommit={(v) => save(renameDayPatch(coach, d.di, v))} testID={`pday-name-${d.di}`} />
              <Text variant={d.done ? 'bodyStrong' : 'body'} tone={d.done ? 'default' : 'muted'}>{d.meta}</Text>
            </View>
            {d.rows.length ? (
              d.rows.map((r) => (
                <View key={r.ei} style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md }} testID={`prow-${d.di}-${r.ei}`}>
                  <ExercisePhoto coach={coach} name={r.x.n} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="bodyStrong">{r.x.n}</Text>
                    <Text tone="muted">{r.text}</Text>
                    {r.x.note ? <Text variant="caption" tone="muted">{r.x.note}</Text> : null}
                    {r.x.orig ? <Text variant="caption" tone="muted">Swapped from {r.x.orig}</Text> : null}
                    {r.chips.length ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs }}>
                        {r.chips.map((c) => (
                          <Text
                            key={c.text}
                            variant="caption"
                            style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: t.colors.surfaceAlt, color: c.dir === 'up' ? t.colors.ok : c.dir === 'dn' || c.dir === 'out' ? t.colors.danger : t.colors.text }}
                          >
                            {c.dir === 'up' ? '▲ ' : c.dir === 'dn' ? '▼ ' : ''}
                            {c.text}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() => setSwap({ di: d.di, ei: r.ei })}
                    accessibilityRole="button"
                    accessibilityLabel={`Swap ${r.x.n}`}
                    testID={`pswap-${d.di}-${r.ei}`}
                    style={({ pressed }) => ({ width: t.tap, height: t.tap, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
                  >
                    <Ionicons name="swap-horizontal" size={22} color={t.colors.text} />
                  </Pressable>
                </View>
              ))
            ) : (
              <Text tone="muted">{d.empty}</Text>
            )}
            {d.newNext.length ? <Text variant="caption" tone="muted">New lift next week: {d.newNext.join(', ')}</Text> : null}
          </Card>
        ))}
      </View>

      {canBuild(p) ? (
        <BuilderEditor coach={coach} armed={armed} setArmed={setArmed} save={save} />
      ) : (
        <>
          <Editor coach={coach} p={p} days={model.days} armed={armed} setArmed={setArmed} save={save} />
          <Card style={{ gap: t.space.sm }} testID="builder-convert">
            <Text variant="bodyStrong">Want blocks, weekdays, % of max or your own progression?</Text>
            <Text tone="muted">Open this plan in the Program Builder. Your days and lifts stay; the automatic 15-week blocks turn off.</Text>
            <Button
              label={armed === 'conv' ? 'Confirm: open in Program Builder' : 'Open in Program Builder'}
              variant={armed === 'conv' ? 'danger' : 'outline'}
              block
              onPress={async () => {
                if (armed !== 'conv') {
                  setArmed('conv');
                  return;
                }
                setArmed(null);
                setSel(null);
                await save(convertPatch(coach));
              }}
              testID="builder-convert-btn"
            />
          </Card>
        </>
      )}

      <Presets coach={coach} pick={pick} setPick={setPick} armed={armed} setArmed={setArmed} onSwitch={async (id) => {
        setSel(null);
        await save(switchPatch(coach, id));
        setFlash('Program switched.');
      }} flash={flash} />

      <SwapSheet
        coach={coach}
        x={swapRow ? swapRow.x : null}
        dayName={swap && week.days[swap.di] ? week.days[swap.di].name : ''}
        visible={!!swapRow}
        onClose={() => setSwap(null)}
        onSwap={async (name) => {
          const s = swap;
          setSwap(null);
          await save(isBuilder(p) ? builderSwapPatch(coach, s.di, s.ei, name) : programSwapPatch(coach, s.di, swapRow.x, s.ei, name));
        }}
      />
    </ScrollView>
  );
}

function Editor({ coach, p, days, armed, setArmed, save }) {
  const t = useTheme();
  const [picker, setPicker] = useState(null); // { di, ei } to change a lift, { di } to add one
  const pickEx = picker && picker.ei != null && days[picker.di] ? days[picker.di].ex[picker.ei] : null;
  return (
    <View style={{ gap: t.space.md }} testID="program-editor">
      <Text variant="heading">Edit plan</Text>
      <Text tone="muted">
        Edit names, sets and reps. Changes save as you go and apply to your next workouts.
        {p.ppl ? ' Editing this plan switches it to the general block pattern; your swaps are kept.' : ''}
      </Text>
      {days.map((d, di) => (
        <Card key={d.k} style={{ gap: t.space.sm, borderLeftWidth: 6, borderLeftColor: d.c }} testID={`edit-day-${di}`}>
          <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
            <RenameRow key={'en' + d.n} value={d.n} label="Rename day" onCommit={(v) => save(renameDayPatch(coach, di, v))} testID={`edit-dayname-${di}`} />
            <Button
              label={armed === 'day' + di ? 'Confirm' : 'Remove'}
              variant={armed === 'day' + di ? 'danger' : 'outline'}
              size="sm"
              onPress={async () => {
                if (armed !== 'day' + di) {
                  setArmed('day' + di);
                  return;
                }
                setArmed(null);
                await save(edits.removeDay(coach, di));
              }}
              testID={`edit-delday-${di}`}
            />
          </View>
          {d.ex.map((e, ei) => (
            <View key={`${ei}|${e.n}|${e.sets}|${e.reps}`} style={{ gap: t.space.xs, paddingTop: t.space.xs, borderTopWidth: ei ? 1 : 0, borderTopColor: t.colors.border }}>
              <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
                <ExercisePhoto coach={coach} name={e.n} />
                <ExerciseButton name={e.n} onPress={() => setPicker({ di, ei })} testID={`edit-n-${di}-${ei}`} />
              </View>
              <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
                <Text variant="caption" tone="muted">Sets</Text>
                <EditField value={e.sets} label="Sets" keyboardType="number-pad" style={{ width: 56, textAlign: 'center' }} onCommit={(v) => save(edits.field(coach, di, ei, 'sets', v))} testID={`edit-sets-${di}-${ei}`} />
                <Text variant="caption" tone="muted">Reps</Text>
                <EditField value={e.reps} label="Reps" maxLength={12} style={{ width: 72, textAlign: 'center' }} onCommit={(v) => save(edits.field(coach, di, ei, 'reps', v))} testID={`edit-reps-${di}-${ei}`} />
                <View style={{ flex: 1 }} />
                <IconBtn name="arrow-up" label="Move up" disabled={!ei} onPress={() => save(edits.move(coach, di, ei, -1))} testID={`edit-up-${di}-${ei}`} />
                <IconBtn name="arrow-down" label="Move down" disabled={ei >= d.ex.length - 1} onPress={() => save(edits.move(coach, di, ei, 1))} testID={`edit-down-${di}-${ei}`} />
                <IconBtn name="close" label="Remove exercise" color={t.colors.danger} onPress={() => save(edits.removeEx(coach, di, ei))} testID={`edit-delex-${di}-${ei}`} />
              </View>
            </View>
          ))}
          <Button label="+ Add exercise" variant="ghost" size="sm" onPress={() => setPicker({ di })} testID={`edit-addex-${di}`} />
        </Card>
      ))}
      <Button label="+ Add day" variant="outline" block onPress={() => save(edits.addDay(coach))} testID="edit-addday" />
      <ExercisePicker
        coach={coach}
        visible={!!picker}
        current={pickEx ? pickEx.n : null}
        title={pickEx ? `Change ${pickEx.n}` : picker ? `Add to ${days[picker.di] ? days[picker.di].n : 'day'}` : ''}
        extra={days.flatMap((d) => d.ex.map((e) => e.n))}
        onClose={() => setPicker(null)}
        onPick={async (n) => {
          const pk = picker;
          setPicker(null);
          await save(pk.ei != null ? edits.field(coach, pk.di, pk.ei, 'n', n) : edits.addEx(coach, pk.di, n));
        }}
      />
    </View>
  );
}

function Presets({ coach, pick, setPick, armed, setArmed, onSwitch, flash }) {
  const t = useTheme();
  const list = presetList(coach);
  const chosen = list.find((x) => x.id === pick);
  return (
    <View style={{ gap: t.space.sm }} testID="program-presets">
      <Text variant="heading">Switch to a different program</Text>
      <Text tone="muted">Your logged workouts stay. Swaps reset for the new plan.</Text>
      <View accessibilityRole="radiogroup" style={{ gap: t.space.sm }}>
        {list.map((x) => (
          <Pressable
            key={x.id}
            onPress={() => {
              setPick(x.id);
              setArmed(null);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: x.id === pick }}
            accessibilityLabel={`${x.name}. ${x.blurb}`}
            testID={`preset-${x.id}`}
            style={{
              borderWidth: x.id === pick ? 2 : 1,
              borderColor: x.id === pick ? t.colors.text : t.colors.border,
              borderTopWidth: 6,
              borderTopColor: x.color,
              borderRadius: t.radius.card,
              padding: t.space.md,
              backgroundColor: t.colors.surface,
              gap: 2,
            }}
          >
            <Text variant="heading">{x.name}</Text>
            <Text tone="muted">{x.blurb}</Text>
          </Pressable>
        ))}
      </View>
      {chosen ? (
        <Button
          label={armed === 'swp' ? `Tap again: switch to ${chosen.name}` : `Switch to ${chosen.name}`}
          variant={armed === 'swp' ? 'danger' : 'primary'}
          block
          onPress={async () => {
            if (armed !== 'swp') {
              setArmed('swp');
              return;
            }
            setArmed(null);
            setPick(null);
            await onSwitch(chosen.id);
          }}
          testID="preset-switch"
        />
      ) : null}
      {flash ? <Text tone="muted" testID="program-flash" accessibilityLiveRegion="polite">{flash}</Text> : null}
    </View>
  );
}
