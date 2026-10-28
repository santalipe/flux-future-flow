import { test } from "node:test";
import assert from "node:assert/strict";
import { dockHiddenAfterScroll } from "./dock-scroll";

test("landscape upward swipe hides dock; downward swipe reveals it", () => {
  assert.equal(dockHiddenAfterScroll(false, 30, true, 100), true);
  assert.equal(dockHiddenAfterScroll(true, -30, true, 70), false);
});
test("portrait and top of page always show dock", () => {
  assert.equal(dockHiddenAfterScroll(true, 30, false, 100), false);
  assert.equal(dockHiddenAfterScroll(true, -30, true, 0), false);
});
test("small scroll jitter does not toggle dock", () => {
  assert.equal(dockHiddenAfterScroll(false, 3, true, 100), false);
  assert.equal(dockHiddenAfterScroll(true, -3, true, 100), true);
});