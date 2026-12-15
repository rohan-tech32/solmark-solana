import type { Bucket } from "./assets";

export interface Holding {
  mint: string;
  symbol: string;
  name: string;
  balance: number;
  priceUsd: number | null;
  valueUsd: number;
  change24hPct: number | null;
  bucket: Bucket;
  lowLiquidity: boolean;
  reserveUsd: number | null;
  realizedUsd: number | null;
  unrealizedUsd: number | null;
  imageUrl: string | null;
  decimals: number | null;
}

export interface PnlSummary {
  totalRealizedUsd: number | null;
  totalUnrealizedUsd: number | null;
  netPnlUsd: number | null;
  longTailInvestedUsd: number | null;
  longTailNetPnlUsd: number | null;
  winCount: number | null;
  lossCount: number | null;
  topWinner: { symbol: string; pnlUsd: number } | null;
  topLoser: { symbol: string; pnlUsd: number } | null;
  recentTradeCount: number | null;
}

export interface WalletResponse {
  address: string;
  totalValueUsd: number;
  totalHoldings: number;
  fetchedAt: string;
  buckets: Record<Bucket, { valueUsd: number; count: number }>;
  lowLiquidityCount: number;
  holdings: Holding[];
  pnl: PnlSummary;
  warnings: string[];
}

export interface BenchmarkPoint {
  date: string;
  btcIndex: number;
  goldIndex: number;
  solIndex: number;
  steadyIndex: number;
  balancedIndex: number;
  growthIndex: number;
}

export interface BenchmarkResponse {
  fetchedAt: string;
  fxRates: Record<string, number>;
  spotPricesUsd: Record<string, number>;
  returns1Y: { bitcoin: number; gold: number; solana: number; steady: number; balanced: number; growth: number };
  series: BenchmarkPoint[];
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  currency: string;
  strategyId: "steady" | "balanced" | "growth";
  allocatedUsd: number;
  createdAt: string;
}
