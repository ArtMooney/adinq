export default defineEventHandler((event) => {
  // Weserv needs an externally reachable origin, including on branch previews.
  if (!event.context.cloudflare?.request || event.path.startsWith("/media/"))
    return;
  const { origin, hostname } = new URL(event.context.cloudflare.request.url);
  if (["localhost", "127.0.0.1", "[::1]"].includes(hostname)) return;

  useRuntimeConfig(event).public.imageBaseUrl = `${origin}/media`;
});
