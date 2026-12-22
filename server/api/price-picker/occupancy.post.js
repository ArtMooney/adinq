import { and, asc, eq, sql } from "drizzle-orm";
import {
  price_picker_locations as locations,
  price_picker_player_occupancy as occupancy,
  price_picker_settings as settings,
  price_picker_rules as rules,
} from "~~/server/db/schema";
import {
  pickerIdentity,
  pickerRequest,
} from "~~/server/utils/price-picker/access";
import { selectedIds } from "~~/server/utils/price-picker/data";
import { canAccess } from "~~/server/utils/price-picker/pricing";
import {
  occupancyPeriod,
  readOccupancy,
} from "~~/server/utils/price-picker/occupancy";

export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const { role } = await pickerIdentity(event, db);
  if (!["sales", "admin"].includes(role))
    throw createError({ statusCode: 403 });

  const { flow, selection, ids } = (await readBody(event)) || {};
  if (
    !["butikstv", "storbild"].includes(flow) ||
    !selection ||
    (ids !== undefined &&
      (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")))
  )
    throw createError({ statusCode: 400 });
  if (
    selection.tvSov != null &&
    (role !== "admin" || flow !== "butikstv" || selection.willysDays)
  )
    throw createError({ statusCode: 403 });
  let period;
  try {
    period = occupancyPeriod(flow, selection);
  } catch (error) {
    if (error instanceof RangeError) throw createError({ statusCode: 400 });
    throw error;
  }

  const [[config], [snapshot], candidates, [loop] = []] = await db.batch([
    db
      .select({ channels: settings.channels })
      .from(settings)
      .orderBy(asc(settings.sortOrder), asc(settings.id))
      .limit(1),
    db.select({ updatedAt: occupancy.updatedAt }).from(occupancy).limit(1),
    db
      .select({
        id: locations.id,
        name: locations.name,
        salesOnly: locations.salesOnly,
        adminOnly: locations.adminOnly,
        mediaType: sql`json_extract(${locations.details}, '$.mediaType')`,
        playerId: sql`json_extract(${locations.details}, '$.playerId')`,
        systemType: sql`json_extract(${locations.details}, '$.systemType')`,
        loopSeconds: sql`json_extract(${locations.details}, '$.loopSeconds')`,
        spotLength: sql`json_extract(${locations.details}, '$.spotLength')`,
        maxLength: sql`json_extract(${locations.details}, '$.maxLength')`,
        publicMaxLength: sql`json_extract(${locations.details}, '$.publicMaxLength')`,
      })
      .from(locations)
      .where(
        and(eq(locations.flow, flow), ids && selectedIds(locations.id, ids)),
      ),
    ...(typeof selection.tvSov === "number"
      ? [
          db
            .select({ value: rules.value })
            .from(rules)
            .where(eq(rules.key, "butiksTvLoopSeconds")),
        ]
      : []),
  ]);
  const channel = flow === "butikstv" ? "Butiks-TV" : "Storbild";
  if (!["Båda", channel].includes(config?.channels))
    throw createError({ statusCode: 403 });
  const stores = candidates.filter((store) => canAccess(store, role));
  if (ids && ids.length !== stores.length)
    throw createError({ statusCode: 400 });
  if (!snapshot) throw createError({ statusCode: 503 });
  try {
    const rows = await readOccupancy(
      db,
      stores,
      period,
      selection,
      role,
      loop?.value,
    );
    return { updatedAt: snapshot.updatedAt, period, rows };
  } catch (error) {
    if (error instanceof RangeError) throw createError({ statusCode: 400 });
    throw error;
  }
});
