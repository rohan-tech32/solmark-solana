"use client";

import { useState } from "react";

/** Real token logos, downloaded from CoinGecko coin images (the same logos
 *  the live API returns) into public/tokens, 128px. Known tokens always show
 *  the correct official logo, matched by mint first, then symbol. A CoinGecko
 *  live logo URL from wallet data takes over when present, with the local
 *  logo as fallback if it fails to load. Truly unknown tokens get a neat
 *  initials disc. */

export type CryptoIconKey =
  | "SOL" | "USDC" | "USDT" | "BTC" | "CBBTC" | "PAXG" | "SPYX"
  | "BONK" | "MEW" | "ETH" | "PYUSD" | "WBTC" | "XAUT"
  | "JUP" | "RAY" | "ORCA" | "JTO" | "WIF" | "POPCAT" | "TRUMP"
  | "FARTCOIN" | "PENGU" | "PYTH" | "HNT" | "MOBILE"
  | "USDY" | "USDS" | "DAI" | "JITOSOL" | "MSOL" | "BSOL" | "GENERIC";

const LOGO_FILE: Record<Exclude<CryptoIconKey, "GENERIC">, string> = {
  SOL: "sol", USDC: "usdc", USDT: "usdt", BTC: "btc", CBBTC: "cbbtc",
  PAXG: "paxg", SPYX: "spyx", BONK: "bonk", ETH: "eth", PYUSD: "pyusd",
  WBTC: "wbtc", XAUT: "xaut", MEW: "mew",
  JUP: "jup", RAY: "ray", ORCA: "orca", JTO: "jto", WIF: "wif",
  POPCAT: "popcat", TRUMP: "trump", FARTCOIN: "fartcoin", PENGU: "pengu",
  PYTH: "pyth", HNT: "hnt", MOBILE: "mobile",
  USDY: "usdy", USDS: "usds", DAI: "dai",
  JITOSOL: "jitosol", MSOL: "msol", BSOL: "bsol",
};

/** Mint to logo, so a token shows its real logo even if the data source
 *  sends an odd symbol. Mints verified via CoinGecko platforms. */
const MINT_ICON: Record<string, Exclude<CryptoIconKey, "GENERIC">> = {
  // Native SOL: CoinGecko balances report this mint, not wrapped SOL.
  "11111111111111111111111111111111": "SOL",
  So11111111111111111111111111111111111111112: "SOL",
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo": "PYUSD",
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC",
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: "USDT",
  cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij: "CBBTC",
  C6oFsE8nXRDThzrMEQ5SxaNFGKoyyfWDDVPw37JKvPTe: "PAXG",
  XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W: "SPYX",
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: "BONK",
  MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5: "MEW",
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: "JUP",
  "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R": "RAY",
  orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE: "ORCA",
  jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL: "JTO",
  EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm: "WIF",
  "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr": "POPCAT",
  "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN": "TRUMP",
  "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump": "FARTCOIN",
  "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv": "PENGU",
  HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3: "PYTH",
  hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux: "HNT",
  mb1eu7TzEc71KxDpsmsKoucSSuuoGLv1drys1oP2jh6: "MOBILE",
  A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6: "USDY",
  USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA: "USDS",
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: "JITOSOL",
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: "MSOL",
  bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1: "BSOL",
};

export function cryptoIconKey(symbol: string, mint?: string | null): CryptoIconKey {
  if (mint && MINT_ICON[mint]) return MINT_ICON[mint];
  // A mint we do not know must not borrow a famous logo by symbol alone.
  // Live audit found an impostor SOL memecoin wearing the Solana logo.
  if (mint) return "GENERIC";
  const s = (symbol || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s === "WSOL") return "SOL";
  if (s === "WETH") return "ETH";
  if (s.endsWith("XSTOCK")) return "SPYX";
  if (s in LOGO_FILE) return s as Exclude<CryptoIconKey, "GENERIC">;
  return "GENERIC";
}

export default function CryptoIcon({
  symbol,
  mint,
  imageUrl,
  size = 36,
  className = "",
}: {
  symbol: string;
  mint?: string | null;
  imageUrl?: string | null;
  size?: number;
  className?: string;
}) {
  const [liveBroken, setLiveBroken] = useState(false);
  const iconKey = cryptoIconKey(symbol, mint);
  const label = (symbol || "").toUpperCase().replace(/[^A-Z0-9]/g, "") || iconKey;

  // Live CoinGecko logo from wallet data wins when present and loads.
  if (imageUrl && !liveBroken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        onError={() => setLiveBroken(true)}
        className={`disc block shrink-0 rounded-full bg-white object-cover ${className}`}
        data-crypto-icon={label}
        data-logo-source="live"
        role="img"
        aria-label={`${symbol} logo`}
        style={{ width: size, height: size, boxShadow: "0 0 0 1px rgba(27,23,64,0.10)" }}
      />
    );
  }
  if (iconKey === "GENERIC") {
    const letters = symbol.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "?";
    return (
      <span
        className={`disc inline-flex shrink-0 items-center justify-center rounded-full font-extrabold ${className}`}
        data-crypto-icon="GENERIC"
        role="img"
        aria-label={`${symbol} icon`}
        style={{
          width: size, height: size, fontSize: Math.max(9, size * 0.34),
          background: "rgba(124,77,255,0.28)", color: "#d9ccff",
          boxShadow: "inset 0 0 0 1px rgba(109,74,255,0.25)",
        }}
      >
        {letters}
      </span>
    );
  }
  return (
    // Local real logo asset in public/tokens.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/tokens/${LOGO_FILE[iconKey]}.png`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`disc block shrink-0 rounded-full bg-white object-cover ${className}`}
      data-crypto-icon={iconKey}
      data-logo-source="local"
      role="img"
      aria-label={`${symbol} logo`}
      style={{ width: size, height: size, boxShadow: "0 0 0 1px rgba(27,23,64,0.10)" }}
    />
  );
}
