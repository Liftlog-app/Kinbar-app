// What is drawn on top of what on the phone, by React Native's own rules (ViewShadowNode.cpp and
// the view flattening of Fabric). A browser and the tree order can't tell: there every View keeps
// its children's zIndex to itself, but on the phone only a View that forms a stacking context does.
// A plain one, even with a background, hands its children up, and a zIndex among them then counts
// against everything next to it. That is how the log's dock once lay over the whole summary.
const { StyleSheet } = require('react-native');

const styleOf = (el) => StyleSheet.flatten(el.props.style) || {};
export const stacks = (el) => {
  const p = el.props;
  const st = styleOf(el);
  return p.collapsable === false || !!(p.nativeID || p.accessible || p.accessibilityElementsHidden || p.accessibilityViewIsModal || p.removeClippedSubviews)
    || !['auto', undefined].includes(p.importantForAccessibility) || ['box-only', 'none'].includes(p.pointerEvents || st.pointerEvents)
    || (st.opacity != null && st.opacity !== 1) || !!(st.transform && st.transform.length) || st.zIndex != null || st.display === 'none' || st.overflow === 'hidden';
};
const views = (el) => el.children.filter((c) => typeof c !== 'string');
// Every host view under root, first drawn first.
export function drawn(root) {
  const under = (el) => {
    const out = [];
    const up = (kids) => kids.forEach((k) => { out.push(k); if (!stacks(k)) up(views(k)); });
    up(views(el));
    return out.map((k, i) => [styleOf(k).zIndex || 0, i, k]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).flatMap(([, , k]) => [k, ...(stacks(k) ? under(k) : [])]);
  };
  return under(root);
}
// Is the view with this testID drawn after (over) the other one?
export function isOver(root, top, below) {
  const ids = drawn(root).map((el) => el.props.testID);
  const at = (id) => { const i = ids.lastIndexOf(id); if (i < 0) throw new Error(`No ${id}`); return i; };
  return at(top) > at(below);
}
