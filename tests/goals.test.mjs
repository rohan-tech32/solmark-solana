// Allocation model tests. The pool is shared in list order and never
// counted twice across goals.
import test from "node:test";
import assert from "node:assert/strict";
import { allocateGoals } from "../src/lib/goals.ts";

test("pool fills goals in list order up to remaining target", () => {
  const r = allocateGoals(
    [
      { targetUsd: 5000, alreadySavedUsd: 0 },
      { targetUsd: 1500, alreadySavedUsd: 0 },
    ],
    7488.76,
  );
  assert.equal(r.goals[0].walletAllocatedUsd, 5000);
  assert.equal(r.goals[0].percent, 100);
  assert.equal(r.goals[1].walletAllocatedUsd, 1500);
  assert.equal(r.allocatedTotalUsd, 6500);
  assert.ok(Math.abs(r.unallocatedUsd - 988.76) < 0.001);
});

test("already saved reduces what the pool must cover", () => {
  const r = allocateGoals(
    [
      { targetUsd: 5000, alreadySavedUsd: 2000 },
      { targetUsd: 1500, alreadySavedUsd: 0 },
    ],
    4000,
  );
  assert.equal(r.goals[0].walletAllocatedUsd, 3000);
  assert.equal(r.goals[0].totalUsd, 5000);
  assert.equal(r.goals[1].walletAllocatedUsd, 1000);
  assert.ok(Math.abs(r.goals[1].percent - 66.6667) < 0.001);
  assert.equal(r.unallocatedUsd, 0);
});

test("zero pool allocates nothing but keeps already saved", () => {
  const r = allocateGoals([{ targetUsd: 5000, alreadySavedUsd: 500 }], 0);
  assert.equal(r.goals[0].walletAllocatedUsd, 0);
  assert.equal(r.goals[0].totalUsd, 500);
  assert.equal(r.goals[0].percent, 10);
  assert.equal(r.unallocatedUsd, 0);
});

test("already saved over target takes no pool money and caps at 100 percent", () => {
  const r = allocateGoals(
    [
      { targetUsd: 1000, alreadySavedUsd: 1400 },
      { targetUsd: 1000, alreadySavedUsd: 0 },
    ],
    800,
  );
  assert.equal(r.goals[0].walletAllocatedUsd, 0);
  assert.equal(r.goals[0].percent, 100);
  assert.equal(r.goals[0].savedSegmentPct, 100);
  assert.equal(r.goals[0].walletSegmentPct, 0);
  assert.equal(r.goals[1].walletAllocatedUsd, 800);
});

test("bad inputs clamp to zero instead of producing NaN", () => {
  const r = allocateGoals([{ targetUsd: Number.NaN, alreadySavedUsd: -50 }], -10);
  assert.equal(r.poolUsd, 0);
  assert.equal(r.goals[0].percent, 0);
  assert.equal(r.goals[0].totalUsd, 0);
});
