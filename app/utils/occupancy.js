const percent = new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 2 });
export const occupancyPercent = (value) => percent.format(value) + " %";

export function hasPosition(store) {
  return Number.isFinite(store.lat) && Number.isFinite(store.lng);
}

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function nearbyStores(stores, selected, rows, radiusMil) {
  const origins = selected.filter(hasPosition);
  if (!origins.length) return null;
  const excluded = new Set(selected.map((s) => s.id));
  const results = [];
  for (const store of stores) {
    const row = rows[store.id];
    if (excluded.has(store.id) || !row?.low || !hasPosition(store)) continue;
    let closest;
    let km = Infinity;
    for (const origin of origins) {
      const distance = distanceKm(store, origin);
      if (distance < km) {
        closest = origin;
        km = distance;
      }
    }
    if (km <= radiusMil * 10) results.push({ store, closest, km, row });
  }
  return results
    .sort((a, b) => a.row.average - b.row.average || a.km - b.km)
    .slice(0, 6);
}
