import {
  activePlan,
  maxCampaignDays,
  mergeIntervals,
  rangeFor,
  epoch,
  dateAt,
} from "#shared/price-picker/schedule.js";
const day = 86_400_000;
function iso(date) {
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() > 9999) {
    throw new RangeError("Ange ett giltigt datum.");
  }
  return date.toISOString().slice(0, 10);
}

export function firstStart(
  days,
  today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  }),
) {
  const date = new Date(today);
  let left = Math.max(3, days);
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (![0, 6].includes(date.getUTCDay())) left--;
  }
  return iso(date);
}

function parseDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    iso(new Date(value)) !== value
  ) {
    throw new RangeError("Ange ett giltigt datum.");
  }
  return Date.parse(value);
}

export function periodDays(start, end) {
  const days = (parseDate(end) - parseDate(start)) / day + 1;
  if (days < 1 || days > maxCampaignDays) {
    throw new RangeError(
      `Välj en sammanhängande period på högst ${maxCampaignDays} dagar.`,
    );
  }
  return days;
}

export function campaignPeriods(stores, s) {
  const tv = stores[0].mediaType === "butikstv";
  const periods = [];
  for (const [type, label] of tv
    ? [["butikstv", s.willysDays ? "Willys rikspaket" : "Butiks-TV"]]
    : [
        ["storbild_led", "Storbild"],
        ["golftv", "Inomhusskärm"],
      ]) {
    const group = stores.filter(
      (x) =>
        x.mediaType === type ||
        (type === "storbild_led" && x.mediaType === "storbild_offert"),
    );
    if (!group.length) continue;
    const range = rangeFor(type, s);
    const spans = group.map((x) =>
      s.schedules?.[x.id]?.mode === "periods"
        ? activePlan(range, s.schedules[x.id]).intervals
        : [[epoch(range.start), epoch(range.end)]],
    );
    // Count each calendar day once across overlapping bookings, excluding gaps.
    const union = mergeIntervals(spans.flat());
    const start = dateAt(union[0][0]);
    const end = dateAt(union.at(-1)[1]);
    if (periodDays(start, end) > 366 && !tv)
      throw new RangeError("Välj högst 366 dagar för storbild.");
    periods.push({
      label,
      start,
      end,
      ...(union.length > 1
        ? { activeDays: union.reduce((n, [a, b]) => n + b - a + 1, 0) }
        : {}),
      ...(group.every((x) => x.mediaType === "storbild_offert")
        ? { offerOnly: true }
        : {}),
      ...(s.willysDates ? { dates: s.willysDates } : {}),
    });
  }
  return periods;
}

export function validLeadTime(quote) {
  return quote.periods.every((p) => p.start >= quote.minimumStart);
}
export function paymentChoices(periods) {
  if (periods.length && periods.every((p) => p.offerOnly))
    return ["Förskott", "Månadsvis", "Kvartalsvis", "Halvårsvis", "Årsvis"];
  const days = Math.max(
    ...periods.map(
      (p) => p.dates?.length ?? p.activeDays ?? periodDays(p.start, p.end),
    ),
  );
  const options = ["Förskott"];
  if (days > 35) options.push("Månadsvis");
  if (days >= 84) options.push("Kvartalsvis");
  if (days >= 175) options.push("Halvårsvis");
  if (days > 370) options.push("Årsvis");
  return options;
}
