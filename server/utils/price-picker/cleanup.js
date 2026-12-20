import { and, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import {
  cmsAuthAttempts,
  price_picker_offers as offers,
  price_picker_requests as requests,
  price_picker_sessions as sessions,
  price_picker_sign_history as history,
  price_picker_staff as staff,
} from "~~/server/db/schema";
import { pickerCodeLifetime, pickerRequestWindow } from "./expiry.js";
import { pickerHistoryKey } from "./hash.js";

export async function cleanupPickerData(db, now = Date.now()) {
  // Keep history through temporary role changes. Only removal invalidates a key.
  const accounts = await db.select({ email: staff.email }).from(staff).all();
  const keys = await Promise.all(
    accounts.map(({ email }) => pickerHistoryKey(email)),
  );
  const codeExpired = lte(sessions.requestedAt, now - pickerCodeLifetime);
  const sessionExpired = lte(sessions.expiresAt, now);

  await db.batch([
    db.delete(offers).where(lte(offers.expiresAt, now)),
    db
      .delete(requests)
      .where(lte(requests.createdAt, now - pickerRequestWindow)),
    db.delete(cmsAuthAttempts).where(lte(cmsAuthAttempts.expiresAt, now)),

    // A code request reuses the same row without ending an existing session.
    db
      .delete(sessions)
      .where(and(codeExpired, or(isNull(sessions.expiresAt), sessionExpired))),
    db
      .update(sessions)
      .set({ codeHash: null, attempts: 0 })
      .where(and(codeExpired, isNotNull(sessions.codeHash))),
    db
      .update(sessions)
      .set({ tokenHash: null, expiresAt: null })
      .where(sessionExpired),

    // Leave entries saved after the staff lookup for the next run.
    db.delete(history).where(
      and(
        lt(history.savedAt, now),
        or(
          sql`${history.staffKey} NOT IN (SELECT value FROM json_each(${JSON.stringify(keys)}))`,
          sql`NOT EXISTS (SELECT 1 FROM price_picker_locations
          WHERE flow = 'storbild' AND id = ${history.location})`,
        ),
      ),
    ),
  ]);
}
