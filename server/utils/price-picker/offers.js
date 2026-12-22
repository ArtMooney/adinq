import { createError } from "h3";
import {
  sealPickerData,
  unsealPickerData,
  invalidPickerLink,
} from "./sealed.js";
import { sql } from "drizzle-orm";
import { pickerHash } from "./hash.js";
import { validatePickerSelection } from "./quote.js";
import { loadPicker } from "./catalog.js";
import { campaign, validUntil } from "./campaign.js";
import {
  campaignText,
  campaignLocations,
  offerSections,
  offerText,
  offerMediaLines,
} from "#shared/price-picker/document.js";
import { maxFilmSeconds, willysStores } from "./pricing.js";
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
  // Fragmentet håller mottagarens nyckel utanför HTTP-loggar och referer.
  return pickerUrl(event, (token.length === 72 ? "offert=" : "o=") + token);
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

function prepareOffer(request, preliminary, ref) {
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
  ref ??= crypto.randomUUID().slice(0, 8).toUpperCase();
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
  const sheet = offerSections(
    { ...request, stores: offerStores(request) },
    { ref, customer, seller, until, preliminary },
  );
  return { ref, until, sheet, seller, customer };
}

// Utskrift före materialval. Ingen sparad offert eller bokningsbar länk.
export function previewOffer(request) {
  const { ref, until, sheet } = prepareOffer(request, true);
  return {
    ref,
    until,
    document: offerText(sheet),
    sheet,
    schedule: scheduleRows(request.stores, request.selection),
  };
}

function conflict() {
  throw createError({
    statusCode: 409,
    message: "Offerten har ändrats eller redan använts. Öppna den igen.",
  });
}

function ownerKey(identity) {
  return pickerHash(`offer:${identity.role}:${identity.email}`);
}

async function nextNumber(db) {
  const year = Number(today().slice(0, 4));
  const { sequence } = await db.get(sql`
    INSERT INTO price_picker_offer_numbers(year, sequence) VALUES(${year}, 1)
    ON CONFLICT(year) DO UPDATE SET sequence=sequence+1 RETURNING sequence
  `);
  return `ADQ-${year}-${String(sequence).padStart(4, "0")}`;
}

async function readRecord(event, db, config, token) {
  if (
    typeof token !== "string" ||
    !/^(?:[a-f0-9-]{72}|[A-Za-z0-9_-]{24})$/.test(token)
  )
    invalidPickerLink();
  const hash = await pickerHash(token);
  const row = await db.get(sql`
    SELECT sealed, owner, revision, order_ref AS orderRef, order_mode AS orderMode
    FROM price_picker_offers WHERE token_hash=${hash} AND expires_at>${Date.now()}
  `);
  if (!row) invalidPickerLink();
  const data = await unsealPickerData(event, config, "offer", row.sealed);
  if (
    data.tokenHash !== hash ||
    data.until < today() ||
    (data.revision ?? 1) !== row.revision ||
    (row.owner && row.owner !== (await ownerKey(data.seller)))
  )
    invalidPickerLink();
  // Äldre länkar innehåller enbart den färdiga offerttexten.
  if (!data.document && data.sheet) data.document = offerText(data.sheet);
  else delete data.sheet;
  return { ...row, data };
}

// Använd samma katalog för urval och pris. Ändrade villkor får bara öppnas
// som en ny kopia efter att säljaren godkänt omräkningen.
async function editableOffer(db, identity, saved) {
  const { flow, ids, selection } = saved;
  const catalog = await loadPicker(db, identity.role, {
    flow,
    ids,
    willys: !!selection.willysDays,
  });
  const changes = [];
  const draft = { ...saved, selection: { ...selection } };
  if (
    selection.campaignId &&
    !catalog.pricing.campaigns.some((c) => c.id === selection.campaignId)
  ) {
    delete draft.selection.campaignId;
    changes.push(
      "Kampanjen är inte längre tillgänglig för nyförsäljning. Kopian räknas utan kampanjen.",
    );
  }
  if (selection.willysDays) {
    const eligible = willysStores(
      catalog.stores.butikstv,
      selection,
      identity.role,
    );
    const original = new Set(ids);
    if (
      eligible.length !== ids.length ||
      eligible.some((s) => !original.has(s.id))
    ) {
      draft.ids = eligible.map((s) => s.id);
      changes.push(
        `Willys rikspaket har ett annat urval. Kopian omfattar alla ${draft.ids.length} valbara butiker. Originalet omfattar ${ids.length}.`,
      );
    }
  }
  const current = await validatePickerSelection(db, identity, draft, {
    catalog,
  });
  return { current, changes };
}

export async function manageOffers(event, db, config, identity, body) {
  if (!["sales", "admin"].includes(identity.role))
    throw createError({ statusCode: 403 });
  const owner = await ownerKey(identity);
  const admin = identity.role === "admin";
  if (body.action === "listOffers") {
    const { cursor, offset } = body;
    // Äldre öppna flikar skickar offset och väntar sig nästa radnummer.
    if (
      offset != null &&
      (cursor != null || !Number.isSafeInteger(offset) || offset < 0)
    )
      throw createError({ statusCode: 400 });
    if (
      cursor != null &&
      (!Number.isSafeInteger(cursor.savedAt) ||
        cursor.savedAt < 0 ||
        typeof cursor.tokenHash !== "string" ||
        !/^[a-f0-9]{64}$/.test(cursor.tokenHash))
    )
      throw createError({ statusCode: 400 });
    const pageSize = 50;
    // Hämta korta krypterade indexposter i stället för alla rikspaket och dokument.
    const rows = await db.all(sql`
      SELECT token_hash AS tokenHash, summary, owner, order_ref AS orderRef, order_mode AS orderMode,
        ordered_at AS orderedAt, saved_at AS savedAt, revision
      FROM price_picker_offers
      WHERE ${admin ? sql`summary IS NOT NULL` : sql`owner=${owner}`} AND expires_at>${Date.now()}
      ${cursor ? sql`AND (saved_at, token_hash) < (${cursor.savedAt}, ${cursor.tokenHash})` : sql``}
      ORDER BY saved_at DESC, token_hash DESC LIMIT ${pageSize + 1} OFFSET ${offset ?? 0}
    `);
    const date = today();
    const offers = await Promise.all(
      rows
        .slice(0, pageSize)
        .map(async ({ tokenHash, summary, owner: issuer, ...row }) => {
          try {
            const {
              owner: sealedOwner,
              revision,
              ...entry
            } = await unsealPickerData(event, config, "offerIndex", summary);
            if (
              entry.until < date ||
              sealedOwner !== issuer ||
              row.revision !== revision ||
              (await pickerHash(entry.token)) !== tokenHash
            )
              return null;
            return {
              ...entry,
              ...row,
              own: issuer === owner,
              url: offerUrl(event, entry.token),
            };
          } catch (error) {
            // En gammal post efter nyckelbyte får inte dölja nya offerter.
            if (error.statusCode === 410) return null;
            throw error;
          }
        }),
    );
    // Fortsätt efter sista lästa raden, även om den gallrades vid dekryptering.
    let next = null;
    if (rows.length > pageSize) {
      const { savedAt, tokenHash } = rows[pageSize - 1];
      next = offset == null ? { savedAt, tokenHash } : offset + pageSize;
    }
    return { offers: offers.filter(Boolean), next };
  }
  const { token, revision } = body;
  const row = await readRecord(event, db, config, token);
  const { data } = row;
  if (!row.owner || (!admin && row.owner !== owner))
    throw createError({ statusCode: 403 });
  if (row.revision !== revision) conflict();
  if (body.action === "deleteOffer") {
    if (row.orderMode === "pending" || (body.orderRef ?? null) !== row.orderRef)
      conflict();
    const removed = await db.get(sql`DELETE FROM price_picker_offers
      WHERE token_hash=${data.tokenHash} AND revision=${revision} AND owner=${row.owner}
      AND order_ref IS ${row.orderRef} RETURNING token_hash`);
    if (!removed) conflict();
    return { ok: true };
  }
  const { current, changes } = await editableOffer(db, identity, data.campaign);
  const draft = {
    ...current.body,
    until: data.until,
    contact: data.customer,
    title: data.title,
    autoTitle: data.autoTitle,
    ref: data.ref,
    total: data.total,
  };
  if (changes.length) {
    return {
      ...draft,
      own: false,
      copyReason: changes.join(" "),
      copyTotal: current.quote.total,
    };
  }
  return {
    ...draft,
    document: data.document,
    sheet: data.sheet,
    stale:
      current.quote.total !== data.total ||
      !(await matchesTerms(current, data)),
    schedule: scheduleRows(current.stores, current.selection),
    revision,
    token,
    url: offerUrl(event, token),
    own: row.owner === owner,
    orderRef: row.orderRef,
  };
}

export async function createOffer(event, config, request) {
  const { db, body, quote, identity, selection } = request;
  const owner = await ownerKey(identity);
  const previous =
    body.action === "updateOffer"
      ? await readRecord(event, db, config, body.token)
      : null;
  if (previous && previous.owner !== owner)
    throw createError({ statusCode: 403 });
  if (previous && (previous.revision !== body.revision || previous.orderRef))
    conflict();
  const revision = (previous?.revision ?? 0) + 1;
  const title = safeField(body.title ?? "", 160);
  const email = safeField(body.email ?? "", 254);
  const orgNr = safeField(body.orgNr ?? "", 13);
  const provisional = !selection.materials?.length;
  if (!validUntil(body.until))
    throw createError({
      statusCode: 400,
      message: "Välj en giltighetstid inom ett år.",
    });
  const number = previous?.data.ref ?? (await nextNumber(db));
  const { ref, until, sheet, seller, customer } = prepareOffer(
    request,
    provisional,
    number,
  );
  const token = previous
    ? body.token
    : btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))))
        .replaceAll("+", "-")
        .replaceAll("/", "_");
  const tokenHash = await pickerHash(token);
  const entry = {
    token,
    ref,
    until,
    title:
      title ||
      (customer.company.slice(0, 136) || "Offert " + today()) + " · " + ref,
    company: customer.company,
    name: customer.name,
    orgNr,
    seller: seller.name,
    total: quote.total,
    flow: body.flow,
    count: body.ids.length,
    provisional,
  };
  const payload = {
    tokenHash,
    revision,
    ref,
    seller,
    until,
    sheet,
    title: entry.title,
    autoTitle: !title,
    customer: { ...customer, email, orgNr },
    termsHashVersion,
    termsHash: await offerTerms(request, termsHashVersion),
    total: quote.total,
    campaign: campaign(body, provisional ? body.step : 3, true),
  };
  const sealed = await sealPickerData(event, config, "offer", payload);
  if (sealed.length > 262144) throw createError({ statusCode: 413 });
  const summary = await sealPickerData(event, config, "offerIndex", {
    ...entry,
    owner,
    revision,
  });
  const expiresAt = Date.parse(until) + 86400000;
  const now = Date.now();
  if (previous) {
    // Atomiskt versionsvillkor skyddar mot två flikar och samtidiga beställningar.
    const updated = await db.get(sql`UPDATE price_picker_offers
      SET sealed=${sealed},summary=${summary},expires_at=${expiresAt},revision=${revision},saved_at=${now}
      WHERE token_hash=${tokenHash} AND owner=${owner} AND revision=${body.revision}
        AND order_ref IS NULL AND expires_at>${now} RETURNING revision`);
    if (!updated) conflict();
  } else {
    await db.run(
      sql`DELETE FROM price_picker_offers WHERE expires_at <= ${now}`,
    );
    await db.run(sql`INSERT INTO price_picker_offers(token_hash,sealed,expires_at,owner,summary,saved_at)
      VALUES(${tokenHash},${sealed},${expiresAt},${owner},${summary},${now})`);
  }
  return {
    ...entry,
    autoTitle: !title,
    revision,
    own: true,
    url: offerUrl(event, token),
    document: offerText(sheet),
    sheet,
    schedule: scheduleRows(request.stores, request.selection),
  };
}

export async function openOffer(event, db, config, token) {
  const { data, revision, orderRef, orderMode } = await readRecord(
    event,
    db,
    config,
    token,
  );
  const role = data.seller.role === "admin" ? "Administratör" : "Säljare";
  const active = await db.get(
    sql`SELECT email FROM price_picker_staff WHERE email=${data.seller.email} AND role=${role}`,
  );
  if (!active) invalidPickerLink();
  const result = await validatePickerSelection(db, data.seller, data.campaign, {
    issuedOffer: true,
  });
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
    offerHash: data.tokenHash,
    offerRevision: revision,
    offerClaimed: !!orderRef,
    view: {
      revision,
      pending: orderMode === "pending",
      used: !!orderRef && orderMode !== "pending",
      provisional: !data.campaign.selection.materials?.length,
      document,
      sheet: data.sheet,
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
