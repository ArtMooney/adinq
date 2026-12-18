import assert from "node:assert/strict";
import test from "node:test";
import media from "../server/handlers/media.js";

function request(path, files, options) {
  const request = new Request(`https://preview.example/media/${path}`, options);
  return media({ context: { cloudflare: { request, env: { FILES: files } } } });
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
