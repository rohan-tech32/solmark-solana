/**
 * Server side CoinGecko helper. The API key never reaches the browser.
 * Plan routing:
 *   COINGECKO_API_PLAN=pro or analyst  -> pro-api.coingecko.com, x-cg-pro-api-key
 *   COINGECKO_API_PLAN=demo            -> api.coingecko.com, x-cg-demo-api-key
 * COINGECKO_PLAN is accepted as an alias for COINGECKO_API_PLAN.
 */

type Plan = "pro" | "demo";

export function coingeckoPlan(): Plan {
  const raw = (process.env.COINGECKO_API_PLAN || process.env.COINGECKO_PLAN || "pro").toLowerCase();
  return raw === "demo" ? "demo" : "pro";
}

export function hasCoingeckoKey(): boolean {
  const key = process.env.COINGECKO_API_KEY;
  return Boolean(key && !key.includes("your-") && key.length > 8);
}

export class CoinGeckoError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const cache = new Map<string, { expiresAt: number; value: unknown }>();

export async function coingeckoGet<T>(path: string, ttlSeconds: number): Promise<T> {
  if (!hasCoingeckoKey()) {
    throw new CoinGeckoError(
      "CoinGecko API key is not set on the server. Set COINGECKO_API_KEY and COINGECKO_API_PLAN in the deployment environment, then reload.",
      503,
    );
  }
  const plan = coingeckoPlan();
  const cacheKey = `${plan}:${path}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.value as T;

  // COINGECKO_API_BASE_URL exists so local tests can run against a fixture
  // server. Leave it unset in production.
  const base =
    process.env.COINGECKO_API_BASE_URL ||
    (plan === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3");
  const headers: Record<string, string> = { accept: "application/json" };
  if (plan === "pro") headers["x-cg-pro-api-key"] = process.env.COINGECKO_API_KEY as string;
  else headers["x-cg-demo-api-key"] = process.env.COINGECKO_API_KEY as string;

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, { headers, cache: "no-store" });
  } catch {
    throw new CoinGeckoError("CoinGecko could not be reached. Check the network and try again.", 502);
  }
  if (!res.ok) {
    const hint =
      res.status === 401 || res.status === 403
        ? "The CoinGecko key was rejected. Check COINGECKO_API_KEY and that COINGECKO_API_PLAN matches the key type."
        : res.status === 429
          ? "CoinGecko rate limit reached. Wait a minute and try again."
          : `CoinGecko returned HTTP ${res.status} for this request.`;
    throw new CoinGeckoError(hint, res.status === 429 ? 429 : 502);
  }
  const value = (await res.json()) as T;
  cache.set(cacheKey, { expiresAt: Date.now() + ttlSeconds * 1000, value });
  return value;
}

export function errorResponse(err: unknown): Response {
  if (err instanceof CoinGeckoError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  return Response.json({ error: "Something went wrong while loading data. Try again." }, { status: 500 });
}
