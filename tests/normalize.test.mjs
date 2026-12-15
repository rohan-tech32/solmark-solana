// Test only fixtures. These shapes imitate CoinGecko responses so the
// normalizers can be verified without a live API key. Nothing here ships
// in the app bundle.
import test from "node:test";
import assert from "node:assert/strict";
import { bucketFor, normalizeHoldings, normalizePnl, weeklyIndex } from "../src/lib/normalize.ts";

test("buckets follow the spec", () => {
  assert.equal(bucketFor("USDC", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), "cash");
  assert.equal(bucketFor("PYUSD", "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo"), "cash");
  assert.equal(bucketFor("SOL", "4dPsXmDnZz9YbSC92iV8PUrf8FRHqBGqUYwJqqehpump"), "longtail");
  assert.equal(bucketFor("JitoSOL", "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn"), "core");
  assert.equal(bucketFor("PAXG", "C6oFsE8nXRDThzrMEQ5SxaNFGKoyyfWDDVPw37JKvPTe"), "core");
  assert.equal(bucketFor("SPYx", "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W"), "core");
  assert.equal(bucketFor("BONK", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"), "longtail");
});

test("holdings normalize from data array shape with liquidity guard", () => {
  const holdings = normalizeHoldings({
    data: [
      { attributes: { address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", name: "USD Coin", balance: "1200.5", price_usd: 1, value_usd: 1200.5, decimals: 6 } },
      { attributes: { address: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5", symbol: "MEW", name: "cat in a dogs world", balance: 500000, price_usd: 0.0002, total_reserve_in_usd: 4200, decimals: 5 } },
      { attributes: { address: "DustMint111111111111111111111111111111111", symbol: "DUST", balance: 1, value_usd: 0.001 } },
    ],
  });
  assert.equal(holdings.length, 2);
  assert.equal(holdings[0].bucket, "cash");
  assert.equal(holdings[1].valueUsd, 100);
  assert.equal(holdings[1].lowLiquidity, true);
});

test("holdings normalize from tokens envelope", () => {
  const holdings = normalizeHoldings({
    tokens: [{ mint: "So11111111111111111111111111111111111111112", symbol: "SOL", amount: 2, usd_value: 300 }],
  });
  assert.equal(holdings[0].bucket, "core");
  assert.equal(holdings[0].valueUsd, 300);
});

test("pnl summary reads attributes and per token rows", () => {
  const pnl = normalizePnl(
    {
      data: {
        attributes: { total_realized_pnl_usd: -120, total_unrealized_pnl_usd: 40 },
        tokens: [
          { symbol: "BONK", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", realized_pnl_usd: -200, unrealized_pnl_usd: 20, total_invested_usd: 900 },
          { symbol: "WIF", address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", realized_pnl_usd: 80, unrealized_pnl_usd: 20, total_invested_usd: 300 },
        ],
      },
    },
    [],
  );
  assert.equal(pnl.netPnlUsd, -80);
  assert.equal(pnl.winCount, 1);
  assert.equal(pnl.lossCount, 1);
  assert.equal(pnl.topWinner.symbol, "WIF");
  assert.equal(pnl.topLoser.symbol, "BONK");
  assert.equal(pnl.longTailInvestedUsd, 1200);
  assert.equal(pnl.longTailNetPnlUsd, -80);
});

test("documented CoinGecko shapes: balances envelope, h24 field, token_stats", () => {
  // Shapes copied from docs.coingecko.com wallet-token-balances and
  // wallet-pnl reference pages, checked 2026-12-15. Numeric fields are
  // strings, the 24h field is h24_price_change_percentage, and per token
  // PnL lives in data.attributes.token_stats with total_buy_usd.
  const holdings = normalizeHoldings({
    data: {
      id: "wallet",
      type: "wallet_balances",
      attributes: {
        wallet_address: "wallet",
        total_value_usd: "2682.75",
        total_holdings: 2,
        balances: [
          { network: "solana", address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", token_type: "spl", name: "USD Coin", symbol: "USDC", decimals: 6, coingecko_coin_id: "usd-coin", balance_raw: "2450750000", balance: "2450.75", price_usd: "1", value_usd: "2450.75", h24_price_change_percentage: "0.01", total_reserve_in_usd: "900000000" },
          { network: "solana", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", token_type: "spl", name: "Bonk", symbol: "BONK", decimals: 5, coingecko_coin_id: "bonk", balance_raw: "4200000000000", balance: "42000000", price_usd: "0.000031", value_usd: "1302", h24_price_change_percentage: "-4.2", total_reserve_in_usd: "8500000" },
        ],
      },
    },
  });
  assert.equal(holdings.length, 2);
  assert.equal(holdings[1].change24hPct, -4.2);
  const pnl = normalizePnl(
    {
      data: {
        id: "wallet",
        type: "wallet_pnl",
        attributes: {
          wallet_address: "wallet",
          total_realized_pnl_usd: "-730",
          total_unrealized_pnl_usd: "61",
          total_tokens: 2,
          token_stats: [
            { network: "solana", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", name: "Bonk", symbol: "BONK", decimals: 5, realized_pnl_usd: "-310", unrealized_pnl_usd: "122", total_buy_usd: "1490", total_sell_usd: "1180" },
            { network: "solana", address: "WifMint11111111111111111111111111111111111", name: "dogwifhat", symbol: "WIF", decimals: 6, realized_pnl_usd: "80", unrealized_pnl_usd: null, total_buy_usd: "300", total_sell_usd: "380" },
          ],
        },
      },
    },
    holdings,
  );
  assert.equal(pnl.netPnlUsd, -669);
  assert.equal(pnl.winCount, 1);
  assert.equal(pnl.lossCount, 1);
  assert.equal(pnl.topWinner.symbol, "WIF");
  assert.equal(pnl.topLoser.symbol, "BONK");
  assert.equal(pnl.longTailInvestedUsd, 1790);
  assert.equal(pnl.longTailNetPnlUsd, -108);
  const bonk = holdings.find((h) => h.symbol === "BONK");
  assert.equal(bonk.realizedUsd, -310);
  assert.equal(bonk.unrealizedUsd, 122);
});

test("pnl with no data returns nulls, never invented numbers", () => {
  const pnl = normalizePnl(null, []);
  assert.equal(pnl.netPnlUsd, null);
  assert.equal(pnl.longTailInvestedUsd, null);
});

test("weekly index rebases to 100", () => {
  const prices = Array.from({ length: 365 }, (_, i) => [1700000000000 + i * 86400000, 100 + i]);
  const weekly = weeklyIndex(prices);
  assert.ok(weekly.length >= 50 && weekly.length <= 54);
  assert.equal(Math.round(weekly[0].index), 100);
  assert.ok(weekly[weekly.length - 1].index > 400);
});
