// Test only fixture server. Imitates CoinGecko response shapes so the UI can
// be audited locally without a real API key. Run: node tests/mock-coingecko.mjs
// Then start the app with COINGECKO_API_KEY=test-key-123 COINGECKO_API_BASE_URL=http://127.0.0.1:4010/api/v3
// Fixture numbers are invented for layout testing and are labelled as such.
import { createServer } from "node:http";

function marketChart(start, end, wobble) {
  const prices = [];
  const now = Date.now();
  for (let i = 0; i < 365; i++) {
    const t = i / 364;
    const price = start + (end - start) * t + Math.sin(i / 17) * wobble;
    prices.push([now - (364 - i) * 86400000, Math.max(price, 0.01)]);
  }
  return { prices };
}

// Documented shapes from docs.coingecko.com, checked 2026-12-15: balances
// rows are flat under data.attributes.balances with string numbers and
// h24_price_change_percentage; per token PnL is data.attributes.token_stats
// with total_buy_usd. The balances response has no per token profit fields.
const balances = {
  data: {
    id: "fixture-wallet",
    type: "wallet_balances",
    attributes: {
      wallet_address: "fixture-wallet",
      total_value_usd: "8979.76",
      total_holdings: 5,
      balances: [
        { network: "solana", address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", token_type: "spl", symbol: "USDC", name: "USD Coin", balance_raw: "2450750000", balance: "2450.75", price_usd: "1", value_usd: "2450.75", decimals: 6, h24_price_change_percentage: "0.01", total_reserve_in_usd: "900000000" },
        { network: "solana", address: "So11111111111111111111111111111111111111112", token_type: "native", symbol: "SOL", name: "Solana", balance_raw: "18420000000", balance: "18.42", price_usd: "212.4", value_usd: "3912.41", decimals: 9, h24_price_change_percentage: "2.31", total_reserve_in_usd: null },
        { network: "solana", address: "C6oFsE8nXRDThzrMEQ5SxaNFGKoyyfWDDVPw37JKvPTe", token_type: "spl", symbol: "PAXG", name: "Paxos Gold", balance_raw: "42000000", balance: "0.42", price_usd: "2680", value_usd: "1125.6", decimals: 8, h24_price_change_percentage: "0.44", total_reserve_in_usd: "42000000" },
        { network: "solana", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", token_type: "spl", symbol: "BONK", name: "Bonk", balance_raw: "4200000000000", balance: "42000000", price_usd: "0.000031", value_usd: "1302", decimals: 5, h24_price_change_percentage: "-4.2", total_reserve_in_usd: "8500000" },
        { network: "solana", address: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5", token_type: "spl", symbol: "MEW", name: "cat in a dogs world", balance_raw: "75600000000", balance: "756000", price_usd: "0.00025", value_usd: "189", decimals: 5, h24_price_change_percentage: "-11.5", total_reserve_in_usd: "3600" },
      ],
    },
  },
};

const pnl = {
  data: {
    id: "fixture-wallet",
    type: "wallet_pnl",
    attributes: {
      wallet_address: "fixture-wallet",
      total_realized_pnl_usd: "-730",
      total_unrealized_pnl_usd: "61",
      total_tokens: 2,
      token_stats: [
        { network: "solana", symbol: "BONK", name: "Bonk", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", decimals: 5, realized_pnl_usd: "-310", unrealized_pnl_usd: "122", total_buy_usd: "1490", total_sell_usd: "1180" },
        { network: "solana", symbol: "MEW", name: "cat in a dogs world", address: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5", decimals: 5, realized_pnl_usd: "-420", unrealized_pnl_usd: "-61", total_buy_usd: "670", total_sell_usd: "250" },
      ],
    },
  },
};

createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:4010");
  res.setHeader("content-type", "application/json");
  const path = url.pathname;
  if (path.includes("/balances")) return res.end(JSON.stringify(balances));
  if (path.includes("/pnl")) return res.end(JSON.stringify(pnl));
  if (path.includes("/trades")) return res.end(JSON.stringify({ data: [{ id: "t1" }, { id: "t2" }, { id: "t3" }] }));
  if (path.includes("/simple/price")) {
    return res.end(
      JSON.stringify({
        "usd-coin": { usd: 1, idr: 15950, eur: 0.92, jpy: 155.2, gbp: 0.79, sgd: 1.34, aud: 1.52, cad: 1.39, chf: 0.88, cny: 7.24, hkd: 7.79, krw: 1395, aed: 3.6725, sar: 3.75, rub: 97.5, inr: 84.6, myr: 4.47, php: 58.6 },
        solana: { usd: 212.4 },
        bitcoin: { usd: 97400 },
        "pax-gold": { usd: 2680 },
        "sp500-xstock": { usd: 612.3 },
      }),
    );
  }
  if (path.includes("/coins/bitcoin/")) return res.end(JSON.stringify(marketChart(68000, 97400, 1800)));
  if (path.includes("/coins/pax-gold/")) return res.end(JSON.stringify(marketChart(2380, 2680, 28)));
  if (path.includes("/coins/solana/")) return res.end(JSON.stringify(marketChart(172, 212.4, 9)));
  res.statusCode = 404;
  return res.end(JSON.stringify({ error: "fixture route not found" }));
}).listen(4010, "127.0.0.1", () => console.log("mock coingecko on http://127.0.0.1:4010"));
