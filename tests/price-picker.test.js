import assert from "node:assert/strict";
import test from "node:test";
import { campaignEnd, moveCampaignStart } from "../app/utils/pricePicker.js";
import { materialForSelection } from "../shared/price-picker/materials.js";
import { calculateQuote } from "../server/utils/price-picker/pricing.js";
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
  });
  assert.equal(result.total, 145);
  assert.equal(result.leadDays, 5);
  assert.deepEqual(
    result.materialOptions.map((option) => option.id),
    [film.id],
  );
  assert.equal("items" in result, false);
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
  const period = { start: "2026-12-31", end: "2027-01-21", months: 0 };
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
    () => quote(selected, { willysDays: 367 }, "customer", options),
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
  assert.throws(() => periodDays("2028-01-01", "2029-01-01"), RangeError);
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
