import assert from "node:assert/strict";
import test from "node:test";
import {
  occupancyPeriod,
  occupancyStats,
} from "../server/utils/price-picker/occupancy.js";
import { nearbyStores } from "../app/utils/occupancy.js";

test("Beläggningens färger följer dagens värde och överbeläggning går före dagens färg", () => {
  const store = {
    mediaType: "butikstv",
    loopSeconds: 100,
    publicMaxLength: 10,
  };
  const stats = (today, peak, role = "sales") =>
    occupancyStats(
      store,
      { today, average: 14, peak, days: 2 },
      { seconds: 20 },
      role,
    );
  assert.equal(stats(29.9, 60).color, "blue");
  assert.equal(stats(30, 60).color, "green");
  assert.equal(stats(80, 60).color, "orange");
  assert.equal(stats(10, 85).over, false);
  assert.equal(stats(10, 85, "admin").color, "red");
  assert.equal(stats(10, 64).low, undefined);
  const tip = (peak) =>
    occupancyStats(
      store,
      { today: 10, average: 14, peak, days: 2 },
      { seconds: 15 },
      "admin",
    ).low;
  assert.equal(tip(64), true);
  assert.equal(tip(65), false);
  assert.equal(stats(10, 64).added, 15);
});
test("Beläggningen använder kampanjens datum för rikspaket, eget slutdatum och LED", () => {
  const start = "2028-02-28";
  assert.equal(
    occupancyPeriod("butikstv", { start, seconds: 10, willysDays: 3 }).end,
    "2028-03-01",
  );
  assert.equal(
    occupancyPeriod("butikstv", { start, seconds: 10, end: "2028-03-02" }).days,
    4,
  );
  assert.equal(occupancyPeriod("storbild", { start, weeks: 2 }).days, 14);
  assert.throws(
    () =>
      occupancyPeriod("butikstv", { start, seconds: 10, end: "2027-01-01" }),
    RangeError,
  );
});
test("Säljtips väljer sex lågt belagda butiker nära närmaste valda plats, i rätt ordning", () => {
  const places = Array.from({ length: 12 }, (_, i) => ({
    id: String(i),
    lat: 56 + i * 0.1,
    lng: 14,
  }));
  const rows = Object.fromEntries(
    places.map((s, i) => [s.id, { low: i !== 2, average: i === 7 ? 4 : 8 }]),
  );
  const chosen = [places[0], places[11]];
  assert.deepEqual(
    nearbyStores(places, chosen, rows, 5)
      .map((x) => x.store.id)
      .sort(),
    ["1", "10", "3", "7", "8", "9"],
  );
  const tips = nearbyStores(places, chosen, rows, 10);
  assert.equal(tips.length, 6);
  assert.equal(tips[0].store.id, "7");
  assert.equal(tips[0].closest.id, "11");
  assert.equal(
    nearbyStores(places, [{ lat: null, lng: null }], rows, 20),
    null,
  );
});
