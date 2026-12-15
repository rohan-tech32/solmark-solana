export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jupiterBase(): { base: string; headers: Record<string, string> } {
  const key = process.env.JUPITER_API_KEY;
  if (key) return { base: "https://api.jup.ag/swap/v1", headers: { "x-api-key": key } };
  return { base: "https://lite-api.jup.ag/swap/v1", headers: {} };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const inputMint = params.get("inputMint") ?? "";
  const outputMint = params.get("outputMint") ?? "";
  const amount = params.get("amount") ?? "";
  const slippageBps = params.get("slippageBps") ?? "50";
  if (!inputMint || !outputMint || !/^\d+$/.test(amount) || amount === "0") {
    return Response.json({ error: "Quote needs an input mint, an output mint, and a positive amount." }, { status: 400 });
  }
  const { base, headers } = jupiterBase();
  const qs = new URLSearchParams({
    inputMint,
    outputMint,
    amount,
    slippageBps,
    restrictIntermediateTokens: "true",
  });
  try {
    const res = await fetch(`${base}/quote?${qs.toString()}`, { headers, cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return Response.json(
        { error: "Jupiter could not quote this pair. The token may have no route or too little liquidity." },
        { status: 502 },
      );
    }
    return Response.json(data);
  } catch {
    return Response.json({ error: "Jupiter could not be reached. Try again in a moment." }, { status: 502 });
  }
}
