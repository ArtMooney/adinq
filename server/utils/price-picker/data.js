import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  price_picker_locations as locations,
  price_picker_materials as materials,
  price_picker_prices as prices,
  price_picker_rules as rules,
  price_picker_settings as settings,
} from "~~/server/db/schema";

// Bind the whole list once, including for campaigns with hundreds of locations.
export function selectedIds(column, ids) {
  return sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`;
}

function workbookRow({ sortOrder, details, ...fields }) {
  return { ...details, ...fields };
}

// The calculator expects the original rate cards, including package arrays
// and null duration rates. Only reconstruct the cards for the requested flow.
function buildPricing(ruleRows, priceRows) {
  const pricing = Object.fromEntries(
    ruleRows.map(({ key, value }) => [key, value]),
  );
  if (!pricing.rules) throw createError({ statusCode: 503 });
  for (const { category, rateCard, tier, rates } of priceRows) {
    const group = (pricing[category] ??= Object.create(null));
    const card = rateCard ? (group[rateCard] ??= Object.create(null)) : group;
    card[tier] = rates;
  }
  return pricing;
}

export async function readPickerData(db, { flow, ids, willys } = {}) {
  // A package must be validated against the full eligible chain, even if
  // a caller only sends a subset of its IDs.
  const locationFilter =
    flow &&
    and(
      eq(locations.flow, flow),
      willys ? undefined : selectedIds(locations.id, ids),
    );
  const priceFilter = !flow
    ? and(eq(prices.category, "willysRiks"), eq(prices.tier, "d1"))
    : flow === "storbild"
      ? eq(prices.category, "storbild")
      : willys
        ? eq(prices.category, "willysRiks")
        : inArray(prices.category, ["standardPrices", "specialPrices"]);

  // One consistent read, even while the next workbook is being imported.
  const [[config], locationRows, ruleRows, priceRows, materialRows = []] =
    await db.batch([
      db
        .select()
        .from(settings)
        .orderBy(asc(settings.sortOrder), asc(settings.id))
        .limit(1),
      db
        .select()
        .from(locations)
        .where(locationFilter)
        .orderBy(asc(locations.sortOrder)),
      db
        .select()
        .from(rules)
        .where(
          flow
            ? undefined
            : inArray(rules.key, [
                "rules",
                "campaigns",
                "butiksTvLoopSeconds",
                "roundingStep",
              ]),
        ),
      db.select().from(prices).where(priceFilter),
      ...(flow
        ? [
            db
              .select()
              .from(materials)
              .where(eq(materials.flow, flow))
              .orderBy(asc(materials.sortOrder)),
          ]
        : []),
    ]);
  const stores = { butikstv: [], storbild: [] };
  for (const { flow, ...row } of locationRows)
    stores[flow].push(workbookRow(row));
  return {
    config,
    stores,
    pricing: buildPricing(ruleRows, priceRows),
    materials: materialRows.map(workbookRow),
  };
}
