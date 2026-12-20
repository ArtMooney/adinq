import assert from "node:assert/strict";
import test from "node:test";
import rateLimit from "../server/middleware/api-rate-limit.js";

function event(path, limiter, ip = "192.0.2.1") {
  const request = new Request("https://www.adinq.se" + path, {
    headers: ip ? { "cf-connecting-ip": ip } : {},
  });
  return {
    path,
    context: { cloudflare: { request, env: { API_RATE_LIMITER: limiter } } },
  };
}

test("API limits are per IP and endpoint, independent of query and trailing slash", async () => {
  const seen = new Set();
  const limiter = {
    async limit({ key }) {
      const success = !seen.has(key);
      seen.add(key);
      return { success };
    },
  };
  assert.equal(await rateLimit(event("/api/prices?x=1", limiter)), undefined);
  const blocked = await rateLimit(event("/api/prices/?x=2", limiter));
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("Retry-After"), "60");
  assert.equal(blocked.headers.get("Cache-Control"), "no-store");
  assert.equal(
    await rateLimit(event("/api/prices", limiter, "192.0.2.2")),
    undefined,
  );
  assert.equal(await rateLimit(event("/cms/static", limiter)), undefined);
  assert.equal((await rateLimit(event("/cms/static", limiter))).status, 429);
});

test("Page rendering, media and local requests do not consume the API quota", async () => {
  const limiter = { limit: () => assert.fail("Unexpected rate limit check") };
  const page = event("/prisvaljare/", limiter);
  await rateLimit(page);
  await rateLimit({ ...page, path: "/cms/static" });
  await rateLimit(event("/media/adinq_vit.svg", limiter));
  await rateLimit(event("/api/prices", limiter, null));
  await rateLimit(event("/api/prices", undefined));
  await rateLimit({ context: {}, path: "/api/prices" });
});
