import { dailyViews } from "#shared/price-picker/schedule.js";
import { distanceKm, hasPosition } from "./occupancy.js";

export function cityDistances(stores, city) {
  const distances = new Map();
  if (!city) return distances;
  const points = stores.filter((s) => s.city === city && hasPosition(s));
  if (!points.length) return distances;
  const mean = (key) =>
    points.reduce((sum, s) => sum + s[key], 0) / points.length;
  const center = { lat: mean("lat"), lng: mean("lng") };
  for (const store of stores) {
    if (hasPosition(store)) distances.set(store.id, distanceKm(center, store));
  }
  return distances;
}

export function filterLocations(
  stores,
  { chain, region, search, selected, distances, radius, sort },
) {
  const query = search.trim().toLowerCase();
  const byName = (a, b) => a.name.localeCompare(b.name, "sv");
  return stores
    .filter(
      (s) =>
        (!selected || selected.has(s.id)) &&
        (!chain || s.chain === chain) &&
        (!region || s.region === region) &&
        (!radius || distances.get(s.id) <= radius) &&
        [s.name, s.city, s.address, s.id]
          .join(" ")
          .toLowerCase()
          .includes(query),
    )
    .sort((a, b) => {
      if (sort === "distance")
        return distances.get(a.id) - distances.get(b.id) || byName(a, b);
      if (sort === "footfall" || sort === "screens")
        return (b[sort] || 0) - (a[sort] || 0) || byName(a, b);
      if (sort === "city")
        return (a.city || "").localeCompare(b.city || "", "sv") || byName(a, b);
      return byName(a, b);
    });
}

// I kundvyn kan en redan offererad rikskampanj omfatta interna butiker.
// Ett nytt val där ska bara omfatta kundens publika sortiment.
export function willysPackage(stores, previewCampaign) {
  const publicOnly =
    !!previewCampaign &&
    (!previewCampaign.willys || !!previewCampaign.options.publicWillys);
  return {
    publicOnly,
    ids: stores
      .filter((s) => s.chain === "Willys" && (!publicOnly || !s.internal))
      .map((s) => s.id),
  };
}

export function quickPackages(stores, flow, staff) {
  const led = (s) => s.mediaType === "storbild_led";
  const localLed = (s) => led(s) && s.city === "Eskilstuna";
  const groups =
    flow === "storbild"
      ? [
          ["Eskilstuna LED", localLed],
          ["Alla LED-skyltar", led],
          [
            "Eskilstuna LED och inomhus",
            (s) => localLed(s) || s.mediaType === "golftv",
          ],
          ["Alla prissatta", (s) => led(s) || s.mediaType === "golftv"],
        ]
      : staff
        ? [["Power Pictures", (s) => /^PP\s*-/i.test(s.name)]]
        : [];
  return groups
    .map(([name, matches]) => ({
      name,
      ids: stores.filter(matches).map((s) => s.id),
    }))
    .filter((group) => group.ids.length);
}

export function campaignReach(stores, halfSov, shares) {
  const weekly = stores.reduce((sum, s) => sum + (s.footfall || 0), 0);
  return {
    monthly: Math.round(weekly * 4.33),
    missing: stores.filter((s) => !s.footfall).length,
    views: stores.reduce(
      (sum, s) => sum + dailyViews(s, { halfSov, shares }),
      0,
    ),
  };
}
