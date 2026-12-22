import {
  isPartner,
  maxCampaignDays,
  activePlan,
  activeNumbers,
  shareRatio,
  tvShareRatio,
  epoch,
  rangeFor,
  screenWeeks,
  dateAt,
} from "#shared/price-picker/schedule.js";
import { sql } from "drizzle-orm";
import { periodDays } from "./periods.js";
import { maxFilmSeconds } from "./pricing.js";

// The location list needs a period before a first store has been selected.
export function occupancyPeriod(flow, selection) {
  const tv = flow === "butikstv";
  const { start, end, seconds, months, willysDays, halfSov } = selection;
  if (selection.willysDates != null && (!tv || !willysDays))
    throw new RangeError();
  if (tv) {
    if (
      !Number.isFinite(seconds) ||
      seconds < 5 ||
      seconds > 20 ||
      seconds % 0.5
    )
      throw new RangeError();
    if (willysDays != null) {
      if (
        !Number.isInteger(willysDays) ||
        willysDays < 1 ||
        willysDays > maxCampaignDays ||
        end ||
        seconds > 15
      )
        throw new RangeError();
    } else if (!end && ![1, 3, 6, 12].includes(months)) throw new RangeError();
  } else {
    screenWeeks(selection);
    if (halfSov != null && typeof halfSov !== "boolean") throw new RangeError();
  }
  const range = rangeFor(tv ? "butikstv" : "storbild_led", selection);
  return {
    ...range,
    days: selection.willysDates?.length ?? periodDays(start, range.end),
  };
}

function playerCodes(store) {
  if (
    store.mediaType !== "butikstv" &&
    !(
      store.mediaType === "storbild_led" &&
      store.loopSeconds > 0 &&
      store.spotLength > 0
    )
  )
    return [];
  return store.playerId?.match(/(?:ADQPLY|AQVPLY)\d+/g) || [];
}

// Aggregate inside D1. For a location with several players, take the highest
// utilization for each day before calculating the period average.
async function dailyStats(db, players, period, today, masks) {
  return db.all(sql`
    WITH daily AS (
      SELECT m.key AS id, d.key AS date, MAX(d.value) AS pct, mask.value AS mask
      FROM json_each(${JSON.stringify(players)}) AS m
      CROSS JOIN json_each(m.value) AS code
      JOIN price_picker_player_occupancy AS p ON p.player_id = code.value
      LEFT JOIN json_each(${JSON.stringify(masks)}) AS mask ON mask.key=m.key
      LEFT JOIN json_each(p.days) AS d
        ON d.key = ${today} OR d.key BETWEEN ${period.start} AND ${period.end}
      GROUP BY m.key, d.key
    )
    SELECT id, MAX(CASE WHEN date = ${today} THEN pct END) AS today,
           COUNT(active) AS days, AVG(active) AS average, MAX(active) AS peak
    FROM (
      SELECT *, CASE WHEN date BETWEEN ${period.start} AND ${period.end} AND (mask IS NULL OR substr(mask,1+CAST(julianday(date)-julianday(${period.start}) AS INTEGER),1)='1') THEN pct END AS active
      FROM daily
    ) GROUP BY id
  `);
}

const round = (n) => Math.round(n * 10) / 10;

export function occupancyStats(store, base, selection, role, tvRatio = 1) {
  const tv = store.mediaType === "butikstv";
  const loop =
    store.loopSeconds || (store.playerId.includes("AQVPLY") ? 120 : 300);
  const seconds = tv
    ? Math.min(selection.seconds, maxFilmSeconds([store], role)) * tvRatio
    : store.spotLength * shareRatio(store, selection);
  const added = (seconds * 100) / loop;
  const today = base.today;
  const peak = base.peak + added;
  const average = base.average + added;
  const over = base.days > 0 && peak > 100;
  return {
    today: today == null ? null : round(today),
    days: base.days,
    loop,
    added: Math.round(added * 100) / 100,
    averageBase: base.days ? round(base.average) : null,
    peakBase: base.days ? round(base.peak) : null,
    average: base.days ? round(average) : null,
    peak: base.days ? round(peak) : null,
    over,
    ...(!tv || role === "admin"
      ? { low: base.days > 0 && peak < 80 && average < 30 }
      : {}),
    color: over
      ? "red"
      : today == null
        ? "gray"
        : today >= 80
          ? "orange"
          : today >= 30
            ? "green"
            : "blue",
  };
}

export async function readOccupancy(
  db,
  stores,
  period,
  selection,
  role,
  tvLoop,
) {
  const tvRatio = tvShareRatio(selection, tvLoop);
  const players = {};
  const rows = {};
  for (const store of stores) {
    if (isPartner(store)) {
      rows[store.id] = { external: "Extern (PP)" };
      continue;
    }
    const codes = playerCodes(store);
    if (codes.length) players[store.id] = codes;
  }
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
  const masks = {},
    counts = {},
    periodLabels = new Map(),
    daysById = new Map();
  let first = epoch(period.start),
    last = epoch(period.end);
  const nationalDays = selection.willysDates?.map(epoch);
  for (const id of Object.keys(players)) {
    const schedule = selection.schedules?.[id];
    if (!schedule && !selection.willysDates) continue;
    const plan = nationalDays ? null : activePlan(period, schedule);
    if (schedule?.mode === "periods" && plan) periodLabels.set(id, plan.label);
    const days = nationalDays ?? activeNumbers(plan);
    daysById.set(id, days);
    first = Math.min(first, ...days);
    last = Math.max(last, ...days);
  }
  if (last - first >= maxCampaignDays) throw new RangeError();
  for (const id of Object.keys(players)) {
    const days = daysById.get(id);
    if (!days && first === epoch(period.start) && last === epoch(period.end))
      continue;
    const mask = Array(last - first + 1).fill("0");
    if (days) for (const d of days) mask[d - first] = "1";
    else
      mask.fill(
        "1",
        epoch(period.start) - first,
        epoch(period.end) - first + 1,
      );
    masks[id] = mask.join("");
    counts[id] = days?.length ?? period.days;
  }
  const bases = await dailyStats(
    db,
    players,
    { start: dateAt(first), end: dateAt(last) },
    today,
    masks,
  );
  const byId = new Map(stores.map((s) => [s.id, s]));
  for (const base of bases)
    rows[base.id] = {
      ...occupancyStats(byId.get(base.id), base, selection, role, tvRatio),
      ...(counts[base.id] ? { activeDays: counts[base.id] } : {}),
      ...(periodLabels.has(base.id)
        ? { periods: periodLabels.get(base.id) }
        : {}),
    };
  return rows;
}
