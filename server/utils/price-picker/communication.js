import { createError } from "h3";
import {
  getDevMailTo,
  getEmailSettings,
  validAddress,
} from "../mailgun/email-settings.js";
import { sendEmail } from "../mailgun/send-email.js";

export function pickerConfig(event) {
  const config = useRuntimeConfig(event);
  const env = event.context.cloudflare.env;
  return {
    ...config,
    pickerSecret: env.NUXT_PICKER_SECRET ?? config.pickerSecret,
  };
}
export function clientIp(event) {
  return (
    event.context.cloudflare?.request?.headers?.get("cf-connecting-ip") ||
    "local"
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
