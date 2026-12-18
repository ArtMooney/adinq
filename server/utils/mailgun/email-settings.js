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

export async function getEmailSettings(db, { requireRecipient = false } = {}) {
  const row = await db
    .select({ from: settings.emailFrom, to: settings.emailTo })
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
