import { pickerIdentity, pickerRequest } from "./access";
import { loadPicker } from "./catalog";
import { calculateQuote } from "./pricing";
import { campaignPeriods, firstStart, paymentChoices } from "./periods";

export async function pickerQuote(event) {
  const db = await pickerRequest(event);
  const identity = await pickerIdentity(event, db);
  const body = await readBody(event);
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
  const {
    stores: all,
    pricing,
    materials,
  } = await loadPicker(db, identity.role, {
    flow,
    ids,
    willys: flow === "butikstv" && !!selection.willysDays,
  });
  const selected = new Set(ids);
  const stores = all[flow].filter((store) => selected.has(store.id));
  if (ids.length !== stores.length)
    throw createError({
      statusCode: 400,
      message: "Kontrollera valda platser eller logga in igen.",
    });
  try {
    const quote = calculateQuote({
      stores,
      pricing,
      materials,
      butiksTv: all.butikstv,
      selection,
      role: identity.role,
    });
    quote.periods = campaignPeriods(stores, selection);
    quote.payments = paymentChoices(quote.periods);
    quote.earliest = firstStart(quote.leadDays);
    return { db, identity, stores, selection, quote, body };
  } catch (error) {
    if (error instanceof RangeError)
      throw createError({ statusCode: 400, message: error.message });
    throw error;
  }
}
