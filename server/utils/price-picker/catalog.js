import { price_picker_images as images } from "~~/server/db/schema";
import { readPickerData } from "./data";
import { validAddress } from "../mailgun/email-settings.js";
import { canAccess, maxFilmSeconds, willysFromPrice } from "./pricing";
import {
  isPartner,
  willysLocation,
  epoch,
} from "#shared/price-picker/schedule.js";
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
  const from = config?.fixedCampaignFrom?.trim();
  const until = config?.fixedCampaignUntil?.trim();
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
  // Kampanjfönstret avser nyförsäljning. En redan utfärdad offert har
  // ett eget slutdatum och måste fortfarande klara alla priskontroller.
  if (!selection?.issuedOffer) {
    pricing.campaigns = (pricing.campaigns ?? []).filter((c) => {
      if (c.type !== "fixed_monthly") return true;
      try {
        return (
          (!from || epoch(from) <= epoch(today)) &&
          (!until || epoch(until) >= epoch(today))
        );
      } catch {
        return false;
      }
    });
  }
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
  return {
    stores,
    pricing,
    materials,
    defaultFlow,
    startImages: {
      butikstv: cmsImage(config?.butikstvImage),
      storbild: cmsImage(config?.storbildImage),
    },
    binding: config?.bookingMode === "Bindande beställning",
    partnerEmail:
      role !== "customer" && validAddress(config?.partnerEmail)
        ? config.partnerEmail
        : null,
  };
}

// Never serialize raw workbook rows, including in an authenticated response.
export async function pickerCatalogue(db, identity) {
  const { role } = identity;
  const [picker, rows] = await Promise.all([
    loadPicker(db, role),
    db
      .select({ id: images.marketplaceId, photo: images.photo })
      .from(images)
      .all(),
  ]);
  const { stores, pricing, defaultFlow, startImages, binding, partnerEmail } =
    picker;
  const photos = new Map(rows.map(({ id, photo }) => [id, photo]));
  function location(s) {
    const doubleSided =
      s.screens === 2 &&
      ["storbild_led", "storbild_offert"].includes(s.mediaType);
    return {
      id: s.id,
      name: s.name,
      chain: s.chain,
      ...(s.mediaType === "butikstv"
        ? { willysEligible: willysLocation(s) }
        : {}),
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
      broadcastHours: s.broadcastHours,
      minViewsPerScreen: s.minViewsPerScreen,
      ...(role !== "customer"
        ? {
            internal: !canAccess(s, "customer"),
            hasCommission: !!s.hasCommission,
            publicMaxSeconds: maxFilmSeconds([s], "customer"),
            partner: isPartner(s),
            spotLength: s.spotLength,
            loopSeconds: s.loopSeconds,
            fromPrice: s.fromPrice,
            timeUnit: s.timeUnit,
            maxLoopAds: s.maxLoopAds,
            sellableSlots: s.sellableSlots,
          }
        : {}),
      stillFormat: s.stillFormat,
      motionFormat: s.motionFormat,
    };
  }
  const fromPrice = willysFromPrice(pricing, stores.butikstv, role);
  const result = {
    identity,
    defaultFlow,
    startImages,
    binding,
    butikstv: stores.butikstv.map(location),
    storbild: stores.storbild.map((store) => ({
      ...location(store),
      supportsMotion: !!store.supportsMotion,
      materialSpecNote: store.materialSpecNote,
      photo: cmsImage(photos.get(store.id)),
    })),
    willys: fromPrice != null,
    willysFromPrice: fromPrice,
  };
  if (role !== "customer") {
    result.canContactPartner = !!partnerEmail;
    const loopSeconds = pricing.butiksTvLoopSeconds;
    if (Number.isSafeInteger(loopSeconds) && loopSeconds > 0)
      result.tvLoopSeconds = loopSeconds;
    result.draftKey = await pickerHash(`draft:${role}:${identity.email}`);
    result.campaigns = pricing.campaigns.map(
      ({ id, name, flow, type, fixedMonths, note, filmSeconds }) => ({
        id,
        name,
        flow,
        type,
        ...(type === "fixed_monthly" ? { fixedMonths, note, filmSeconds } : {}),
      }),
    );
    const {
      maxSellerDiscountPct,
      maxSellerProvDiscountPct,
      allowSellerProvTierOverride,
    } = pricing.rules;
    result.rules = {
      maxSellerDiscountPct,
      maxSellerProvDiscountPct,
      allowSellerProvTierOverride,
    };
  }
  return result;
}
