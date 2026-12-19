export default defineEventHandler((event) => {
  if (!event.context.cloudflare?.request || event.path.startsWith("/media/"))
    return;
  const { origin, hostname } = new URL(event.context.cloudflare.request.url);
  const local =
    import.meta.dev || ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  useRuntimeConfig(event).public.imageBaseUrl = local
    ? "/media"
    : `${origin}/media`;
});
