import { sql } from "drizzle-orm";
import { campaignPeriods, periodDays } from "./periods.js";
import { maxFilmSeconds } from "./pricing.js";

// The location list needs a period before a first store has been selected.
export function occupancyPeriod(flow, selection) {
  const tv = flow === "butikstv";
  const { start, end, seconds, weeks, months, willysDays, halfSov } = selection;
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
        willysDays > 366 ||
        end ||
        seconds > 15
      )
        throw new RangeError();
    } else if (!end && ![1, 3, 6, 12].includes(months)) throw new RangeError();
  } else if (
    !Number.isInteger(weeks) ||
    weeks < 1 ||
    weeks > 52 ||
    (halfSov != null && typeof halfSov !== "boolean")
  )
    throw new RangeError();
  const [period] = campaignPeriods(
    [{ mediaType: tv ? "butikstv" : "storbild_led" }],
    tv ? { start, end, months, willysDays } : { start, weeks },
  );
  return { start, end: period.end, days: periodDays(start, period.end) };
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
async function dailyStats(db, players, period, today) {
  return db.all(sql`
    WITH daily AS (
      SELECT m.key AS id, d.key AS date, MAX(d.value) AS pct
      FROM json_each(${JSON.stringify(players)}) AS m
      CROSS JOIN json_each(m.value) AS code
      JOIN price_picker_player_occupancy AS p ON p.player_id = code.value
      LEFT JOIN json_each(p.days) AS d
        ON d.key = ${today} OR d.key BETWEEN ${period.start} AND ${period.end}
      GROUP BY m.key, d.key
    )
    SELECT id, MAX(CASE WHEN date = ${today} THEN pct END) AS today,
           COUNT(active) AS days, AVG(active) AS average, MAX(active) AS peak
    FROM (
      SELECT *, CASE WHEN date BETWEEN ${period.start} AND ${period.end} THEN pct END AS active
      FROM daily
    ) GROUP BY id
  `);
}

const round = (n) => Math.round(n * 10) / 10;

export function occupancyStats(store, base, selection, role) {
  const tv = store.mediaType === "butikstv";
  const loop =
    store.loopSeconds || (store.playerId.includes("AQVPLY") ? 120 : 300);
  const seconds = tv
    ? Math.min(selection.seconds, maxFilmSeconds([store], role))
    : store.spotLength * (selection.halfSov ? 0.5 : 1);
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
    low: base.days > 0 && peak < 80 && average < 30,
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

export async function readOccupancy(db, stores, period, selection, role) {
  const players = {};
  const rows = {};
  for (const store of stores) {
    if (
      /^pp\s*-/i.test(store.name) ||
      /power\s*picture/i.test(store.systemType)
    ) {
      rows[store.id] = { external: "Extern (PP)" };
      continue;
    }
    const codes = playerCodes(store);
    if (codes.length) players[store.id] = codes;
  }
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
  const bases = await dailyStats(db, players, period, today);
  const byId = new Map(stores.map((s) => [s.id, s]));
  for (const base of bases)
    rows[base.id] = occupancyStats(byId.get(base.id), base, selection, role);
  return rows;
}
