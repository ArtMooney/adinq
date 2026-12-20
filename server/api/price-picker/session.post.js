import { pickerHash } from "~~/server/utils/price-picker/hash";
import { pickerCodeLifetime } from "~~/server/utils/price-picker/expiry";
import { and, eq, gt, lt, sql, inArray } from "drizzle-orm";
import {
  price_picker_sessions as sessions,
  price_picker_staff as staff,
} from "~~/server/db/schema";
import {
  pickerRequest,
  pickerCookie,
  pickerCookieOptions,
} from "~~/server/utils/price-picker/access";
import { getEmailSettings } from "~~/server/utils/mailgun/email-settings";
import { sendEmail } from "~~/server/utils/mailgun/send-email";

export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const body = await readBody(event);
  if (body?.action === "logout") {
    const token = getCookie(event, pickerCookie);
    if (token)
      await db
        .delete(sessions)
        .where(eq(sessions.tokenHash, await pickerHash(token)));
    deleteCookie(event, pickerCookie, { path: pickerCookieOptions.path });
    return { ok: true };
  }

  const input = body?.email;
  if (
    typeof input !== "string" ||
    input.length > 254 ||
    !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(input)
  ) {
    throw createError({ statusCode: 400 });
  }
  const user = await db
    .select({ email: staff.email })
    .from(staff)
    .where(
      and(
        sql`lower(${staff.email}) = ${input.toLowerCase()}`,
        inArray(staff.role, ["Säljare", "Administratör"]),
      ),
    )
    .get();
  const now = Date.now();
  if (body.action === "request") {
    const { from: emailFrom } = await getEmailSettings(db);
    if (user) {
      const code = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
      const fields = {
        codeHash: await pickerHash(code),
        requestedAt: now,
        attempts: 0,
      };
      const saved = await db
        .insert(sessions)
        .values({ email: user.email, ...fields })
        .onConflictDoUpdate({
          target: sessions.email,
          set: fields,
          setWhere: lt(sessions.requestedAt, now - 120_000),
        })
        .returning({ email: sessions.email })
        .get();
      if (saved) {
        const config = useRuntimeConfig(event);
        const delivery = sendEmail(
          emailFrom,
          saved.email,
          "Inloggning i ADinQ:s prisväljare",
          `Din engångskod är ${code}. Den gäller i 10 minuter. Om du inte har begärt koden kan du bortse från mejlet.`,
          config,
        ).catch(() =>
          console.error("Kunde inte leverera prisväljarens engångskod."),
        );
        event.waitUntil(delivery);
      }
    }
    return { ok: true };
  }

  if (
    body.action !== "login" ||
    typeof body.code !== "string" ||
    body.code.length > 24
  ) {
    throw createError({ statusCode: 400 });
  }
  const denied = createError({
    statusCode: 401,
    statusMessage: "Invalid or expired code",
  });
  if (!user) throw denied;
  // Claim one attempt atomically. Only one request may redeem a valid code.
  const attempt = await db
    .update(sessions)
    .set({ attempts: sql`${sessions.attempts} + 1` })
    .where(
      and(
        eq(sessions.email, user.email),
        lt(sessions.attempts, 5),
        gt(sessions.requestedAt, now - pickerCodeLifetime),
      ),
    )
    .returning({ codeHash: sessions.codeHash })
    .get();
  if (
    !attempt?.codeHash ||
    attempt.codeHash !== (await pickerHash(body.code.trim().toLowerCase()))
  )
    throw denied;
  const token = crypto.randomUUID() + crypto.randomUUID();
  const saved = await db
    .update(sessions)
    .set({
      codeHash: null,
      tokenHash: await pickerHash(token),
      expiresAt: now + pickerCookieOptions.maxAge * 1000,
    })
    .where(
      and(
        eq(sessions.email, user.email),
        eq(sessions.codeHash, attempt.codeHash),
      ),
    )
    .returning({ email: sessions.email })
    .get();
  if (!saved) throw denied;
  setCookie(event, pickerCookie, token, pickerCookieOptions);
  return { ok: true };
});
