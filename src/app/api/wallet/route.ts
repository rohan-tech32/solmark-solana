import { PublicKey } from "@solana/web3.js";
import { coingeckoGet, errorResponse } from "@/lib/coingecko";
import { countTrades, normalizeHoldings, normalizePnl } from "@/lib/normalize";
import type { WalletResponse } from "@/lib/types";
import type { Bucket } from "@/lib/assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const address = new URL(request.url).searchParams.get("address")?.trim() ?? "";
  try {
    new PublicKey(address);
  } catch {
    return Response.json({ error: "That is not a valid Solana address. Paste a full mainnet public key." }, { status: 400 });
  }

  const [balancesRes, ...restRes] = await Promise.allSettled([
    coingeckoGet<unknown>(`/onchain/wallets/${address}/balances?networks=solana&per_page=100&page=1`, 60),
    ...[2, 3, 4, 5].map((page) =>
      coingeckoGet<unknown>(
        `/onchain/wallets/${address}/balances?networks=solana&per_page=100&page=${page}`,
        60,
      ),
    ),
    coingeckoGet<unknown>(`/onchain/wallets/${address}/pnl?networks=solana&per_page=300`, 120),
    coingeckoGet<unknown>(`/onchain/networks/solana/wallets/${address}/trades`, 120),
  ]);

  if (balancesRes.status === "rejected") {
    return errorResponse(balancesRes.reason);
  }

  // Large wallets hold more than one page. Merge page 2 and dedupe by mint,
  // so totals and buckets are not silently cut at the first 100 holdings.
  const byMint = new Map<string, ReturnType<typeof normalizeHoldings>[number]>();
  for (const h of normalizeHoldings(balancesRes.value)) byMint.set(h.mint, h);
  for (const pageRes of restRes.slice(0, 4)) {
    if (pageRes.status !== "fulfilled") continue;
    for (const h of normalizeHoldings(pageRes.value)) {
      if (!byMint.has(h.mint)) byMint.set(h.mint, h);
    }
  }
  const [pnlRes, tradesRes] = restRes.slice(4);
  const holdings = [...byMint.values()].sort((a, b) => b.valueUsd - a.valueUsd);
  const warnings: string[] = [];
  const pnl =
    pnlRes.status === "fulfilled"
      ? normalizePnl(pnlRes.value, holdings)
      : normalizePnl(null, holdings);
  if (pnlRes.status === "rejected") {
    warnings.push("Profit and loss history is not available for this wallet right now. Balances are still shown.");
  }
  if (tradesRes.status === "fulfilled") {
    pnl.recentTradeCount = countTrades(tradesRes.value);
  }

  const buckets: WalletResponse["buckets"] = {
    cash: { valueUsd: 0, count: 0 },
    core: { valueUsd: 0, count: 0 },
    longtail: { valueUsd: 0, count: 0 },
  };
  for (const h of holdings) {
    buckets[h.bucket as Bucket].valueUsd += h.valueUsd;
    buckets[h.bucket as Bucket].count += 1;
  }

  const body: WalletResponse = {
    address,
    totalValueUsd: holdings.reduce((s, h) => s + h.valueUsd, 0),
    totalHoldings: holdings.length,
    fetchedAt: new Date().toISOString(),
    buckets,
    lowLiquidityCount: holdings.filter((h) => h.lowLiquidity).length,
    holdings,
    pnl,
    warnings,
  };
  return Response.json(body);
}
