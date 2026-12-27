import React from 'react';
import { View } from 'react-native';
import { Push, Row } from '../home/parts';
import { C, T } from '../onboard/parts';

// Under the list: the set that is up and the one lime button that logs it as shown.
export const LogDock = React.forwardRef(function LogDock({ card, row, val, coach, bottom, onLog }, ref) {
  const w = val.w !== '' && val.w != null ? val.w : row.phW;
  const r = +val.r > 0 ? val.r : row.phR;
  const sets = card.rows.filter((x) => x.label !== 'Top').length;
  const load = +w > 0 && coach.isBarbell(card.x.n) ? /^([\d. +]+) per side/.exec(coach.plateText(+w)) : null;
  const rpe = val.e || row.phE;
  const has = w !== '' && w != null; // 0 is body weight
  const label = !has ? `Log set ${row.label}` : +w > 0 ? `Log ${w} × ${r}` : `Log ${r} reps`;
  return (
    <View testID="log-dock" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 16, paddingHorizontal: 24, paddingBottom: 24 + bottom, backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: '#2a2a2a' }}>
      <Row style={{ minHeight: 20 }}>
        <T w={600} num="proportional" numberOfLines={1} style={{ flexShrink: 1 }}>{`${card.x.n} · ${row.label === 'Top' ? 'top single' : `set ${row.label} of ${sets}`}`}</T>
        <T c={C.soft} numberOfLines={1}>{load ? `Each side ${load[1].replace(/ \+ /g, '·')}` : rpe ? `RPE ${rpe}` : ''}</T>
      </Row>
      <View ref={ref} collapsable={false} style={{ marginTop: 12 }}>
        <Push top={0} label={label} onPress={() => onLog(has)} testID="log-next" />
      </View>
    </View>
  );
});
