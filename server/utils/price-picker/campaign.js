import {
  epoch,
  maxCampaignDays,
  rangeFor,
} from "#shared/price-picker/schedule.js";

// Håll de andra kalendervyerna utanför kampanjens pris- och delningsunderlag.
export function draftCalendar(calendar, selection) {
  if (!selection.willysDays || !calendar) return;
  const saved = {};
  const { start, rangeStart, days, calendarDays, customSeconds } = calendar;
  if (start) {
    const first = epoch(start);
    if (
      !selection.willysDates ||
      (start <= selection.start &&
        epoch(selection.willysDates.at(-1)) - first < maxCampaignDays)
    )
      saved.start = start;
  }
  if (selection.willysDates && rangeStart) {
    epoch(rangeStart);
    saved.rangeStart = rangeStart;
  }
  if (
    Number.isFinite(customSeconds) &&
    customSeconds >= 5 &&
    customSeconds <= 15 &&
    customSeconds % 0.5 === 0
  )
    saved.customSeconds = customSeconds;
  if (
    selection.willysDates &&
    Number.isInteger(days) &&
    days > 0 &&
    days <= maxCampaignDays
  )
    saved.days = days;
  if (
    Number.isInteger(calendarDays) &&
    calendarDays > 0 &&
    calendarDays <= maxCampaignDays
  )
    saved.calendarDays = calendarDays;
  for (const key of ["dates", "weekDates"]) {
    if (
      selection.willysDates &&
      (key === "weekDates") === !!selection.willysWeeks
    )
      continue;
    const dates = calendar[key];
    if (!Array.isArray(dates) || !dates.length) continue;
    rangeFor("butikstv", {
      start: dates[0],
      willysDates: dates,
      willysDays: dates.length,
      willysWeeks: key === "weekDates",
    });
    saved[key] = dates;
  }
  return saved;
}

export function validUntil(until) {
  try {
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "Europe/Stockholm",
    });
    const days = epoch(until) - epoch(today);
    return days >= 0 && days <= 365;
  } catch {
    return false;
  }
}

// Keep only campaign inputs. Contact details, consent and calculated prices
// never belong in the draft. Staff overrides are bound to that account and role.
export function campaign({ flow, ids, selection }, step, staff) {
  const fields = [
    "start",
    "end",
    "months",
    "weeks",
    "seconds",
    "willysDays",
    "willysDates",
    "willysWeeks",
    "indoorStart",
    "ledEnd",
  ];
  if (staff)
    fields.push(
      "publicWillys",
      "campaignId",
      "discountPct",
      "discountKr",
      "excludeCommission",
      "tierMonths",
      "tierWeeks",
      "halfSov",
      "tvSov",
      "customTotal",
      "customMaterial",
      "unitPrices",
      "schedules",
      "tiers",
      "shares",
      "signTotals",
      "signPercent",
      "discountLabel",
      "offerLabel",
    );
  const choice = Object.fromEntries(
    fields
      .filter((key) => selection[key] != null)
      .map((key) => [key, selection[key]]),
  );
  choice.materials = (selection.materials || []).map(({ id, count }) => ({
    id,
    count,
  }));
  return {
    flow,
    ids,
    selection: choice,
    step: [1, 2, 3].includes(step) ? step : 0,
  };
}
