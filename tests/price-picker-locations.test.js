import test from "node:test";
import assert from "node:assert/strict";
import {
  cityDistances,
  filterLocations,
  firstSelectedCity,
  quickPackages,
  willysPackage,
} from "../app/utils/pricePickerLocations.js";
import { campaignMetrics } from "../server/utils/price-picker/schedule.js";

test("Kundvyn återväljer rätt rikspaket utan att lägga till dolda butiker", () => {
  const catalog = [
    { id: "a", chain: "Willys" },
    { id: "b", chain: "Willys", internal: true },
    { id: "c", chain: "ICA" },
  ];
  const staff = { ids: ["a", "b"], publicOnly: false };
  const customer = { ids: ["a"], publicOnly: true };
  assert.deepEqual(willysPackage(catalog), staff);
  assert.deepEqual(
    willysPackage(catalog, { willys: true, options: {} }),
    staff,
  );
  assert.deepEqual(
    willysPackage(catalog, { willys: true, options: { publicWillys: true } }),
    customer,
  );
  assert.deepEqual(willysPackage(catalog, { willys: false }), customer);
});

test("Rikspaketet följer katalogens urval även när kedjan och butiksprofilen skiljer sig", () => {
  const catalog = [
    { id: "900905", chain: "Willys", willysEligible: false },
    { id: "b", chain: "Övriga", willysEligible: true },
    { id: "c", chain: "Willys", profile: "Tempo" },
    { id: "d", chain: "Willys", name: "PP - Willys" },
    { id: "e", chain: "Övriga", profile: "Willys Hemma" },
  ];
  assert.deepEqual(willysPackage(catalog).ids, ["b", "e"]);
});

const stores = [
  {
    id: "b",
    name: "Östra",
    city: "Åby",
    lat: 58.1,
    lng: 16,
    screens: 1,
    footfall: 350,
    mediaType: "storbild_led",
    totalViewsPerDay: 611,
  },
  {
    id: "a",
    name: "Västra",
    city: "Åby",
    lat: 57.9,
    lng: 16,
    screens: 2,
    footfall: 700,
    mediaType: "golftv",
    totalViewsPerDay: 120,
  },
  {
    id: "c",
    name: "Centrum",
    city: "Byn",
    lat: 58.05,
    lng: 16,
    screens: 1,
    footfall: 210,
    mediaType: "storbild_led",
  },
  {
    id: "d",
    name: "Norr",
    city: "Åby",
    region: "Norr",
    screens: 3,
    mediaType: "storbild_offert",
  },
];

test("Radien utgår från den först valda platsen med ort och koordinater", () => {
  assert.equal(firstSelectedCity(stores, ["c", "a", "b"]), "Byn");
  assert.equal(firstSelectedCity(stores, ["d", "b", "c"]), "Åby");
  assert.equal(firstSelectedCity(stores, ["okänd", "d"]), "");
});

test("Ortsradie utgår från tillgängliga platsers mittpunkt och behåller övriga filter", () => {
  const distances = cityDistances(stores, "Åby");
  const find = (options) =>
    filterLocations(stores, {
      search: "",
      sort: "city",
      distances,
      ...options,
    }).map((s) => s.id);
  assert.equal(distances.size, 3);
  assert.deepEqual(find({ radius: 10 }), ["c"]);
  assert.deepEqual(find({ radius: 25, sort: "footfall" }), ["a", "b", "c"]);
  assert.deepEqual(find({ radius: 25, sort: "screens", search: "åby" }), [
    "a",
    "b",
  ]);
  assert.deepEqual(
    find({ radius: 25, sort: "distance", selected: new Set(["a", "c"]) }),
    ["c", "a"],
  );
  assert.deepEqual(find({ region: "Norr" }), ["d"]);
  assert.deepEqual(find({}), ["c", "d", "a", "b"]);
  assert.deepEqual(find({ sort: "name" }), ["c", "d", "a", "b"]);
  assert.deepEqual(
    stores.map((s) => s.id),
    ["b", "a", "c", "d"],
  );
});

test("Snabbpaket ersätter urvalet med rätt skyltar och räknar inte in offerter", () => {
  const groups = quickPackages(
    stores.map((s) => ({ ...s, city: s.id === "c" ? "Byn" : "Eskilstuna" })),
    "storbild",
  );
  assert.deepEqual(
    groups.map((g) => g.ids),
    [["b"], ["b", "c"], ["b", "a"], ["b", "a", "c"]],
  );
  const external = [{ id: "e", name: "PP - Butik" }];
  assert.deepEqual(quickPackages(external, "butikstv"), []);
});

test("Räckvidd är veckobesök gånger 4,33. Halv visningsandel påverkar endast LED-visningar", () => {
  assert.equal(campaignMetrics([{ ...stores[0], screens: 2 }], {}).screens, 1);
  assert.equal(campaignMetrics([stores[1]], {}).screens, 2);
  assert.deepEqual(campaignMetrics(stores, {}), {
    screens: 7,
    monthly: 5456,
    missing: 1,
    views: 731,
  });
  assert.deepEqual(campaignMetrics(stores, { halfSov: true }), {
    screens: 7,
    monthly: 5456,
    missing: 1,
    views: 426,
  });
  assert.deepEqual(campaignMetrics([stores[3]], {}), {
    screens: 3,
    monthly: 0,
    missing: 1,
    views: 0,
  });
});
