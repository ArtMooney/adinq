import { eq } from "drizzle-orm";
import { createError } from "h3";
import { settings } from "../../db/schema.ts";

export async function getEmailFrom(db) {
  const row = await db
    .select({ emailFrom: settings.emailFrom })
    .from(settings)
    .where(eq(settings.id, 1))
    .get();

  const from = row?.emailFrom?.trim();
  if (!from || /[\r\n]/.test(from)) {
    throw createError({
      statusCode: 503,
      statusMessage: "Email sender unavailable",
    });
  }
  return from;
}
