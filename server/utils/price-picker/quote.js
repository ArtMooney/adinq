import { pickerIdentity, pickerRequest } from "./access";
import { loadPicker } from "./catalog";
import {
  calculateQuote,
  comparePeriods,
  willysDurationPrices,
} from "./pricing";
import { campaignPeriods, firstStart, paymentChoices } from "./periods";

export async function pickerQuote(event, { compare = false } = {}) {
  const db = await pickerRequest(event);
  const identity = await pickerIdentity(event, db);
  const body = await readBody(event);
  return validatePickerSelection(db, identity, body, { compare });
}

export async function validatePickerSelection(
  db,
  identity,
  body,
  { compare = false, issuedOffer = false, catalog } = {},
) {
  const { flow, ids, selection } = body || {};
  if (body?.staffView && identity.role === "customer")
    throw createError({ statusCode: 401 });
  if (
    !["butikstv", "storbild"].includes(flow) ||
    !Array.isArray(ids) ||
    !ids.length ||
    !ids.every((id) => typeof id === "string") ||
    !selection
  ) {
    throw createError({ statusCode: 400 });
  }
  catalog ??= await loadPicker(db, identity.role, {
    flow,
    ids,
    issuedOffer,
    willys: flow === "butikstv" && !!selection.willysDays,
  });
  const { stores: all, pricing, materials, binding, partnerEmail } = catalog;
  const selected = new Set(ids);
  const stores = all[flow].filter((store) => selected.has(store.id));
  if (ids.length !== stores.length)
    throw createError({
      statusCode: 400,
      message: "Kontrollera valda platser eller logga in igen.",
    });
  try {
    const input = {
      stores,
      pricing,
      materials,
      butiksTv: all.butikstv,
      selection,
      role: identity.role,
    };
    const quote = calculateQuote(input);
    if (compare) quote.comparison = comparePeriods(input, quote);
    if (compare && selection.willysDays)
      quote.willysPrices = willysDurationPrices(
        pricing,
        selection.willysDays,
        quote.maxSeconds,
        body.willysCustomSeconds,
      );
    quote.periods = campaignPeriods(stores, selection);
    quote.payments = paymentChoices(quote.periods);
    quote.minimumStart = firstStart(3);
    quote.earliest = firstStart(quote.leadDays);
    quote.shortLead = quote.periods.some((p) => p.start < quote.earliest);
    return {
      db,
      identity,
      stores,
      selection,
      quote,
      body,
      // A proposal with a pending price can only be an enquiry.
      binding: binding && !quote.quoteCount,
      partnerEmail,
    };
  } catch (error) {
    if (error instanceof RangeError)
      throw createError({ statusCode: 400, message: error.message });
    throw error;
  }
}
