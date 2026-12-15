import { CURRENCIES, type CurrencyCode } from "./assets";

export function currencyMeta(code: CurrencyCode) {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

/** Convert a USD amount using fxRates from CoinGecko simple price (usd coin row). */
export function convert(usd: number, code: CurrencyCode, fxRates: Record<string, number> | null): number {
  if (code === "USD" || !fxRates) return usd;
  const rate = fxRates[code.toLowerCase()];
  return typeof rate === "number" && rate > 0 ? usd * rate : usd;
}

export function formatMoney(usd: number | null, code: CurrencyCode, fxRates: Record<string, number> | null): string {
  if (usd === null || !Number.isFinite(usd)) return "Not available";
  return formatConvertedMoney(convert(usd, code, fxRates), code);
}

/** Format an amount already converted into the display currency. Lets hero
 *  numbers count smoothly across a currency switch. */
export function formatConvertedMoney(value: number, code: CurrencyCode): string {
  if (!Number.isFinite(value)) return "Not available";
  const meta = currencyMeta(code);
  const abs = Math.abs(value);
  const zeroDecimal = code === "IDR" || code === "JPY" || code === "KRW";
  const digits = zeroDecimal || abs >= 10000 ? 0 : abs >= 1 || abs === 0 ? 2 : 4;
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: "currency",
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${meta.symbol}${value.toLocaleString("en-US", { maximumFractionDigits: digits })}`;
  }
}

export function formatSignedMoney(usd: number | null, code: CurrencyCode, fxRates: Record<string, number> | null): string {
  if (usd === null || !Number.isFinite(usd)) return "Not available";
  const sign = usd > 0 ? "+" : usd < 0 ? "−" : "";
  return sign + formatMoney(Math.abs(usd), code, fxRates);
}

export function formatPct(pct: number | null, signed = true): string {
  if (pct === null || !Number.isFinite(pct)) return "Not available";
  const sign = signed && pct > 0 ? "+" : pct < 0 ? "−" : "";
  return `${sign}${Math.abs(pct).toFixed(2)}%`;
}

export function formatAmount(n: number): string {
  if (!Number.isFinite(n)) return "0";
  if (n === 0) return "0";
  if (Math.abs(n) >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (Math.abs(n) >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}
