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
  if (days < 1 || days > 366) {
    throw new RangeError("Välj en sammanhängande period på högst 366 dagar.");
  }
  return days;
}

export function campaignPeriods(
  stores,
  { start, end, months, weeks, willysDays },
) {
  const tv = stores[0].mediaType === "butikstv";
  if (tv && end) {
    periodDays(start, end);
    return [{ label: "Butiks-TV", start, end }];
  }
  const from = parseDate(start);
  const periods = [];
  function add(label, days) {
    let last;
    if (days) last = new Date(from + (days - 1) * day);
    else {
      last = new Date(from);
      // Dagen före motsvarande datum, högst månadens sista dag.
      const target = last.getUTCDate() - 1;
      last.setUTCMonth(last.getUTCMonth() + months + 1, 0);
      last.setUTCDate(Math.min(target, last.getUTCDate()));
    }
    periods.push({ label, start, end: iso(last) });
  }
  if (tv) {
    add(willysDays ? "Willys rikspaket" : "Butiks-TV", willysDays);
  } else {
    if (stores.some((s) => s.mediaType !== "golftv"))
      add("Storbild", weeks * 7);
    if (stores.some((s) => s.mediaType === "golftv")) add("Inomhusskärm", 0);
  }
  return periods;
}

export function paymentChoices(periods) {
  const days = Math.max(...periods.map((p) => periodDays(p.start, p.end)));
  const options = ["Förskott"];
  if (days > 35) options.push("Månadsvis");
  if (days >= 84) options.push("Kvartalsvis");
  if (days >= 175) options.push("Halvårsvis");
  return options;
}
