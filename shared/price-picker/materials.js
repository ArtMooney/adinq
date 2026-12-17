// Gränserna ligger mitt emellan de ordinarie filmlängderna.
export function productionForSeconds(seconds) {
  if (seconds <= 8.75) return "prod_5_7";
  if (seconds <= 12.5) return "prod_10";
  return "prod_15_20";
}

// Anpassa ett redan valt material när platser eller filmlängd ändras.
// Servern kontrollerar dessutom kanal, behörighet och tillgängliga artiklar.
export function materialForSelection(id, stores, seconds, staff) {
  switch (id) {
    case "sb_film":
      return stores.some((s) => s.supportsMotion) ? id : null;
    case "sb_anpassning_mp4":
      return stores.filter((s) => s.supportsMotion).length > 1 ? id : null;
    case "sb_anpassning_still":
      return stores.length > 1 ? id : null;
    case "prod_visit":
      return !staff &&
        stores.some((s) =>
          ["Norra Norrland", "Södra Norrland", "Gävleborg"].includes(s.region),
        )
        ? null
        : id;
    case "prod_5_7":
    case "prod_10":
    case "prod_15_20":
      return staff ? id : productionForSeconds(seconds);
    default:
      return id;
  }
}
