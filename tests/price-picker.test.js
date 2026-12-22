import assert from "node:assert/strict";
import test from "node:test";
import {
  calendarWeeks,
  campaignEnd,
  campaignSchedules,
  distributeSchedules,
  moveCampaignStart,
  nextStorePeriod,
  parseCampaignDate,
  periodLength,
  readyFilmCounts,
  removeSchedules,
  scheduleGrids,
  shiftCampaignStart,
  startField,
} from "../app/utils/pricePicker.js";
import {
  companyFields,
  formatSwedishPhone,
  organizationNumber,
  organizationType,
} from "../shared/price-picker/contact.js";
import {
  fullSharePercent,
  periodOverview,
  scheduleRows,
  sharePercent,
  shareRatio,
  shareText,
} from "../shared/price-picker/schedule.js";
import {
  campaignPeriodText,
  campaignText,
  offerDocument,
  offerSections,
  offerText,
  bookingText,
  portalGuide,
} from "../shared/price-picker/document.js";
import { materialForSelection } from "../shared/price-picker/materials.js";
import {
  calculateQuote,
  comparePeriods,
  willysDurationPrices,
} from "../server/utils/price-picker/pricing.js";
import {
  campaignPeriods,
  firstStart,
  paymentChoices,
  periodDays,
} from "../server/utils/price-picker/periods.js";

const rates = { len5: 31, len7_5: 53, len10: 71, len15: 91, len20: 113 };
const pricing = {
  roundingStep: 1,
  standardPrices: {
    m1: rates,
    m3: { ...rates, len10: 61 },
    m6: { ...rates, len10: 51 },
    m12: { ...rates, len10: 41 },
  },
  specialPrices: { example: { m1: { ...rates, len10: 107 } } },
  priceRuleMarkups: { extra: 0.1 },
  butiksTvAdjustments: { extra: { m: 2, k: 3 } },
  multiStoreDiscounts: { prov: [0, 0.11, 0.22], nonProv: [0, 0.33, 0.44] },
  rules: {
    maxSellerDiscountPct: 7,
    maxSellerProvDiscountPct: 2,
    allowSellerProvTierOverride: "deny",
  },
  campaigns: [
    {
      id: "demo",
      flow: "butikstv",
      type: "fixed",
      value: 17,
      appliesToProduction: true,
    },
  ],
  storbildRoundingStep: 1,
  storbildHalfSovFactor: 0.73,
  storbild: {
    eskilstunaLedWeekly: { 1: [29, 47], 4: [24, 40] },
    eskilstunaLedHalfWeekly: { 1: [18, 30], 4: [16, 25] },
    borasLedWeekly: { 1: 19, 10: 13 },
    golfTvMonthly: { 1: 31, 3: 23 },
  },
};
const tv = { id: "a", mediaType: "butikstv" };
const led = {
  id: "b",
  mediaType: "storbild_led",
  priceModel: "LED Veckopaket (Eskilstuna)",
};
const internal = { ...tv, id: "c", salesOnly: true, hasCommission: true };
const offer = { id: "d", mediaType: "storbild_offert", adminOnly: true };
const film = { flow: "butikstv", id: "prod_10", price: 37, days: 5 };
const materials = [
  film,
  { ...film, id: "private", salesOnly: true },
  { ...film, id: "prod_15_20" },
];

function quote(stores, selection = {}, role, extra) {
  return calculateQuote({
    stores,
    pricing,
    materials,
    selection: { months: 1, weeks: 1, seconds: 10, ...selection },
    role,
    ...extra,
  });
}

test("Publika svar innehåller bara summerade priser och tillåtna material", () => {
  const result = quote([tv], {
    materials: [{ id: film.id, count: 2 }],
    role: "admin",
    price: 0,
    tvPriceFactor: 0,
  });
  assert.equal(result.total, 145);
  assert.equal(result.leadDays, 5);
  assert.deepEqual(
    result.materialOptions.map((option) => option.id),
    [film.id],
  );
  assert.equal("items" in result, false);
  assert.equal("mediaDiscount" in result, false);
  assert.equal("breakdown" in result, false);
  assert.equal("tvPriceFactor" in result, false);
  for (const selection of [
    { discountPct: 1 },
    { discountKr: 1 },
    { customTotal: 0 },
    { customMaterial: 0 },
    { unitPrices: { a: 2 } },
    { campaignId: "demo" },
    { halfSov: true },
    { tierMonths: 12 },
    { tierWeeks: 52 },
    { materials: [{ id: "private", count: 1 }] },
    { materials: [{ id: film.id, count: -1 }] },
    { materials: [null] },
    { months: 0 },
    { seconds: Infinity },
    { seconds: 7.1 },
    { start: "2027-02-01", end: "2027-02-30" },
  ])
    assert.throws(() => quote([tv], selection), RangeError);
  for (const stores of [
    [],
    [tv, tv],
    [tv, led],
    [tv, internal],
    [led, offer],
  ]) {
    assert.throws(() => quote(stores), RangeError);
  }
  assert.throws(() => quote([offer], {}, "sales"), RangeError);
});

test("Egen filmlängd använder närmaste produktionspaket utan att avrunda sändningstiden", () => {
  const options = {
    materials: [
      { ...film, id: "prod_5_7", price: 42 },
      { ...film, price: 54 },
      { ...film, id: "prod_15_20", price: 60 },
    ],
  };
  for (const [seconds, id, price] of [
    [8, "prod_5_7", 42],
    [8.5, "prod_5_7", 42],
    [9, "prod_10", 54],
    [10.5, "prod_10", 54],
    [12.5, "prod_10", 54],
    [13, "prod_15_20", 60],
  ]) {
    const result = quote(
      [tv],
      { seconds, materials: [{ id, count: 2 }] },
      "customer",
      options,
    );
    assert.deepEqual(
      result.materialOptions.map((item) => item.id),
      [id],
    );
    assert.equal(result.material, price * 2);
    assert.ok(
      result.materialOptions[0].name.includes(
        seconds.toLocaleString("sv-SE") + " sekunder",
      ),
    );
    if (seconds === 12.5) assert.equal(result.butikstv, 81);
  }
  const selection = { seconds: 8, materials: [{ id: "prod_10", count: 1 }] };
  assert.throws(() => quote([tv], selection, "customer", options), RangeError);
  assert.equal(quote([tv], selection, "sales", options).material, 54);
});

test("Vid ändrat urval följer produktion och material de nya platserna", () => {
  const north = { ...tv, region: "Gävleborg" };
  assert.equal(
    materialForSelection("prod_visit", [tv, north], 10, false),
    null,
  );
  assert.equal(
    materialForSelection("prod_visit", [tv, north], 10, true),
    "prod_visit",
  );
  assert.equal(materialForSelection("prod_15_20", [tv], 10, false), "prod_10");
  assert.equal(
    materialForSelection("prod_15_20", [tv], 10, true),
    "prod_15_20",
  );
  assert.equal(materialForSelection("btv_ready", [tv], 8, false), "btv_ready");
  const motion = { ...led, id: "m", supportsMotion: true };
  assert.equal(materialForSelection("sb_film", [led]), null);
  assert.equal(materialForSelection("sb_film", [motion, led]), "sb_film");
  assert.equal(materialForSelection("sb_anpassning_mp4", [motion, led]), null);
  assert.equal(materialForSelection("sb_anpassning_still", [led]), null);
});

test("Rikspaket och flytt av egna datum behåller antalet kalenderdagar", () => {
  assert.equal(campaignEnd("2026-12-31", 7), "2027-01-06");
  assert.equal(campaignEnd("2028-02-29", 1), "2028-02-29");
  assert.equal(campaignEnd("2028-01-01", 366), "2028-12-31");
  assert.equal(campaignEnd("", 7), "");
  assert.equal(campaignEnd("2027-01-01", 0), "");
  const period = {
    start: "2026-12-31",
    end: "2027-01-21",
    months: 0,
    dates: [],
  };
  moveCampaignStart(period, "2027-01-14", false);
  assert.equal(period.start, "2027-01-14");
  assert.equal(period.end, "2027-02-04");
  moveCampaignStart(period, "2027-03-26", false);
  assert.equal(periodDays(period.start, period.end), 22);
  moveCampaignStart(period, "2027-01-10", true);
  assert.equal(period.end, "2027-04-16");
  period.months = 1;
  moveCampaignStart(period, "2027-02-10", false);
  assert.equal(period.end, "2027-04-16");
});

test("Flytta startdatum behåller Butiks-TV:s längd oberoende av Willys-kalendern", () => {
  const period = {
    start: "2027-01-01",
    end: "2027-01-21",
    months: 0,
    dates: ["2027-01-04"],
  };
  shiftCampaignStart(period, "2027-01-08", [tv], {}, false);
  assert.equal(period.start, "2027-01-08");
  assert.equal(period.end, "2027-01-28");
  assert.deepEqual(period.dates, ["2027-01-04"]);
  const willys = {
    pick: "weeks",
    weekDates: Array.from({ length: 7 }, (_, i) =>
      campaignEnd("2027-01-04", i + 1),
    ),
  };
  shiftCampaignStart(willys, "2027-01-08", [tv], {}, true);
  assert.equal(willys.calendarStart, "2027-01-11");
  assert.equal(willys.weekDates.at(-1), "2027-01-17");
});

test("LED och inomhus flyttas var för sig med tillhörande visningsdagar", () => {
  const indoor = { id: "g", mediaType: "golftv" };
  const period = {
    start: "2027-01-01",
    byDate: true,
    ledEnd: "2027-01-21",
    indoorStart: "2027-03-01",
    months: 1,
  };
  const schedules = {
    b: { mode: "dates", dates: ["2027-01-05"] },
    g: { mode: "dates", dates: ["2027-03-03"] },
  };
  shiftCampaignStart(period, "2027-01-08", [led, indoor], schedules, false);
  assert.equal(period.start, "2027-01-08");
  assert.equal(period.ledEnd, "2027-01-28");
  assert.deepEqual(schedules.b.dates, ["2027-01-12"]);
  assert.equal(period.indoorStart, "2027-03-01");
  assert.deepEqual(schedules.g.dates, ["2027-03-03"]);

  period.indoorStart = "2027-01-01";
  schedules.g.dates = ["2027-01-03"];
  shiftCampaignStart(period, "2027-01-06", [led, indoor], schedules, false);
  assert.equal(period.start, "2027-01-08");
  assert.equal(period.ledEnd, "2027-01-28");
  assert.equal(period.indoorStart, "2027-01-06");
  assert.deepEqual(schedules.g.dates, ["2027-01-08"]);
  shiftCampaignStart(period, "2027-01-12", [indoor], schedules, false);
  assert.equal(period.indoorStart, "2027-01-12");
  assert.equal(period.start, "2027-01-08");
});

test("Egna delperioder i följd flyttas tillsammans utan att ändra en separat inomhusperiod", () => {
  const stores = [led, { ...led, id: "c" }, { id: "g", mediaType: "golftv" }];
  const period = {
    start: "2027-01-01",
    indoorStart: "2027-03-01",
    weeks: 2,
    months: 1,
  };
  const schedules = {
    ...distributeSchedules(stores.slice(0, 2), period, "periods"),
    g: {
      mode: "periods",
      periods: [{ start: "2027-03-01", end: "2027-03-31" }],
    },
  };
  shiftCampaignStart(period, "2027-01-08", stores, schedules, false);
  assert.deepEqual(schedules.b.periods, [
    { start: "2027-01-08", end: "2027-01-14" },
  ]);
  assert.deepEqual(schedules.c.periods, [
    { start: "2027-01-15", end: "2027-01-21" },
  ]);
  assert.deepEqual(schedules.g.periods, [
    { start: "2027-03-01", end: "2027-03-31" },
  ]);
});

test("Förkortad kampanj räknar bara synliga datum och behåller egna delperioder", () => {
  const selection = {
    start: "2027-01-01",
    weeks: 2,
    schedules: {
      b: { mode: "dates", dates: ["2027-01-04", "2027-01-25"] },
      c: {
        mode: "periods",
        periods: [{ start: "2027-03-01", end: "2027-03-07" }],
      },
    },
  };
  const stores = [led, { ...led, id: "c" }];
  const schedules = campaignSchedules(stores, selection);
  assert.deepEqual(schedules.b.dates, ["2027-01-04"]);
  assert.deepEqual(schedules.c, selection.schedules.c);
  const result = quote(stores, { ...selection, schedules }, "sales");
  assert.equal(result.items.find((i) => i.id === "b").activeDays, 1);
  // Servern avvisar fortfarande datum utanför perioden.
  assert.throws(() => quote(stores, selection, "sales"), /ryms i perioden/);
  selection.weeks = 4;
  assert.deepEqual(
    campaignSchedules(stores, selection).b.dates,
    selection.schedules.b.dates,
  );
  selection.start = "2027-02-01";
  const empty = campaignSchedules(stores, selection);
  assert.deepEqual(empty.b.dates, []);
  assert.throws(
    () => quote(stores, { ...selection, schedules: empty }, "sales"),
    /minst en aktiv dag/,
  );
});

test("Butiks-TV räknar påslag och prisjustering före rangordning och mängdrabatt", () => {
  const special = { ...internal, priceRule: "example" };
  const extra = { ...tv, id: "e", priceRule: "extra" };
  const result = quote([tv, special, extra], {}, "sales");
  assert.deepEqual(
    result.items.map((row) => [row.id, row.unitPrice]),
    [
      ["e", 159],
      ["c", 95],
      ["a", 40],
    ],
  );
  assert.equal(result.total, 294);
  assert.equal(quote([extra, tv, special], {}, "sales").total, result.total);
  assert.equal(quote([tv], { seconds: 12.5 }).total, 81);
  assert.equal(
    quote([tv], { start: "2027-01-01", end: "2027-03-31" }).total,
    183,
  );
  assert.equal(
    quote([tv], { start: "2027-01-01", end: "2027-01-15" }).total,
    35,
  );
});

test("Behörighet avgör filmlängd, provisionsskydd, kampanjer och egna priser", () => {
  const limited = { ...tv, publicMaxLength: 10, maxLength: 15 };
  assert.throws(() => quote([limited], { seconds: 15 }), RangeError);
  assert.equal(quote([limited], { seconds: 15 }, "sales").total, 91);
  assert.equal(quote([limited], { seconds: 20 }, "admin").total, 113);
  assert.equal(quote([internal], { tierMonths: 12 }, "sales").total, 71);
  assert.equal(quote([internal], { tierMonths: 12 }, "admin").total, 41);
  assert.equal(quote([internal], { discountPct: 50 }, "sales").discount, 1);
  assert.equal(quote([tv], { discountPct: 50 }, "sales").discount, 5);
  assert.equal(quote([tv], { discountKr: 50 }, "sales").discount, 5);
  assert.equal(
    quote([internal], { discountKr: 50, excludeCommission: true }, "admin")
      .discount,
    0,
  );
  assert.equal(quote([internal], { discountKr: 50 }, "admin").discount, 50);
  assert.equal(quote([internal], { campaignId: "demo" }, "sales").discount, 0);
  assert.equal(quote([tv], { campaignId: "demo" }, "sales").discount, 17);
  assert.throws(
    () => quote([led], { campaignId: "demo" }, "sales"),
    RangeError,
  );
  assert.throws(
    () => quote([tv], { unitPrices: { a: 0 } }, "sales"),
    RangeError,
  );
  assert.equal(
    quote([tv], { unitPrices: { a: 0 }, customMaterial: 9 }, "admin").total,
    9,
  );
  assert.equal(quote([tv], { customTotal: 3 }, "admin").total, 3);
});

test("Storbild använder paketdifferenser, lokala veckonivåer och separata månadspriser", () => {
  const second = { ...led, id: "f" };
  const boras = { ...led, id: "g", priceModel: "LED Vecka (Borås)" };
  const golf = { id: "h", mediaType: "golftv" };
  const result = quote([led, second, boras, golf], { weeks: 11, months: 3 });
  const staff = quote([led, boras], { weeks: 11 }, "sales");
  assert.deepEqual(
    staff.items.map((row) => row.weekTiers),
    [
      [1, 4],
      [1, 10],
    ],
  );
  assert.doesNotMatch(JSON.stringify(result), /weekTiers/);
  assert.equal(result.storbild_led, 583);
  assert.equal(result.golftv, 69);
  assert.equal(
    quote([led, second], { weeks: 4, halfSov: true }, "sales").total,
    120,
  );
  assert.equal(quote([boras], { weeks: 10, halfSov: true }, "sales").total, 90);
  assert.equal(quote([offer], {}, "admin").quoteCount, 1);
  const priced = quote([offer], { weeks: 4, unitPrices: { d: 11 } }, "admin");
  assert.equal(priced.quoteCount, 0);
  assert.equal(priced.total, 44);
});

test("Ljudläggning ersätter kvalitetssäkring för valda filmer inom totalantalet", () => {
  const cost = (total, audio) =>
    quote(
      [tv],
      {
        materials: Object.entries(readyFilmCounts(total, audio))
          .filter(([, count]) => count)
          .map(([id, count]) => ({ id, count })),
      },
      "customer",
      {
        materials: [
          { ...film, id: "btv_ready", price: 5 },
          { ...film, id: "btv_ready_audio", price: 13 },
        ],
      },
    ).material;
  assert.equal(cost(1, 0), 5);
  assert.equal(cost(1, 1), 13);
  assert.equal(cost(3, 2), 31);
  assert.equal(cost(1, 2), 13);
  assert.equal(cost(0, 2), 0);
});

test("Ljudpaketet inkluderar kvalitetssäkring och färdigt material kan sändas först", () => {
  const options = {
    materials: [
      { ...film, days: 15 },
      { ...film, id: "btv_ready", price: 4, days: 3 },
      { ...film, id: "btv_ready_audio", price: 6, days: 5 },
    ],
  };
  const films = (count) => ({ id: "btv_ready", count });
  const audio = { id: "btv_ready_audio", count: 1 };
  const cost = (...materials) =>
    quote([tv], { materials }, "customer", options);
  assert.equal(cost(audio).material, 6);
  assert.equal(cost(films(9), audio).material, 42);
  assert.throws(() => cost(films(10), audio), RangeError);
  assert.equal(cost(audio, { id: film.id, count: 1 }).leadDays, 5);
  assert.equal(cost({ id: film.id, count: 1 }).leadDays, 15);
});

test("Anpassad film kräver filmproduktion och minst två skärmar med rörlig bild", () => {
  const options = {
    materials: ["sb_film", "sb_anpassning_mp4"].map((id) => ({
      ...film,
      id,
      flow: "storbild",
    })),
  };
  const selected = options.materials.map(({ id }) => ({ id, count: 1 }));
  const screens = [
    { ...led, supportsMotion: true },
    { ...led, id: "i", supportsMotion: true },
  ];
  assert.throws(
    () => quote([led], { materials: selected }, "customer", options),
    RangeError,
  );
  assert.throws(
    () => quote(screens, { materials: selected.slice(1) }, "customer", options),
    RangeError,
  );
  assert.equal(
    quote(screens, { materials: selected }, "customer", options).material,
    74,
  );
});

test("Jämförelsen använder samma pris, rabatt och engångskostnad som det faktiska periodvalet", () => {
  const input = {
    stores: [tv],
    pricing,
    materials,
    role: "sales",
    selection: {
      months: 3,
      seconds: 10,
      discountPct: 5,
      materials: [{ id: film.id, count: 1 }],
    },
  };
  const current = calculateQuote(input);
  const result = comparePeriods(input, current);
  assert.equal(result.monthly, Math.round((61 * 3 - 9 + 37) / 3));
  assert.deepEqual(result.savings, {
    monthly: result.monthly - result.annual.monthly,
  });
  const annual = quote([tv], { ...input.selection, months: 12 }, "sales");
  assert.deepEqual(result.annual, {
    monthly: Math.round(annual.total / 12),
    total: annual.total,
  });
  const custom = {
    ...input,
    selection: {
      ...input.selection,
      months: undefined,
      start: "2090-01-01",
      end: "2090-02-28",
    },
  };
  const customQuote = calculateQuote(custom);
  const other = comparePeriods(custom, customQuote);
  assert.equal(other.monthly, Math.round(customQuote.total / (59 / 30.416)));
  assert.deepEqual(other.annual, result.annual);
  assert.equal("items" in other.annual, false);
  assert.equal(
    comparePeriods(
      { ...input, selection: { ...input.selection, customTotal: 0 } },
      current,
    ),
    undefined,
  );
});

test("LED och inomhus jämförs separat och helår ger samma total som 52 veckor och 12 månader", () => {
  const golf = { id: "g", mediaType: "golftv" };
  const input = {
    stores: [led, golf],
    pricing,
    role: "sales",
    selection: { weeks: 1, months: 1, halfSov: true },
  };
  const mixed = comparePeriods(input, calculateQuote(input));
  assert.equal(mixed.weekly, 21);
  assert.equal(mixed.monthly, 31);
  assert.equal(mixed.savings, undefined);
  assert.deepEqual(mixed.annual, {
    weekly: 18,
    monthly: 23,
    total: 18 * 52 + 23 * 12,
  });
  for (const stores of [[led], [golf], [led, golf]]) {
    const annual = {
      ...input,
      stores,
      selection: { weeks: 52, months: 12, halfSov: true },
    };
    const now = { ...input, stores };
    assert.equal(
      comparePeriods(now, calculateQuote(now)).annual.total,
      calculateQuote(annual).total,
    );
    assert.equal(
      comparePeriods(annual, calculateQuote(annual)).annual,
      undefined,
    );
    assert.equal(
      comparePeriods(annual, calculateQuote(annual)).annualSelected,
      true,
    );
  }
});

test("Anpassade scheman visar enhetspriset utan årsjämförelse och räknar överlapp bara en gång", () => {
  const start = "2027-01-01";
  const periods = (start, end) => ({
    mode: "periods",
    periods: [{ start, end }],
  });
  const input = {
    pricing,
    role: "sales",
    stores: [tv, { ...tv, id: "x" }],
    selection: {
      start,
      months: 12,
      seconds: 10,
      schedules: {
        a: periods(start, "2027-02-28"),
        x: periods("2027-02-01", "2027-03-31"),
      },
    },
  };
  const q = calculateQuote(input);
  assert.deepEqual(comparePeriods(input, q), {
    monthly: Math.round(q.total / 3),
  });
  const screen = {
    pricing,
    role: "sales",
    stores: [led],
    selection: {
      start,
      weeks: 4,
      schedules: { b: { mode: "interval", every: 2, offset: 0 } },
    },
  };
  assert.deepEqual(comparePeriods(screen, calculateQuote(screen)), {
    weekly: 12,
  });
});

test("Samma sammanhängande datum ger samma pris med slutdatum och egna perioder", () => {
  const start = "2027-01-01";
  const cards = {
    ...pricing,
    storbild: {
      ...pricing.storbild,
      eskilstunaLedWeekly: { 1: [89], 4: [71], 12: [59], 26: [47], 52: [31] },
    },
  };
  for (const store of [tv, led]) {
    const maxDays = store === tv ? 366 : 365;
    for (let days = 1; days <= maxDays; days++) {
      const end = campaignEnd(start, days);
      const selection = {
        start,
        seconds: 10,
        ...(store === tv ? { end } : { ledEnd: end }),
      };
      const schedules = {
        [store.id]: { mode: "periods", periods: [{ start, end }] },
      };
      const price = (options) => {
        const input = {
          stores: [store],
          pricing: cards,
          role: "sales",
          selection: options,
        };
        const quote = calculateQuote(input);
        const { weekly, monthly } = comparePeriods(input, quote);
        return {
          tier: quote.items[0].tier,
          total: quote.total,
          weekly,
          monthly,
        };
      };
      const ordinary = price(selection);
      const scheduled = price({
        start,
        seconds: 10,
        months: 12,
        weeks: 12,
        schedules,
      });
      const message = `${store.mediaType}, ${days} dagar`;
      assert.deepEqual(scheduled, ordinary, message);
    }
  }
});

test("En egen inomhusperiod prissätts efter sina månader oavsett grundperiod", () => {
  const golf = { id: "g", mediaType: "golftv", hasCommission: true };
  const january = { start: "2027-01-01", end: "2027-01-31" };
  const price = (periods, options = {}) => {
    const selection = {
      start: "2026-12-01",
      months: 12,
      schedules: { g: { mode: "periods", periods } },
      ...options,
    };
    const input = { stores: [golf], pricing, selection, role: "sales" };
    const q = calculateQuote(input);
    return { ...q.items[0], ...comparePeriods(input, q) };
  };
  for (const months of [1, 3, 6, 12]) {
    const row = price([january, january], { months });
    assert.equal(row.tier, 1);
    assert.equal(row.total, 31);
    assert.equal(row.monthly, 31);
    assert.equal(row.activeDays, 31);
  }
  const split = price([january, { start: "2028-02-01", end: "2028-03-31" }]);
  assert.equal(split.activeDays, 91);
  assert.equal(split.tier, 3);
  assert.equal(split.total, 69);
  assert.equal(split.monthly, 23);
  const leapMonth = price([{ start: "2028-02-01", end: "2028-02-29" }]);
  assert.equal(leapMonth.total, 31);
  assert.equal(leapMonth.monthly, 31);
  const short = price([{ start: "2027-01-01", end: "2027-01-14" }]);
  assert.equal(short.shortPeriod, true);
  assert.equal(short.monthly, short.total);
  assert.equal(price([january], { tierMonths: 3 }).tier, 1);
  assert.equal(price([january], { months: 3, schedules: {} }).total, 69);
});

test("Veckopris med material räknar gemensamma LED-dagar en gång och hoppar över uppehåll", () => {
  const start = "2027-01-01";
  const input = {
    pricing,
    stores: [led, { ...led, id: "e" }],
    role: "sales",
    materials: [{ id: "sb_ready", flow: "storbild", price: 20, days: 3 }],
    selection: {
      start,
      weeks: 12,
      materials: [{ id: "sb_ready", count: 1 }],
      schedules: {
        b: { mode: "periods", periods: [{ start, end: "2027-01-21" }] },
        e: {
          mode: "periods",
          periods: [
            { start: "2027-01-15", end: "2027-01-21" },
            { start: "2027-02-01", end: "2027-02-07" },
          ],
        },
      },
    },
  };
  const q = calculateQuote(input);
  assert.equal(q.total, 3 * 24 + 40 + 20);
  assert.deepEqual(comparePeriods(input, q), { weekly: 33 });
});

test("Blandade jämförelsepriser respekterar provisionsundantag för varje medium", () => {
  const input = {
    pricing,
    stores: [led, { id: "g", mediaType: "golftv", hasCommission: true }],
    role: "admin",
    selection: {
      weeks: 4,
      months: 1,
      discountPct: 50,
      excludeCommission: true,
    },
  };
  const q = calculateQuote(input);
  assert.equal(q.total, 48 + 31);
  assert.deepEqual(comparePeriods(input, q), {
    weekly: 12,
    monthly: 31,
    annual: { weekly: 12, monthly: 23, total: 52 * 12 + 12 * 23 },
  });
  input.selection = { weeks: 4, months: 1, discountKr: 16 };
  const fixed = comparePeriods(input, calculateQuote(input));
  assert.equal(fixed.weekly, 20);
  assert.equal(fixed.monthly, 31);

  const start = "2027-01-01";
  input.selection = {
    start,
    weeks: 12,
    months: 12,
    discountPct: 50,
    excludeCommission: true,
    schedules: {
      b: { mode: "periods", periods: [{ start, end: "2027-01-28" }] },
      g: { mode: "periods", periods: [{ start, end: "2027-03-31" }] },
    },
  };
  const scheduled = calculateQuote(input);
  assert.equal(scheduled.total, 48 + 69);
  assert.deepEqual(comparePeriods(input, scheduled), {
    weekly: 12,
    monthly: 23,
  });
});

test("Kundofferten specificerar medier, enhetspriser och helår utan att röja ett ersatt pris", () => {
  const input = {
    stores: [led, { id: "g", mediaType: "golftv" }],
    pricing,
    role: "admin",
    selection: { start: "2027-01-01", weeks: 4, months: 3 },
  };
  const sheet = (input) => {
    const q = calculateQuote(input);
    q.comparison = comparePeriods(input, q);
    q.periods = campaignPeriods(input.stores, input.selection);
    return offerSections(
      { ...input, quote: q },
      {
        ref: "TEST",
        customer: {},
        seller: { name: "Säljare" },
      },
    );
  };
  const text = offerText(sheet(input));
  assert.match(text, /Sändningstid Storbild LED · 96 kr/);
  assert.match(text, /Sändningstid Inomhusskärm · 69 kr/);
  assert.match(text, /Jämförelsepris · 24 kr\/vecka \+ 23 kr\/månad/);
  assert.match(text, /Helår · 24 kr\/vecka \+ 23 kr\/månad · 1\s524 kr\/år/);
  const fixedSheet = sheet({
    ...input,
    selection: { ...input.selection, customTotal: 125 },
  });
  assert.equal(fixedSheet.campaign.regular, null);
  assert.deepEqual(fixedSheet.campaign.costs, []);
  assert.deepEqual(fixedSheet.campaign.rates, []);
  assert.doesNotMatch(
    JSON.stringify(fixedSheet),
    /96 kr|69 kr|165 kr|basePrice|unitPrice|commission/,
  );
  const fixed = offerText(fixedSheet);
  assert.match(fixed, /125 kr/);
  assert.doesNotMatch(fixed, /Sändningstid|Jämförelsepris|Helår|96 kr|69 kr/);
  const signs = offerText(
    sheet({
      ...input,
      stores: [led, offer],
      selection: { ...input.selection, signTotals: { d: 60 } },
    }),
  );
  assert.match(signs, /Sändningstid Storbild LED · 96 kr/);
  assert.match(signs, /Storbild på offert · 60 kr/);
  assert.match(signs, /Summa exkl. moms 156 kr/);
  assert.doesNotMatch(signs, /Prissätts separat|Helår/);
});

test("En kampanj som även rabatterar produktion fördelar bara medierabatten på de två enhetspriserna", () => {
  const input = {
    stores: [led, { id: "g", mediaType: "golftv" }],
    pricing: {
      ...pricing,
      campaigns: [
        {
          id: "half",
          flow: "storbild",
          appliesToProduction: true,
          type: "percent",
          value: 50,
        },
      ],
    },
    materials: [{ id: "sb_ready", flow: "storbild", price: 40, days: 2 }],
    role: "sales",
    selection: {
      weeks: 1,
      months: 1,
      campaignId: "half",
      materials: [{ id: "sb_ready", count: 1 }],
    },
  };
  const quote = calculateQuote(input);
  assert.equal(quote.total, 50);
  assert.equal(quote.mediaDiscount, 30);
  assert.equal(quote.media, 60);
  assert.equal(quote.regularTotal, 100);
  assert.equal(quote.adjustment, -50);
  assert.equal(quote.breakdown.materialNet, 20);
  assert.equal(quote.breakdown.totalAdjustment, 0);
  const result = comparePeriods(input, quote);
  assert.equal(result.weekly, 15);
  assert.equal(result.monthly, 16);
});

test("Willystips ges vid 18 respektive 16 procent och följer priset efter rabatt", () => {
  const willysRiks = {
    d1: { len10: 10 },
    d7: { len10: 70 },
    w4: { len10: 200, weekly: { len10: 70 } },
    w10: { len10: 500, weekly: { len10: 50 } },
  };
  const stores = [{ ...tv, chain: "Willys" }];
  const compare = (days, dates) => {
    const input = {
      stores,
      butiksTv: stores,
      pricing: { ...pricing, willysRiks },
      role: "sales",
      selection: {
        seconds: 10,
        willysDays: days,
        discountPct: 5,
        ...(dates
          ? { start: dates[0], willysDates: dates, willysWeeks: false }
          : {}),
      },
    };
    const current = calculateQuote(input);
    return { ...comparePeriods(input, current), total: current.total };
  };
  assert.equal(compare(16).willysTip, undefined);
  assert.deepEqual(compare(17).willysTip, {
    days: 28,
    extraCost: compare(28).total - compare(17).total,
  });
  assert.deepEqual(compare(27).willysTip, { days: 28, extraCost: 0 });
  assert.equal(compare(41).willysTip, undefined);
  assert.deepEqual(compare(42).willysTip, {
    days: 70,
    extraCost: compare(70).total - compare(42).total,
  });
  assert.deepEqual(compare(60).willysTip, { days: 70, extraCost: 0 });
  assert.equal(compare(70).willysTip, undefined);
  assert.equal(compare(42).annual, undefined);
  for (const days of [1, 17, 28, 42, 70]) {
    assert.equal(compare(days).monthly, undefined);
    assert.equal(compare(days).shortPeriod, undefined);
  }
  assert.equal(
    compare(400).total,
    Math.round((400 / 7) * 50) - Math.round(Math.round((400 / 7) * 50) * 0.05),
  );
  const dates = Array.from({ length: 26 }, (_, i) =>
    campaignEnd("2027-01-01", 2 * i + 1),
  );
  assert.deepEqual(compare(26, dates).willysTip, { days: 28, extraCost: 0 });
});

test("Willys prisalternativ följer dagarnas paketpris och tillåten filmlängd", () => {
  const prices = {
    roundingStep: 1,
    willysRiks: { d1: { len7_5: 13000, len10: 15000, len15: 19000 } },
  };
  assert.deepEqual(willysDurationPrices(prices, 1, 15), {
    7.5: 13000,
    10: 15000,
    15: 19000,
    12: 16600,
  });
  assert.equal(willysDurationPrices(prices, 1, 15, 12.5)[12.5], 17000);
  for (const invalid of [12, 9.9, "8", 4, null])
    assert.deepEqual(willysDurationPrices(prices, 1, 10, invalid), {
      7.5: 13000,
      10: 15000,
    });
});

test("Rikspaketet kräver alla synliga Willys och stannar vid nästa prisnivå", () => {
  const butiksTv = [tv, { ...tv, id: "j" }, internal].map((s) => ({
    ...s,
    chain: "Willys",
  }));
  const willysRiks = {
    d1: { len7_5: 6, len10: 9 },
    d7: { len10: 35 },
    w4: { len10: 73, weekly: { len10: 18 } },
    w10: { len10: 99 },
  };
  const options = { butiksTv, pricing: { ...pricing, willysRiks } };
  const selected = butiksTv.slice(0, 2);
  assert.throws(
    () => quote([tv], { willysDays: 7 }, "customer", options),
    RangeError,
  );
  assert.throws(
    () => quote(selected, { willysDays: 7 }, "sales", options),
    RangeError,
  );
  assert.throws(
    () => quote(selected, { willysDays: 1, seconds: 16 }, "customer", options),
    RangeError,
  );
  assert.throws(
    () => quote(selected, { willysDays: 3661 }, "customer", options),
    RangeError,
  );
  assert.equal(
    quote(selected, { willysDays: 1, seconds: 5 }, "customer", options).total,
    6,
  );
  assert.equal(
    quote(selected, { willysDays: 8 }, "customer", options).total,
    40,
  );
  assert.equal(
    quote(selected, { willysDays: 26 }, "customer", options).total,
    73,
  );
  assert.equal(quote(butiksTv, { willysDays: 40 }, "sales", options).total, 99);
});

test("Kampanjens slutdatum hanterar månadsskiften, skottår och helger", () => {
  for (const [start, months, expected] of [
    ["2027-01-01", 1, "2027-01-31"],
    ["2027-01-31", 1, "2027-02-28"],
    ["2028-01-31", 1, "2028-02-29"],
    ["2028-02-29", 12, "2029-02-28"],
    ["2028-12-15", 3, "2029-03-14"],
  ]) {
    assert.equal(campaignPeriods([tv], { start, months })[0].end, expected);
  }
  assert.equal(firstStart(0, "2027-01-01"), "2027-01-06");
  assert.equal(firstStart(6, "2027-01-01"), "2027-01-11");
  assert.equal(periodDays("2028-01-01", "2028-12-31"), 366);
  assert.equal(periodDays("2028-01-01", "2029-01-01"), 367);
  assert.throws(() => periodDays("2028-01-01", "2040-01-01"), RangeError);
  assert.throws(() => periodDays("2028-01-04", "2028-01-02"), RangeError);
  assert.throws(() => periodDays("2027-02-29", "2027-03-01"), RangeError);
});

test("Betalningsalternativ utgår från den längsta valda perioden", () => {
  const start = "2028-01-01";
  const screens = [led, { mediaType: "golftv" }];
  const periods = campaignPeriods(screens, { start, weeks: 4, months: 6 });
  assert.deepEqual(
    periods.map((p) => p.end),
    ["2028-01-28", "2028-06-30"],
  );
  assert.deepEqual(paymentChoices(periods), [
    "Förskott",
    "Månadsvis",
    "Kvartalsvis",
    "Halvårsvis",
  ]);
  assert.deepEqual(
    paymentChoices(campaignPeriods([tv], { start, willysDays: 35 })),
    ["Förskott"],
  );
  assert.deepEqual(
    paymentChoices(campaignPeriods([tv], { start, willysDays: 36 })),
    ["Förskott", "Månadsvis"],
  );
});

test("Prisbas per plats följer provisionsregler. Schema, prisbas och skyltandel kräver rätt roll", () => {
  assert.equal(quote([internal], { tiers: { c: 12 } }, "sales").total, 71);
  assert.equal(quote([tv], { tiers: { a: 12 } }, "sales").total, 41);
  for (const options of [
    { tiers: { a: 12 } },
    { schedules: { a: { mode: "interval", every: 2, offset: 0 } } },
    { discountLabel: "Exempel" },
  ]) {
    assert.throws(() => quote([tv], options), RangeError);
  }
  assert.throws(() => quote([led], { shares: { b: "quarter" } }), RangeError);
  assert.throws(() => quote([tv], { tiers: { c: 12 } }, "sales"), RangeError);
  assert.throws(
    () => quote([led], { signTotals: { b: 1 } }, "sales"),
    RangeError,
  );
  assert.equal(quote([tv], { slice: { units: 0, tier: 12 } }).total, 71);
});
test("Dagväxling räknas som en plats och perioder utan överlapp får ingen samtidig mängdrabatt", () => {
  const start = "2030-01-01",
    second = { ...tv, id: "e" };
  const schedules = {
    a: { mode: "rotation", group: "one", every: 2, offset: 0 },
    e: { mode: "rotation", group: "one", every: 2, offset: 1 },
  };
  const result = quote([tv, second], { start, schedules }, "sales");
  assert.equal(result.total, 41);
  assert.deepEqual(
    result.items.map((x) => x.tier),
    [12, 12],
  );
  assert.equal(
    quote([tv, second], { start, schedules, tierMonths: 1 }, "sales").total,
    71,
  );
  assert.equal(
    quote(
      [tv, second],
      { start, schedules, tiers: { a: "auto", e: "auto" } },
      "sales",
    ).total,
    71,
  );
  assert.deepEqual(
    result.items.map((r) => r.activeDays),
    [16, 15],
  );
  assert.throws(
    () => quote([tv], { start, schedules: { a: schedules.a } }, "sales"),
    RangeError,
  );
  const periods = (start, end) => ({
    mode: "periods",
    periods: [{ start, end }],
  });
  const january = periods(start, "2030-01-31"),
    february = periods("2030-02-01", "2030-02-28");
  assert.equal(
    quote(
      [tv, second],
      { start, schedules: { a: january, e: february } },
      "sales",
    ).total,
    142,
  );
  assert.equal(
    quote(
      [tv, second],
      { start, schedules: { a: january, e: january } },
      "sales",
    ).total,
    119,
  );
  assert.equal(
    quote(
      [tv],
      {
        start,
        schedules: {
          a: { ...january, periods: [...january.periods, ...january.periods] },
        },
      },
      "sales",
    ).total,
    71,
  );
});
test("En annan plats som sänder en del av månaden ändrar inte den första platsens månadspris", () => {
  const cards = {
    ...pricing,
    standardPrices: { m1: { len10: 10000 } },
    multiStoreDiscounts: { nonProv: [0, 0, 0] },
  };
  for (const month of ["2030-01", "2030-02", "2028-02"]) {
    const start = month + "-01";
    const end = campaignPeriods([tv], { start, months: 1 })[0].end;
    for (const a of [
      undefined,
      { mode: "periods", periods: [{ start, end }] },
    ]) {
      const schedules = {
        ...(a ? { a } : {}),
        x: {
          mode: "periods",
          periods: [{ start: month + "-08", end: month + "-14" }],
        },
      };
      const result = quote(
        [tv, { ...tv, id: "x" }],
        { start, schedules },
        "sales",
        { pricing: cards },
      );
      assert.equal(result.items[0].total, 10000, month);
      assert.equal(result.scheduledMonths, 1);
    }
  }
});

test("Mängdrabatt gäller bara samtidiga LED-dagar oavsett hur schemat anges", () => {
  const start = "2030-01-01";
  const date = (n) => campaignEnd(start, n);
  const periods = (a, b) => ({
    mode: "periods",
    periods: [{ start: date(a), end: date(b) }],
  });
  const dates = (a, b) => ({
    mode: "dates",
    dates: Array.from({ length: b - a + 1 }, (_, i) => date(a + i)),
  });
  const cards = {
    ...pricing,
    storbild: { eskilstunaLedWeekly: { 1: [700, 1200] } },
  };
  const price = (b, x) =>
    quote(
      [led, { ...led, id: "x" }],
      { start, weeks: 2, schedules: { b, x } },
      "sales",
      { pricing: cards },
    ).total;
  for (const first of [periods, dates]) {
    for (const second of [periods, dates]) {
      assert.equal(price(first(1, 7), second(8, 14)), 1400);
      assert.equal(price(first(1, 7), second(1, 7)), 1200);
      assert.equal(
        price(first(1, 7), second(5, 11)),
        Math.round(1400 - (200 * 3) / 7),
      );
    }
  }
  const alternate = { mode: "interval", every: 2, offset: 0 };
  assert.equal(price(alternate, { ...alternate, offset: 1 }), 1400);
  assert.equal(
    price(periods(1, 7), { mode: "weekdays", weekdays: [2, 3, 4] }),
    Math.round(1300 - (200 * 3) / 7),
  );
});

test("Dagväxling behåller sin gemensamma rang när en annan plats tillkommer", () => {
  const start = "2030-01-01";
  const stores = [led, { ...led, id: "x" }, { ...led, id: "y" }];
  // Den dubbla visningsandelen ger gruppen första plats även när x visas.
  const selection = { start, weeks: 2, tierWeeks: 1, shares: { b: "double" } };
  const schedules = distributeSchedules(
    stores.slice(0, 2),
    selection,
    "rotation",
  );
  schedules.y = { mode: "dates", dates: [start, "2030-01-02"] };
  const cards = {
    ...pricing,
    storbild: { eskilstunaLedWeekly: { 1: [700, 1120] } },
  };
  const result = quote(stores, { ...selection, schedules }, "sales", {
    pricing: cards,
  });
  assert.deepEqual(
    result.items.map((row) => row.total),
    [1400, 700, 120],
  );
});

test("Veckodagar, kalender och intervall räknar bara aktiva dagar", () => {
  const start = "2030-01-01";
  for (const cfg of [
    {
      mode: "dates",
      dates: ["2030-01-05", "2030-01-12", "2030-01-19", "2030-01-26"],
    },
    { mode: "weekdays", weekdays: [6] },
    { mode: "interval", every: 7, offset: 4 },
  ]) {
    const result = quote([tv], { start, schedules: { a: cfg } }, "sales");
    assert.equal(result.items[0].activeDays, 4);
    assert.equal(result.total, Math.round((71 * 4) / 31));
  }
  for (const cfg of [
    { mode: "interval", every: 0, offset: 0 },
    { mode: "dates", dates: [start, start] },
    { mode: "dates", dates: ["2031-02-29"] },
    { mode: "weekdays", weekdays: [] },
    { mode: "periods", periods: [{ start, end: "2029-01-02" }] },
  ])
    assert.throws(
      () => quote([tv], { start, schedules: { a: cfg } }, "sales"),
      RangeError,
    );
});
test("Willys visar hela ISO-veckor med rätt veckonummer vid årsskiften", () => {
  const december = ["2026-12-27", "2026-12-31"];
  const january = ["2027-01-01", "2027-01-12"];
  const weeks = [
    { number: 53, start: "2026-12-28", end: "2027-01-03" },
    { number: 1, start: "2027-01-04", end: "2027-01-10" },
  ];
  assert.deepEqual(calendarWeeks(december, december[0], january[1]), [
    weeks[0],
  ]);
  assert.deepEqual(calendarWeeks(january, december[0], january[1]), weeks);
  assert.deepEqual(calendarWeeks(january, january[0], january[1]), [weeks[1]]);
  assert.deepEqual(calendarWeeks([], "", ""), []);
});
test("Lediga dagar i Willys påverkar inte priset. Datum måste vara unika och veckor kompletta", () => {
  const stores = [{ ...tv, chain: "Willys" }],
    start = "2030-01-01";
  const config = {
    butiksTv: stores,
    pricing: {
      ...pricing,
      willysRiks: { d1: { len10: 90 }, d2: { len10: 125 } },
    },
  };
  const options = { willysDays: 2, willysDates: [start, "2030-03-01"], start };
  assert.equal(quote(stores, options, "customer", config).total, 125);
  assert.equal(campaignPeriods(stores, options)[0].end, "2030-03-01");
  for (const bad of [
    { willysWeeks: true },
    { willysDates: [start, start] },
    { willysDays: 1 },
  ]) {
    assert.throws(
      () => quote(stores, { ...options, ...bad }, "customer", config),
      RangeError,
    );
  }
});

test("Periodtexten visar Willys valda dagar en gång och behåller vanliga datumintervall", () => {
  const stores = [
    { ...tv, chain: "Willys" },
    { ...tv, id: "b", chain: "Willys" },
  ];
  const start = "2030-01-01";
  const dates = [start, "2030-01-05", "2030-01-13"];
  const periods = campaignPeriods(stores, {
    start,
    willysDays: dates.length,
    willysDates: dates,
  });
  assert.deepEqual(periods.map(campaignPeriodText), [
    "Willys rikspaket · 2030-01-01 – 2030-01-13\nValda dagar · 2030-01-01, 2030-01-05, 2030-01-13",
  ]);
  assert.deepEqual(
    campaignPeriods(stores, { start, months: 1 }).map(campaignPeriodText),
    ["Butiks-TV · 2030-01-01 – 2030-01-31"],
  );
});

test("Förifylld visningsandel med två decimaler har samma pris som hel andel", () => {
  const screen = { ...led, spotLength: 15, loopSeconds: 180 };
  const percent = fullSharePercent(screen);
  assert.equal(percent, 8.33);
  const selection = { weeks: 4, shares: { b: percent } };
  assert.equal(shareRatio(screen, selection), 1);
  assert.equal(
    quote([screen], selection, "sales").total,
    quote([screen], { weeks: 4 }, "sales").total,
  );
  assert.ok(shareRatio(screen, { shares: { b: 8.32 } }) < 1);
  assert.ok(shareRatio(screen, { shares: { b: 8.34 } }) > 1);
});

test("Visningsandelen i offert, kopia och bokning följer samma gränser som priset", () => {
  const screen = { ...led, name: "Torget", spotLength: 10, loopSeconds: 160 };
  for (const [requested, percent, label] of [
    [50, 31.25, "31,25"],
    [0.1, 0.31, "0,31"],
    [7.75, 7.75, "7,75"],
    ["half", 3.13, "3,13"],
  ]) {
    const selection = {
      start: "2030-01-01",
      weeks: 4,
      shares: { b: requested },
    };
    const ratio = shareRatio(screen, selection);
    assert.equal(sharePercent(screen, ratio), percent);
    const stores = [screen];
    const summary = {
      stores,
      selection,
      quote: quote(stores, selection, "sales"),
      periods: campaignPeriods(stores, selection),
    };
    for (const mode of ["detailed", "clipboard", "booking"])
      assert.ok(
        campaignText({ ...summary, [mode]: true }).includes(
          label + " % av slingan",
        ),
      );
  }
  assert.equal(shareText(1, led), "Hel visningsandel");
  assert.equal(
    quote([screen], { shares: { b: 50 } }, "sales").total,
    quote([screen], { shares: { b: 31.25 } }, "sales").total,
  );
});

test("Separat inomhusstart följer med när sista LED-skylten tas bort och läggs tillbaka", () => {
  const period = { start: "2030-01-01", indoorStart: "2030-03-01" };
  const field = (hasWeeks) => startField(period, false, hasWeeks);
  assert.equal(period[field(true)], "2030-01-01");
  assert.equal(period[field(false)], "2030-03-01");
  period[field(false)] = "2030-03-15";
  assert.equal(period.indoorStart, "2030-03-15");
  assert.equal(period[field(true)], "2030-01-01");
  period.indoorStart = "";
  assert.equal(period[field(false)], "2030-01-01");
});

test("Skärmar med kort period, separata starter, viktad visningsandel och fast skyltpris", () => {
  const start = "2030-01-01",
    indoorStart = "2030-02-01",
    ledEnd = "2030-01-03";
  const a = { ...led, spotLength: 10, loopSeconds: 100 },
    second = { ...a, id: "e" },
    golf = { id: "g", mediaType: "golftv" };
  assert.equal(quote([a], { start, ledEnd }).total, Math.round((3 * 29) / 7));
  assert.equal(quote([a], { shares: { b: "double" } }, "sales").total, 58);
  assert.equal(
    quote([a], { shares: { b: 2.5 } }, "sales").total,
    Math.round(29 * 0.25 * 2 * 0.73),
  );
  assert.equal(
    quote([a, second], { shares: { b: "quarter" } }, "sales").total,
    29 + Math.round(18 * 0.25 * 2 * 0.73),
  );
  assert.throws(() => quote([a], { shares: { b: 51 } }, "sales"), RangeError);
  assert.equal(
    quote([offer], { weeks: 4, signTotals: { d: 123 } }, "admin").total,
    123,
  );
  assert.throws(
    () =>
      quote(
        [offer],
        { signTotals: { d: 123 }, unitPrices: { d: 50 } },
        "admin",
      ),
    RangeError,
  );
  assert.deepEqual(
    campaignPeriods([a, golf], { start, ledEnd, months: 1, indoorStart }).map(
      (p) => [p.start, p.end],
    ),
    [
      [start, ledEnd],
      [indoorStart, "2030-02-28"],
    ],
  );
});

test("Dagväxling ger årsbas för LED och respekterar provisionsregler för butiker", () => {
  const start = "2030-01-01";
  const schedules = (a, b) => ({
    [a]: { mode: "rotation", group: "pair", every: 2, offset: 0 },
    [b]: { mode: "rotation", group: "pair", every: 2, offset: 1 },
  });
  const screens = [led, { ...led, id: "second" }],
    options = { start, weeks: 4, schedules: schedules("b", "second") };
  const price = {
    ...pricing,
    storbild: {
      ...pricing.storbild,
      eskilstunaLedWeekly: {
        ...pricing.storbild.eskilstunaLedWeekly,
        52: [10, 16],
      },
    },
  };
  const result = quote(screens, options, "sales", { pricing: price });
  assert.equal(result.total, 40);
  assert.equal(
    quote(screens, { ...options, tierWeeks: 4 }, "sales", { pricing: price })
      .total,
    96,
  );
  const rotated = distributeSchedules(screens, options, "rotation");
  const changed = { ...options, schedules: rotated, tierWeeks: 4 };
  assert.equal(quote(screens, changed, "sales", { pricing: price }).total, 40);
  assert.equal(
    quote(screens, { ...changed, tiers: { b: 4, second: "auto" } }, "sales", {
      pricing: price,
    }).total,
    96,
  );
  const preset = distributeSchedules(screens, changed, "rotation");
  assert.equal(
    quote(screens, { ...changed, schedules: preset }, "sales", {
      pricing: price,
    }).total,
    96,
  );
  removeSchedules(rotated, ["b"]);
  assert.deepEqual(rotated, {});
  assert.equal(quote(screens, changed, "sales", { pricing: price }).total, 160);
  const mixed = quote(
    [tv, internal],
    { start, schedules: schedules("a", "c") },
    "sales",
  );
  assert.equal(mixed.items.find((x) => x.id === "c").tier, 1);
  assert.equal(mixed.items.find((x) => x.id === "a").tier, 12);
});
test("Dagväxling sparar årsbas per plats och respekterar provisionsvillkor efter byte av gemensam prisbas", () => {
  const stores = [tv, internal, { ...tv, id: "own" }];
  const s = { start: "2030-01-01", months: 1, tiers: { own: 3 } };
  const schedules = distributeSchedules(stores, s, "rotation");
  assert.equal(schedules.own.annualTier, false);
  const selection = { ...s, schedules, tierMonths: 6 };
  const result = quote(stores, selection, "sales");
  const tiers = Object.fromEntries(
    result.items.map((row) => [row.id, row.tier]),
  );
  assert.deepEqual(tiers, { a: 12, c: 1, own: 3 });
  const warning = quote(stores, selection, "sales", {
    pricing: {
      ...pricing,
      rules: { ...pricing.rules, allowSellerProvTierOverride: "warn" },
    },
  }).items.find((row) => row.id === "c");
  assert.equal(warning.tier, 12);
  assert.equal(warning.tierWarning, true);
  assert.throws(() => quote(stores, selection), RangeError);
  schedules.a.annualTier = "false";
  assert.throws(() => quote(stores, selection, "sales"), RangeError);
});
test("Nästa delperiod ger 28 dagars uppehåll och fyra LED-veckor eller 60 dagars uppehåll och tre månader", () => {
  const next = nextStorePeriod("storbild_led", "2027-01-28");
  assert.deepEqual(next, { start: "2027-02-26", end: "2027-03-25" });
  const start = "2027-01-01";
  const periods = [{ start, end: "2027-01-28" }, next];
  const selection = {
    start,
    weeks: 4,
    schedules: { b: { mode: "periods", periods } },
  };
  assert.equal(quote([led], selection, "sales").items[0].activeDays, 56);
  for (const type of ["butikstv", "golftv"])
    assert.deepEqual(nextStorePeriod(type, "2026-09-30"), {
      start: "2026-11-30",
      end: "2027-02-28",
    });
  assert.throws(() => nextStorePeriod("butikstv", ""), RangeError);
});
test("Fakturering räknar överlappande etapper en gång och bortser från uppehåll", () => {
  const start = "2030-01-01";
  const a = {
    mode: "periods",
    periods: [
      { start, end: "2030-01-07" },
      { start: "2030-04-01", end: "2030-04-07" },
    ],
  };
  const b = { mode: "periods", periods: [{ start, end: "2030-01-21" }] };
  const periods = campaignPeriods([tv, { ...tv, id: "e" }], {
    start,
    months: 3,
    schedules: { a, e: b },
  });
  assert.equal(periods[0].activeDays, 28);
  assert.equal(periodLength(periods[0]), 28);
  assert.deepEqual(paymentChoices(periods), ["Förskott"]);
  assert.ok(
    paymentChoices(campaignPeriods([offer], { start, weeks: 1 })).includes(
      "Årsvis",
    ),
  );
  assert.deepEqual(
    paymentChoices(campaignPeriods([led, offer], { start, weeks: 1 })),
    ["Förskott"],
  );
});

test("Datum kan skrivas kompakt och i kalenderformat, även över skottdagen", () => {
  for (const d of [
    "280229",
    "20280229",
    "2028-02-29",
    "28/2/2028",
    "29.02.2028",
    "  28-02-29 ",
  ])
    assert.equal(
      parseCampaignDate(d),
      d === "28/2/2028" ? "2028-02-28" : "2028-02-29",
    );
  assert.equal(parseCampaignDate("1/3/28"), "2028-03-01");
  for (const d of [
    "",
    "0",
    "20290229",
    "270231",
    "2028-13-31",
    "2028-02-00",
    "2028-1-2x",
  ])
    assert.equal(parseCampaignDate(d), "");
  assert.equal(campaignEnd(parseCampaignDate("280228"), 3), "2028-03-01");
});
test("Kontrollsiffra och uppgifter vid byte av medium", () => {
  for (const number of ["9999999999", "999999-9999", "16999999-9999"])
    assert.equal(organizationNumber(number), "9999999999");
  for (const number of ["999999-9998", "0000000000", "999999", "x9999999999"])
    assert.equal(organizationNumber(number), null);
  const fields = {
    company: "Exempel",
    name: "Namn",
    invoiceEmail: "exempel@example.org",
    orgNr: "999999-9999",
    reference: "Ref",
  };
  assert.deepEqual(
    companyFields({
      ...fields,
      notes: "Privat",
      accepted: true,
      authorized: true,
      terms: true,
      payment: "Årsvis",
      challenge: "token",
      website: "",
    }),
    fields,
  );
});
test("Säljaren kan kombinera längder men kunden får bara matchande produktion", () => {
  assert.equal(
    materialForSelection("prod_10", [tv], 15, true, true),
    "prod_15_20",
  );
  assert.equal(
    materialForSelection("prod_10", [tv], 15, true, false),
    "prod_10",
  );
  assert.equal(
    materialForSelection("prod_10", [tv], 15, false, false),
    "prod_15_20",
  );
  assert.equal(
    materialForSelection(
      "prod_visit",
      [{ ...tv, region: "Gävleborg" }],
      15,
      true,
      true,
    ),
    "prod_visit",
  );
  assert.equal(
    materialForSelection(
      "prod_visit",
      [{ ...tv, region: "Gävleborg" }],
      15,
      false,
    ),
    null,
  );
});
test("Om en plats tas bort fortsätter dagväxlingen i samma ordning", () => {
  const rotate = (offset) => ({
    mode: "rotation",
    group: "first",
    every: 3,
    offset,
  });
  const schedules = {
    a: rotate(0),
    c: rotate(2),
    b: rotate(1),
    other: { mode: "weekdays", weekdays: [1] },
  };
  removeSchedules(schedules, ["b"]);
  assert.deepEqual([schedules.a.offset, schedules.c.offset], [0, 1]);
  assert.equal(schedules.a.every, 2);
  assert.equal(schedules.c.every, 2);
  removeSchedules(schedules, ["a"]);
  assert.deepEqual(schedules, { other: { mode: "weekdays", weekdays: [1] } });
});
test("En blandad följd delar ett gemensamt år med LED först, oavsett katalogordning", () => {
  const indoor = { id: "g", mediaType: "golftv", hasCommission: true };
  const stores = [indoor, { ...led, hasCommission: true }];
  const selection = { start: "2027-01-01", months: 12, weeks: 12 };
  const schedules = distributeSchedules(stores, selection, "periods");
  assert.deepEqual(schedules.b.periods, [
    { start: "2027-01-01", end: "2027-07-02" },
  ]);
  assert.deepEqual(schedules.g.periods, [
    { start: "2027-07-03", end: "2027-12-31" },
  ]);
  const q = quote(stores, { ...selection, schedules }, "sales", {
    pricing: {
      ...pricing,
      storbild: { ...pricing.storbild, eskilstunaLedWeekly: { 26: [26] } },
    },
  });
  assert.deepEqual(
    q.items.map((r) => [r.id, r.activeDays]),
    [
      ["b", 183],
      ["g", 182],
    ],
  );
  assert.equal(
    q.total,
    Math.round((26 * 183) / 7) + Math.round((23 * 12 * 182) / 365),
  );
  assert.equal(q.breakdown.commissionNet, q.total);
  assert.equal(q.breakdown.regularNet, 0);
  assert.equal(q.items[0].net, q.storbild_led);
  assert.equal(q.items[1].net, q.golftv);
  const leap = distributeSchedules(
    stores,
    {
      start: "2028-01-01",
      months: 6,
      weeks: 4,
    },
    "periods",
  );
  assert.equal(leap.b.periods[0].end, "2028-07-01");
  assert.equal(leap.g.periods[0].end, "2028-12-31");
  const rotation = distributeSchedules(stores, selection, "rotation");
  assert.equal(rotation.b.offset, 0);
  assert.equal(rotation.g.offset, 1);
});

test("Ett enda medium behåller sin period och fasta månadssteg stannar vid månadsslut", () => {
  const indoor = { id: "g", mediaType: "golftv" };
  const selection = {
    start: "2027-01-31",
    indoorStart: "2027-05-01",
    weeks: 4,
    months: 6,
  };
  const screens = [led, { ...led, id: "x" }];
  const inside = [indoor, { ...indoor, id: "x" }];
  const weeks = distributeSchedules(screens, selection, "periods");
  assert.equal(weeks.b.periods[0].end, "2027-02-13");
  assert.equal(weeks.x.periods[0].end, "2027-02-27");
  const months = distributeSchedules(inside, selection, "periods");
  assert.equal(months.g.periods[0].start, "2027-05-01");
  assert.equal(months.x.periods[0].end, "2027-10-31");
  const fixed = distributeSchedules([indoor, led], selection, "periods", "m1");
  assert.equal(fixed.b.periods[0].end, "2027-02-28");
  assert.equal(fixed.g.periods[0].start, "2027-03-01");
  assert.equal(fixed.g.periods[0].end, "2027-03-31");
});

test("LED och inomhusskärm kan turas om med var sin årsbas", () => {
  const indoor = { id: "g", mediaType: "golftv" };
  const selection = {
    start: "2030-01-01",
    months: 1,
    weeks: 4,
    schedules: {
      b: { mode: "rotation", group: "both", every: 2, offset: 0 },
      g: { mode: "rotation", group: "both", every: 2, offset: 1 },
    },
  };
  const cards = {
    ...pricing,
    storbild: {
      ...pricing.storbild,
      golfTvMonthly: { 1: 31, 12: 11 },
      eskilstunaLedWeekly: { 1: [29], 52: [12] },
    },
  };
  const q = quote([led, indoor], selection, "admin", { pricing: cards });
  assert.deepEqual(
    q.items.map((r) => [r.tier, r.activeDays]),
    [
      [52, 14],
      [12, 15],
    ],
  );
  const withLedTier = { ...selection, tierWeeks: 1 };
  const schedules = distributeSchedules([led, indoor], withLedTier, "rotation");
  const changed = quote(
    [led, indoor],
    { ...withLedTier, schedules, tierMonths: 1 },
    "admin",
    { pricing: cards },
  );
  assert.deepEqual(
    changed.items.map((row) => row.tier),
    [1, 12],
  );
  assert.throws(
    () =>
      quote(
        [indoor],
        { ...selection, schedules: { g: selection.schedules.g } },
        "admin",
      ),
    RangeError,
  );
  const plans = scheduleRows([led, indoor], selection);
  assert.equal(plans[0].start, "2030-01-01");
  assert.equal(plans[1].start, "2030-01-02");
  assert.equal(plans[0].mask, "10".repeat(13) + "1");
  selection.schedules.g.offset = 0;
  assert.throws(() => quote([led, indoor], selection, "admin"), RangeError);
});
test("En blandad dagväxling måste behålla takten även när startdatum ändras", () => {
  const stores = [led, { id: "g", mediaType: "golftv" }];
  const selection = { start: "2030-01-01", weeks: 1, months: 1 };
  const schedules = distributeSchedules(stores, selection, "rotation");
  const calculate = (indoorStart) =>
    quote(stores, { ...selection, indoorStart, schedules }, "sales");
  assert.doesNotThrow(() => calculate("2030-01-03"));
  assert.throws(() => calculate("2030-01-02"), /dagväxling/);
});

test("Nollpris på en offertskylt behandlas som väntande pris, oavsett prisfält", () => {
  for (const field of ["signTotals", "unitPrices"]) {
    const q = quote([led, offer], { [field]: { d: 0 } }, "admin");
    assert.equal(q.quoteCount, 1);
    assert.equal(q.total, quote([led]).total);
    assert.equal(q.items.find((i) => i.id === "d").total, null);
  }
  assert.equal(quote([led], { unitPrices: { b: 0 } }, "admin").quoteCount, 0);
});

test("Offertskyltar debiteras för minst en vecka vid veckopris men behåller fast totalpris", () => {
  const short = { start: "2027-01-01", ledEnd: "2027-01-03" };
  const input = {
    stores: [offer],
    pricing,
    role: "admin",
    selection: { ...short, unitPrices: { d: 7000 } },
  };
  assert.equal(comparePeriods(input, calculateQuote(input)).weekly, 7000);
  assert.equal(
    quote([offer], { ...short, unitPrices: { d: 7000 } }, "admin").total,
    7000,
  );
  assert.equal(
    quote([offer], { ...short, signTotals: { d: 3000 } }, "admin").total,
    3000,
  );
  assert.equal(
    quote(
      [offer],
      { ...short, ledEnd: "2027-01-10", unitPrices: { d: 7000 } },
      "admin",
    ).total,
    10000,
  );
});

test("Intervall använder kampanjens prisnivå, samma månadsregel och exakt antal LED-veckor", () => {
  const start = "2027-01-01",
    interval = { mode: "interval", every: 2, offset: 0 };
  const screen = quote(
    [led],
    { start, ledEnd: "2027-01-25", schedules: { b: interval } },
    "sales",
  );
  assert.equal(screen.items[0].tier, 1);
  assert.equal(screen.items[0].activeDays, 13);
  assert.equal(screen.total, Math.round((29 * 13) / 7));
  const month = quote(
    [tv],
    { start, end: "2027-01-30", schedules: { a: interval } },
    "sales",
  );
  assert.equal(month.total, Math.round(71 / 2));
  const longer = quote(
    [tv],
    { start, end: "2027-06-24", schedules: { a: interval } },
    "sales",
  );
  assert.equal(longer.items[0].tier, 3);
  assert.equal(longer.items[0].activeDays, 88);
  assert.equal(longer.total, Math.round((61 * 88) / 30.416));
  const weekdays = quote(
    [tv],
    {
      start,
      end: "2027-01-31",
      schedules: { a: { mode: "weekdays", weekdays: [1, 3, 5] } },
    },
    "sales",
  );
  assert.equal(weekdays.items[0].activeDays, 13);
  assert.equal(weekdays.total, Math.round((71 * 13) / 31));
});

test("Hela månader i egna TV-perioder debiteras exakt upp till 36 månader", () => {
  const start = "2027-01-15";
  for (const [months, end] of [
    [13, "2028-02-14"],
    [24, "2029-01-14"],
    [36, "2030-01-14"],
  ]) {
    const schedules = { a: { mode: "periods", periods: [{ start, end }] } };
    const q = quote([tv], { start, schedules }, "sales");
    assert.equal(q.scheduledMonths, months);
    assert.equal(q.total, months * pricing.standardPrices.m12.len10);
  }
});

test("Jämförelsepriset för 42 dagar i eget schema följer beräknad månadslängd", () => {
  const start = "2027-01-15";
  const input = {
    stores: [tv],
    role: "sales",
    pricing: { ...pricing, standardPrices: { m1: { len10: 6300 } } },
    selection: {
      start,
      months: 12,
      seconds: 10,
      schedules: {
        a: { mode: "periods", periods: [{ start, end: "2027-02-25" }] },
      },
    },
  };
  const q = calculateQuote(input);
  assert.equal(q.total, 8699);
  assert.deepEqual(comparePeriods(input, q), { monthly: 6300 });
});

test("Sju LED-skärmar med tolv veckor i följd kan passera ett år", () => {
  const stores = Array.from({ length: 7 }, (_, i) => ({
    ...led,
    id: String(i),
  }));
  const selection = { start: "2027-01-15", weeks: 12 };
  selection.schedules = distributeSchedules(
    stores,
    selection,
    "periods",
    "w12",
  );
  assert.equal(campaignPeriods(stores, selection)[0].end, "2028-08-24");
  const q = quote(stores, selection, "admin", {
    pricing: {
      ...pricing,
      storbild: { ...pricing.storbild, eskilstunaLedWeekly: { 52: [3475] } },
    },
  });
  assert.equal(q.total, 291900);
  assert.ok(q.items.every((row) => row.activeDays === 84));
  const tooMany = Array.from({ length: 11 }, (_, i) => ({
    ...led,
    id: String(i),
  }));
  assert.throws(
    () => distributeSchedules(tooMany, selection, "periods", "w52"),
    RangeError,
  );
  selection.schedules[6].periods = [{ start: "2038-01-01", end: "2038-01-05" }];
  assert.throws(() => campaignPeriods(stores, selection), RangeError);
  assert.throws(() => quote(stores, selection, "admin"), RangeError);
});

test("Ett år inomhus kan följas av en ny delperiod med uppehåll", () => {
  const stores = [{ id: "g", mediaType: "golftv" }];
  const first = { start: "2027-01-15", end: "2028-01-14" };
  const periods = [first, nextStorePeriod("golftv", first.end)];
  const selection = {
    start: first.start,
    months: 12,
    schedules: { g: { mode: "periods", periods } },
  };
  const [period] = campaignPeriods(stores, selection);
  assert.equal(period.end, "2028-06-14");
  assert.equal(period.activeDays, 457);
  assert.equal(quote(stores, selection, "sales").items[0].activeDays, 457);
});

test("Formuläret visar nummertyp och grupperar svenska telefonnummer", () => {
  assert.equal(
    organizationType(organizationNumber("999999-9999")),
    "Juridisk person",
  );
  assert.equal(
    organizationType(organizationNumber("000000-0018")),
    "Enskild firma",
  );
  assert.equal(organizationType(organizationNumber("000000-0000")), "");
  for (const [input, formatted] of [
    ["+46 (0)70 1234567", "070-123 45 67"],
    ["0046337222400", "033-722 24 00"],
    ["0812345678", "08-123 456 78"],
    ["032012345", "0320-123 45"],
    ["+47 12345678", "+47 12345678"],
    ["123", "123"],
  ]) {
    assert.equal(formatSwedishPhone(input), formatted);
    assert.equal(formatSwedishPhone(formatted), formatted);
  }
});

test("Butiks-TV över ett år har årsbetalning efter dag 370 och stöd för scheman", () => {
  const start = "2027-01-01",
    end = campaignEnd(start, 400);
  const selection = {
    start,
    end,
    schedules: { a: { mode: "interval", every: 2, offset: 0 } },
  };
  assert.equal(end, "2028-02-04");
  const periods = campaignPeriods([tv], selection);
  assert.equal(paymentChoices(periods).at(-1), "Årsvis");
  assert.equal(
    paymentChoices([{ start, end: campaignEnd(start, 370) }]).includes(
      "Årsvis",
    ),
    false,
  );
  assert.equal(
    quote([tv], selection, "sales").total,
    Math.round((41 * 200) / 30.416),
  );
  assert.equal(scheduleRows([tv], selection)[0].mask.length, 399);
  assert.throws(() => quote([led], { start, ledEnd: end }), RangeError);
});

test("Fast rabatt förbrukar först rabattutrymmet utan provision, även vid kampanjpris", () => {
  const stores = [tv, internal];
  // Efter mängdrabatt återstår 48 kr utan provision och 71 kr med provision.
  const seller = (discountKr) =>
    quote(stores, { discountKr }, "sales").breakdown;
  assert.deepEqual(seller(2), {
    regularNet: 46,
    commissionNet: 71,
    materialDiscount: 0,
    materialNet: 0,
    totalAdjustment: 0,
  });
  assert.deepEqual(seller(4), {
    regularNet: 45,
    commissionNet: 70,
    materialDiscount: 0,
    materialNet: 0,
    totalAdjustment: 0,
  });
  assert.deepEqual(seller(999), {
    regularNet: 45,
    commissionNet: 69,
    materialDiscount: 0,
    materialNet: 0,
    totalAdjustment: 0,
  });
  const admin = quote(stores, { discountKr: 50 }, "admin");
  assert.equal(admin.breakdown.regularNet, 0);
  assert.equal(admin.breakdown.commissionNet, 69);
  const campaign = { ...pricing.campaigns[0], appliesToCommission: true };
  const fixed = quote(stores, { campaignId: campaign.id }, "sales", {
    pricing: { ...pricing, campaigns: [campaign] },
  });
  assert.equal(fixed.breakdown.regularNet, 31);
  assert.equal(fixed.breakdown.commissionNet, 71);
  assert.equal(fixed.items.find((row) => row.id === tv.id).salesDiscount, 17);
});

test("Säljarkalkylens nettorader stämmer efter mängdrabatt, provisionsgränser och kampanjrabatt", () => {
  const result = quote([tv, internal], { discountPct: 10 }, "sales");
  const regular = result.items.find((item) => item.id === tv.id);
  const commission = result.items.find((item) => item.id === internal.id);
  assert.equal(commission.salesDiscount, 1);
  assert.equal(regular.volumeDiscount, 23);
  assert.equal(regular.salesDiscount, 3);
  assert.equal(regular.volumeDiscountPct, (23 * 100) / 71);
  assert.equal(regular.salesDiscountPct, (3 * 100) / 48);
  assert.deepEqual(result.breakdown, {
    commissionNet: 70,
    regularNet: 45,
    materialDiscount: 0,
    materialNet: 0,
    totalAdjustment: 0,
  });
  assert.equal(regular.net + commission.net, result.total);
  const excluded = quote(
    [tv, internal],
    { discountKr: 15, excludeCommission: true },
    "admin",
  );
  assert.equal(excluded.breakdown.commissionNet, 71);
  assert.equal(excluded.breakdown.regularNet, 33);
  for (const selection of [
    { campaignId: "demo" },
    { discountKr: 7 },
    { discountPct: 10 },
  ]) {
    const q = quote(
      [tv, internal, { ...tv, id: "e" }],
      {
        ...selection,
        start: "2027-01-01",
        end: "2027-01-16",
        materials: [{ id: film.id, count: 1 }],
      },
      "sales",
    );
    const { regularNet, commissionNet, materialDiscount } = q.breakdown;
    assert.equal(
      q.items.reduce((sum, row) => sum + row.net, 0),
      regularNet + commissionNet,
    );
    assert.equal(
      regularNet + commissionNet + q.material - materialDiscount,
      q.total,
    );
  }
});

test("Säljarkalkylen skiljer fast pris från rabatt och hanterar nollbelopp", () => {
  const q = quote(
    [tv],
    {
      customTotal: 98,
      customMaterial: 10,
      discountKr: 5,
      materials: [{ id: film.id, count: 2 }],
    },
    "admin",
  );
  assert.equal(q.regularTotal, 81);
  assert.equal(q.adjustment, 17);
  assert.equal(q.breakdown.regularNet, 66);
  assert.equal(q.breakdown.materialNet, 10);
  assert.equal(q.breakdown.totalAdjustment, 22);
  assert.equal(q.total, 98);
  const zero = quote([tv], { unitPrices: { a: 0 } }, "admin");
  assert.equal(zero.items[0].volumeDiscountPct, null);
  assert.equal(zero.items[0].salesDiscountPct, null);
});

test("Periodsteget och intern utskrift kombinerar delperioder med veckoschema", () => {
  const stores = [tv, { ...tv, id: "x" }];
  const start = "2027-01-01";
  const selection = { start, months: 1 };
  assert.deepEqual(scheduleGrids(stores, selection), []);
  assert.equal(scheduleGrids(stores, selection, true)[0].length, 2);
  selection.schedules = {
    a: { mode: "periods", periods: [{ start, end: "2027-01-07" }] },
  };
  assert.equal(scheduleGrids(stores, selection).length, 1);
  selection.schedules.x = { mode: "interval", every: 2, offset: 0 };
  const [periods, weekly] = scheduleGrids(stores, selection);
  assert.deepEqual(scheduleGrids(stores, selection, true), [periods, weekly]);
  assert.equal(periodOverview(periods).days, 7);
  assert.equal(weekly.length, 2);
  assert.equal(weekly[1].mask.slice(0, 7), "1010101");
});

test("Periodöversikten separerar överlapp och utelämnar uppehåll", () => {
  const start = "2027-01-01";
  const places = [
    { ...tv, name: "A" },
    { ...tv, id: "b", name: "B" },
  ];
  const rows = scheduleRows(places, {
    start,
    months: 1,
    schedules: {
      a: {
        mode: "periods",
        periods: [
          { start, end: "2027-01-05" },
          { start: "2027-01-10", end: "2027-01-11" },
        ],
      },
      b: {
        mode: "periods",
        periods: [{ start: "2027-01-03", end: "2027-01-07" }],
      },
    },
  });
  const overview = periodOverview(rows);
  assert.equal(overview.days, 9);
  assert.deepEqual(
    overview.slices.map((s) => [s.days, s.names]),
    [
      [2, ["A"]],
      [3, ["A", "B"]],
      [2, ["B"]],
      [2, ["A"]],
    ],
  );
  const [row] = scheduleRows(places, {
    start,
    months: 1,
    schedules: { a: { mode: "interval", every: 3, offset: 2 } },
  });
  assert.equal(row.every, 3);
  assert.equal(row.anchor, start);
  assert.equal(periodOverview([row]), null);
});

test("Offert och kopierad sammanställning visar format, separata perioder och jämförelsepris", () => {
  const stores = [
    { ...led, name: "Torget", resolution: "640x320", supportsMotion: false },
    {
      id: "g",
      name: "Klubben",
      mediaType: "golftv",
      resolution: "1080x1920",
      supportsMotion: true,
      motionFormat: "MP4, 7 sek",
    },
  ];
  const input = {
    stores,
    pricing,
    role: "admin",
    selection: {
      start: "2027-01-01",
      weeks: 4,
      indoorStart: "2027-03-01",
      months: 3,
    },
  };
  const q = calculateQuote(input);
  q.periods = campaignPeriods(stores, input.selection);
  q.comparison = comparePeriods(input, q);
  const summary = { ...input, quote: q };
  const copy = campaignText({ ...summary, clipboard: true });
  const doc = offerDocument(summary, { ref: "TEST", customer: {}, seller: {} });
  for (const text of [copy, doc]) {
    assert.match(
      text,
      /Torget .*640x320.*Endast stillbild.*2027-01-01 – 2027-01-28/,
    );
    assert.match(
      text,
      /Klubben .*1080x1920.*MP4, 7 sek.*2027-03-01 – 2027-05-31/,
    );
    assert.match(text, /Jämförelsepris · 24 kr\/vecka \+ 23 kr\/månad/);
  }
  assert.doesNotMatch(copy, /Helår/);
  assert.doesNotMatch(
    campaignText({
      ...summary,
      clipboard: true,
      selection: { ...input.selection, customTotal: q.total },
    }),
    /Jämförelsepris/,
  );
  // Underlaget för validering av gamla länkar måste förbli oförändrat.
  assert.doesNotMatch(
    campaignText({ ...summary, includeLocationDates: false }),
    /Endast stillbild|MP4, 7 sek|Jämförelsepris/,
  );
});

test("Offert och bokningskopia har platsfakta, Portalen och valda företagsuppgifter utan internpris", () => {
  const store = {
    ...led,
    name: "Torget",
    city: "Teststad",
    address: "Gatan 4",
    screens: 2,
    totalViewsPerDay: 800,
    minViewsPerScreen: 400,
    broadcastHours: "06–23",
    fromPrice: 321987,
  };
  const selection = {
    start: "2027-01-01",
    weeks: 4,
    halfSov: true,
    materials: [{ id: "sb_portalen", count: 1 }],
  };
  const q = quote([store], selection, "sales", {
    materials: [
      {
        id: "sb_portalen",
        name: "Portalen",
        flow: "storbild",
        days: 1,
        price: 8,
      },
    ],
  });
  const customer = {
    company: "Test AB",
    orgNr: "999999-9999",
    payment: "Månadsvis",
    reference: "Ekonomi",
    notes: "privat anteckning",
  };
  const doc = offerDocument(
    {
      selection,
      stores: [store],
      quote: q,
      periods: campaignPeriods([store], selection),
    },
    { ref: "ABC", customer, seller: { name: "Säljare" }, until: "2027-01-01" },
  );
  assert.match(doc, /Gatan 4, Teststad/);
  assert.match(doc, /1 dubbelsidig skärm/);
  assert.match(doc, /400 visningar\/dag/);
  assert.match(doc, /minst 200 per skärm/);
  assert.ok(doc.includes(portalGuide));
  assert.doesNotMatch(doc, /321987|privat anteckning|999999|Ekonomi/);
  const copy = bookingText(doc, customer, "ABC123", false);
  for (const value of [
    "Test AB",
    "999999-9999",
    "Ekonomi",
    "Månadsvis",
    "ABC123",
    "Icke bindande",
  ])
    assert.ok(copy.includes(value));
  assert.doesNotMatch(copy, /privat anteckning/);
});

test("Butiks-TV:s visningsandel kan bara ändras av admin och påverkar kampanj, schema och jämförelser", () => {
  const config = {
    ...pricing,
    butiksTvHalfSovFactor: 0.54,
    butiksTvLoopSeconds: 240,
  };
  for (const [tvSov, expected] of [
    ["quarter", 19],
    ["half", 38],
    ["full", 71],
    ["double", 142],
    [5, 85],
    [6.25, 107],
    [50, 355],
    [0.05, 4],
  ]) {
    const selection = { tvSov, start: "2090-01-01", months: 1, seconds: 10 };
    const input = { stores: [tv], selection, pricing: config, role: "admin" };
    const result = calculateQuote(input);
    assert.equal(result.total, expected);
    assert.equal(comparePeriods(input, result).monthly, expected);
    assert.match(result.tvShare.label, /visningsandel/);
    assert.equal("factor" in result.tvShare, false);
    if (tvSov === "half") assert.equal(result.tvShare.pricePercent, 54);
    for (const role of ["sales", "customer"])
      assert.throws(() => calculateQuote({ ...input, role }), RangeError);
  }
  for (const invalid of [undefined, 0, "0.5", 1.5]) {
    assert.throws(
      () =>
        quote([tv], { tvSov: "half" }, "admin", {
          pricing: { ...config, butiksTvHalfSovFactor: invalid },
        }),
      /Pris saknas/,
    );
  }
  for (const tvSov of ["wrong", 0, {}, 50.1, false])
    assert.throws(
      () => quote([tv], { tvSov }, "admin", { pricing: config }),
      RangeError,
    );
  assert.throws(() => quote([tv], { tvSov: 5 }, "admin"), /Slinglängd/);
  assert.throws(() => quote([led], { tvSov: "half" }, "admin"), RangeError);
  const selection = {
    start: "2090-01-01",
    tvSov: "half",
    schedules: { a: { mode: "weekdays", weekdays: [1, 3] } },
  };
  assert.equal(
    quote([tv], selection, "admin", { pricing: config }).items[0].basePrice,
    38,
  );
});

test("Portalen för Butiks-TV tillåter endast 5, 8, 10 eller 15 sekunder", () => {
  const extra = {
    materials: [{ ...film, id: "prod_portalen", salesOnly: true }],
  };
  const run = (seconds) =>
    quote(
      [tv],
      { seconds, materials: [{ id: "prod_portalen", count: 1 }] },
      "sales",
      extra,
    );
  for (const n of [5, 8, 10, 15]) assert.equal(run(n).material, 37);
  for (const n of [5.5, 7.5, 12, 20]) assert.throws(() => run(n), /Portalen/);
});

test("Fastpris kan inte kombineras med provision, flera butiker, egna scheman, specialpris eller annat material", () => {
  const campaign = {
    id: "six",
    flow: "butikstv",
    type: "fixed_monthly",
    fixedMonths: 6,
    filmSeconds: 5,
    includedMaterialPrice: 17,
    value: 29,
  };
  const extra = {
    pricing: {
      ...pricing,
      standardPrices: { m6: { len5: 80 } },
      campaigns: [campaign],
    },
    materials: [{ ...film, id: "btv_ready_audio", price: 17 }],
  };
  const run = (changes = {}, stores = [tv]) =>
    quote(
      stores,
      {
        campaignId: "six",
        start: "2090-01-01",
        months: 6,
        seconds: 5,
        materials: [{ id: "btv_ready_audio", count: 1 }],
        ...changes,
      },
      "admin",
      extra,
    );
  assert.equal(run().total, 174);
  for (const change of [
    { end: "2090-06-15" },
    { seconds: 10 },
    { customTotal: 1 },
    { tierMonths: 6 },
    { discountPct: 3 },
    { tvSov: "double" },
    { unitPrices: { a: 500 } },
    { materials: [] },
    { schedules: { a: { mode: "weekdays", weekdays: [1] } } },
  ])
    assert.throws(() => run(change), RangeError);
  assert.throws(() => run({}, [internal]), RangeError);
  assert.throws(() => run({}, [tv, { ...tv, id: "new" }]), RangeError);
});
