import {
  activePlan,
  maxCampaignDays,
  rangeFor,
  monthsBetween,
  mergeIntervals,
  requireValid as check,
  shareRatio,
} from "#shared/price-picker/schedule.js";
import { intervalDays, intervalMonths, tvDays } from "./periods.js";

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
  for (const cfg of Object.values(s.schedules ?? {}))
    if (cfg.mode === "rotation") {
      check(
        cfg.annualTier === undefined || typeof cfg.annualTier === "boolean",
      );
      const g = rotations.get(cfg.group) ?? {
        every: cfg.every,
        offsets: new Set(),
      };
      check(g.every === cfg.every && !g.offsets.has(cfg.offset));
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

// Perioder som överlappar får gemensam mängdrabatt. En rotationsgrupp
// använder en plats i prisstegen, fördelad efter antalet aktiva dagar.
export function priceScheduled(stores, s, priceSlice) {
  const entries = stores.map((store) => {
    const plan = activePlan(
      rangeFor(store.mediaType, s),
      s.schedules[store.id],
    );
    return { store, plan, total: 0, gross: 0, units: 0 };
  });
  const byId = new Map(entries.map((e) => [e.store.id, e]));
  // Vanliga scheman påverkar andelen aktiva dagar, inte kampanjens prisnivå.
  if (!stores.some((store) => s.schedules[store.id]?.mode === "periods")) {
    const lines = priceSlice(stores, { byId }).map((line) => {
      const { plan } = byId.get(line.store.id);
      return {
        ...line,
        gross: line.gross * plan.ratio,
        total: line.total * plan.ratio,
        unitPrice: Math.round(line.unitPrice * plan.ratio),
        activeDays: plan.count,
        schedule: plan.label,
      };
    });
    return { lines };
  }
  const intervals = entries.flatMap((e) => e.plan.intervals);
  const union = mergeIntervals(intervals);
  check(
    union.at(-1)[1] - union[0][0] < maxCampaignDays,
    "Delperioderna omfattar för många dagar.",
  );
  const days = intervalDays(union);
  const points = [...new Set(intervals.flatMap(([a, b]) => [a, b + 1]))].sort(
    (a, b) => a - b,
  );
  const tv = stores[0].mediaType === "butikstv";
  const period = tv ? tvDays(days) : null;
  // Använd samma månadsregel som vid ett vanligt slutdatum. Bevara hela
  // kalendermånader vid fleråriga scheman och när platser avlöser varandra.
  const singleMonths =
    points.length === 2 && days <= 366 ? period?.months : undefined;
  const months = tv ? (singleMonths ?? intervalMonths(union)) : undefined;
  const tier = period?.tier ?? days / 7;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i] - 1;
    const active = entries.filter((e) =>
      e.plan.intervals.some(([from, to]) => a >= from && b <= to),
    );
    if (!active.length) continue;
    const units = tv ? (singleMonths ?? monthsBetween(a, b)) : (b - a + 1) / 7;
    const lines = priceSlice(
      active.map((e) => e.store),
      {
        byId,
        units,
        tier,
      },
    );
    for (const line of lines) {
      const entry = byId.get(line.store.id);
      entry.line = line;
      entry.gross += line.gross * entry.plan.ratio;
      entry.total += line.total * entry.plan.ratio;
      entry.units += units;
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
