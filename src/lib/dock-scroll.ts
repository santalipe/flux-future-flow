/** Upward content swipe increases scrollY; the inverse reveals navigation. */
export function dockHiddenAfterScroll(hidden: boolean, delta: number, landscape: boolean, scrollY: number) {
  if (!landscape || scrollY <= 8) return false;
  if (Math.abs(delta) < 12) return hidden;
  return delta > 0;
}