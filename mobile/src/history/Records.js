import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { C, Count, Seg, T } from '../onboard/parts';
import { Page } from '../plan/parts';
import { useStill } from '../workout/TabCards';
import { num } from '../workout/logCard';
import { MODES } from './logic';
import { Chip, INK, Item, Nothing, Rows } from './parts';

// Your best of every lift: the three that count at a meet big, the rest under them (#records).
function Rec({ r, big, first, tight, still, onOpen }) {
  const size = big ? (tight ? 20 : 28) : 16;
  const look = { s: size, w: big ? 800 : 700, lh: big ? Math.round(size * 1.2) : 22, ls: big ? -0.04 : 0, maxFontSizeMultiplier: big ? 1.2 : undefined, testID: `rec-v-${r.k}` };
  return (
    <Item h={big ? 80 : 52} first={first} onPress={(box) => onOpen(r.id, box, r.k)} say={`${r.name}, ${num(r.v)} ${r.unit}, ${r.sub}`} testID={`rec-${r.k}`}>
      <View style={{ flexShrink: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T s={big ? 16 : 14} w={600} num="proportional" style={{ flexShrink: 1 }}>{r.name}</T>
          {r.fresh ? <Chip testID={`rec-new-${r.k}`}>New</Chip> : null}
        </View>
        <T s={12} lh={17} c={INK[r.dir] || C.mute} num="proportional" testID={`rec-sub-${r.k}`}>{r.sub}</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        {big ? <Count {...look} value={r.v} ms={280} still={still} text={(n) => num(n)} /> : <T {...look}>{num(r.v)}</T>}
        <T s={big ? 14 : 12} w={600} c={C.mute} num="proportional" maxFontSizeMultiplier={1.2}>{r.unit}</T>
      </View>
    </Item>
  );
}

export function Records({ rm, mode, onMode, onBack, onOpen }) {
  const still = useStill();
  const { width } = useWindowDimensions();
  const all = { tight: width < 350, still, onOpen };
  return (
    <Page back="History" backID="back-History" onBack={onBack} title="Records" testID="hist-records-page" head={<T s={28} w={800} lh={31} ls={-0.04} accessibilityRole="header" style={{ marginTop: 4 }}>Records</T>}>
      <Seg items={MODES} value={mode} onPick={onMode} label="Kind of record" prefix="rec-mode-" h={52} r={24} inner={20} bg={C.card} ms={280} />
      {rm.big.length ? <Rows testID="rec-big">{rm.big.map((r, i) => <Rec key={r.k} r={r} big first={!i} {...all} />)}</Rows> : null}
      {rm.more.length ? <Rows testID="rec-more">{rm.more.map((r, i) => <Rec key={r.k} r={r} first={!i} {...all} />)}</Rows> : null}
      {rm.big.length || rm.more.length ? null : <Nothing testID="rec-empty">Your best lifts land here</Nothing>}
    </Page>
  );
}
