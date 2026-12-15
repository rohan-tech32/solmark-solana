import { CURRENCIES } from "@/lib/assets";
import { coingeckoGet, errorResponse } from "@/lib/coingecko";
import { weeklyIndex } from "@/lib/normalize";
import type { BenchmarkPoint, BenchmarkResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface MarketChart {
  prices?: [number, number][];
}

function align(series: { date: string; index: number }[], length: number): number[] {
  if (series.length === 0) return Array.from({ length }, () => 100);
  const out: number[] = [];
  for (let i = 0; i < length; i++) {
    const pos = Math.round((i / Math.max(1, length - 1)) * (series.length - 1));
    out.push(series[pos].index);
  }
  return out;
}

export async function GET() {
  try {
    const [simple, btc, gold, sol] = await Promise.all([
      coingeckoGet<Record<string, Record<string, number>>>(
        `/simple/price?ids=usd-coin,solana,bitcoin,pax-gold,sp500-xstock&vs_currencies=${CURRENCIES.map((c) => c.code.toLowerCase()).join(",")}`,
        300,
      ),
      coingeckoGet<MarketChart>("/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily", 1800),
      coingeckoGet<MarketChart>("/coins/pax-gold/market_chart?vs_currency=usd&days=365&interval=daily", 1800),
      coingeckoGet<MarketChart>("/coins/solana/market_chart?vs_currency=usd&days=365&interval=daily", 1800),
    ]);

    const fxRates: Record<string, number> = {};
    const usdc = simple["usd-coin"] ?? {};
    for (const code of CURRENCIES.map((c) => c.code.toLowerCase())) {
      // Normalize by the USDC dollar price so rates are per one USD,
      // not per one USDC while it trades a fraction away from a dollar.
      if (typeof usdc[code] === "number" && usdc.usd) fxRates[code] = usdc[code] / usdc.usd;
    }
    fxRates.usd = 1;

    const spotPricesUsd: Record<string, number> = {
      USDC: simple["usd-coin"]?.usd ?? 1,
      SOL: simple["solana"]?.usd ?? 0,
      cbBTC: simple["bitcoin"]?.usd ?? 0,
      PAXG: simple["pax-gold"]?.usd ?? 0,
      SPYx: simple["sp500-xstock"]?.usd ?? 0,
    };

    const btcWeekly = weeklyIndex(btc.prices ?? []);
    const goldWeekly = weeklyIndex(gold.prices ?? []);
    const solWeekly = weeklyIndex(sol.prices ?? []);
    const length = Math.max(btcWeekly.length, goldWeekly.length, solWeekly.length, 2);
    const btcIdx = align(btcWeekly, length);
    const goldIdx = align(goldWeekly, length);
    const solIdx = align(solWeekly, length);
    const dates = (btcWeekly.length >= goldWeekly.length ? btcWeekly : goldWeekly).map((p) => p.date);

    const series: BenchmarkPoint[] = [];
    for (let i = 0; i < length; i++) {
      // Strategy baskets rebased to 100. USDC leg is flat in USD terms.
      // SPYx has no long CoinGecko history on Solana yet, so the growth basket
      // uses the SOL leg as its equity proxy and the UI labels this honestly.
      const steady = 0.7 * 100 + 0.3 * goldIdx[i];
      const balanced = 0.4 * 100 + 0.3 * goldIdx[i] + 0.3 * btcIdx[i];
      const growth = 0.4 * btcIdx[i] + 0.3 * solIdx[i] + 0.3 * solIdx[i];
      series.push({
        date: dates[Math.min(i, dates.length - 1)] ?? "",
        btcIndex: btcIdx[i],
        goldIndex: goldIdx[i],
        solIndex: solIdx[i],
        steadyIndex: steady,
        balancedIndex: balanced,
        growthIndex: growth,
      });
    }
    const last = series[series.length - 1];
    const body: BenchmarkResponse = {
      fetchedAt: new Date().toISOString(),
      fxRates,
      spotPricesUsd,
      returns1Y: {
        bitcoin: last.btcIndex - 100,
        gold: last.goldIndex - 100,
        solana: last.solIndex - 100,
        steady: last.steadyIndex - 100,
        balanced: last.balancedIndex - 100,
        growth: last.growthIndex - 100,
      },
      series,
    };
    return Response.json(body);
  } catch (err) {
    return errorResponse(err);
  }
}
