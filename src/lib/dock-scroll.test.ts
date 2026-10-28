import { test } from "node:test";
import assert from "node:assert/strict";
import { dockHiddenAfterScroll, dockHiddenAfterGesture } from "./dock-scroll";

test("upward scroll hides dock; downward scroll reveals it", () => {
  assert.equal(dockHiddenAfterScroll(false, 30, 100), true);
  assert.equal(dockHiddenAfterScroll(true, -30, 70), false);
});
test("top of page always shows dock", () => {
  assert.equal(dockHiddenAfterScroll(true, 30, 0), false);
  assert.equal(dockHiddenAfterScroll(true, 30, 5), false);
});
test("small scroll jitter does not toggle dock", () => {
  assert.equal(dockHiddenAfterScroll(false, 3, 100), false);
  assert.equal(dockHiddenAfterScroll(true, -3, 100), true);
});
test("gesture fallback toggles dock when the page cannot scroll", () => {
  assert.equal(dockHiddenAfterGesture(false, 30), true);
  assert.equal(dockHiddenAfterGesture(true, -30), false);
});
test("gesture fallback ignores jitter", () => {
  assert.equal(dockHiddenAfterGesture(false, 3), false);
  assert.equal(dockHiddenAfterGesture(true, -3), true);
});
