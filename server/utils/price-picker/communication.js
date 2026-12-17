import { createError } from "h3";
import { validPhone } from "#shared/price-picker/contact.js";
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

export function sellerContact(identity, phone) {
  if (identity.role === "customer" || !phone) return identity;
  if (!validPhone(phone))
    throw createError({
      statusCode: 400,
      message: "Kontrollera säljarens telefonnummer.",
    });
  return { ...identity, phone };
}

export function validAddress(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(
      value,
    )
  );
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
export async function deliver(config, to, subject, text, replyTo) {
  if (!config.emailFrom || !config.mailgunApiKey || !to) return false;
  return sendEmail(
    config.emailFrom,
    to,
    subject,
    text,
    config.mailgunApiKey,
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
