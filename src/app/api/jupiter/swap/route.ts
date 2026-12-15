export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { quoteResponse?: unknown; userPublicKey?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  if (!body.quoteResponse || !body.userPublicKey) {
    return Response.json({ error: "Swap needs a quoteResponse and a userPublicKey." }, { status: 400 });
  }
  const key = process.env.JUPITER_API_KEY;
  const base = key ? "https://api.jup.ag/swap/v1" : "https://lite-api.jup.ag/swap/v1";
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (key) headers["x-api-key"] = key;
  try {
    const res = await fetch(`${base}/swap`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        quoteResponse: body.quoteResponse,
        userPublicKey: body.userPublicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: "auto",
      }),
      cache: "no-store",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return Response.json({ error: "Jupiter could not build this swap transaction. Get a fresh quote and try again." }, { status: 502 });
    }
    return Response.json(data);
  } catch {
    return Response.json({ error: "Jupiter could not be reached. Try again in a moment." }, { status: 502 });
  }
}
