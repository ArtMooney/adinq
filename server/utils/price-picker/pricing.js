import {
  shareRatio,
  tvShare,
  willysLocation,
  monthEnd,
  screenWeeks,
  maxCampaignDays,
  rangeFor,
  activePlan,
} from "#shared/price-picker/schedule.js";
import {
  campaignMetrics,
  rankedSlots,
  priceScheduled,
  validateOptions,
} from "./schedule.js";
import {
  campaignIntervals,
  intervalDays,
  intervalMonths,
  periodDays,
  tvDays,
} from "./periods.js";
import {
  materialForSelection,
  productionForSeconds,
  portalSeconds,
} from "#shared/price-picker/materials.js";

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
  return tvDays(periodDays(start, end));
}

// Äldre sparade scheman utan annualTier följer den dåvarande gemensamma basen.
function requestedTier(store, selection, common) {
  const local = selection.tiers?.[store.id];
  if (local === "auto") return;
  if (local) return local;
  const cfg = selection.schedules?.[store.id];
  if (cfg?.mode === "rotation" && (cfg.annualTier ?? !common))
    return store.mediaType === "storbild_led" ? 52 : 12;
  return common;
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

// Prisfaktorn hämtas ur det privata prisunderlaget. Den delade koden
// behöver bara visningsandelen för exponering och beläggning.
function pricedTvShare(selection, pricing) {
  check(
    Number.isSafeInteger(pricing.butiksTvLoopSeconds) &&
      pricing.butiksTvLoopSeconds > 0,
    "Slinglängd saknas för den valda visningsandelen.",
  );
  const share = tvShare(selection, pricing.butiksTvLoopSeconds);
  const half = pricing.butiksTvHalfSovFactor;
  if (share.ratio < 1)
    check(
      Number.isFinite(half) && half > 0 && half <= 1,
      "Pris saknas för den valda visningsandelen.",
    );
  const factor = share.ratio >= 1 ? share.ratio : share.ratio * 2 * half;
  return { ...share, factor };
}

function tvPrices(stores, pricing, selection, role, slice) {
  const { seconds, tierMonths, unitPrices } = selection;
  const period =
    slice?.units != null
      ? { months: slice.units, tier: slice.tier }
      : tvPeriod(selection);
  const step = pricing.roundingStep;
  const factor = selection.tvPriceFactor;
  const ranked = stores.map((store) => {
    const { tier, tierWarning } = resolveTier(
      store,
      period.tier,
      requestedTier(store, selection, tierMonths),
      role,
      pricing.rules,
    );
    const rule = store.priceRule || "Standard";
    const key = `m${tier}`;
    const special = pricing.specialPrices?.[rule]?.[key];
    const rates = special ?? pricing.standardPrices?.[key];
    check(rates, "Prisbasen saknas för den valda perioden.");
    const price = durationPrice(rates, seconds, step);
    const markup = pricing.priceRuleMarkups[rule] ?? 0;
    let basePrice = special ? price : roundTo(price * (1 + markup), step);
    const adj = pricing.butiksTvAdjustments[rule];
    if (adj && (adj.m !== 1 || adj.k !== 0)) {
      basePrice = Math.max(0, roundTo(basePrice * adj.m + adj.k, step));
    }
    if (factor !== 1) basePrice = roundTo(basePrice * factor, step);
    const override = unitPrices[store.id];
    return {
      store,
      basePrice,
      override,
      tierWarning,
      tier,
      rankPrice: override ?? basePrice,
    };
  });
  const ranks = rankedSlots(ranked, slice);
  ranked.sort((a, b) => ranks.get(a.store.id) - ranks.get(b.store.id));
  return ranked.map(({ store, basePrice, override, tierWarning, tier }) => {
    const index = ranks.get(store.id);
    const discounts =
      pricing.multiStoreDiscounts[store.hasCommission ? "prov" : "nonProv"];
    const unitPrice =
      override ??
      roundTo(basePrice * (1 - discounts[Math.min(index, 2)]), step);
    return {
      store,
      basePrice,
      unitPrice,
      tier,
      tierWarning,
      gross: (override ?? basePrice) * period.months,
      total: unitPrice * period.months,
    };
  });
}

export function willysStores(butiksTv, selection, role) {
  // En delad kundkampanj ska fortfarande omfatta hela den publika kedjan,
  // även när säljaren arbetar vidare med den i sin egen kalkyl.
  const packageRole = selection.publicWillys === true ? "customer" : role;
  return butiksTv.filter(
    (store) => willysLocation(store) && canAccess(store, packageRole),
  );
}

function willysPrices(stores, butiksTv, pricing, selection, role) {
  const { willysDays: days, seconds } = selection;
  const eligible = willysStores(butiksTv, selection, role);
  const ids = new Set(eligible.map((store) => store.id));
  check(
    pricing.willysRiks?.d1 &&
      ids.size === stores.length &&
      stores.every(({ id }) => ids.has(id)),
    "Välj hela rikspaketet för Willys.",
  );
  check(
    Number.isInteger(days) &&
      days > 0 &&
      days <= maxCampaignDays &&
      !selection.end,
    `Välj mellan 1 och ${maxCampaignDays} dagar för rikspaketet.`,
  );
  const total = willysAmount(pricing, days, seconds);
  const unitPrice = Math.round(total / stores.length);
  return stores.map((store) => ({
    store,
    basePrice: unitPrice,
    unitPrice,
    total: total / stores.length,
  }));
}

function willysAmount(pricing, days, seconds) {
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
  return total;
}

// Endast rikspaketets pris för valda dagar, utan enskilda butikspriser.
export function willysDurationPrices(pricing, days, maxSeconds, custom = 12) {
  const lengths = [7.5, 10, 15, custom];
  return Object.fromEntries(
    lengths
      .filter(
        (n) => Number.isFinite(n) && n >= 5 && n <= maxSeconds && n % 0.5 === 0,
      )
      .map((n) => [n, willysAmount(pricing, days, n)]),
  );
}

// Visa bara lägsta valbara endagspris. Samma beräkning används i periodsteget.
export function willysFromPrice(pricing, stores, role) {
  const eligible = stores.filter(willysLocation);
  if (!eligible.length || !pricing.willysRiks?.d1) return;
  const maxSeconds = Math.min(15, maxFilmSeconds(eligible, role));
  const prices = Object.values(
    willysDurationPrices(pricing, 1, maxSeconds, 5),
  ).filter((value) => Number.isSafeInteger(value) && value >= 0);
  if (prices.length) return Math.min(...prices);
}

function screenPrices(stores, pricing, selection, role, slice) {
  const { months, weeks, tierMonths, tierWeeks, unitPrices } = selection;
  const factor = (store) => {
    const ratio = shareRatio(store, selection);
    return ratio >= 1 ? ratio : ratio * 2 * pricing.storbildHalfSovFactor;
  };
  const ranks = rankedSlots(
    stores
      .filter((x) => ledTables[x.priceModel] === "eskilstunaLedWeekly")
      .map((store) => ({ store, rankPrice: factor(store) })),
    slice,
    true,
  );
  return stores.map((store) => {
    const override = unitPrices[store.id];
    if (store.mediaType === "storbild_offert") {
      const signTotal = selection.signTotals?.[store.id];
      // The prototype treats a blank or zero sign price as pending.
      const billableWeeks = Math.max(1, weeks);
      const total =
        signTotal ??
        (override == null ? null : Math.round(override * billableWeeks));
      return {
        store,
        basePrice: null,
        unitPrice: total
          ? (override ?? Math.round(total / billableWeeks))
          : null,
        total: total || null,
      };
    }
    const golf = store.mediaType === "golftv";
    const cfg = golf && selection.schedules?.[store.id];
    const plan = cfg
      ? activePlan(rangeFor(store.mediaType, selection), cfg)
      : null;
    const indoorMonths =
      cfg?.mode === "periods" ? intervalMonths(plan.intervals) : months;
    const table =
      pricing.storbild[golf ? "golfTvMonthly" : ledTables[store.priceModel]];
    check(table, "Pris saknas för en av de valda skärmarna.");
    const tiers = Object.keys(table).map(Number);
    const nearest = (value) =>
      tiers.findLast((tier) => tier <= value) ??
      (value != null ? 1 : undefined);
    const { tier, tierWarning } = resolveTier(
      store,
      nearest(golf ? indoorMonths : (slice?.tier ?? weeks)),
      nearest(requestedTier(store, selection, golf ? tierMonths : tierWeeks)),
      role,
      pricing.rules,
    );
    const row = table[tier];
    let basePrice = row;
    let unitPrice = row;
    if (Array.isArray(row)) {
      // Eskilstunas prislista anger paketets totalpris för varje antal skärmar.
      const packageIndex = ranks.get(store.id);
      basePrice = row[0];
      unitPrice = row[packageIndex] - (row[packageIndex - 1] ?? 0);
    }
    const scale = factor(store);
    if (scale !== 1) {
      basePrice = roundTo(basePrice * scale, pricing.storbildRoundingStep);
      unitPrice = roundTo(unitPrice * scale, pricing.storbildRoundingStep);
    }
    unitPrice = override ?? unitPrice;
    const length =
      (slice?.units ?? (golf ? indoorMonths : weeks)) * (plan?.ratio ?? 1);
    return {
      store,
      basePrice,
      unitPrice,
      tier,
      tierWarning,
      weekTiers: golf ? undefined : tiers,
      ...(plan ? { schedule: plan.label, activeDays: plan.count } : {}),
      gross: (override ?? basePrice) * length,
      total: unitPrice * length,
    };
  });
}

function materialOptions(stores, materials, flow, seconds, role) {
  const customFilm =
    flow === "butikstv" && ![5, 7.5, 10, 15, 20].includes(seconds)
      ? productionForSeconds(seconds)
      : null;
  const requires = {
    sb_anpassning_still: "sb_stillbild",
    sb_anpassning_mp4: "sb_film",
  };
  return materials
    .filter(
      (item) =>
        item.flow === flow &&
        canAccess(item, role) &&
        materialForSelection(item.id, stores, seconds, isStaff(role)) ===
          item.id,
    )
    .map(
      ({
        id,
        name,
        subtitle,
        description,
        price,
        days,
        salesOnly,
        adminOnly,
      }) => ({
        id,
        ...(isStaff(role) && (salesOnly || adminOnly)
          ? { internal: true }
          : {}),
        name:
          id === customFilm
            ? `Produktion utan besök (${seconds.toLocaleString("sv-SE")} sekunder)`
            : name,
        subtitle,
        description,
        price,
        maxCount: flow === "butikstv" ? 10 : 20,
        days:
          id === "sb_ready"
            ? Math.max(days, ...stores.map((s) => s.readyLeadDays ?? 0))
            : days,
        requires: requires[id],
      }),
    );
}

function materialCost(options, chosen) {
  check(Array.isArray(chosen) && chosen.length <= options.length);
  const ids = new Set(chosen.map((item) => item?.id));
  check(ids.size === chosen.length);
  const materialLines = [];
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
    const cost = item.count * option.price;
    material += cost;
    materialLines.push({
      id: option.id,
      name: option.name,
      count: item.count,
      cost,
    });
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
  return { material, materialLines, leadDays: readyDays || productionDays };
}

function fixedMonthly(campaign, stores, selection, material, media) {
  const { fixedMonths, value, filmSeconds, includedMaterialPrice } = campaign;
  check(
    stores.length === 1 && !stores[0].hasCommission && !selection.willysDays,
    "Fastpriset gäller för en Butiks-TV-butik utan provision.",
  );
  check(
    !Object.keys(selection.schedules ?? {}).length &&
      (selection.end
        ? selection.end === monthEnd(selection.start, fixedMonths)
        : selection.months === fixedMonths),
    `Fastpriset kräver ${fixedMonths} sammanhängande månader utan egna scheman.`,
  );
  check(
    selection.seconds === filmSeconds && !selection.tvSov && !selection.halfSov,
    `Fastpriset kräver ${filmSeconds} sekunder och hel visningsandel.`,
  );
  const chosen = selection.materials;
  check(
    chosen?.length === 1 &&
      chosen[0].id === "btv_ready_audio" &&
      chosen[0].count === 1 &&
      material === includedMaterialPrice,
    "Välj en inskickad bild med ljudläggning och kvalitetssäkring för fastpriset.",
  );
  check(
    !selection.discountPct &&
      !selection.discountKr &&
      !selection.tierMonths &&
      !Object.keys(selection.tiers ?? {}).length &&
      !Object.keys(selection.unitPrices ?? {}).length &&
      selection.customTotal == null &&
      selection.customMaterial == null,
    "Fastpriset kan inte kombineras med rabatter, andra prisnivåer eller specialpriser.",
  );
  const net = fixedMonths * value - includedMaterialPrice;
  check(
    Number.isSafeInteger(net) && net >= 0 && net <= media,
    "Kontrollera kampanjens prisunderlag.",
  );
  return {
    total: media - net,
    media: media - net,
    commission: 0,
    fixed: { monthly: value, months: fixedMonths, note: campaign.note },
  };
}

function discountAmount(
  pricing,
  selection,
  role,
  flow,
  stores,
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
    if (campaign.type === "fixed_monthly") {
      check(flow === "butikstv");
      return fixedMonthly(campaign, stores, selection, material, regular);
    }
    const media = regular + (campaign.appliesToCommission ? commission : 0);
    const production = campaign.appliesToProduction ? material : 0;
    if (campaign.type === "fixed") {
      const total = Math.min(media + production, Math.round(campaign.value));
      const airtime = Math.min(media, total);
      return {
        total,
        media: airtime,
        commission: Math.max(0, airtime - regular),
      };
    }
    const factor = Math.min(100, campaign.value) / 100;
    const mediaDiscount = Math.round(media * factor);
    return {
      total: mediaDiscount + Math.round(production * factor),
      media: mediaDiscount,
      commission:
        campaign.appliesToCommission && media
          ? Math.round((mediaDiscount * commission) / media)
          : 0,
    };
  }
  if (!discountPct && !discountKr) return { total: 0, media: 0, commission: 0 };
  const admin = role === "admin";
  const cap = admin ? 100 : (pricing.rules?.maxSellerDiscountPct ?? 0);
  const commissionCap = admin
    ? selection.excludeCommission
      ? 0
      : 100
    : (pricing.rules?.maxSellerProvDiscountPct ?? 0);
  if (discountKr) {
    const weight = regular * cap + commission * commissionCap;
    const total = Math.min(discountKr, Math.round(weight / 100));
    // Utnyttja först rabattutrymmet på sändning utan provision.
    return {
      total,
      media: total,
      commission: Math.max(0, total - Math.round((regular * cap) / 100)),
    };
  }
  const discount = (amount, limit) =>
    Math.round(amount * (Math.min(discountPct, limit) / 100));
  const commissionDiscount = discount(commission, commissionCap);
  const total = discount(regular, cap) + commissionDiscount;
  return { total, media: total, commission: commissionDiscount };
}

// Fördela avrundningen inom varje grupp så att rader och nettosummor stämmer
// även för delveckor, dagväxling och rikspaket med många platser.
function salesBreakdown(lines, quote, commission, reduction) {
  const { items, media, material, total } = quote;
  const percent = (amount, base) => (base ? (amount * 100) / base : null);
  function group(hasCommission, amount, discount) {
    const indices = items.flatMap((item, i) =>
      item.hasCommission === hasCommission && item.total != null ? [i] : [],
    );
    const weight = indices.reduce((sum, i) => sum + lines[i].total, 0);
    let accrued = 0,
      allocated = 0,
      deducted = 0;
    for (const i of indices) {
      const row = items[i];
      const line = lines[i];
      accrued += line.total;
      const subtotal = weight ? Math.round((amount * accrued) / weight) : 0;
      const savings = amount ? Math.round((discount * subtotal) / amount) : 0;
      row.total = subtotal - allocated;
      row.volumeDiscount = Math.max(
        0,
        Math.round((line.gross ?? line.total) - line.total),
      );
      row.salesDiscount = savings - deducted;
      row.volumeDiscountPct = percent(
        row.volumeDiscount,
        row.total + row.volumeDiscount,
      );
      row.salesDiscountPct = percent(row.salesDiscount, row.total);
      row.net = row.total - row.salesDiscount;
      allocated = subtotal;
      deducted = savings;
    }
    return amount - discount;
  }
  const commissionNet = group(true, commission, reduction.commission);
  const regularNet = group(
    false,
    media - commission,
    reduction.media - reduction.commission,
  );
  const materialDiscount = reduction.total - reduction.media;
  const materialNet = material - materialDiscount;
  return {
    commissionNet,
    regularNet,
    materialDiscount,
    materialNet,
    totalAdjustment: total - commissionNet - regularNet - materialNet,
  };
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
  if (selection.tvSov != null) {
    check(
      role === "admin" && tv && !willysDays && !halfSov,
      "Egen visningsandel kräver administratör och ordinarie Butiks-TV.",
    );
  }
  if (
    tv &&
    Array.isArray(selection.materials) &&
    selection.materials.some((m) => m?.id === "prod_portalen")
  )
    check(
      portalSeconds.includes(seconds),
      "Portalen kräver 5, 8, 10 eller 15 sekunder.",
    );
  if (selection.publicWillys != null)
    check(isStaff(role) && willysDays && selection.publicWillys === true);
  if (
    (tv && !willysDays && !selection.end) ||
    stores.some((s) => s.mediaType === "golftv")
  )
    check(monthTiers.includes(months));
  if (stores.some((s) => s.mediaType.startsWith("storbild_")))
    screenWeeks(selection);
  validateOptions(stores, selection, role);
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
  const share =
    selection.tvSov != null ? pricedTvShare(selection, pricing) : null;
  const params = {
    ...selection,
    tvPriceFactor: share?.factor ?? 1,
    unitPrices,
    weeks: selection.ledEnd ? screenWeeks(selection) : weeks,
  };
  const scheduled = Object.keys(selection.schedules ?? {}).length > 0;
  let lines, scheduledMonths;
  if (willysDays) lines = willysPrices(stores, butiksTv, pricing, params, role);
  else if (!scheduled)
    lines = (tv ? tvPrices : screenPrices)(stores, pricing, params, role);
  else {
    const active = stores.filter(
      (x) => x.mediaType === "storbild_led" || x.mediaType === "butikstv",
    );
    const others = stores.filter((x) => !active.includes(x));
    const price = (list, slice) =>
      (tv ? tvPrices : screenPrices)(list, pricing, params, role, slice);
    if (active.some((x) => selection.schedules[x.id])) {
      const scheduledPrice = priceScheduled(active, params, price);
      lines = scheduledPrice.lines;
      if (tv) scheduledMonths = scheduledPrice.months;
    } else lines = price(active);
    if (others.length)
      lines.push(...screenPrices(others, pricing, params, role));
  }
  const options = materialOptions(stores, materials, flow, seconds, role);
  const costs = materialCost(options, selection.materials ?? []);
  const material = customMaterial ?? costs.material;
  const amounts = { butikstv: 0, storbild_led: 0, golftv: 0 };
  const commissionByMedium = { ...amounts };
  let quoteCount = 0;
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
    if (store.hasCommission) commissionByMedium[type] += total;
  }
  // Avrunda underlaget per medium på samma sätt som offertens prisrader.
  let commission = 0;
  for (const key of Object.keys(amounts)) {
    amounts[key] = Math.round(amounts[key]);
    commission += Math.round(commissionByMedium[key]);
  }
  const media = amounts.butikstv + amounts.storbild_led + amounts.golftv;
  const reduction = discountAmount(
    pricing,
    selection,
    role,
    flow,
    stores,
    commission,
    media - commission,
    material,
  );
  const regularTotal = media + material;
  const total = customTotal ?? Math.max(0, regularTotal - reduction.total);
  check(Number.isSafeInteger(total));
  const result = {
    ...amounts,
    metrics: campaignMetrics(stores, selection),
    quoteCount,
    media,
    material,
    materialLines: costs.materialLines,
    regularTotal,
    discount: Math.max(0, regularTotal - total),
    adjustment: total - regularTotal,
    total,
    leadDays: costs.leadDays,
    maxSeconds,
    materialOptions: options,
    ...(reduction.fixed ? { fixed: reduction.fixed } : {}),
  };
  if (share)
    result.tvShare = { label: share.label, pricePercent: share.factor * 100 };
  if (isStaff(role)) {
    if (scheduledMonths) result.scheduledMonths = scheduledMonths;
    result.mediaDiscount = reduction.media;
    result.items = lines.map(
      ({
        store,
        basePrice,
        unitPrice,
        total,
        tierWarning,
        tier,
        weekTiers,
        schedule,
        activeDays,
      }) => ({
        tier,
        ...(weekTiers ? { weekTiers } : {}),
        schedule,
        activeDays,
        id: store.id,
        basePrice,
        unitPrice,
        hasCommission: Boolean(store.hasCommission),
        total: total === null ? null : Math.round(total),
        tierWarning: Boolean(tierWarning),
      }),
    );
    result.breakdown = salesBreakdown(lines, result, commission, reduction);
    // Offertskyltar ingår i Storbild men särredovisas på kundofferten.
    // Använd samma avrundade rader som i säljarkalkylen.
    const signTotal = lines.reduce(
      (sum, line, i) =>
        line.store.mediaType === "storbild_offert"
          ? sum + (result.items[i].total ?? 0)
          : sum,
      0,
    );
    if (signTotal) {
      result.signTotal = signTotal;
      result.ledTotal = result.storbild_led - signTotal;
    }
  }
  return result;
}

// Fördela varje rabatt inom samma grupp som i säljarkalkylen. Behåll
// ören fram till avrundningen av jämförelsepriset per vecka eller månad.
function mixedAirtime(quote, indoorStores) {
  if (!quote.mediaDiscount)
    return { led: quote.storbild_led, indoor: quote.golftv };
  const indoorIds = new Set(indoorStores.map((s) => s.id));
  const regular = { led: 0, indoor: 0, net: quote.breakdown.regularNet };
  const commission = { led: 0, indoor: 0, net: quote.breakdown.commissionNet };
  for (const row of quote.items) {
    const group = row.hasCommission ? commission : regular;
    if (indoorIds.has(row.id)) group.indoor += row.total;
    else group.led += row.total;
  }
  const result = { led: 0, indoor: 0 };
  for (const { led, indoor, net } of [regular, commission]) {
    if (!net) continue;
    const factor = net / (led + indoor);
    result.led += led * factor;
    result.indoor += indoor * factor;
  }
  return result;
}

// Use the same price cards, material, discounts and access checks as the
// selected campaign. Only return aggregate values for the alternatives.
export function comparePeriods(input, quote) {
  const { stores, pricing, selection } = input;
  if (quote.fixed) return { monthly: quote.fixed.monthly };
  const { willysDays, months } = selection;
  const weeks = selection.ledEnd ? screenWeeks(selection) : selection.weeks;
  if (
    Object.keys(selection.signTotals ?? {}).length ||
    selection.customTotal != null ||
    quote.quoteCount
  )
    return;
  const tv = stores[0].mediaType === "butikstv";
  const ledStores = stores.filter((s) => s.mediaType.startsWith("storbild_"));
  const indoorStores = stores.filter((s) => s.mediaType === "golftv");
  const led = ledStores.length > 0;
  const indoor = indoorStores.length > 0;
  const recalculate = (period) =>
    calculateQuote({
      ...input,
      selection: {
        ...selection,
        end: undefined,
        ledEnd: undefined,
        willysDates: undefined,
        willysWeeks: undefined,
        ...period,
      },
    });
  function rates(q, monthCount, weekCount) {
    if (led && indoor) {
      // Separate units for airtime. The one-off production cost is in the total.
      const amounts = mixedAirtime(q, indoorStores);
      return {
        weekly: Math.round(amounts.led / Math.max(weekCount, 1)),
        monthly: Math.round(amounts.indoor / monthCount),
      };
    }
    return led
      ? { weekly: Math.round(q.total / Math.max(weekCount, 1)) }
      : { monthly: Math.round(q.total / Math.max(monthCount, 1)) };
  }
  // Rikspaketet prissätts i dagar. Visa bara ett eventuellt förlängningstips.
  if (willysDays) {
    if (willysDays <= 7 || willysDays >= 70) return;
    const days = willysDays < 28 ? 28 : 70;
    const target = recalculate({ willysDays: days });
    const margin = days === 28 ? 0.18 : 0.16;
    if (
      target.butikstv - quote.butikstv <=
      Math.round(target.butikstv * margin)
    ) {
      return { willysTip: { days, extraCost: target.total - quote.total } };
    }
    return;
  }
  const hasPeriods = (group) =>
    group.some((store) => selection.schedules?.[store.id]?.mode === "periods");
  const duration = tv
    ? (quote.scheduledMonths ?? tvPeriod(selection).months)
    : hasPeriods(indoorStores)
      ? intervalMonths(campaignIntervals(indoorStores, "golftv", selection))
      : months;
  const ledWeeks = hasPeriods(ledStores)
    ? intervalDays(campaignIntervals(ledStores, "storbild_led", selection)) / 7
    : weeks;
  const result = rates(quote, duration, ledWeeks);
  if (!led && duration < 1) result.shortPeriod = true;
  if (Object.keys(selection.schedules ?? {}).length) return result;
  if (
    tv ? duration === 12 : (!led || weeks === 52) && (!indoor || months === 12)
  )
    result.annualSelected = true;
  const annualAvailable = tv
    ? duration < 12 && pricing.standardPrices?.m12
    : (led && weeks < 52) || (indoor && months < 12);
  if (annualAvailable) {
    const annual = recalculate({ months: 12, weeks: 52 });
    result.annual = { ...rates(annual, 12, 52), total: annual.total };
    if (!result.shortPeriod) {
      for (const unit of ["weekly", "monthly"]) {
        if (result[unit] == null) continue;
        const saving = result[unit] - result.annual[unit];
        if (saving > 10) (result.savings ??= {})[unit] = saving;
      }
    }
  }
  return result;
}
