import { price_picker_player_occupancy as occupancy } from "~~/server/db/schema";
import { selectedIds } from "~~/server/utils/price-picker/data";
import { pickerQuote } from "~~/server/utils/price-picker/quote";

// Only return peak utilization for the selected campaign. A snapshot can cover
// just part of the period, so include how many days could actually be checked.
export default defineEventHandler(async (event) => {
  const { db, identity, stores, quote, selection } = await pickerQuote(event);
  if (identity.role === "customer") throw createError({ statusCode: 403 });
  const byStore = new Map(
    stores
      .filter((store) => store.loopSeconds)
      .map((store) => [
        store,
        store.playerId.match(/(?:ADQPLY|AQVPLY)\d+/g) || [],
      ]),
  );
  const ids = [...new Set([...byStore.values()].flat())];
  const [[snapshot], matches] = await db.batch([
    // Keep the sync timestamp even if no selected player has coverage.
    db.select({ updatedAt: occupancy.updatedAt }).from(occupancy).limit(1),
    db
      .select({ id: occupancy.playerId, days: occupancy.days })
      .from(occupancy)
      .where(selectedIds(occupancy.playerId, ids)),
  ]);
  if (!snapshot) throw createError({ statusCode: 503 });
  const { updatedAt } = snapshot;
  const players = new Map(matches.map(({ id, days }) => [id, days]));
  const rows = {};
  for (const [store, codes] of byStore) {
    const period =
      quote.periods[
        store.mediaType === "golftv" ? quote.periods.length - 1 : 0
      ];
    const peaks = new Map();
    for (const code of codes) {
      for (const [date, value] of Object.entries(players.get(code) || {})) {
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
