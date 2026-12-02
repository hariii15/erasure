import test from "node:test";
import assert from "node:assert/strict";
import { completedCount } from "../lib/timeline.ts";

test("counts every job ending at the final timestamp", () => {
  assert.equal(completedCount([1, 2, 4, 4], 4), 4);
});
test("leaves future jobs incomplete", () => {
  assert.equal(completedCount([1, 2, 4, 4], 3), 2);
});
test("handles an empty timeline and the initial instant", () => {
  assert.equal(completedCount([], 0), 0);
  assert.equal(completedCount([1, 2], 0), 0);
});
