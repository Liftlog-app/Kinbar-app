import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Button, Card, Chip, Text } from '../components';
import { ExercisePhoto } from '../workout/parts';
import { EditField, IconBtn, RenameRow } from './fields';
import { ExerciseButton, ExercisePicker } from './ExercisePicker';
import { renameDayPatch } from './logic';
import { PROGS, WEEKDAYS, WEEKDAY_NAMES, build, builderModel, exSummary } from './builder';

// Program Builder 2.0, part 1 (S11): schedule (rotation or weekdays), blocks of weeks, and
// per exercise sets, reps or a range, target by RPE or % of max, rest, notes and a
// progression rule. Every change saves as you go (as the S10 editor does). The first edit of
// an older custom program migrates it (src/program/builder.js toV2), losslessly.
export function BuilderEditor({ coach, armed, setArmed, save }) {
  const t = useTheme();
  const [bi, setBi] = useState(0);
  const [open, setOpen] = useState(null); // 'di|ei' of the exercise whose details are open
  const [picker, setPicker] = useState(null); // { di, ei } to change a lift, { di } to add one
  const m = builderModel(coach, bi);
  const u = coach.unit();
  const pickEx = picker && picker.ei != null && m.days[picker.di] ? m.days[picker.di].ex[picker.ei] : null;
  const arm = (key, fn) => async () => {
    if (armed !== key) {
      setArmed(key);
      return;
    }
    setArmed(null);
    await fn();
  };

  return (
    <View style={{ gap: t.space.md }} testID="builder">
      <Text variant="heading">Program Builder</Text>
      <Text tone="muted">
        Build any program: blocks of weeks, a weekday or rotation schedule, and per lift the target, rest and how it progresses. Changes save as you go and apply to your next workouts.
      </Text>

      <Card style={{ gap: t.space.sm }} testID="builder-sched">
        <Text variant="bodyStrong">Schedule</Text>
        <View style={{ flexDirection: 'row', gap: t.space.sm }} accessibilityRole="radiogroup">
          {[
            ['rotation', 'Rotation'],
            ['weekdays', 'Weekdays'],
          ].map(([id, label]) => (
            <Chip key={id} label={label} role="radio" selected={m.sched === id} onPress={() => save(build.sched(coach, id))} testID={`sched-${id}`} />
          ))}
        </View>
        <Text variant="caption" tone="muted">
          {m.sched === 'weekdays'
            ? 'Each day runs on the weekdays you pick below. Home shows the day set for today, or the next one.'
            : 'Days run in order: your next workout is the next day you haven’t done this week.'}
        </Text>
      </Card>

      <Card style={{ gap: t.space.sm }} testID="builder-blocks">
        <Text variant="bodyStrong">Blocks · {m.total} week{m.total === 1 ? '' : 's'}, then it repeats</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm }}>
          {m.blocks.map((b) => (
            <Chip key={b.i} label={`${b.name} · ${b.weeks} wk`} role="radio" selected={b.i === m.bi} onPress={() => { setBi(b.i); setOpen(null); }} testID={`block-${b.i}`} />
          ))}
          <Chip label="+ Block" onPress={async () => { await save(build.addBlock(coach)); setBi(m.blocks.length); setOpen(null); }} testID="block-add" />
        </View>
        <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
          <EditField key={'bn' + m.bi + m.block.name} value={m.block.name} label="Block name" maxLength={30} style={{ flex: 1 }} onCommit={(v) => save(build.blockName(coach, m.bi, v))} testID="block-name" />
          <IconBtn name="remove" label="One week less" disabled={m.block.weeks <= 1} onPress={() => save(build.blockWeeks(coach, m.bi, -1))} testID="block-weeks-dn" />
          <Text variant="bodyStrong" testID="block-weeks" accessibilityLabel={`${m.block.weeks} weeks`}>{m.block.weeks || 1} wk</Text>
          <IconBtn name="add" label="One week more" disabled={m.block.weeks >= 16} onPress={() => save(build.blockWeeks(coach, m.bi, 1))} testID="block-weeks-up" />
        </View>
        {m.blocks.length > 1 ? (
          <Button
            label={armed === 'blk' + m.bi ? `Confirm: remove ${m.block.name}` : 'Remove block'}
            variant={armed === 'blk' + m.bi ? 'danger' : 'outline'}
            size="sm"
            onPress={arm('blk' + m.bi, async () => { await save(build.removeBlock(coach, m.bi)); setBi(Math.max(0, m.bi - 1)); })}
            testID="block-remove"
          />
        ) : null}
        <Text variant="caption" tone="muted">The days below show {m.block.name}. A new block starts as a copy of the last one.</Text>
      </Card>

      {m.days.map((d) => (
        <Card key={d.k} style={{ gap: t.space.sm, borderLeftWidth: 6, borderLeftColor: d.c }} testID={`bday-${d.di}`}>
          <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
            <RenameRow key={'dn' + d.n} value={d.n} label="Rename day" onCommit={(v) => save(renameDayPatch(coach, d.di, v))} testID={`bday-name-${d.di}`} />
            <Button
              label={armed === 'bday' + d.di ? 'Confirm' : 'Remove'}
              variant={armed === 'bday' + d.di ? 'danger' : 'outline'}
              size="sm"
              onPress={arm('bday' + d.di, () => save(build.removeDay(coach, d.di)))}
              testID={`bday-del-${d.di}`}
            />
          </View>
          {m.sched === 'weekdays' ? (
            <View style={{ flexDirection: 'row', gap: 2, justifyContent: 'space-between' }}>
              {WEEKDAYS.map((w, wi) => (
                <Chip
                  key={wi}
                  label={w}
                  selected={d.wd.includes(wi)}
                  onPress={() => save(build.toggleWd(coach, d.di, wi))}
                  style={{ paddingHorizontal: 0 }}
                  testID={`wd-${d.di}-${wi}`}
                />
              ))}
            </View>
          ) : null}
          {m.sched === 'weekdays' ? (
            <Text variant="caption" tone="muted" testID={`wd-text-${d.di}`}>
              {d.wd.length ? d.wd.map((w) => WEEKDAY_NAMES[w]).join(', ') : 'No weekday picked: this day won’t come up on its own.'}
            </Text>
          ) : null}

          {d.ex.length ? null : <Text tone="muted">No exercises in this block. It’s a rest day here, or add some.</Text>}
          {d.ex.map((e, ei) => {
            const key = d.di + '|' + ei;
            const isOpen = open === key;
            const f = (field) => (v) => save(build.field(coach, m.bi, d.di, ei, field, v));
            const rk = `${m.bi}|${ei}|${e.n}|${e.sets}|${e.reps}|${e.rpe}|${e.pct}|${e.rest}|${e.note}|${e.inc}|${(e.wave || []).join()}`;
            return (
              <View key={rk} style={{ gap: t.space.xs, paddingTop: t.space.xs, borderTopWidth: ei ? 1 : 0, borderTopColor: t.colors.border }} testID={`bex-${d.di}-${ei}`}>
                <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
                  <ExercisePhoto coach={coach} name={e.n} />
                  <ExerciseButton name={e.n} onPress={() => setPicker({ di: d.di, ei })} testID={`bex-n-${d.di}-${ei}`} />
                </View>
                <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
                  <Text variant="caption" tone="muted">Sets</Text>
                  <EditField value={e.sets} label="Sets" keyboardType="number-pad" style={{ width: 52, textAlign: 'center' }} onCommit={f('sets')} testID={`bex-sets-${d.di}-${ei}`} />
                  <Text variant="caption" tone="muted">Reps</Text>
                  <EditField value={e.reps} label="Reps or range, like 8 or 8–12" maxLength={12} style={{ width: 72, textAlign: 'center' }} onCommit={f('reps')} testID={`bex-reps-${d.di}-${ei}`} />
                  <View style={{ flex: 1 }} />
                  <IconBtn name={isOpen ? 'chevron-up' : 'options-outline'} label={isOpen ? 'Hide details' : 'Target, rest, notes, progression'} onPress={() => setOpen(isOpen ? null : key)} testID={`bex-more-${d.di}-${ei}`} />
                </View>
                {!isOpen ? (
                  <Text variant="caption" tone="muted" testID={`bex-sum-${d.di}-${ei}`}>{exSummary(e, u)}{e.note ? ' · ' + e.note : ''}</Text>
                ) : (
                  <View style={{ gap: t.space.sm, padding: t.space.sm, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceAlt }} testID={`bex-detail-${d.di}-${ei}`}>
                    <Text variant="caption" tone="muted">Target</Text>
                    <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Chip label="RPE" role="radio" selected={e.tgt !== 'pct'} onPress={() => f('tgt')('rpe')} testID={`bex-tgt-rpe-${d.di}-${ei}`} />
                      <Chip label="% of max" role="radio" selected={e.tgt === 'pct'} onPress={() => f('tgt')('pct')} testID={`bex-tgt-pct-${d.di}-${ei}`} />
                      {e.tgt === 'pct' ? (
                        <EditField value={e.pct || ''} label="Percent of your best estimated max, 30 to 100" keyboardType="decimal-pad" style={{ width: 64, textAlign: 'center' }} onCommit={f('pct')} testID={`bex-pct-${d.di}-${ei}`} />
                      ) : (
                        <EditField value={e.rpe || ''} placeholder={String(coach.defRpe())} label="Target RPE, 5 to 10" keyboardType="decimal-pad" style={{ width: 64, textAlign: 'center' }} onCommit={f('rpe')} testID={`bex-rpe-${d.di}-${ei}`} />
                      )}
                    </View>
                    <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
                      <Text variant="caption" tone="muted">Rest (s)</Text>
                      <EditField value={e.rest || ''} placeholder={String(ei === 0 ? coach.tm().main : coach.tm().rest)} label="Rest in seconds" keyboardType="number-pad" style={{ width: 72, textAlign: 'center' }} onCommit={f('rest')} testID={`bex-rest-${d.di}-${ei}`} />
                    </View>
                    <EditField value={e.note || ''} placeholder="Note, like pause at the bottom" label="Note" maxLength={80} onCommit={f('note')} testID={`bex-note-${d.di}-${ei}`} />
                    <Text variant="caption" tone="muted">Progression</Text>
                    <View style={{ flexDirection: 'row', gap: t.space.sm, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
                      {PROGS.map((p) => (
                        <Chip key={p.id} label={p.label} role="radio" selected={(e.prog || 'coach') === p.id} onPress={() => f('prog')(p.id)} testID={`bex-prog-${p.id}-${d.di}-${ei}`} />
                      ))}
                    </View>
                    <Text variant="caption" tone="muted">{PROGS.find((p) => p.id === (e.prog || 'coach')).hint}</Text>
                    {e.prog === 'inc' || e.prog === 'range' ? (
                      <View style={{ flexDirection: 'row', gap: t.space.sm, alignItems: 'center' }}>
                        <Text variant="caption" tone="muted">Step ({u})</Text>
                        <EditField value={e.inc || ''} placeholder={String(coach.LOWER.test(e.n) ? (u === 'kg' ? 5 : 10) : u === 'kg' ? 2.5 : 5)} label={`Weight step in ${u}`} keyboardType="decimal-pad" style={{ width: 72, textAlign: 'center' }} onCommit={f('inc')} testID={`bex-inc-${d.di}-${ei}`} />
                      </View>
                    ) : null}
                    {e.prog === 'wave' ? (
                      <View style={{ gap: t.space.xs }}>
                        <Text variant="caption" tone="muted">% of max for week 1, 2, 3… of the block (repeats)</Text>
                        <EditField value={(e.wave || []).join(', ')} label="Percent of max per week, comma separated" keyboardType="numbers-and-punctuation" onCommit={f('wave')} testID={`bex-wave-${d.di}-${ei}`} />
                      </View>
                    ) : null}
                  </View>
                )}
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                  <IconBtn name="arrow-up" label="Move up" disabled={!ei} onPress={() => save(build.move(coach, m.bi, d.di, ei, -1))} testID={`bex-up-${d.di}-${ei}`} />
                  <IconBtn name="arrow-down" label="Move down" disabled={ei >= d.ex.length - 1} onPress={() => save(build.move(coach, m.bi, d.di, ei, 1))} testID={`bex-down-${d.di}-${ei}`} />
                  <IconBtn name="close" label="Remove exercise" color={t.colors.danger} onPress={() => { setOpen(null); save(build.removeEx(coach, m.bi, d.di, ei)); }} testID={`bex-del-${d.di}-${ei}`} />
                </View>
              </View>
            );
          })}
          <Button label="+ Add exercise" variant="ghost" size="sm" onPress={() => setPicker({ di: d.di })} testID={`bex-add-${d.di}`} />
        </Card>
      ))}
      <Button label="+ Add day" variant="outline" block onPress={() => save(build.addDay(coach))} testID="bday-add" />
      <ExercisePicker
        coach={coach}
        visible={!!picker}
        current={pickEx ? pickEx.n : null}
        title={pickEx ? `Change ${pickEx.n}` : picker ? `Add to ${m.days[picker.di] ? m.days[picker.di].n : 'day'}` : ''}
        extra={m.days.flatMap((d) => d.ex.map((e) => e.n))}
        onClose={() => setPicker(null)}
        onPick={async (n) => {
          const pk = picker;
          setPicker(null);
          await save(pk.ei != null ? build.field(coach, m.bi, pk.di, pk.ei, 'n', n) : build.addEx(coach, m.bi, pk.di, n));
        }}
      />
    </View>
  );
}
