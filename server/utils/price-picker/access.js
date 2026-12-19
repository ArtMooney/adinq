import {
  formatSwedishPhone,
  validPhone,
} from "#shared/price-picker/contact.js";
import { pickerHash } from "./hash";
import { and, eq, gt } from "drizzle-orm";
import { useDrizzle } from "~~/server/db/client";
import {
  price_picker_sessions as sessions,
  price_picker_staff as staff,
} from "~~/server/db/schema";
import { requireSameOrigin } from "../require-same-origin.js";

export const pickerCookie = "adinq-picker";
export const pickerCookieOptions = {
  path: "/api/price-picker",
  httpOnly: true,
  sameSite: "strict",
  secure: !import.meta.dev,
  maxAge: 8 * 60 * 60,
};

export async function pickerRequest(event) {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const headers = getHeaders(event);
  requireSameOrigin(event, headers);
  if (event.method === "POST") {
    if (headers["content-type"]?.split(";")[0] !== "application/json")
      throw createError({ statusCode: 415 });
    const length = Number(headers["content-length"]);
    if (!Number.isSafeInteger(length) || length < 1 || length > 262_144)
      throw createError({ statusCode: 413 });
  }
  return useDrizzle(event.context.cloudflare.env.DB);
}

export async function pickerIdentity(event, db) {
  const token = getCookie(event, pickerCookie);
  if (!token) return { role: "customer" };
  const user = await db
    .select({
      role: staff.role,
      name: staff.title,
      email: staff.email,
      phone: staff.phone,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(staff, eq(staff.email, sessions.email))
    .where(
      and(
        eq(sessions.tokenHash, await pickerHash(token)),
        gt(sessions.expiresAt, Date.now()),
      ),
    )
    .get();
  if (!["Administratör", "Säljare"].includes(user?.role))
    return { role: "customer" };
  return {
    role: user.role === "Administratör" ? "admin" : "sales",
    email: user.email,
    name: user.name,
    phone: validPhone(user.phone) ? formatSwedishPhone(user.phone) : "",
    sessionRemaining: user.expiresAt - Date.now(),
  };
}
