import { eq } from "drizzle-orm";
import { createError } from "h3";
import { settings } from "../../db/schema.ts";

export function validAddress(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(
      value,
    )
  );
}

export function getDevMailTo(config) {
  const inbox = config.devMailTo?.trim();
  if (inbox && !validAddress(inbox)) {
    throw createError({
      statusCode: 503,
      statusMessage: "Set NUXT_DEV_MAIL_TO to a single email address",
    });
  }
  return inbox;
}

export async function getEmailSettings(
  db,
  { requireRecipient = false, recipient = settings.emailTo } = {},
) {
  const row = await db
    .select({ from: settings.emailFrom, to: recipient })
    .from(settings)
    .where(eq(settings.id, 1))
    .get();

  const from = row?.from?.trim();
  if (!from || /[\r\n]/.test(from)) {
    throw createError({
      statusCode: 503,
      statusMessage: "Email sender unavailable",
    });
  }
  const to = row.to.trim();
  if (requireRecipient && !validAddress(to)) {
    throw createError({
      statusCode: 503,
      statusMessage: "Email recipient unavailable",
    });
  }
  return { from, to };
}
