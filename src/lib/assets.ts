export type Bucket = "cash" | "core" | "longtail";

export interface VerifiedAsset {
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
  coingeckoId: string | null;
  bucket: Bucket;
  note: string;
}

/** Verified Solana mainnet mints. Decimals checked against mainnet RPC mint accounts on 2026-12-15. */
export const ASSETS: Record<string, VerifiedAsset> = {
  USDC: {
    symbol: "USDC",
    name: "USD Coin",
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    decimals: 6,
    coingeckoId: "usd-coin",
    bucket: "cash",
    note: "Aims to stay worth one dollar",
  },
  USDT: {
    symbol: "USDT",
    name: "Tether USD",
    mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    decimals: 6,
    coingeckoId: "tether",
    bucket: "cash",
    note: "Aims to stay worth one dollar",
  },
  SOL: {
    symbol: "SOL",
    name: "Solana",
    mint: "So11111111111111111111111111111111111111112",
    decimals: 9,
    coingeckoId: "solana",
    bucket: "core",
    note: "The main Solana token",
  },
  cbBTC: {
    symbol: "cbBTC",
    name: "Coinbase Wrapped BTC",
    mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij",
    decimals: 8,
    coingeckoId: "bitcoin",
    bucket: "core",
    note: "Bitcoin held on Solana",
  },
  PAXG: {
    symbol: "PAXG",
    name: "Paxos Gold",
    mint: "C6oFsE8nXRDThzrMEQ5SxaNFGKoyyfWDDVPw37JKvPTe",
    decimals: 8,
    coingeckoId: "pax-gold",
    bucket: "core",
    note: "Backed by real gold",
  },
  SPYx: {
    symbol: "SPYx",
    name: "S&P 500 xStock",
    mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W",
    decimals: 8,
    coingeckoId: "sp500-xstock",
    bucket: "core",
    note: "Tracks 500 big US companies",
  },
};

export const TARGET_ASSETS = [ASSETS.USDC, ASSETS.PAXG, ASSETS.cbBTC, ASSETS.SOL, ASSETS.SPYx];

export const SAMPLE_WALLETS = [
  { label: "toly.sol", address: "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY" },
  { label: "Busy trading wallet", address: "8Rz2Kvk5ofZcsRJ74pZ3an2ANujC4XMDS38AYmTfzE2E" },
];

export const CURRENCIES = [
  { code: "USD", symbol: "$", locale: "en-US" },
  { code: "IDR", symbol: "Rp", locale: "id-ID" },
  { code: "EUR", symbol: "€", locale: "de-DE" },
  { code: "JPY", symbol: "¥", locale: "ja-JP" },
  { code: "GBP", symbol: "£", locale: "en-GB" },
  { code: "SGD", symbol: "S$", locale: "en-SG" },
  { code: "AUD", symbol: "A$", locale: "en-AU" },
  { code: "CAD", symbol: "C$", locale: "en-CA" },
  { code: "CHF", symbol: "CHF", locale: "de-CH" },
  { code: "CNY", symbol: "¥", locale: "zh-CN" },
  { code: "HKD", symbol: "HK$", locale: "en-HK" },
  { code: "KRW", symbol: "₩", locale: "ko-KR" },
  { code: "AED", symbol: "د.إ", locale: "en-AE" },
  { code: "SAR", symbol: "ر.س", locale: "en-SA" },
  { code: "RUB", symbol: "₽", locale: "ru-RU" },
  { code: "INR", symbol: "₹", locale: "en-IN" },
  { code: "MYR", symbol: "RM", locale: "ms-MY" },
  { code: "PHP", symbol: "₱", locale: "en-PH" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

export interface Strategy {
  id: "steady" | "balanced" | "growth";
  name: string;
  risk: string;
  description: string;
  weights: { symbol: string; weight: number }[];
}

export const STRATEGIES: Strategy[] = [
  {
    id: "steady",
    name: "Steady",
    risk: "Moves up and down a little",
    description: "Mostly dollar tokens, plus some gold.",
    weights: [
      { symbol: "USDC", weight: 0.7 },
      { symbol: "PAXG", weight: 0.3 },
    ],
  },
  {
    id: "balanced",
    name: "Balanced",
    risk: "Moves up and down more",
    description: "Dollar tokens, gold, and bitcoin in roughly equal parts.",
    weights: [
      { symbol: "USDC", weight: 0.4 },
      { symbol: "PAXG", weight: 0.3 },
      { symbol: "cbBTC", weight: 0.3 },
    ],
  },
  {
    id: "growth",
    name: "Growth",
    risk: "Moves up and down a lot",
    description: "Bitcoin, SOL, and a token that tracks 500 big US companies. No dollar tokens to soften drops.",
    weights: [
      { symbol: "cbBTC", weight: 0.4 },
      { symbol: "SOL", weight: 0.3 },
      { symbol: "SPYx", weight: 0.3 },
    ],
  },
];

export { bucketFor } from "./normalize";

export const BUCKET_LABELS: Record<Bucket, string> = {
  cash: "Cash",
  core: "Steadier assets",
  longtail: "Long tail, small and risky",
};
