import {
  activePlan,
  dateAt,
  epoch,
  maxCampaignDays,
  monthEnd,
  rangeFor,
  scheduleRows,
} from "#shared/price-picker/schedule.js";
const day = 86_400_000;

// ISO-datumen avser hela kalenderdagar, inklusive både start och slut.
export function campaignEnd(start, days) {
  if (!Number.isInteger(days) || days < 1 || days > maxCampaignDays) return "";
  const end = new Date(Date.parse(start) + (days - 1) * day);
  return end.getUTCFullYear() <= 9999 ? end.toISOString().slice(0, 10) : "";
}

export function periodLength(period) {
  return (
    period.dates?.length ??
    period.activeDays ??
    (Date.parse(period.end) - Date.parse(period.start)) / day + 1
  );
}

// När sista LED-skylten tas bort används inomhusdatumet även i det enda
// synliga datumfältet. Båda datumen finns kvar om skylten väljs igen.
export function startField(period, tv, hasWeeks) {
  return !tv && !hasWeeks && period.indoorStart !== ""
    ? "indoorStart"
    : "start";
}

// Formuläret visar totalt antal filmer och hur många av dem som behöver ljud.
// Prisberäkning, utkast och offerter använder två ömsesidigt uteslutande artiklar.
export function readyFilmCounts(total, audio) {
  const withAudio = Math.min(total, audio);
  return { btv_ready: total - withAudio, btv_ready_audio: withAudio };
}

export function moveCampaignStart(period, start, willys) {
  if (!willys && !period.months && period.end) {
    // Formuläret har även en separat datumlista för Willys.
    const days = periodLength({ start: period.start, end: period.end });
    period.end = campaignEnd(start, days);
  }
  period.start = start;
}

export function shiftCampaignStart(period, start, stores, schedules, willys) {
  const offset = (date) => Math.max(0, epoch(start) - epoch(date));
  const shift = (date, days) => dateAt(epoch(date) + days);
  if (willys && period.pick) {
    const weeks = period.pick === "weeks";
    const key = weeks ? "weekDates" : "dates";
    const days = offset(period[key][0]);
    const delta = weeks ? Math.ceil(days / 7) * 7 : days;
    period[key] = period[key].map((date) => shift(date, delta));
    period.calendarStart = period[key][0];
    return;
  }

  // Flytta bara de startfält som används. En bortvald LED-skylts datum
  // kan finnas kvar i formuläret när bara inomhusskärmar visas.
  const fields = new Map();
  const periods = { start: [], indoorStart: [] };
  for (const store of stores) {
    const field =
      store.mediaType === "golftv" && period.indoorStart
        ? "indoorStart"
        : "start";
    const cfg = schedules[store.id];
    if (cfg?.mode === "periods") {
      periods[field].push(...cfg.periods);
      continue;
    }
    const days = offset(period[field]);
    if (!days) continue;
    fields.set(field, days);
    if (cfg?.mode === "dates")
      cfg.dates = cfg.dates.map((date) => shift(date, days));
  }
  if (fields.has("indoorStart")) period.indoorStart = start;
  if (fields.has("start")) {
    if (period.byDate && period.ledEnd)
      period.ledEnd = shift(period.ledEnd, fields.get("start"));
    moveCampaignStart(period, start, willys);
  }
  // Egna delperioder kan ligga utanför grundperioden. Behåll avstånden
  // mellan platser som har fördelats i följd.
  for (const group of Object.values(periods)) {
    const first = group.reduce(
      (min, p) => (p.start < min ? p.start : min),
      start,
    );
    if (first === start) continue;
    const days = offset(first);
    for (const p of group) {
      p.start = shift(p.start, days);
      p.end = shift(p.end, days);
    }
  }
}

// Filtrera kopian för kalkyl, kalender och utkast. Behåll formulärets val
// medan användaren skriver t.ex. 12 veckor och fältet tillfälligt visar 1.
export function campaignSchedules(stores, selection) {
  const schedules = JSON.parse(JSON.stringify(selection.schedules));
  for (const store of stores) {
    const cfg = schedules[store.id];
    if (cfg?.mode !== "dates") continue;
    let range;
    try {
      range = rangeFor(store.mediaType, selection);
    } catch {
      // Start eller slut är inte färdigifyllt.
      continue;
    }
    cfg.dates = cfg.dates.filter((d) => d >= range.start && d <= range.end);
  }
  return schedules;
}

export function nextStorePeriod(mediaType, lastEnd) {
  const led = mediaType === "storbild_led";
  const start = dateAt(epoch(lastEnd) + (led ? 29 : 61));
  return { start, end: led ? dateAt(epoch(start) + 27) : monthEnd(start, 3) };
}

// Hela måndag–söndag-veckor som berör den visade månaden.
export function calendarWeeks(visible, start, end) {
  if (!visible.length) return [];
  const first = epoch(start);
  const last = epoch(end);
  const from = epoch(visible[0]) - ((new Date(visible[0]).getUTCDay() + 6) % 7);
  const to = epoch(visible.at(-1));
  const weeks = [];
  for (let monday = from; monday <= to; monday += 7) {
    if (monday < first || monday + 6 > last) continue;
    // Torsdagen avgör vilket år ISO-veckan hör till.
    const thursday = monday + 3;
    const year = dateAt(thursday).slice(0, 4);
    weeks.push({
      number: 1 + Math.floor((thursday - epoch(year + "-01-01")) / 7),
      start: dateAt(monday),
      end: dateAt(monday + 6),
    });
  }
  return weeks;
}

// Datumen avser kalenderdagar, oavsett webbläsarens tidszon.
export function parseCampaignDate(value) {
  const raw = value.trim();
  let parts;
  if (/^(?:\d{6}|\d{8})$/.test(raw)) {
    parts = [raw.slice(0, -4), raw.slice(-4, -2), raw.slice(-2)];
  } else {
    parts = raw.split(/[-./\s]+/);
    if (parts.length !== 3 || !parts.every((part) => /^\d+$/.test(part)))
      return "";
    // Prefer Swedish year-first input. Also accept day/month/year.
    if (
      parts[2].length === 4 ||
      (parts[0].length <= 2 && Number(parts[0]) <= 20)
    )
      parts.reverse();
    if (
      ![2, 4].includes(parts[0].length) ||
      parts[1].length > 2 ||
      parts[2].length > 2
    )
      return "";
  }
  const [year, month, date] = parts.map((s) => s.padStart(2, "0"));
  const iso =
    (year.length === 2 ? "20" + year : year) + "-" + month + "-" + date;
  return campaignEnd(iso, 1) === iso ? iso : "";
}

// En blandad fördelning följer den gemensamma årsperioden, med LED först.
// För ett enda medium gäller den valda längden och startdagen för mediet.
export function distributeSchedules(stores, selection, mode, span = "auto") {
  const targets = [...stores].sort(
    (a, b) =>
      Number(a.mediaType === "golftv") - Number(b.mediaType === "golftv"),
  );
  const size = targets.length;
  const type = targets[0].mediaType;
  const mixed = type !== targets.at(-1).mediaType;
  const range = mixed
    ? { start: selection.start, end: monthEnd(selection.start, 12) }
    : rangeFor(type, selection);
  const first = epoch(range.start);
  const days = Math.max(size, epoch(range.end) - first + 1);
  const group = mode === "rotation" ? crypto.randomUUID() : null;
  const changes = {};
  let next = first;
  for (const [i, store] of targets.entries()) {
    const id = store.id;
    if (mode === "rotation") {
      const common =
        store.mediaType === "storbild_led"
          ? selection.tierWeeks
          : selection.tierMonths;
      changes[id] = {
        mode,
        group,
        every: size,
        offset: i,
        annualTier: !common && !selection.tiers?.[id],
      };
    }
    if (mode === "weekdays")
      changes[id] = {
        mode,
        weekdays: [1, 2, 3, 4, 5, 6, 0].filter((d, j) => j % size === i),
      };
    if (mode === "periods") {
      const start = dateAt(next);
      if (span === "auto")
        next += Math.floor(days / size) + (i < days % size ? 1 : 0);
      else if (span.startsWith("m"))
        next = epoch(monthEnd(start, Number(span.slice(1)))) + 1;
      else next += 7 * Number(span.slice(1));
      if (next - first > maxCampaignDays)
        throw new RangeError("Fördelningen omfattar för många dagar.");
      changes[id] = {
        mode,
        periods: [{ start, end: dateAt(next - 1) }],
      };
    }
    activePlan(rangeFor(store.mediaType, selection), changes[id]);
  }
  return changes;
}

// Visa även delperioderna när samma kalkyl innehåller ett veckoschema.
export function scheduleGrids(stores, selection, includeAll = false) {
  const rows = scheduleRows(stores, selection, includeAll);
  if (!rows.length) return [];
  if (rows[0].periods) return [rows];
  const periods = stores.filter(
    (store) => selection.schedules?.[store.id]?.mode === "periods",
  );
  return periods.length ? [scheduleRows(periods, selection), rows] : [rows];
}

// Keep the remaining rotation in its original order, without empty days.
export function removeSchedules(schedules, ids) {
  const affected = new Set();
  for (const id of ids) {
    const group = schedules[id]?.group;
    if (group) affected.add(group);
    delete schedules[id];
  }
  for (const group of affected) {
    const others = Object.entries(schedules)
      .filter(([, cfg]) => cfg.group === group)
      .sort((a, b) => a[1].offset - b[1].offset);
    if (others.length === 1) delete schedules[others[0][0]];
    else
      others.forEach(([, cfg], offset) =>
        Object.assign(cfg, { every: others.length, offset }),
      );
  }
}
