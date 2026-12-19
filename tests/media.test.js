import assert from "node:assert/strict";
import test from "node:test";
import adinq from "../app/providers/adinq.js";
import media from "../server/handlers/media.js";

test("Local images use /media directly while deployed images use Weserv", () => {
  const image = (base, src) =>
    adinq().getImage(
      src,
      { modifiers: { width: 120 } },
      {
        options: { runtimeConfig: { public: { imageBaseUrl: base } } },
      },
    ).url;
  assert.equal(image("/media", "/adinq_vit.svg"), "/media/adinq_vit.svg");
  assert.equal(
    image("/media", "/media/cms-files/test.jpg"),
    "/media/cms-files/test.jpg",
  );
  const remote = new URL(
    image("https://preview.example/media", "/adinq_vit.svg"),
  );
  assert.equal(remote.hostname, "wsrv.nl");
  assert.equal(
    remote.searchParams.get("url"),
    "https://preview.example/media/adinq_vit.svg",
  );
  assert.equal(remote.searchParams.get("w"), "120");
});

function request(path, files, options) {
  const request = new Request(`https://preview.example/media/${path}`);
  return media({
    method: options?.method ?? "GET",
    headers: new Headers(options?.headers),
    context: { cloudflare: { request, env: { FILES: files } } },
  });
}

const metadata = { size: 10, httpEtag: '"example"' };

test("Worker media serves site files and decodes CMS image names once", async () => {
  for (const [path, key, type] of [
    ["adinq_vit.svg", "adinq_vit.svg", "image/svg+xml"],
    ["pins/ica.png", "pins/ica.png", "image/png"],
    ["cms-files/Bl%C3%A5%20skylt.JPG", "cms-files/Blå skylt.JPG", "image/jpeg"],
  ]) {
    const response = await request(path, {
      get(name) {
        assert.equal(name, key);
        return { ...metadata, body: new Response("abcdefghij").body };
      },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), type);
    assert.equal(response.headers.get("etag"), metadata.httpEtag);
    assert.match(response.headers.get("content-security-policy"), /sandbox/);
    assert.equal(await response.text(), "abcdefghij");
  }
});

test("Private keys, malformed paths and writes never reach the bucket", async () => {
  for (const path of [
    "other.jpg",
    "private/photo.png",
    "CMS-FILES/photo.png",
    "cms-files/.hidden.png",
    "cms-files/other%2Fphoto.png",
    "cms-files/%5Cphoto.png",
    "cms-files/%FF.png",
    "cms-files/test.html",
  ]) {
    assert.equal((await request(path, {})).status, 404, path);
  }
  for (const method of ["DELETE", "PUT", "POST"]) {
    assert.equal((await request("adinq_vit.svg", {}, { method })).status, 405);
  }
  assert.equal(
    (await request("pins/ica.png", { get: () => null })).status,
    404,
  );
});

test("A temporary R2 outage retries the same image read", async () => {
  let attempts = 0;
  const response = await request("priser-handslag.jpg", {
    async get(key) {
      assert.equal(key, "priser-handslag.jpg");
      if (++attempts === 1) throw new Error("get: unavailable (10043)");
      return { ...metadata, body: new Response("abcdefghij").body };
    },
  });
  assert.equal(attempts, 2);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "abcdefghij");
});

test("Persistent R2 outages stop after three retries without probing a range", async () => {
  let attempts = 0;
  await assert.rejects(
    request(
      "slow-motion-crowd.mp4",
      {
        get() {
          attempts++;
          throw new Error("get: unavailable (10043)");
        },
      },
      { headers: { Range: "bytes=0-9" } },
    ),
    { statusCode: 503 },
  );
  assert.equal(attempts, 4);
});

test("Missing images and other R2 errors are never retried", async () => {
  let attempts = 0;
  const files = {
    head() {
      if (++attempts === 1) return null;
      throw new Error("head: invalid metadata (10012)");
    },
  };
  const head = () => request("adinq_vit.svg", files, { method: "HEAD" });
  assert.equal((await head()).status, 404);
  await assert.rejects(head(), /invalid metadata/);
  assert.equal(attempts, 2);
});

test("HEAD and conditional requests return metadata without a body", async () => {
  const files = { head: () => metadata };
  const response = await request("adinq_vit.svg", files, { method: "HEAD" });
  assert.equal(response.body, null);
  assert.equal(response.headers.get("content-length"), "10");
  const cached = await request("adinq_vit.svg", files, {
    method: "HEAD",
    headers: { "If-None-Match": metadata.httpEtag },
  });
  assert.equal(cached.status, 304);
});

test("Video seeks request only the required bytes from R2", async () => {
  const path = "slow-motion-crowd.mp4";
  const response = await request(
    path,
    {
      get(key, { range }) {
        assert.equal(key, path);
        assert.deepEqual(range, { offset: 2, length: 4 });
        return { ...metadata, range, body: new Response("cdef").body };
      },
    },
    { headers: { Range: "bytes=2-5" } },
  );
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-range"), "bytes 2-5/10");
  assert.equal(await response.text(), "cdef");

  const failure = {
    head: () => metadata,
    get() {
      throw new Error("R2 read failed");
    },
  };
  const invalid = await request(path, failure, {
    headers: { Range: "bytes=10-" },
  });
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get("content-range"), "bytes */10");
  await assert.rejects(
    request(path, failure, { headers: { Range: "bytes=4-" } }),
    /R2 read failed/,
  );
});
