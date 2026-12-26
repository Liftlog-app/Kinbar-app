import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Segmented, Text } from '../components';
import { tap } from '../device/haptics';
import { fmtDay, meetWeeks, setMeetDay, shiftMeet } from '../setup/model';
import { addDays, mondayOf } from '../plan/rules';
import { ExercisePicker } from './ExercisePicker';
import { MAX_BLOCKS, MAX_DAYS, MAX_WEEKS, draftGap, compName, draftWeeks, edit, liftBase, liftLine, listName, renamed, setTarget, stepLift } from './own';
import { Modal } from '../components/Modal';

// Build my own program (wireframe 28, render bento-home/bento-own.png): your blocks, their
// days, each day's lifts with sets, reps and a % or RPE target. Nothing is saved until Save
// program; leaving with changes asks first. No plan warnings here: it's your plan.
//   at: { bi, di }  opens straight on a day (tapped in the program screen)
//   locked          a workout of this program is under way: finish it before saving changes
//   onStart         "Open this workout" for that day, while nothing is changed
export function BuildOwn({ coach, draft, title = 'Build my own program', back = 'Setup', today, at, locked, onClose, onSave, onStart }) {
  const t = useTheme();
  const c = t.colors;
  const L = t.layout;
  const insets = useSafeAreaInsets();
  const [d, setD] = useState(draft);
  const [open, setOpen] = useState(at ? at.bi : 0); // the block unfolded
  const [day, setDay] = useState(at || null); // { bi, di }
  const [picker, setPicker] = useState(null); // 'add' | index of the lift to change
  const [leave, setLeave] = useState(false);
  const [meetOpen, setMeetOpen] = useState(false);
  const scroll = useRef(null);
  const changed = d !== draft;
  const gap = draftGap(d) || (locked && changed ? 'Finish your workout first, then save your changes.' : null);
  const goDay = (x) => {
    setDay(x);
    if (scroll.current && scroll.current.scrollTo) scroll.current.scrollTo({ y: 0, animated: false });
  };
  const close = () => (changed ? setLeave(true) : onClose());
  const up = () => {
    if (leave) return setLeave(false);
    if (day && !(at && !changed)) return goDay(null);
    return close();
  };
  const save = () => onSave({ ...d, name: d.name.trim() || draft.name });

  const round = (icon, label, id, onPress, off) => (
    <Pressable
      disabled={off}
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off }}
      testID={id}
      hitSlop={4}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}
    >
      <Ionicons name={icon} size={18} color={c.text} />
    </Pressable>
  );
  const stepper = (label, value, id, fn, lo, hi) => (
    <View style={{ flex: 1 }}>
      <Cap>{label}</Cap>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
        {round('remove', `${label} down`, `${id}-minus`, () => fn(-1), lo)}
        <Text variant="bodyStrong" testID={id}>{value}</Text>
        {round('add', `${label} up`, `${id}-plus`, () => fn(1), hi)}
      </View>
    </View>
  );
  const quiet = (label, id, onPress, off) => (
    <Pressable disabled={off} onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ disabled: !!off }} testID={id} style={{ flex: 1, minHeight: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, opacity: off ? 0.4 : 1 }}>
      <Text variant="body">{label}</Text>
    </Pressable>
  );
  const field = (value, onChange, id, label, variant, max) => (
    <TextInput value={value} onChangeText={onChange} maxLength={max} accessibilityLabel={label} testID={id} selectionColor={c.accent} placeholder={label} placeholderTextColor={c.textMuted} style={[t.type(variant), { flex: 1, minWidth: 0, minHeight: 44, padding: 0, color: c.text }]} />
  );

  // ---------- one day ----------
  const dayView = () => {
    const { bi, di } = day;
    const b = d.blocks[bi];
    const ex = b.days[di].ex;
    return (
      <>
        <View>
          <Cap>{`${b.name || `Block ${bi + 1}`} · ${b.weeks} wk`}</Cap>
          <Text variant="title" accessibilityRole="header" style={{ marginTop: 4 }} testID="own-day-title">{`Day ${di + 1}`}</Text>
        </View>
        {ex.map((e, ei) => {
          const base = liftBase(e.n);
          const pct = e.tgt === 'pct' && !!base;
          const put = (fn) => setD(edit.lift(d, bi, di, ei, fn));
          return (
            <Card key={e.n} testID={`own-lift-${ei}`} style={{ gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable onPress={() => { tap(); setPicker(ei); }} accessibilityRole="button" accessibilityLabel={`${e.n}. Change lift`} testID={`own-lift-${ei}-name`} style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text variant="heading" numberOfLines={2} style={{ flexShrink: 1 }}>{e.n}</Text>
                  <Ionicons name="chevron-down" size={16} color={c.textMuted} />
                </Pressable>
                {ei ? round('arrow-up', `Move ${e.n} up`, `own-lift-${ei}-up`, () => setD(edit.moveUp(d, bi, di, ei))) : null}
                {round('close', `Remove ${e.n}`, `own-lift-${ei}-remove`, () => setD(edit.removeLift(d, bi, di, ei)))}
              </View>
              <View style={{ flexDirection: 'row', gap: 24 }}>
                {stepper('Sets', String(e.sets), `own-lift-${ei}-sets`, (x) => put((z) => stepLift(z, 'sets', x)), e.sets <= 1, e.sets >= 10)}
                {stepper('Reps', e.reps, `own-lift-${ei}-reps`, (x) => put((z) => stepLift(z, 'reps', x)))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 24 }}>
                {base ? <Segmented items={[['pct', '%'], ['rpe', 'RPE']]} value={pct ? 'pct' : 'rpe'} onPick={(v) => put((z) => setTarget(z, v))} testIDPrefix={`own-lift-${ei}-tgt-`} style={{ flex: 1 }} /> : null}
                {pct
                  ? stepper('% of max', `${e.pct}%`, `own-lift-${ei}-target`, (x) => put((z) => stepLift(z, 'target', x)), e.pct <= 40, e.pct >= 100)
                  : stepper('RPE', String(e.rpe || 8), `own-lift-${ei}-target`, (x) => put((z) => stepLift({ ...z, tgt: 'rpe' }, 'target', x)), (e.rpe || 8) <= 6, (e.rpe || 8) >= 10)}
                {base ? null : <View style={{ flex: 1 }} />}
              </View>
              {pct && base !== e.n ? <Text variant="caption" tone="muted">{`% of your ${base.toLowerCase()} max`}</Text> : null}
            </Card>
          );
        })}
        <View style={{ flexDirection: 'row' }}>{quiet('+ Add lifts', 'own-add-lift', () => setPicker('add'))}</View>
        {locked && changed ? <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }}>{gap}</Text> : null}
        {b.days.length > 1 ? (
          <Pressable onPress={() => { tap(); setD(edit.removeDay(d, bi, di)); goDay(null); }} accessibilityRole="button" testID="own-day-remove" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="body" tone="muted">Remove this day</Text>
          </Pressable>
        ) : null}
      </>
    );
  };

  // ---------- the blocks ----------
  const blockCard = (b, bi) => {
    const on = open === bi;
    const days = b.days.filter((x) => x.ex.length).length;
    const kinds = new Set(b.days.flatMap((x) => x.ex).map((e) => e.tgt));
    const line = days ? `${days} day${days === 1 ? '' : 's'}${kinds.size === 1 ? ` · ${kinds.has('pct') ? '%' : 'RPE'} targets` : ''}` : 'No lifts yet';
    return (
      <Card key={bi} testID={`own-block-${bi}`}>
        <Pressable onPress={() => { tap(); setOpen(on ? -1 : bi); }} accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={`Block ${bi + 1}, ${b.name}, ${b.weeks} weeks`} testID={`own-block-${bi}-toggle`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Cap>{`Block ${bi + 1}`}</Cap>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text variant="caption" tone="muted" testID={`own-block-${bi}-line`}>{on ? `${b.weeks} wk` : `${b.weeks} wk · ${line}`}</Text>
            <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={16} color={c.textMuted} />
          </View>
        </Pressable>
        {on ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {field(b.name, (v) => setD(edit.block(d, bi, { name: v })), `own-block-${bi}-name`, 'Block name', 'heading', 20)}
              {round('remove', 'One week less', `own-block-${bi}-minus`, () => setD(edit.block(d, bi, { weeks: b.weeks - 1 })), b.weeks <= 1)}
              <Text variant="bodyStrong" testID={`own-block-${bi}-weeks`}>{`${b.weeks} wk`}</Text>
              {round('add', 'One week more', `own-block-${bi}-plus`, () => setD(edit.block(d, bi, { weeks: b.weeks + 1 })), b.weeks >= MAX_WEEKS)}
            </View>
            {b.days.map((x, di) => (
              <Pressable key={di} onPress={() => { tap(); goDay({ bi, di }); }} accessibilityRole="button" testID={`own-day-${bi}-${di}`} style={({ pressed }) => ({ minHeight: 56, paddingVertical: 12, marginTop: di ? 0 : 12, borderTopWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{`Day ${di + 1}`}</Text>
                  <Text variant="caption" tone="muted" style={{ marginTop: 4 }} testID={`own-day-${bi}-${di}-line`}>{x.ex.length ? x.ex.map((e) => liftLine(e)).join(' · ') : 'Add lifts'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
              </Pressable>
            ))}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border }}>
              <Pressable disabled={b.days.length >= MAX_DAYS} onPress={() => { tap(); setD(edit.addDay(d, bi)); }} accessibilityRole="button" testID={`own-block-${bi}-add-day`} style={{ minHeight: 44, justifyContent: 'center', opacity: b.days.length >= MAX_DAYS ? 0.4 : 1 }}>
                <Text variant="body" tone="muted">+ Add day</Text>
              </Pressable>
              {d.blocks.length > 1 ? (
                <Pressable onPress={() => { tap(); setD(edit.removeBlock(d, bi)); setOpen(Math.max(0, bi - 1)); }} accessibilityRole="button" testID={`own-block-${bi}-remove`} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text variant="body" tone="muted">Remove block</Text>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : (
          <Text variant="heading">{b.name}</Text>
        )}
      </Card>
    );
  };

  const src = Math.min(open < 0 ? d.blocks.length - 1 : open, d.blocks.length - 1);
  const full = d.blocks.length >= MAX_BLOCKS;
  const pickMeet = (meet) => setD({ ...d, meet });
  const blocksView = () => (
    <>
      <View>
        <Text variant="title" accessibilityRole="header">{title}</Text>
        <Text variant="caption" tone="muted" style={{ marginTop: 4 }}>You set the blocks and targets. Kinbar does the weights, plates, attempts and results.</Text>
      </View>
      <Card style={{ paddingVertical: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text variant="body" tone="muted">Name</Text>
          {field(d.name, (v) => setD({ ...d, name: v }), 'own-name', 'Program name', 'bodyStrong', 30)}
        </View>
      </Card>
      {d.blocks.map(blockCard)}
      <View style={{ flexDirection: 'row', gap: L.between }}>
        {quiet('+ Add block', 'own-add-block', () => { setD(edit.addBlock(d)); setOpen(d.blocks.length); }, full)}
        {quiet('Copy block', 'own-copy-block', () => { setD(edit.copyBlock(d, src)); setOpen(src + 1); }, full)}
      </View>
      <Card>
        <Pressable onPress={() => { tap(); if (!d.meet) pickMeet(addDays(mondayOf(today), 7 * Math.max(1, draftWeeks(d)) + 5)); setMeetOpen(!meetOpen || !d.meet); }} accessibilityRole="button" testID="own-meet" style={{ minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Text variant="body">Meet date</Text>
          <Text variant="caption" tone="muted" testID="own-meet-value">{d.meet ? `${fmtDay(d.meet)} · ${meetWeeks(today, d.meet)} wk` : 'Optional ›'}</Text>
        </Pressable>
        {d.meet && meetOpen ? (
          <View style={{ gap: 8, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="− 1 week" onPress={() => pickMeet(shiftMeet(d.meet, -1, today))} testID="own-meet-minus" />
              <Chip label="+ 1 week" onPress={() => pickMeet(shiftMeet(d.meet, 1, today))} testID="own-meet-plus" />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[[4, 'Fri'], [5, 'Sat'], [6, 'Sun']].map(([w, label]) => (
                <Chip key={w} label={label} on={(new Date(d.meet + 'T00:00:00Z').getUTCDay() + 6) % 7 === w} onPress={() => pickMeet(setMeetDay(d.meet, w, today))} testID={`own-meet-dow-${w}`} />
              ))}
            </View>
            <Pressable onPress={() => { tap(); pickMeet(null); setMeetOpen(false); }} accessibilityRole="button" testID="own-meet-clear" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text variant="body" tone="muted">No meet</Text>
            </Pressable>
          </View>
        ) : null}
      </Card>
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 8 }} testID="own-note">{gap || "Edits here get no plan warnings. It's your plan."}</Text>
    </>
  );

  const canStart = day && at && onStart && !changed;
  return (
    <Modal visible animationType="slide" onRequestClose={up} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.bg }} testID="own-build">
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: L.edge, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 120, gap: L.between }}>
          <Pressable onPress={up} accessibilityRole="button" testID="own-back" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text variant="body" tone="muted">{`‹ ${day && !(at && !changed) ? 'All blocks' : back}`}</Text>
          </Pressable>
          {day ? dayView() : blocksView()}
        </ScrollView>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: L.edge, paddingTop: 12, paddingBottom: insets.bottom + L.edge, backgroundColor: c.bg }}>
          {canStart ? (
            <GoButton label="Open this workout" icon={null} size="lg" onPress={onStart} testID="own-start" />
          ) : day && !at ? (
            <GoButton label="Done" icon={null} size="lg" onPress={() => goDay(null)} testID="own-day-done" />
          ) : (
            <GoButton label="Save program" icon={null} size="lg" disabled={!!gap || (!changed && !!at)} onPress={save} testID="own-save" />
          )}
        </View>
        {picker != null && day ? (
          <ExercisePicker
            coach={coach}
            visible
            multi={picker === 'add'}
            addHint=""
            title={picker === 'add' ? `Add to day ${day.di + 1}` : 'Change lift'}
            current={picker === 'add' ? null : listName(d.blocks[day.bi].days[day.di].ex[picker].n)}
            onClose={() => setPicker(null)}
            onPick={(picked) => {
              const v = [].concat(picked).map(compName);
              const { bi, di } = day;
              const ex = d.blocks[bi].days[di].ex;
              if (picker === 'add') setD(edit.addLifts(d, bi, di, v));
              else if (!ex.some((e, i) => e.n === v[0] && i !== picker)) setD(edit.lift(d, bi, di, picker, (e) => renamed(e, v[0])));
              setPicker(null);
            }}
          />
        ) : null}
        {leave ? (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end' }}>
            <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={() => setLeave(false)} accessibilityLabel="Keep editing" testID="own-leave-dim" />
            <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: L.edge, paddingBottom: insets.bottom + L.edge, gap: 8 }} testID="own-leave">
              <Text variant="title" accessibilityRole="header">Leave without saving?</Text>
              <Text variant="body" tone="muted" style={{ marginBottom: 8 }}>Your changes to this program will be lost.</Text>
              <GoButton label="Keep editing" icon={null} size="lg" onPress={() => setLeave(false)} testID="own-leave-stay" />
              <Pressable onPress={onClose} accessibilityRole="button" testID="own-leave-go" style={{ minHeight: 56, borderRadius: 999, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="bodyStrong">Leave</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function Chip({ label, on, onPress, testID }) {
  const t = useTheme();
  const c = t.colors;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: !!on }} testID={testID} style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.text : c.surfaceAlt }}>
      <Text variant="caption" style={{ color: on ? c.bg : c.textSoft }}>{label}</Text>
    </Pressable>
  );
}
