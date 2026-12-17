import { epoch } from "#shared/price-picker/schedule.js";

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
      "campaignId",
      "discountPct",
      "discountKr",
      "excludeCommission",
      "tierMonths",
      "tierWeeks",
      "halfSov",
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
