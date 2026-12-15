export interface GoalAllocationInput {
  targetUsd: number;
  alreadySavedUsd: number;
}

export interface GoalAllocation {
  /** Amount the user recorded as already saved, clamped at zero. */
  alreadySavedUsd: number;
  /** Share of the wallet pool assigned to this goal. Never double counted. */
  walletAllocatedUsd: number;
  /** alreadySavedUsd + walletAllocatedUsd. Can pass the target. */
  totalUsd: number;
  /** Progress percent, capped at 100. */
  percent: number;
  /** Bar segment widths as percent of target, capped so they sum to at most 100. */
  savedSegmentPct: number;
  walletSegmentPct: number;
}

export interface AllocationResult {
  goals: GoalAllocation[];
  poolUsd: number;
  allocatedTotalUsd: number;
  unallocatedUsd: number;
}

function clean(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Honest goal allocation with no double counting.
 *
 * The wallet Cash + Core and Real Assets total is one pool. Goals take from
 * it in list order. Each goal first counts what the user recorded as already
 * saved, then receives pool money only up to its remaining target. Whatever
 * pool money is left after every goal is reported as unallocated.
 */
export function allocateGoals(inputs: GoalAllocationInput[], poolUsd: number): AllocationResult {
  const pool = clean(poolUsd);
  let poolLeft = pool;
  const goals = inputs.map((input) => {
    const target = clean(input.targetUsd);
    const alreadySavedUsd = clean(input.alreadySavedUsd);
    const remaining = Math.max(0, target - alreadySavedUsd);
    const walletAllocatedUsd = Math.min(remaining, poolLeft);
    poolLeft -= walletAllocatedUsd;
    const totalUsd = alreadySavedUsd + walletAllocatedUsd;
    const percent = target > 0 ? Math.min(100, (totalUsd / target) * 100) : 0;
    const savedSegmentPct = target > 0 ? Math.min(100, (alreadySavedUsd / target) * 100) : 0;
    const walletSegmentPct =
      target > 0 ? Math.min(100 - savedSegmentPct, (walletAllocatedUsd / target) * 100) : 0;
    return { alreadySavedUsd, walletAllocatedUsd, totalUsd, percent, savedSegmentPct, walletSegmentPct };
  });
  const allocatedTotalUsd = pool - poolLeft;
  return { goals, poolUsd: pool, allocatedTotalUsd, unallocatedUsd: poolLeft };
}
