const day = 86_400_000;

// ISO-datumen avser hela kalenderdagar, inklusive både start och slut.
export function campaignEnd(start, days) {
  if (!Number.isInteger(days) || days < 1 || days > 366) return "";
  const end = new Date(Date.parse(start) + (days - 1) * day);
  return end.getUTCFullYear() <= 9999 ? end.toISOString().slice(0, 10) : "";
}

export function moveCampaignStart(period, start, willys) {
  if (!willys && !period.months && period.end) {
    const days = (Date.parse(period.end) - Date.parse(period.start)) / day + 1;
    period.end = campaignEnd(start, days);
  }
  period.start = start;
}
