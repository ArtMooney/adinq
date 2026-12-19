import { createError, defineEventHandler } from "h3";

// Only these site assets and the CMS image directory are public.
const siteFiles = new Set([
  "adinq_vit.svg",
  "adinq-presentation-poster.webp",
  "air-balloons-on-blue-sky.jpg",
  "background-bricks-flowers.jpg",
  "background-bricks.jpg",
  "camera-at-ocean-shore.jpg",
  "city-stockholm.jpg",
  "creditsafe-adinq.png",
  "crowd-at-concert.jpg",
  "flat-clouds.png",
  "gasell-logo-inv-2024.png",
  "grocery-shopping.jpg",
  "hands-holding-each-others-arms.jpg",
  "high-traffic-roads-gothenburg-evening.jpg",
  "led-screen-gislaved-hq.jpg",
  "pins/coop.png",
  "pins/green.png",
  "pins/hemkop.png",
  "pins/ica.png",
  "pins/storbild.png",
  "pins/willys.png",
  "priser-handslag.jpg",
  "sky-full-of-stars.jpg",
  "slow-motion-crowd.mp4",
  "small-house-on-island.jpg",
  "underwater-light-streaks.jpg",
]);

const types = {
  avif: "image/avif",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  webp: "image/webp",
  mp4: "video/mp4",
};

function mediaKey(url) {
  const { pathname } = new URL(url);
  if (!pathname.startsWith("/media/")) return;
  const path = pathname.slice("/media/".length);
  if (siteFiles.has(path)) return path;
  if (!path.startsWith("cms-files/")) return;
  try {
    const key = decodeURIComponent(path);
    if (
      /^cms-files\/(?!\.)[^/\\\x00-\x1f\x7f]+\.(avif|gif|jpe?g|png|svg|webp)$/i.test(
        key,
      )
    )
      return key;
  } catch {
    // Invalid percent encoding is not an object key.
  }
}

// Request a single byte range from R2 so seeking never buffers the video.
function byteRange(headers) {
  if (headers.has("If-Range")) return;
  const match = /^bytes=(\d{0,15})-(\d{0,15})$/i.exec(headers.get("Range"));
  if (!match) return;
  const [, start, end] = match;
  if (!start) return end ? { suffix: Number(end) } : undefined;
  const offset = Number(start);
  if (!end) return { offset };
  if (Number(end) >= offset)
    return { offset, length: Number(end) - offset + 1 };
}

// R2 appends the numeric error code to the binding's error message.
async function readMedia(read) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await read();
    } catch (error) {
      if (!error?.message?.endsWith("(10043)")) throw error;
      if (attempt === 3) {
        throw createError({
          statusCode: 503,
          statusMessage: "Media temporarily unavailable",
          cause: error,
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** attempt));
    }
  }
}

export default defineEventHandler(async (event) => {
  const { request, env } = event.context.cloudflare;
  // Nitro's local Cloudflare proxy creates a GET request without headers.
  const head = event.method === "HEAD";
  if (!head && event.method !== "GET")
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });

  const key = mediaKey(request.url);
  if (!key) return new Response(null, { status: 404 });

  const bucket = env.FILES;
  const range = head ? undefined : byteRange(event.headers);
  let object;
  try {
    object = await readMedia(() =>
      head ? bucket.head(key) : bucket.get(key, { range }),
    );
  } catch (error) {
    if (!range || error.statusCode === 503) throw error;
    const info = await readMedia(() => bucket.head(key));
    if (!info) return new Response(null, { status: 404 });
    // Only translate out-of-bounds requests. Other R2 failures must surface.
    if (!(range.offset >= info.size || range.suffix === 0 || info.size === 0))
      throw error;
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${info.size}` },
    });
  }
  if (!object) return new Response(null, { status: 404 });

  const headers = new Headers({
    "Content-Type": types[key.split(".").pop().toLowerCase()],
    "Cache-Control": "public, max-age=3600",
    "Accept-Ranges": "bytes",
    ETag: object.httpEtag,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  });
  if (event.headers.get("If-None-Match") === object.httpEtag) {
    await object.body?.cancel();
    return new Response(null, { status: 304, headers });
  }

  const { offset, length } = object.range ?? {};
  const partial = range && length > 0;
  if (partial) {
    headers.set(
      "Content-Range",
      `bytes ${offset}-${offset + length - 1}/${object.size}`,
    );
  }
  headers.set("Content-Length", String(partial ? length : object.size));
  return new Response(head ? null : object.body, {
    status: partial ? 206 : 200,
    headers,
  });
});
