import { ACTION_HEADERS } from "@/lib/actions";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(
    { rules: [{ pathPattern: "/api/actions/**", apiPath: "/api/actions/**" }] },
    { headers: ACTION_HEADERS },
  );
}

export async function OPTIONS() {
  return new Response(null, { headers: ACTION_HEADERS });
}
