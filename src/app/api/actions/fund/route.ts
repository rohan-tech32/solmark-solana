import { Connection, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { ACTION_HEADERS } from "@/lib/actions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseParams(request: Request) {
  const params = new URL(request.url).searchParams;
  return {
    to: params.get("to") ?? "",
    goal: (params.get("goal") ?? "Savings goal").slice(0, 80),
    amount: params.get("amount") ?? "",
  };
}

export async function GET(request: Request) {
  const { to, goal } = parseParams(request);
  // Behind a proxy the request URL can carry an internal host. The public
  // origin comes from the forwarded headers when they are present.
  const forwardedHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const forwardedProto = request.headers.get("x-forwarded-proto") || new URL(request.url).protocol.replace(":", "");
  const origin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : new URL(request.url).origin;
  const base = `${origin}/api/actions/fund?to=${encodeURIComponent(to)}&goal=${encodeURIComponent(goal)}`;
  return Response.json(
    {
      type: "action",
      icon: `${origin}/icon.svg`,
      title: `Fund ${goal} on Solmark`,
      description: "Send SOL straight into a savings goal. The transfer goes to the goal owner wallet on Solana mainnet.",
      label: "Send SOL",
      links: {
        actions: [
          { type: "transaction", label: "Send 0.1 SOL", href: `${base}&amount=0.1` },
          { type: "transaction", label: "Send 0.5 SOL", href: `${base}&amount=0.5` },
          {
            type: "transaction",
            label: "Send custom amount",
            href: `${base}&amount={amount}`,
            parameters: [{ name: "amount", label: "Amount in SOL", required: true, type: "number" }],
          },
        ],
      },
    },
    { headers: ACTION_HEADERS },
  );
}

export async function OPTIONS() {
  return new Response(null, { headers: ACTION_HEADERS });
}

export async function POST(request: Request) {
  const { to, goal, amount } = parseParams(request);
  let account = "";
  try {
    const body = (await request.json()) as { account?: string };
    account = body.account ?? "";
  } catch {
    return Response.json({ message: "Request body must include your wallet account." }, { status: 400, headers: ACTION_HEADERS });
  }
  let fromPubkey: PublicKey;
  let toPubkey: PublicKey;
  try {
    fromPubkey = new PublicKey(account);
    toPubkey = new PublicKey(to);
  } catch {
    return Response.json({ message: "Invalid Solana address in this fund link." }, { status: 400, headers: ACTION_HEADERS });
  }
  const sol = Number(amount);
  if (!Number.isFinite(sol) || sol <= 0 || sol > 1000) {
    return Response.json({ message: "Amount must be a positive number of SOL." }, { status: 400, headers: ACTION_HEADERS });
  }
  const rpc = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  const connection = new Connection(rpc, "confirmed");
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: fromPubkey, recentBlockhash: blockhash }).add(
    SystemProgram.transfer({
      fromPubkey,
      toPubkey,
      lamports: Math.round(sol * LAMPORTS_PER_SOL),
    }),
  );
  const serialized = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  return Response.json(
    {
      type: "transaction",
      transaction: serialized.toString("base64"),
      message: `Sending ${sol} SOL to fund ${goal} on Solmark.`,
    },
    { headers: ACTION_HEADERS },
  );
}
