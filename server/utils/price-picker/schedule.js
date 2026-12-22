import {
  activePlan,
  dailyViews,
  epoch,
  maxCampaignDays,
  rangeFor,
  monthsBetween,
  mergeIntervals,
  requireValid as check,
  shareRatio,
} from "#shared/price-picker/schedule.js";
import { intervalDays, intervalMonths, tvDays } from "./periods.js";

// Samma nyckeltal i kalkylen, offerten och kvittot. Två sidor på
// en storbildsskylt räknas som en fysisk skärm.
export function campaignMetrics(stores, selection) {
  let screens = 0,
    weekly = 0,
    missing = 0,
    views = 0;
  for (const store of stores) {
    const double =
      store.mediaType.startsWith("storbild_") && store.screens === 2;
    screens += double ? 1 : store.screens || 1;
    weekly += store.footfall || 0;
    if (!store.footfall) missing++;
    views += dailyViews(store, selection);
  }
  return { screens, monthly: Math.round(weekly * 4.33), missing, views };
}

export function validateOptions(stores, s, role) {
  const byId = new Map(stores.map((x) => [x.id, x]));
  for (const field of [
    "schedules",
    "tiers",
    "shares",
    "signTotals",
    "signPercent",
  ]) {
    const map = s[field];
    if (map === undefined) continue;
    check(map && typeof map === "object" && !Array.isArray(map));
    for (const [id, v] of Object.entries(map)) {
      const store = byId.get(id);
      check(store && !s.willysDays && ["sales", "admin"].includes(role));
      if (field === "tiers")
        check(
          (store.mediaType === "storbild_led"
            ? ["auto", 1, 4, 10, 12, 20, 26, 52]
            : ["auto", 1, 3, 6, 12]
          ).includes(v) && store.mediaType !== "storbild_offert",
        );
      if (field === "shares") {
        check(store.mediaType === "storbild_led");
        shareRatio(store, s);
      }
      if (field === "signTotals" || field === "signPercent") {
        check(role === "admin" && store.mediaType === "storbild_offert");
        if (field === "signTotals")
          check(
            Number.isSafeInteger(v) && v >= 0 && s.unitPrices?.[id] == null,
          );
        else check(Number.isFinite(v) && v >= 0.1 && v <= 100);
      }
      if (field === "schedules")
        check(
          v &&
            typeof v.mode === "string" &&
            store.mediaType !== "storbild_offert",
        );
    }
  }
  // LED and indoor screens can rotate together but use different price tables.
  const rotations = new Map();
  for (const [id, cfg] of Object.entries(s.schedules ?? {}))
    if (cfg.mode === "rotation") {
      check(
        cfg.annualTier === undefined || typeof cfg.annualTier === "boolean",
      );
      const start = epoch(rangeFor(byId.get(id).mediaType, s).start);
      const g = rotations.get(cfg.group) ?? {
        start,
        every: cfg.every,
        offsets: new Set(),
      };
      check(g.every === cfg.every && !g.offsets.has(cfg.offset));
      check(
        (start - g.start) % g.every === 0,
        "Välj samma startdatum för LED och inomhusskärmar eller flytta starten med hela varv i dagväxlingen.",
      );
      g.offsets.add(cfg.offset);
      rotations.set(cfg.group, g);
    }
  for (const g of rotations.values())
    check(
      g.offsets.size === g.every,
      "Välj alla i dagväxlingen igen eller återställ schemat.",
    );
  for (const [key, allowed] of [
    ["discountLabel", role === "sales" || role === "admin"],
    ["offerLabel", role === "admin"],
  ]) {
    if (s[key] != null)
      check(
        allowed &&
          typeof s[key] === "string" &&
          s[key].length <= 80 &&
          !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s[key]),
      );
  }
  if (s.willysDates != null || s.willysWeeks != null) {
    check(
      !!s.willysDays &&
        s.willysDates != null &&
        (s.willysWeeks == null || typeof s.willysWeeks === "boolean"),
    );
    rangeFor("butikstv", s);
  }
  if (s.indoorStart != null) {
    check(stores.some((x) => x.mediaType === "golftv"));
    rangeFor("golftv", s);
  }
  if (s.ledEnd != null)
    check(stores.some((x) => x.mediaType.startsWith("storbild_")));
}

// Samla dagar med samma aktiva delperioder så att t.ex. ett återkommande
// veckoschema bara behöver prissättas en gång per kombination av platser.
function concurrentPeriods(entries, tv, first, last) {
  const calendar = Array.from({ length: last - first + 1 }, () => []);
  const continuous = [];
  const spans = [];
  for (const entry of entries) {
    const { plan } = entry;
    for (const [a, b] of plan.intervals) {
      const days = b - a + 1;
      // Behåll platsens hela månadspris även när andra platser börjar
      // eller slutar mitt i månaden. Fördela det först efter rangordning.
      const units = !tv
        ? days / 7
        : !entry.custom || (plan.intervals.length === 1 && days <= 366)
          ? tvDays(days).months
          : monthsBetween(a, b);
      entry.units += units;
      const index = spans.length;
      spans.push({ entry, days, units });
      if (!plan.active && a === first && b === last) {
        // Platser som alltid visas behöver inte kopieras till varje dag.
        continuous.push(index);
      } else if (plan.active) {
        for (const day of plan.active) calendar[day - first].push(index);
      } else {
        for (let day = a; day <= b; day++) calendar[day - first].push(index);
      }
    }
  }
  const groups = new Map();
  for (const indices of calendar) {
    if (!indices.length && !continuous.length) continue;
    const key = indices.join(",");
    if (!groups.has(key))
      groups.set(key, {
        active: [...continuous, ...indices].map((i) => spans[i]),
        count: 0,
      });
    groups.get(key).count++;
  }
  return groups.values();
}

export function priceScheduled(stores, s, priceSlice) {
  const entries = stores.map((store) => {
    const config = s.schedules[store.id];
    const plan = activePlan(rangeFor(store.mediaType, s), config);
    const custom = config?.mode === "periods";
    return { store, plan, custom, total: 0, gross: 0, units: 0 };
  });
  const byId = new Map(entries.map((e) => [e.store.id, e]));
  const intervals = entries.flatMap((e) => e.plan.intervals);
  const union = mergeIntervals(intervals);
  const first = union[0][0],
    last = union.at(-1)[1];
  check(
    last - first < maxCampaignDays,
    "Delperioderna omfattar för många dagar.",
  );
  const tv = stores[0].mediaType === "butikstv";
  const days = intervalDays(union);
  const tier = tv ? tvDays(days).tier : days / 7;
  const months =
    tv && entries.some((entry) => entry.custom)
      ? days <= 366 && intervals.some(([a, b]) => a === first && b === last)
        ? tvDays(days).months
        : intervalMonths(union)
      : undefined;

  for (const { active, count } of concurrentPeriods(entries, tv, first, last)) {
    // Hela rotationsgruppen bestämmer platsens rang, men endast den
    // medlem som visas de aktuella dagarna debiteras.
    const selected = new Set(active.map(({ entry }) => entry));
    const rotations = new Set(
      active.map(({ entry }) => entry.plan.group).filter(Boolean),
    );
    // Behåll katalogordningen när flera LED-skärmar har samma vikt.
    const ranked = entries.filter(
      (e) => selected.has(e) || rotations.has(e.plan.group),
    );
    const lines = priceSlice(
      ranked.map((e) => e.store),
      { byId, units: 1, tier },
    );
    const rates = new Map(lines.map((line) => [line.store.id, line]));
    for (const { entry, days, units } of active) {
      const line = rates.get(entry.store.id);
      entry.line = line;
      entry.gross += (line.gross * units * count) / days;
      entry.total += (line.total * units * count) / days;
    }
  }
  const lines = entries.map(({ line, total, gross, plan, units }) => ({
    ...line,
    gross,
    total,
    unitPrice: Math.round(total / units),
    schedule: plan.label,
    activeDays: plan.count,
  }));
  return { lines, months };
}

export function rankedSlots(rows, slice, led = false) {
  const slots = [],
    groups = new Map();
  for (const row of rows) {
    const plan = slice?.byId.get(row.store.id)?.plan;
    const group = plan?.group;
    if (!group) {
      slots.push({
        rows: [row],
        rank: row.rankPrice,
        commission: !!row.store.hasCommission,
        id: String(row.store.id),
      });
      continue;
    }
    const slot = groups.get(group) ?? {
      rows: [],
      rank: 0,
      commission: false,
      id: "rot_" + group,
    };
    slot.rows.push(row);
    slot.rank = led
      ? Math.max(slot.rank, row.rankPrice)
      : slot.rank + plan.ratio * row.rankPrice;
    slot.commission ||= !!row.store.hasCommission;
    groups.set(group, slot);
  }
  slots.push(...groups.values());
  slots.sort(
    (a, b) =>
      b.rank - a.rank ||
      (led
        ? 0
        : Number(b.commission) - Number(a.commission) ||
          a.id.localeCompare(b.id, "sv")),
  );
  return new Map(
    slots.flatMap(({ rows }, idx) => rows.map((r) => [r.store.id, idx])),
  );
}
