import { turnstileConfig } from "../utils/turnstile.js";

export default defineEventHandler((event) => {
  if (!event.context.cloudflare?.request || event.path.startsWith("/media/"))
    return;
  const { origin, hostname } = new URL(event.context.cloudflare.request.url);
  const local =
    import.meta.dev || ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  const config = useRuntimeConfig(event);
  config.public.turnstileSite = turnstileConfig(event).site || "";
  config.public.imageBaseUrl = local ? "/media" : `${origin}/media`;
});
