import { createError } from "h3";
import {
  sealPickerData,
  unsealPickerData,
  invalidPickerLink,
} from "./sealed.js";
import { sql } from "drizzle-orm";
import { pickerHash } from "./hash.js";
import { validatePickerSelection } from "./quote.js";
import { campaign, validUntil } from "./campaign.js";
import {
  campaignText,
  campaignLocations,
  offerDocument,
  offerMediaLines,
} from "#shared/price-picker/document.js";
import { maxFilmSeconds } from "./pricing.js";
import { scheduleRows } from "#shared/price-picker/schedule.js";
import { safeField } from "./communication.js";
import { siteOrigin } from "#shared/site.js";

function today() {
  return new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
}
function pickerUrl(event, fragment) {
  // Only link to our own Worker or localhost, even in emails sent to customers.
  const { origin, hostname } = new URL(event.context.cloudflare.request.url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  const worker =
    /^https:\/\/(?:[a-z0-9-]+-)?adinq\.framecore\.workers\.dev$/.test(origin);
  return new URL(
    "/prisvaljare/#" + fragment,
    local || worker ? origin : siteOrigin,
  ).href;
}
export function offerUrl(event, token) {
  return pickerUrl(event, "offert=" + token);
}
export async function makeShare(event, config, request) {
  if (request.identity.role !== "customer")
    throw createError({ statusCode: 403 });
  const token = await sealPickerData(event, config, "share", {
    campaign: campaign(request.body, request.body.step, false),
  });
  return { url: pickerUrl(event, "kampanj=" + encodeURIComponent(token)) };
}
export async function openShare(event, db, config, token) {
  const saved = await unsealPickerData(event, config, "share", token);
  await validatePickerSelection(db, { role: "customer" }, saved.campaign);
  return saved.campaign;
}

function offerStores({ stores, identity }) {
  return stores.map((store) =>
    store.mediaType === "butikstv"
      ? { ...store, maxSeconds: maxFilmSeconds([store], identity.role) }
      : store,
  );
}

// Äldre länkar saknar versionsnummer och kontrollerar inte delpriserna.
const termsHashVersion = 2;

function offerTerms(request, version) {
  const stores = offerStores(request);
  const lines = campaignLocations({ ...request, stores, detailed: true });
  const locations = stores.map((store, index) => [
    store.id,
    lines[index],
    store.stillFormat,
    store.materialSpecNote,
    store.mediaType === "storbild_led" ? store.loopSeconds : null,
  ]);
  const terms = [campaignText(request), locations];
  if (version === 2) terms.push(offerMediaLines(request));
  return pickerHash(JSON.stringify(terms));
}

async function matchesTerms(request, saved) {
  if (saved.termsHash)
    return (
      saved.termsHash === (await offerTerms(request, saved.termsHashVersion))
    );
  // Äldre länkar har bara den korta jämförelsetexten och originalofferten.
  const text = campaignText({
    ...request,
    includeLocationDates: false,
    includeSharePercent: false,
  });
  if (text !== saved.text) return false;
  const stores = offerStores(request);
  return [false, true].some((legacy) => {
    const lines = campaignLocations({
      ...request,
      stores,
      detailed: true,
      includeSharePercent: false,
      legacy,
    });
    return saved.document.includes("\n" + lines.join("\n") + "\n");
  });
}

function prepareOffer(request, preliminary) {
  const { identity, body } = request;
  if (!["admin", "sales"].includes(identity.role))
    throw createError({ statusCode: 403 });
  const until = body.until;
  if (!(preliminary && until === "") && !validUntil(until)) {
    throw createError({
      statusCode: 400,
      message: "Välj en giltighetstid inom ett år.",
    });
  }
  const ref = crypto.randomUUID().slice(0, 8).toUpperCase();
  const seller = {
    name: identity.name,
    email: identity.email,
    role: identity.role,
    phone: identity.phone,
  };
  const customer = {
    company: safeField(body.company ?? "", 150),
    name: safeField(body.name ?? ""),
  };
  const document = offerDocument(
    { ...request, stores: offerStores(request) },
    { ref, customer, seller, until, preliminary },
  );
  return { ref, until, document, seller };
}

// Utskrift före materialval. Ingen sparad offert eller bokningsbar länk.
export function previewOffer(request) {
  const { ref, until, document } = prepareOffer(request, true);
  return {
    ref,
    until,
    document,
    schedule: scheduleRows(request.stores, request.selection),
  };
}

export async function createOffer(event, config, request) {
  const { db, body, quote } = request;
  const { ref, until, document, seller } = prepareOffer(request, false);
  const token = crypto.randomUUID() + crypto.randomUUID();
  const link = offerUrl(event, token);
  const tokenHash = await pickerHash(token);
  const payload = {
    tokenHash,
    ref,
    seller,
    until,
    document,
    termsHashVersion,
    termsHash: await offerTerms(request, termsHashVersion),
    total: quote.total,
    campaign: campaign(body, 3, true),
  };
  const sealed = await sealPickerData(event, config, "offer", payload);
  const expiresAt = Date.parse(until) + 86400000;
  await db.run(
    sql`DELETE FROM price_picker_offers WHERE expires_at <= ${Date.now()}`,
  );
  await db.run(
    sql`INSERT INTO price_picker_offers(token_hash,sealed,expires_at) VALUES(${tokenHash},${sealed},${expiresAt})`,
  );
  return {
    token,
    url: link,
    document,
    ref,
    until,
    schedule: scheduleRows(request.stores, request.selection),
  };
}
export async function openOffer(event, db, config, token) {
  if (typeof token !== "string" || !/^[a-f0-9-]{72}$/.test(token))
    invalidPickerLink();
  const hash = await pickerHash(token);
  const row = await db.get(
    sql`SELECT sealed FROM price_picker_offers WHERE token_hash=${hash} AND expires_at>${Date.now()}`,
  );
  if (!row) invalidPickerLink();
  const data = await unsealPickerData(event, config, "offer", row.sealed);
  if (data.tokenHash !== hash || data.until < today()) invalidPickerLink();
  const role = data.seller.role === "admin" ? "Administratör" : "Säljare";
  const active = await db.get(
    sql`SELECT email FROM price_picker_staff WHERE email=${data.seller.email} AND role=${role}`,
  );
  if (!active) invalidPickerLink();
  const result = await validatePickerSelection(db, data.seller, data.campaign);
  if (result.quote.total !== data.total || !(await matchesTerms(result, data)))
    throw createError({
      statusCode: 409,
      message:
        "Kampanjens underlag har ändrats. Kontakta säljaren för en ny offert.",
    });
  const { document, ref, until } = data;
  return {
    ...result,
    offerRef: ref,
    view: {
      document,
      ref,
      until,
      total: data.total,
      payments: result.quote.payments,
      separate: result.quote.quoteCount > 0,
      shortLead: result.quote.shortLead,
      schedule: scheduleRows(result.stores, result.selection),
    },
  };
}
