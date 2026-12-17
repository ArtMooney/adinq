import {
  pickerIdentity,
  pickerRequest,
} from "~~/server/utils/price-picker/access";
import { loadPicker } from "~~/server/utils/price-picker/catalog";
import { pickerHash } from "~~/server/utils/price-picker/hash";
import { sql } from "drizzle-orm";
export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const identity = await pickerIdentity(event, db);
  if (identity.role !== "admin") throw createError({ statusCode: 403 });
  const key = await pickerHash("price-picker-history:" + identity.email);
  const { id, amount, mode, percent, weeks, action } =
    (await readBody(event)) ?? {};
  if (typeof id !== "string" || !["read", "save"].includes(action))
    throw createError({ statusCode: 400 });
  const { stores } = await loadPicker(db, identity.role, {
    flow: "storbild",
    ids: [id],
  });
  if (stores.storbild[0]?.mediaType !== "storbild_offert")
    throw createError({ statusCode: 400 });
  if (action === "save") {
    if (
      !["unitPrices", "signTotals"].includes(mode) ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      (weeks != null &&
        (!Number.isFinite(weeks) || weeks <= 0 || weeks > 365 / 7)) ||
      (percent != null &&
        (!Number.isFinite(percent) || percent < 0.1 || percent > 100))
    )
      throw createError({ statusCode: 400 });
    await db.run(
      sql`INSERT INTO price_picker_sign_history(staff_key,location,amount,mode,percent,weeks,saved_at) VALUES(${key},${id},${amount},${mode},${percent ?? null},${mode === "signTotals" ? (weeks ?? null) : null},${Date.now()})`,
    );
    await db.run(
      sql`DELETE FROM price_picker_sign_history WHERE staff_key=${key} AND location=${id} AND id NOT IN (SELECT id FROM price_picker_sign_history WHERE staff_key=${key} AND location=${id} ORDER BY id DESC LIMIT 20)`,
    );
  }
  return db.all(
    sql`SELECT amount,mode,percent,weeks,saved_at AS savedAt FROM price_picker_sign_history WHERE staff_key=${key} AND location=${id} ORDER BY id DESC LIMIT 20`,
  );
});
