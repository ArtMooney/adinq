import { defineEventHandler } from "h3";

export default defineEventHandler(async (event) => {
  const { env, request } = event.context.cloudflare ?? {};
  const limiter = env?.API_RATE_LIMITER;
  const ip = request?.headers?.get("cf-connecting-ip");
  if (!limiter || !ip) return;

  // Internal SSR fetches such as /cms/static share the original page request.
  const path = new URL(request.url).pathname.toLowerCase();
  if (!path.startsWith("/api/") && !path.startsWith("/cms/")) return;
  const endpoint = path.replace(/\/+$/, "");
  const { success } = await limiter.limit({ key: `${ip}:${endpoint}` });
  if (success) return;

  return Response.json(
    { statusCode: 429, message: "För många anrop. Försök igen om en minut." },
    {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    },
  );
});
