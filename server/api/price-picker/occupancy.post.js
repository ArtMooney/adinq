import { eq } from "drizzle-orm";
import { price_picker_occupancy as occupancy } from "~~/server/db/schema";
import { pickerQuote } from "~~/server/utils/price-picker/quote";

// Only return peak utilization for the selected campaign. A snapshot can cover
// just part of the period, so include how many days could actually be checked.
export default defineEventHandler(async (event) => {
  const { db, identity, stores, quote, selection } = await pickerQuote(event);
  if (identity.role === "customer") throw createError({ statusCode: 403 });
  const snapshot = await db
    .select()
    .from(occupancy)
    .where(eq(occupancy.id, 1))
    .get();
  if (!snapshot) throw createError({ statusCode: 503 });
  const { updatedAt, players } = snapshot.data;
  const rows = {};
  for (const store of stores) {
    if (!store.loopSeconds) continue;
    const period =
      quote.periods[
        store.mediaType === "golftv" ? quote.periods.length - 1 : 0
      ];
    const codes = store.playerId.match(/(?:ADQPLY|AQVPLY)\d+/g) || [];
    const peaks = new Map();
    for (const code of codes) {
      for (const [date, value] of Object.entries(players[code] || {})) {
        if (date >= period.start && date <= period.end)
          peaks.set(date, Math.max(value, peaks.get(date) || 0));
      }
    }
    if (!peaks.size) continue;
    const seconds =
      store.mediaType === "butikstv"
        ? selection.seconds
        : store.spotLength * (selection.halfSov ? 0.5 : 1);
    const peak =
      Math.max(...peaks.values()) + (100 * seconds) / store.loopSeconds;
    rows[store.id] = { peak: Math.round(peak * 10) / 10, days: peaks.size };
  }
  return { updatedAt, rows };
});
