/** Upward content swipe increases scrollY; the inverse reveals navigation. */
export function dockHiddenAfterScroll(hidden: boolean, delta: number, landscape: boolean, scrollY: number) {
  if (!landscape || scrollY <= 8) return false;
  if (Math.abs(delta) < 12) return hidden;
  return delta > 0;
}

/**
 * Pages shorter than the viewport never scroll, so scrollY never changes;
 * there the raw gesture delta (wheel or touch) toggles the dock directly.
 */
export function dockHiddenAfterGesture(hidden: boolean, delta: number, landscape: boolean) {
  if (!landscape || Math.abs(delta) < 12) return hidden;
  return delta > 0;
}