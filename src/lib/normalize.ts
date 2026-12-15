import type { Holding, PnlSummary } from "./types";
import type { Bucket } from "./assets";

/**
 * Defensive normalizers for CoinGecko onchain wallet responses.
 * The exact field names vary between plan tiers and API revisions, so every
 * reader below checks several plausible shapes and never invents a number:
 * a field that cannot be found becomes null and the UI says so plainly.
 */

// Bucket by verified mint only. Symbols can be copied by impostor tokens:
// live audit found a memecoin named SOL that symbol matching put in core.
const KNOWN_MINT_BUCKETS: Record<string, Bucket> = {
  "11111111111111111111111111111111": "core",
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "cash",
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: "cash",
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo": "cash",
  A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6: "cash",
  USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA: "cash",
  So11111111111111111111111111111111111111112: "core",
  cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij: "core",
  C6oFsE8nXRDThzrMEQ5SxaNFGKoyyfWDDVPw37JKvPTe: "core",
  XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W: "core",
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: "core",
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: "core",
  bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1: "core",
};

export function bucketFor(symbol: string, mint: string): Bucket {
  if (KNOWN_MINT_BUCKETS[mint]) return KNOWN_MINT_BUCKETS[mint];
  if (mint.startsWith("Xs") && /x$/i.test(symbol || "")) return "core";
  return "longtail";
}

type AnyRecord = Record<string, unknown>;

function asRecord(v: unknown): AnyRecord {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as AnyRecord) : {};
}

export function num(...candidates: unknown[]): number | null {
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c)) return c;
    if (typeof c === "string" && c.trim() !== "" && Number.isFinite(Number(c))) return Number(c);
  }
  return null;
}

function str(...candidates: unknown[]): string {
  for (const c of candidates) {
    if (typeof c === "string" && c.trim() !== "") return c;
  }
  return "";
}

/** Pull the row array out of the several envelopes CoinGecko uses. */
export function rowsOf(payload: unknown): AnyRecord[] {
  if (Array.isArray(payload)) return payload.map(asRecord);
  const root = asRecord(payload);
  for (const key of ["data", "tokens", "balances", "holdings", "results", "items"]) {
    const v = root[key];
    if (Array.isArray(v)) return v.map(asRecord);
    const nested = asRecord(v);
    for (const k2 of ["tokens", "balances", "holdings", "items", "data"]) {
      if (Array.isArray(nested[k2])) return (nested[k2] as unknown[]).map(asRecord);
    }
  }
  const attrs = asRecord(root.data);
  const inner = asRecord(attrs.attributes);
  for (const key of ["token_stats", "tokens", "balances", "holdings"]) {
    if (Array.isArray(inner[key])) return (inner[key] as unknown[]).map(asRecord);
  }
  return [];
}

export function normalizeHoldings(payload: unknown): Holding[] {
  const rows = rowsOf(payload);
  const holdings: Holding[] = [];
  for (const row of rows) {
    const attrs = { ...asRecord(row.attributes), ...row };
    const token = { ...asRecord(attrs.token), ...asRecord(attrs.token_info) };
    const mint = str(attrs.address, attrs.mint, attrs.token_address, token.address, token.mint, row.id);
    if (!mint) continue;
    const symbol = str(attrs.symbol, token.symbol, attrs.ticker) || "Unknown";
    const name = str(attrs.name, token.name) || symbol;
    const decimals = num(attrs.decimals, token.decimals);
    let balance = num(attrs.balance, attrs.amount, attrs.ui_amount, attrs.quantity, attrs.token_balance);
    const rawBalance = num(attrs.balance_raw, attrs.raw_balance, attrs.amount_raw);
    if (balance === null && rawBalance !== null && decimals !== null) {
      balance = rawBalance / 10 ** decimals;
    }
    if (balance === null) balance = 0;
    const priceUsd = num(attrs.price_usd, attrs.price, token.price_usd, attrs.usd_price);
    let valueUsd = num(attrs.value_usd, attrs.usd_value, attrs.balance_usd, attrs.total_value_usd, attrs.value);
    if (valueUsd === null && priceUsd !== null) valueUsd = balance * priceUsd;
    if (valueUsd === null) valueUsd = 0;
    const reserveUsd = num(
      attrs.total_reserve_in_usd,
      attrs.reserve_in_usd,
      attrs.pool_reserve_usd,
      attrs.liquidity_usd,
      token.total_reserve_in_usd,
    );
    const bucket = bucketFor(symbol, mint);
    holdings.push({
      mint,
      symbol,
      name,
      balance,
      priceUsd,
      valueUsd,
      change24hPct: num(
        attrs.h24_price_change_percentage,
        attrs.price_change_percentage_24h,
        attrs.change_24h,
        attrs.price_change_24h_pct,
      ),
      bucket,
      lowLiquidity: bucket === "longtail" && reserveUsd !== null && reserveUsd < 10000,
      reserveUsd,
      realizedUsd: num(attrs.realized_pnl_usd, attrs.realized_pnl, attrs.realized_profit_usd),
      unrealizedUsd: num(attrs.unrealized_pnl_usd, attrs.unrealized_pnl, attrs.unrealized_profit_usd),
      imageUrl:
        str(
          attrs.image_url,
          token.image_url,
          attrs.logo_url,
          token.logo_url,
          attrs.image,
          token.image,
          attrs.logo,
          attrs.icon,
          token.icon,
        ) || null,
      decimals,
    });
  }
  return holdings
    .filter((h) => h.valueUsd >= 0.01 || h.balance > 0)
    .filter((h) => h.valueUsd >= 0.01)
    .sort((a, b) => b.valueUsd - a.valueUsd)
    .slice(0, 100);
}

export function normalizePnl(payload: unknown, holdings: Holding[]): PnlSummary {
  const root = asRecord(payload);
  const data = asRecord(root.data);
  const attrs: AnyRecord = {
    ...asRecord(data.attributes),
    ...asRecord(root.attributes),
    ...data,
    ...root,
  };
  const totalRealizedUsd = num(
    attrs.total_realized_pnl_usd,
    attrs.realized_pnl_usd,
    attrs.total_realized_profit_usd,
    attrs.realized_profit,
  );
  const totalUnrealizedUsd = num(
    attrs.total_unrealized_pnl_usd,
    attrs.unrealized_pnl_usd,
    attrs.total_unrealized_profit_usd,
    attrs.unrealized_profit,
  );
  let netPnlUsd = num(attrs.net_pnl_usd, attrs.total_pnl_usd, attrs.pnl_usd, attrs.net_profit_usd);
  if (netPnlUsd === null && totalRealizedUsd !== null && totalUnrealizedUsd !== null) {
    netPnlUsd = totalRealizedUsd + totalUnrealizedUsd;
  }
  const perToken = rowsOf(payload).length > 0 ? rowsOf(payload) : [];
  let winCount = num(attrs.win_count, attrs.wins, attrs.profitable_tokens, attrs.winning_tokens);
  let lossCount = num(attrs.loss_count, attrs.losses, attrs.losing_tokens, attrs.unprofitable_tokens);
  let topWinner: PnlSummary["topWinner"] = null;
  let topLoser: PnlSummary["topLoser"] = null;
  let longTailInvestedUsd = num(
    attrs.long_tail_invested_usd,
    attrs.longtail_invested_usd,
    attrs.total_invested_usd,
    attrs.invested_usd,
    attrs.total_buy_usd,
  );
  let longTailNetPnlUsd = num(attrs.long_tail_net_pnl_usd, attrs.longtail_pnl_usd);

  const scored: {
    symbol: string;
    mint: string;
    pnlUsd: number;
    bucket: Bucket;
    invested: number | null;
    realized: number | null;
    unrealized: number | null;
  }[] = [];
  for (const row of perToken) {
    const a = { ...asRecord(row.attributes), ...row };
    const symbol = str(a.symbol, asRecord(a.token).symbol);
    const mint = str(a.address, a.mint, a.token_address, row.id);
    const realized = num(a.realized_pnl_usd, a.realized_pnl);
    const unrealized = num(a.unrealized_pnl_usd, a.unrealized_pnl);
    const total = num(a.total_pnl_usd, a.pnl_usd, a.net_pnl_usd);
    const pnl = total ?? (realized !== null || unrealized !== null ? (realized ?? 0) + (unrealized ?? 0) : null);
    if (!symbol || pnl === null) continue;
    scored.push({
      symbol,
      mint,
      pnlUsd: pnl,
      bucket: bucketFor(symbol, mint),
      invested: num(a.total_invested_usd, a.invested_usd, a.total_buy_usd, a.buy_usd),
      realized,
      unrealized,
    });
  }
  // The balances response carries no per token profit fields, so fill the
  // holdings table from token_stats, matched by mint.
  for (const s of scored) {
    const holding = holdings.find((h) => h.mint === s.mint);
    if (!holding) continue;
    if (holding.realizedUsd === null) holding.realizedUsd = s.realized;
    if (holding.unrealizedUsd === null) holding.unrealizedUsd = s.unrealized;
  }
  if (scored.length > 0) {
    if (winCount === null) winCount = scored.filter((s) => s.pnlUsd > 0).length;
    if (lossCount === null) lossCount = scored.filter((s) => s.pnlUsd < 0).length;
    const sorted = [...scored].sort((a, b) => b.pnlUsd - a.pnlUsd);
    if (sorted[0].pnlUsd > 0) topWinner = { symbol: sorted[0].symbol, pnlUsd: sorted[0].pnlUsd };
    const last = sorted[sorted.length - 1];
    if (last.pnlUsd < 0) topLoser = { symbol: last.symbol, pnlUsd: last.pnlUsd };
    const longTail = scored.filter((s) => s.bucket === "longtail");
    if (longTailInvestedUsd === null && longTail.some((s) => s.invested !== null)) {
      longTailInvestedUsd = longTail.reduce((sum, s) => sum + (s.invested ?? 0), 0);
    }
    if (longTailNetPnlUsd === null && longTail.length > 0) {
      longTailNetPnlUsd = longTail.reduce((sum, s) => sum + s.pnlUsd, 0);
    }
  }
  // Never present current long tail value as money invested. If CoinGecko
  // did not report buys, invested stays unknown and the UI says so.
  const noPnlHistory =
    scored.length === 0 &&
    (totalRealizedUsd === 0 || totalRealizedUsd === null) &&
    (totalUnrealizedUsd === 0 || totalUnrealizedUsd === null);
  return {
    totalRealizedUsd: noPnlHistory ? null : totalRealizedUsd,
    totalUnrealizedUsd: noPnlHistory ? null : totalUnrealizedUsd,
    netPnlUsd: noPnlHistory ? null : netPnlUsd,
    longTailInvestedUsd,
    longTailNetPnlUsd,
    winCount,
    lossCount,
    topWinner,
    topLoser,
    recentTradeCount: null,
  };
}

export function countTrades(payload: unknown): number | null {
  const rows = rowsOf(payload);
  return rows.length > 0 ? rows.length : null;
}

/** Downsample daily [timestamp, price] pairs to about 52 weekly index points. */
export function weeklyIndex(prices: [number, number][]): { date: string; index: number }[] {
  const clean = prices.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[1] > 0);
  if (clean.length === 0) return [];
  const base = clean[0][1];
  const step = Math.max(1, Math.floor(clean.length / 52));
  const out: { date: string; index: number }[] = [];
  for (let i = 0; i < clean.length; i += step) {
    out.push({ date: new Date(clean[i][0]).toISOString().slice(0, 10), index: (clean[i][1] / base) * 100 });
  }
  const last = clean[clean.length - 1];
  const lastDate = new Date(last[0]).toISOString().slice(0, 10);
  if (out[out.length - 1]?.date !== lastDate) {
    out.push({ date: lastDate, index: (last[1] / base) * 100 });
  }
  return out;
}
