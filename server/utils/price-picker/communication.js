import { createError } from "h3";
import {
  getDevMailTo,
  getEmailSettings,
  validAddress,
} from "../mailgun/email-settings.js";
import { sendEmail } from "../mailgun/send-email.js";

export function mailConfig(event) {
  const config = useRuntimeConfig(event);
  const env = event.context.cloudflare.env;
  return {
    ...config,
    cmsSessionPassword:
      env.NUXT_CMS_SESSION_PASSWORD ?? config.cmsSessionPassword,
    pickerTurnstileSecret:
      env.NUXT_PICKER_TURNSTILE_SECRET ?? config.pickerTurnstileSecret,
    pickerTurnstileSite:
      env.NUXT_PICKER_TURNSTILE_SITE ?? config.pickerTurnstileSite,
  };
}
export function clientIp(event) {
  return (
    event.context.cloudflare?.request?.headers?.get("cf-connecting-ip") ||
    "local"
  );
}
export async function verifyChallenge(event, token, config) {
  const { pickerTurnstileSecret: secret, pickerTurnstileSite: site } = config;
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
      result.action === "price_picker" &&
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

export function safeField(value, max = 100, required = false) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value) ||
    (required && !value.trim())
  )
    throw createError({
      statusCode: 400,
      message: "Kontrollera kontaktuppgifterna.",
    });
  return value.trim();
}
export async function deliveryConfig(db, config, options) {
  return {
    ...(await getEmailSettings(db, options)),
    mailgunApiKey: config.mailgunApiKey,
    // Validate before reserving a request or consuming a one-time copy.
    devMailTo: getDevMailTo(config),
  };
}

export async function deliver(mail, to, subject, text, replyTo) {
  if (!mail.mailgunApiKey || !to) return false;
  return sendEmail(
    mail.from,
    to,
    subject,
    text,
    mail,
    validAddress(replyTo) ? replyTo : undefined,
  )
    .then((response) => Boolean(response?.id))
    .catch(() => false);
}
export async function requireDelivery(...args) {
  if (!(await deliver(...args)))
    throw createError({
      statusCode: 502,
      message:
        "Det gick inte att bekräfta leveransen. Försök igen om en stund.",
    });
}
