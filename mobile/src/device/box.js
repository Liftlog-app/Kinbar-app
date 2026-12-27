// Where a mounted view is on the screen: { x, y, w, h }. Null when it can't be told (tests have no
// layout). The tabs lie side by side in one long row, so x is brought back onto the glass.
export function boxOf(ref, screenW) {
  try {
    const r = ref.current.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return null;
    const x = screenW > 0 ? r.x - Math.floor((r.x + r.width / 2) / screenW) * screenW : r.x;
    return { x, y: r.y, w: r.width, h: r.height };
  } catch {
    return null;
  }
}
// The place of a round button that was pressed, from the press itself.
export function boxAt(e, size = 44) {
  const p = e && e.nativeEvent;
  return p && p.pageX > 0 ? { x: p.pageX - size / 2, y: p.pageY - size / 2, w: size, h: size } : null;
}
