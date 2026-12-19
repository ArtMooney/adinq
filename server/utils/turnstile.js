import { createError } from "h3";

// Reuse the existing Worker bindings for all public forms.
export function turnstileConfig(event) {
  const config = useRuntimeConfig(event);
  const env = event.context.cloudflare?.env;
  return {
    site: env?.NUXT_PICKER_TURNSTILE_SITE ?? config.pickerTurnstileSite,
    secret: env?.NUXT_PICKER_TURNSTILE_SECRET ?? config.pickerTurnstileSecret,
  };
}

export async function verifyTurnstile(event, token, action) {
  const { site, secret } = turnstileConfig(event);
  if (!secret && !site) return;
  if (!secret || !site)
    throw createError({
      statusCode: 503,
      message: "Säkerhetskontrollen är inte konfigurerad.",
    });
  if (typeof token === "string" && token.length > 0 && token.length <= 2048) {
    const body = new URLSearchParams({ secret, response: token });
    const result = await $fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body, retry: 0, timeout: 10000 },
    ).catch(() => null);
    if (
      result?.success === true &&
      result.action === action &&
      result.hostname === new URL(event.context.cloudflare.request.url).hostname
    )
      return;
  }
  throw createError({
    statusCode: 400,
    message:
      "Säkerhetskontrollen misslyckades. Vänta tills den är klar och försök igen.",
  });
}
