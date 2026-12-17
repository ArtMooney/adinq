import { price_picker_images as images } from "~~/server/db/schema";
import { readPickerData } from "./data";
import { canAccess, maxFilmSeconds } from "./pricing";
import { pickerHash } from "./hash";

function cmsImage(filename) {
  if (
    typeof filename === "string" &&
    /^[^/\\\x00-\x1f]+\.(?:webp|jpe?g|png)$/i.test(filename)
  )
    return `/cms-files/${encodeURIComponent(filename)}`;
}

export async function loadPicker(db, role, selection) {
  const {
    config,
    pricing,
    materials,
    stores: available,
  } = await readPickerData(db, selection);
  const visible = (store) => canAccess(store, role);
  const stores = {
    butikstv: ["Båda", "Butiks-TV"].includes(config?.channels)
      ? available.butikstv.filter(visible)
      : [],
    storbild: ["Båda", "Storbild"].includes(config?.channels)
      ? available.storbild.filter(visible)
      : [],
  };
  const rules = pricing.rules;
  for (const [field, key] of [
    ["maxDiscount", "maxSellerDiscountPct"],
    ["maxCommissionDiscount", "maxSellerProvDiscountPct"],
  ]) {
    const value = config?.[field];
    if (value != null && value !== "")
      rules[key] =
        Number.isInteger(value) && value >= 0 && value <= 100 ? value : 0;
  }
  const policy = { Tillåt: "allow", Varna: "warn", Neka: "deny" }[
    config?.commissionTier
  ];
  if (policy) rules.allowSellerProvTierOverride = policy;
  const enabled = Object.keys(stores).filter((flow) => stores[flow].length);
  const preferred = { "Butiks-TV": "butikstv", Storbild: "storbild" }[
    config?.defaultFlow
  ];
  const defaultFlow =
    enabled.length === 1
      ? enabled[0]
      : enabled.includes(preferred)
        ? preferred
        : "";
  return { stores, pricing, materials, defaultFlow, config };
}

// Never serialize raw workbook rows, including in an authenticated response.
export async function pickerCatalogue(db, identity) {
  const { role } = identity;
  const [{ stores, pricing, defaultFlow, config }, rows] = await Promise.all([
    loadPicker(db, role),
    db
      .select({ id: images.marketplaceId, photo: images.photo })
      .from(images)
      .all(),
  ]);
  const photos = new Map(rows.map(({ id, photo }) => [id, photo]));
  function location(s) {
    const doubleSided =
      s.screens === 2 &&
      ["storbild_led", "storbild_offert"].includes(s.mediaType);
    return {
      id: s.id,
      name: s.name,
      chain: s.chain,
      city: s.city,
      region: s.region,
      address: s.address,
      dailyVisitors: Number.isSafeInteger(s.dailyVisitors)
        ? s.dailyVisitors
        : null,
      footfall: Number.isSafeInteger(s.footfall) ? s.footfall : null,
      screens: doubleSided ? 1 : s.screens,
      doubleSided,
      mediaType: s.mediaType,
      lat: s.lat,
      lng: s.lng,
      maxSeconds:
        s.mediaType === "butikstv" ? maxFilmSeconds([s], role) : s.spotLength,
      resolution: s.resolution,
      screenSize: s.screenSize,
      description: s.description,
      totalViewsPerDay: s.totalViewsPerDay,
      stillFormat: s.stillFormat,
      motionFormat: s.motionFormat,
    };
  }
  const result = {
    identity,
    defaultFlow,
    startImages: {
      butikstv: cmsImage(config?.butikstvImage),
      storbild: cmsImage(config?.storbildImage),
    },
    butikstv: stores.butikstv.map(location),
    storbild: stores.storbild.map((store) => ({
      ...location(store),
      supportsMotion: !!store.supportsMotion,
      materialSpecNote: store.materialSpecNote,
      photo: cmsImage(photos.get(store.id)),
    })),
    willys:
      !!pricing.willysRiks?.d1 &&
      stores.butikstv.some((s) => s.chain === "Willys"),
  };
  if (role !== "customer") {
    result.draftKey = await pickerHash(`draft:${role}:${identity.email}`);
    result.campaigns = pricing.campaigns.map(({ id, name, flow }) => ({
      id,
      name,
      flow,
    }));
    result.rules = pricing.rules;
  }
  return result;
}
