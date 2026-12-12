import { periodDays } from "./periods.js";

const monthTiers = [1, 3, 6, 12];
const ledTables = {
  "LED Veckopaket (Eskilstuna)": "eskilstunaLedWeekly",
  "LED Vecka (Strängnäs)": "strangnasLedWeekly",
  "LED Vecka (Gislaved)": "gislavedLedWeekly",
  "LED Vecka (Borås)": "borasLedWeekly",
};

function check(valid, message = "Ogiltigt val i prisberäkningen.") {
  if (!valid) throw new RangeError(message);
}

function isStaff(role) {
  return role === "sales" || role === "admin";
}

export function canAccess(item, role) {
  if (item.adminOnly) return role === "admin";
  return !item.salesOnly || isStaff(role);
}

export function maxFilmSeconds(stores, role) {
  return Math.min(
    20,
    ...stores.map((store) => {
      if (store.publicMaxLength === 10) {
        return role === "admin" ? 20 : role === "sales" ? 15 : 10;
      }
      return store.maxLength || 20;
    }),
  );
}

function roundTo(value, step) {
  return Math.round(value / step) * step;
}

function durationPrice(row, seconds, step) {
  const rates = [5, 7.5, 10, 15, 20]
    .map((s) => [s, row[`len${String(s).replace(".", "_")}`]])
    .filter(([, price]) => price != null);
  const upper = rates.findIndex(([s]) => s >= seconds);
  if (upper < 0) return rates.at(-1)?.[1];
  const [end, max] = rates[upper];
  if (!upper || seconds === end) return max;
  const [start, min] = rates[upper - 1];
  return roundTo(min + ((seconds - start) / (end - start)) * (max - min), step);
}

function tvPeriod({ start, end, months }) {
  if (!end) return { months, tier: months };
  const days = periodDays(start, end);
  // Samma tolerans för kalendermånader som i offertunderlaget.
  const preset = [
    [28, 31, 1],
    [88, 93, 3],
    [180, 185, 6],
    [365, 366, 12],
  ].find(([min, max]) => days >= min && days <= max);
  const tier = days >= 360 ? 12 : days >= 180 ? 6 : days >= 85 ? 3 : 1;
  return { months: preset?.[2] ?? days / 30.416, tier };
}

function resolveTier(store, automatic, requested, role, rules) {
  const lowerPrice =
    store.hasCommission && role === "sales" && requested > automatic;
  const policy = rules?.allowSellerProvTierOverride;
  if (!requested || (lowerPrice && policy !== "allow" && policy !== "warn")) {
    return { tier: automatic, tierWarning: false };
  }
  return {
    tier: requested,
    tierWarning: Boolean(lowerPrice && policy === "warn"),
  };
}

function tvPrices(stores, pricing, selection, role) {
  const { seconds, tierMonths, unitPrices } = selection;
  const period = tvPeriod(selection);
  const step = pricing.roundingStep;
  const ranked = stores.map((store) => {
    const { tier, tierWarning } = resolveTier(
      store,
      period.tier,
      tierMonths,
      role,
      pricing.rules,
    );
    const rule = store.priceRule || "Standard";
    const key = `m${tier}`;
    const special = pricing.specialPrices[rule]?.[key];
    const price = durationPrice(
      special ?? pricing.standardPrices[key],
      seconds,
      step,
    );
    const markup = pricing.priceRuleMarkups[rule] ?? 0;
    let basePrice = special ? price : roundTo(price * (1 + markup), step);
    const adj = pricing.butiksTvAdjustments[rule];
    if (adj && (adj.m !== 1 || adj.k !== 0)) {
      basePrice = Math.max(0, roundTo(basePrice * adj.m + adj.k, step));
    }
    const override = unitPrices[store.id];
    return {
      store,
      basePrice,
      override,
      tierWarning,
      rankPrice: override ?? basePrice,
    };
  });
  // Högsta pris först, därefter provision och id för stabil mängdrabatt.
  ranked.sort(
    (a, b) =>
      b.rankPrice - a.rankPrice ||
      Number(b.store.hasCommission) - Number(a.store.hasCommission) ||
      String(a.store.id).localeCompare(String(b.store.id), "sv"),
  );
  return ranked.map(({ store, basePrice, override, tierWarning }, index) => {
    const discounts =
      pricing.multiStoreDiscounts[store.hasCommission ? "prov" : "nonProv"];
    const unitPrice =
      override ??
      roundTo(basePrice * (1 - discounts[Math.min(index, 2)]), step);
    return {
      store,
      basePrice,
      unitPrice,
      tierWarning,
      total: unitPrice * period.months,
    };
  });
}

function willysPrices(stores, butiksTv, pricing, selection, role) {
  const { willysDays: days, seconds } = selection;
  const eligible = butiksTv.filter(
    (store) => store.chain === "Willys" && canAccess(store, role),
  );
  const ids = new Set(eligible.map((store) => store.id));
  check(
    pricing.willysRiks?.d1 &&
      ids.size === stores.length &&
      stores.every(({ id }) => ids.has(id)),
    "Välj hela rikspaketet för Willys.",
  );
  check(
    Number.isInteger(days) && days > 0 && days <= 366 && !selection.end,
    "Välj mellan 1 och 366 dagar för rikspaketet.",
  );
  const price = (key, weekly = false) => {
    const row = pricing.willysRiks[key];
    return durationPrice(
      weekly ? row.weekly : row,
      seconds,
      pricing.roundingStep,
    );
  };
  const prorate = (weekly) =>
    roundTo((weekly / 7) * days, pricing.roundingStep);
  let total;
  if (days <= 7) total = price(`d${days}`);
  else if (days < 28) total = Math.min(prorate(price("d7")), price("w4"));
  else if (days === 28) total = price("w4");
  else if (days < 70)
    total = Math.min(prorate(price("w4", true)), price("w10"));
  else total = days === 70 ? price("w10") : prorate(price("w10", true));
  const unitPrice = Math.round(total / stores.length);
  return stores.map((store) => ({
    store,
    basePrice: unitPrice,
    unitPrice,
    total: total / stores.length,
  }));
}

function screenPrices(stores, pricing, selection, role) {
  const { months, weeks, tierMonths, tierWeeks, halfSov, unitPrices } =
    selection;
  let packageIndex = 0;
  return stores.map((store) => {
    const override = unitPrices[store.id];
    if (store.mediaType === "storbild_offert") {
      return {
        store,
        basePrice: null,
        unitPrice: override ?? null,
        total: override == null ? null : override * weeks,
      };
    }
    const golf = store.mediaType === "golftv";
    const table =
      pricing.storbild[golf ? "golfTvMonthly" : ledTables[store.priceModel]];
    check(table, "Pris saknas för en av de valda skärmarna.");
    const nearest = (value) =>
      Object.keys(table)
        .map(Number)
        .findLast((tier) => tier <= value);
    const { tier, tierWarning } = resolveTier(
      store,
      nearest(golf ? months : weeks),
      nearest(golf ? tierMonths : tierWeeks),
      role,
      pricing.rules,
    );
    const row = table[tier];
    let basePrice = row;
    let unitPrice = row;
    if (Array.isArray(row)) {
      // Eskilstunas prislista anger paketets totalpris för varje antal skärmar.
      basePrice = row[0];
      unitPrice = row[packageIndex] - (row[packageIndex - 1] ?? 0);
      packageIndex++;
    }
    // Prototypen avrundar halv SoV per skylt, även för veckopaket.
    if (halfSov && !golf) {
      const half = (value) =>
        roundTo(
          value * pricing.storbildHalfSovFactor,
          pricing.storbildRoundingStep,
        );
      basePrice = half(basePrice);
      unitPrice = half(unitPrice);
    }
    unitPrice = override ?? unitPrice;
    return {
      store,
      basePrice,
      unitPrice,
      tierWarning,
      total: unitPrice * (golf ? months : weeks),
    };
  });
}

function materialOptions(stores, materials, flow, seconds, role) {
  const motion = stores.filter((store) => store.supportsMotion).length;
  const visitRestricted = stores.some((store) =>
    ["Norra Norrland", "Södra Norrland", "Gävleborg"].includes(store.region),
  );
  const film =
    seconds <= 7.5 ? "prod_5_7" : seconds <= 10 ? "prod_10" : "prod_15_20";
  const requires = {
    sb_anpassning_still: "sb_stillbild",
    sb_anpassning_mp4: "sb_film",
  };
  return materials
    .filter((item) => {
      if (item.flow !== flow || !canAccess(item, role)) return false;
      if (item.id === "sb_film") return motion > 0;
      if (item.id === "sb_anpassning_mp4") return motion > 1;
      if (item.id === "sb_anpassning_still") return stores.length > 1;
      if (isStaff(role)) return true;
      if (item.id === "prod_visit") return !visitRestricted;
      return (
        !["prod_5_7", "prod_10", "prod_15_20"].includes(item.id) ||
        item.id === film
      );
    })
    .map(({ id, name, subtitle, description, price, days }) => ({
      id,
      name,
      subtitle,
      description,
      price,
      maxCount: flow === "butikstv" ? 10 : 20,
      days:
        id === "sb_ready"
          ? Math.max(days, ...stores.map((s) => s.readyLeadDays ?? 0))
          : days,
      requires: requires[id],
    }));
}

function materialCost(options, chosen) {
  check(Array.isArray(chosen) && chosen.length <= options.length);
  const ids = new Set(chosen.map((item) => item?.id));
  check(ids.size === chosen.length);
  let material = 0;
  let productionDays = 0;
  let readyDays = 0;
  let readyFilms = 0;
  for (const item of chosen) {
    const option = options.find(({ id }) => id === item?.id);
    check(
      option && (!option.requires || ids.has(option.requires)),
      "Kontrollera valda material och produktionspaket.",
    );
    check(
      Number.isInteger(item.count) &&
        item.count >= 1 &&
        item.count <= option.maxCount,
      `Välj mellan 1 och ${option.maxCount} exemplar.`,
    );
    material += item.count * option.price;
    if (item.id === "btv_ready" || item.id === "btv_ready_audio")
      readyFilms += item.count;
    if (["btv_ready", "btv_ready_audio", "sb_ready"].includes(item.id)) {
      readyDays = Math.max(readyDays, option.days);
    } else {
      productionDays = Math.max(productionDays, option.days);
    }
  }
  check(readyFilms <= 10, "Välj högst 10 färdiga filmer totalt.");
  // Kampanjen kan starta med inskickat material medan nyproduktionen pågår.
  return { material, leadDays: readyDays || productionDays };
}

function discountAmount(
  pricing,
  selection,
  role,
  flow,
  commission,
  regular,
  material,
) {
  const { campaignId, discountPct = 0, discountKr = 0 } = selection;
  if (campaignId) {
    const campaign = pricing.campaigns?.find(
      (c) => c.id === campaignId && (c.flow === flow || c.flow === "all"),
    );
    check(campaign, "Kampanjen gäller inte för ditt val.");
    const media = regular + (campaign.appliesToCommission ? commission : 0);
    const production = campaign.appliesToProduction ? material : 0;
    if (campaign.type === "fixed")
      return Math.min(media + production, Math.round(campaign.value));
    const factor = Math.min(100, campaign.value) / 100;
    return Math.round(media * factor) + Math.round(production * factor);
  }
  if (!discountPct && !discountKr) return 0;
  const admin = role === "admin";
  const cap = admin ? 100 : (pricing.rules?.maxSellerDiscountPct ?? 0);
  const commissionCap = admin
    ? selection.excludeCommission
      ? 0
      : 100
    : (pricing.rules?.maxSellerProvDiscountPct ?? 0);
  if (discountKr) {
    const limit = Math.round(
      (regular * cap + commission * commissionCap) / 100,
    );
    return Math.min(discountKr, limit);
  }
  const discount = (amount, limit) =>
    Math.round(amount * (Math.min(discountPct, limit) / 100));
  return discount(regular, cap) + discount(commission, commissionCap);
}

export function calculateQuote({
  stores,
  butiksTv = [],
  pricing,
  materials = [],
  selection,
  role = "customer",
}) {
  check(
    stores.length > 0 && stores.every((s) => canAccess(s, role)),
    "Välj tillgängliga marknadsplatser.",
  );
  const ids = new Set(stores.map((s) => String(s.id)));
  check(
    ids.size === stores.length &&
      selection &&
      typeof selection === "object" &&
      !Array.isArray(selection),
  );
  const tv = stores[0].mediaType === "butikstv";
  const flow = tv ? "butikstv" : "storbild";
  check(stores.every((s) => (s.mediaType === "butikstv") === tv));
  const {
    months,
    weeks,
    seconds,
    willysDays,
    discountPct = 0,
    discountKr = 0,
    excludeCommission = false,
    campaignId,
    tierMonths,
    tierWeeks,
    halfSov = false,
    customMaterial,
    customTotal,
    unitPrices = {},
  } = selection;
  const maxSeconds = Math.min(
    willysDays ? 15 : 20,
    maxFilmSeconds(stores, role),
  );
  check(
    !tv ||
      (Number.isFinite(seconds) &&
        seconds >= 5 &&
        seconds <= maxSeconds &&
        seconds % 0.5 === 0),
    "Kontrollera filmlängden för valda butiker.",
  );
  check(!willysDays || tv);
  if (
    (tv && !willysDays && !selection.end) ||
    stores.some((s) => s.mediaType === "golftv")
  )
    check(monthTiers.includes(months));
  if (stores.some((s) => s.mediaType.startsWith("storbild_")))
    check(Number.isInteger(weeks) && weeks >= 1 && weeks <= 52);
  check(
    Number.isFinite(discountPct) &&
      discountPct >= 0 &&
      discountPct <= 100 &&
      Number.isSafeInteger(discountKr) &&
      discountKr >= 0 &&
      !(discountKr && discountPct) &&
      typeof halfSov === "boolean",
  );
  check(
    typeof excludeCommission === "boolean" &&
      (!excludeCommission || role === "admin"),
  );
  check(tierMonths == null || monthTiers.includes(tierMonths));
  check(tierWeeks == null || [1, 4, 10, 12, 20, 26, 52].includes(tierWeeks));
  check(
    isStaff(role) ||
      !(
        discountPct ||
        discountKr ||
        campaignId ||
        tierMonths ||
        tierWeeks ||
        halfSov
      ),
  );
  check(
    unitPrices && typeof unitPrices === "object" && !Array.isArray(unitPrices),
  );
  check(Object.keys(unitPrices).every((id) => !willysDays && ids.has(id)));
  for (const price of [
    customTotal,
    customMaterial,
    ...Object.values(unitPrices),
  ]) {
    if (price != null)
      check(role === "admin" && Number.isSafeInteger(price) && price >= 0);
  }
  const params = { ...selection, unitPrices };
  const lines = willysDays
    ? willysPrices(stores, butiksTv, pricing, params, role)
    : tv
      ? tvPrices(stores, pricing, params, role)
      : screenPrices(stores, pricing, params, role);
  const options = materialOptions(stores, materials, flow, seconds, role);
  const costs = materialCost(options, selection.materials ?? []);
  const material = customMaterial ?? costs.material;
  const amounts = { butikstv: 0, storbild_led: 0, golftv: 0 };
  let quoteCount = 0;
  let commission = 0;
  for (const { store, total } of lines) {
    if (total === null) {
      quoteCount++;
      continue;
    }
    check(
      Number.isFinite(total) && total >= 0,
      "Pris saknas för en av de valda marknadsplatserna.",
    );
    const type =
      store.mediaType === "storbild_offert" ? "storbild_led" : store.mediaType;
    amounts[type] += total;
    if (store.hasCommission) commission += total;
  }
  for (const key of Object.keys(amounts))
    amounts[key] = Math.round(amounts[key]);
  const media = amounts.butikstv + amounts.storbild_led + amounts.golftv;
  commission = Math.round(commission);
  const reduction = discountAmount(
    pricing,
    selection,
    role,
    flow,
    commission,
    media - commission,
    material,
  );
  const total = customTotal ?? Math.max(0, media + material - reduction);
  check(Number.isSafeInteger(total));
  const result = {
    ...amounts,
    quoteCount,
    material,
    discount: Math.max(0, media + material - total),
    total,
    leadDays: costs.leadDays,
    maxSeconds,
    materialOptions: options,
  };
  if (isStaff(role)) {
    result.items = lines.map(
      ({ store, basePrice, unitPrice, total, tierWarning }) => ({
        id: store.id,
        basePrice,
        unitPrice,
        hasCommission: Boolean(store.hasCommission),
        total: total === null ? null : Math.round(total),
        tierWarning: Boolean(tierWarning),
      }),
    );
  }
  return result;
}
