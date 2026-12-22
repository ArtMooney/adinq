const day = 86400000;
// Begränsa minnesåtgången för dagsscheman och beläggning.
export const maxCampaignDays = 3660;
export const weekdays = ["Sön", "Mån", "Tis", "Ons", "Tor", "Fre", "Lör"];
export function requireValid(
  condition,
  message = "Kontrollera schemat för valda platser.",
) {
  if (!condition) throw new RangeError(message);
}
export function epoch(iso) {
  requireValid(
    typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso),
    "Ange ett giltigt datum.",
  );
  const ms = Date.parse(iso);
  requireValid(
    Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === iso,
    "Ange ett giltigt datum.",
  );
  return ms / day;
}
export function dateAt(n) {
  const d = new Date(n * day);
  requireValid(
    Number.isInteger(n) &&
      d.getUTCFullYear() >= 0 &&
      d.getUTCFullYear() <= 9999,
    "Ange ett giltigt datum.",
  );
  return d.toISOString().slice(0, 10);
}
export function monthEnd(start, months) {
  requireValid(Number.isInteger(months) && months >= 1 && months <= 12);
  return endOfMonths(start, months);
}
function endOfMonths(start, months) {
  const date = new Date(epoch(start) * day);
  const target = date.getUTCDate() - 1;
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  date.setUTCDate(Math.min(target, date.getUTCDate()));
  return dateAt(date.getTime() / day);
}
export function monthsBetween(a, b) {
  const start = dateAt(a),
    end = dateAt(b);
  const count =
    (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 +
    Number(end.slice(5, 7)) -
    Number(start.slice(5, 7));
  // Egna delperioder kan omfatta upp till 36 hela månader till exakt månadspris.
  for (const n of [count, count + 1])
    if (n >= 1 && n <= 36 && endOfMonths(start, n) === end) return n;
  return (b - a + 1) / 30.416;
}
export function datesBetween(start, end) {
  const a = epoch(start),
    b = epoch(end);
  requireValid(
    b >= a && b - a < maxCampaignDays,
    `Välj en period på 1–${maxCampaignDays} dagar.`,
  );
  return Array.from({ length: b - a + 1 }, (_, i) => dateAt(a + i));
}
export function screenWeeks(selection) {
  if (selection.ledEnd != null) {
    const days = epoch(selection.ledEnd) - epoch(selection.start) + 1;
    requireValid(
      days > 0 && days <= 365,
      "Kontrollera slutdatum för LED. Välj högst 365 dagar.",
    );
    return days / 7;
  }
  requireValid(
    Number.isInteger(selection.weeks) &&
      selection.weeks >= 1 &&
      selection.weeks <= 52,
    "Välj 1–52 veckor.",
  );
  return selection.weeks;
}
export function rangeFor(type, s) {
  const start = type === "golftv" ? (s.indoorStart ?? s.start) : s.start;
  const a = epoch(start);
  let end;
  if (type === "butikstv" && s.willysDates != null) {
    const dates = s.willysDates;
    requireValid(
      Array.isArray(dates) &&
        dates.length > 0 &&
        dates.length <= maxCampaignDays &&
        dates.length === s.willysDays &&
        dates[0] === start,
      "Välj kampanjens dagar för Willys.",
    );
    for (const [i, d] of dates.entries()) {
      epoch(d);
      requireValid(!i || dates[i - 1] < d);
      if (s.willysWeeks)
        requireValid(
          dates.length % 7 === 0 &&
            (i % 7 === 0
              ? new Date(d).getUTCDay() === 1
              : epoch(d) === epoch(dates[i - 1]) + 1),
          "Välj hela veckor från måndag till söndag.",
        );
    }
    end = dates.at(-1);
  } else if (type === "butikstv" && s.willysDays)
    end = dateAt(a + s.willysDays - 1);
  else if (type === "butikstv" && s.end) end = s.end;
  else if (type === "golftv" || type === "butikstv")
    end = monthEnd(start, s.months);
  else end = dateAt(a + Math.round(screenWeeks(s) * 7) - 1);
  const limit = type === "butikstv" ? maxCampaignDays : 366;
  requireValid(
    epoch(end) >= a && epoch(end) - a < limit,
    `Välj en period på högst ${limit} dagar.`,
  );
  return { start, end };
}
export function mergeIntervals(intervals) {
  const merged = [];
  for (const [a, b] of [...intervals].sort((x, y) => x[0] - y[0])) {
    const last = merged.at(-1);
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return merged;
}
export function activePlan(range, cfg) {
  const first = epoch(range.start),
    last = epoch(range.end);
  requireValid(last >= first && last - first < maxCampaignDays);
  const span = last - first + 1;
  const mode = cfg?.mode ?? "all";
  let intervals = [[first, last]],
    active,
    label = "Alla dagar";
  if (mode === "periods") {
    requireValid(
      Array.isArray(cfg.periods) &&
        cfg.periods.length > 0 &&
        cfg.periods.length <= 366,
    );
    intervals = mergeIntervals(
      cfg.periods.map((p) => {
        const a = epoch(p?.start),
          b = epoch(p?.end);
        requireValid(
          a <= b && b - a < maxCampaignDays,
          "Kontrollera start och slut för varje delperiod.",
        );
        return [a, b];
      }),
    );
    requireValid(
      intervals.at(-1)[1] - intervals[0][0] < maxCampaignDays,
      `Platsens perioder får omfatta högst ${maxCampaignDays} dagar.`,
    );
    label = intervals.map(([a, b]) => dateAt(a) + " – " + dateAt(b)).join(", ");
  } else if (mode === "dates") {
    requireValid(Array.isArray(cfg.dates) && cfg.dates.length <= span);
    active = cfg.dates.map(epoch);
    requireValid(
      new Set(active).size === active.length &&
        active.every((n) => n >= first && n <= last),
      "Kontrollera att valda datum ryms i perioden.",
    );
    label = active
      .sort((a, b) => a - b)
      .map(dateAt)
      .join(", ");
  } else if (mode === "weekdays") {
    const days = cfg.weekdays;
    requireValid(
      Array.isArray(days) &&
        days.length <= 7 &&
        days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    );
    active = Array.from({ length: span }, (_, i) => first + i).filter((n) =>
      days.includes(new Date(n * day).getUTCDay()),
    );
    label = days.map((d) => weekdays[d]).join(", ");
  } else if (mode === "interval" || mode === "rotation") {
    const { every, offset } = cfg;
    requireValid(
      Number.isInteger(every) &&
        every >= 2 &&
        every <= 366 &&
        Number.isInteger(offset) &&
        offset >= 0 &&
        offset < every,
    );
    if (mode === "rotation")
      requireValid(
        typeof cfg.group === "string" && /^[\w-]{1,48}$/.test(cfg.group),
      );
    active = [];
    for (let n = first + offset; n <= last; n += every) active.push(n);
    label =
      (mode === "rotation" ? "Dagväxling · " : "") +
      (every === 2 ? "Varannan dag" : "Var " + every + ":e dag") +
      ", start " +
      dateAt(first + offset);
  } else requireValid(mode === "all");
  const count =
    active?.length ?? intervals.reduce((sum, [a, b]) => sum + b - a + 1, 0);
  requireValid(count > 0, "Välj minst en aktiv dag per plats.");
  return {
    intervals,
    active,
    count,
    label,
    ratio: active ? count / span : 1,
    group: mode === "rotation" ? cfg.group : null,
  };
}
// Customer-safe weekly grid. No IDs, internal prices or staff settings.
export function scheduleRows(stores, selection, includeAll = false) {
  if (!includeAll && !Object.keys(selection.schedules || {}).length) return [];
  const modes = stores.map(
    (store) => selection.schedules?.[store.id]?.mode || "all",
  );
  const periods =
    modes.includes("periods") &&
    modes.every((mode) => mode === "periods" || mode === "all");
  return stores.map((store) => {
    const range = rangeFor(store.mediaType, selection);
    const cfg = selection.schedules?.[store.id];
    const plan = activePlan(range, cfg);
    const days = activeNumbers(plan);
    const start = days[0];
    const mask = Array(days.at(-1) - start + 1).fill("0");
    for (const day of days) mask[day - start] = "1";
    return {
      name: store.name,
      start: dateAt(start),
      mask: mask.join(""),
      ...(periods ? { periods: true } : {}),
      ...(["rotation", "interval"].includes(cfg?.mode)
        ? { every: cfg.every, anchor: range.start }
        : {}),
    };
  });
}
// Dela vid varje start och slut så att varje rad har samma aktiva platser
// under hela delperioden. Uppehåll räknas inte som sändningsdagar.
export function periodOverview(rows) {
  if (!rows[0]?.periods) return null;
  const points = new Set();
  const intervals = [];
  const starts = rows.map((r) => epoch(r.start));
  for (const [i, row] of rows.entries()) {
    for (const run of row.mask.matchAll(/1+/g)) {
      const start = starts[i] + run.index,
        end = start + run[0].length - 1;
      points.add(start);
      points.add(end + 1);
      intervals.push([start, end]);
    }
  }
  const boundaries = [...points].sort((a, b) => a - b);
  const slices = [];
  let days = 0;
  for (let i = 1; i < boundaries.length; i++) {
    const from = boundaries[i - 1],
      length = boundaries[i] - from;
    const names = rows
      .filter((row, j) => row.mask[from - starts[j]] === "1")
      .map((row) => row.name);
    if (!names.length) continue;
    days += length;
    slices.push({
      start: dateAt(from),
      end: dateAt(from + length - 1),
      days: length,
      names,
    });
  }
  const months = mergeIntervals(intervals).reduce(
    (sum, [a, b]) => sum + monthsBetween(a, b),
    0,
  );
  return { slices, days, months };
}

export function activeNumbers(plan) {
  return (
    plan.active ??
    plan.intervals.flatMap(([a, b]) =>
      Array.from({ length: b - a + 1 }, (_, i) => a + i),
    )
  );
}
export function fullSharePercent(store) {
  return sharePercent(store, 1);
}
export function sharePercent(store, ratio) {
  if (!(store.spotLength > 0 && store.loopSeconds > 0)) return null;
  return (
    Math.round((store.spotLength / store.loopSeconds) * ratio * 10000) / 100
  );
}
export function shareRatio(store, selection) {
  if (store.mediaType !== "storbild_led") return 1;
  const value = selection.shares?.[store.id];
  if (value == null) return selection.halfSov ? 0.5 : 1;
  return ratioForShare(store, value);
}

function ratioForShare(store, value, minimum = 0.1) {
  if (typeof value === "number") {
    requireValid(
      Number.isFinite(value) &&
        value >= minimum &&
        value <= 50 &&
        store.spotLength > 0 &&
        store.loopSeconds > 0,
      `Ange en visningsandel mellan ${minimum.toLocaleString("sv-SE")} och 50 %.`,
    );
    // Fältet visar två decimaler. Exempelvis 15 av 180 sekunder visas som 8,33 %.
    if (value === fullSharePercent(store)) return 1;
    return Math.max(
      0.05,
      Math.min(5, (value * store.loopSeconds) / (store.spotLength * 100)),
    );
  }
  requireValid(["quarter", "half", "full", "double"].includes(value));
  return { quarter: 0.25, half: 0.5, full: 1, double: 2 }[value];
}
// En gemensam Butiks-TV-andel av den ordinarie visningsfrekvensen.
// En egen procentsats avser hela slingan, inte procent av filmens längd.
export function tvShareRatio({ tvSov, seconds }, loop) {
  if (tvSov == null) return 1;
  return ratioForShare({ spotLength: seconds, loopSeconds: loop }, tvSov, 0.05);
}
export function tvShare(selection, loop) {
  const ratio = tvShareRatio(selection, loop);
  return {
    ratio,
    label: shareText(ratio, {
      spotLength: selection.seconds,
      loopSeconds: loop,
    }),
  };
}

export function dailyViews(store, selection, key = "totalViewsPerDay") {
  return Math.round((store[key] || 0) * shareRatio(store, selection));
}
export function shareText(ratio, store) {
  const percent = store && sharePercent(store, ratio);
  return (
    ({ 0.25: "Kvarts", 0.5: "Halv", 1: "Hel", 2: "Dubbel" }[ratio] ??
      ratio.toLocaleString("sv-SE", { maximumFractionDigits: 3 }) + " ×") +
    " visningsandel" +
    (percent == null
      ? ""
      : " (" + percent.toLocaleString("sv-SE") + " % av slingan)")
  );
}
export function isPartner(s) {
  return /^pp\s*-/i.test(s.name) || /power\s*picture/i.test(s.systemType);
}

// Äldre importer saknar MP_profil. En angiven profil har alltid företräde.
export function willysLocation(store) {
  return (
    !isPartner(store) && /willys/i.test(store.profile ?? store.chain ?? "")
  );
}
