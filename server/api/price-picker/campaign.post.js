import { verifyTurnstile } from "~~/server/utils/turnstile";
import {
  pickerIdentity,
  pickerRequest,
} from "~~/server/utils/price-picker/access";
import { validatePickerSelection } from "~~/server/utils/price-picker/quote";
import {
  makeShare,
  openShare,
  createOffer,
  manageOffers,
  previewOffer,
  openOffer,
  offerUrl,
} from "~~/server/utils/price-picker/offers";
import {
  clientIp,
  deliveryConfig,
  pickerConfig,
  requireDelivery,
  safeField,
} from "~~/server/utils/price-picker/communication";
import { validAddress } from "~~/server/utils/mailgun/email-settings";
import { validLeadTime } from "~~/server/utils/price-picker/periods";
import { reserveRequest } from "~~/server/utils/price-picker/booking";
import { campaignText, locationPeriod } from "#shared/price-picker/document.js";
import { isPartner } from "#shared/price-picker/schedule.js";
import { pickerHash } from "~~/server/utils/price-picker/hash";

// Ta bara med mottagarens platser och de datum som gäller för varje plats.
function scheduleLines(stores, selection, quote) {
  const lines = [];
  if (selection.willysDays) {
    const { start, end, dates } = quote.periods[0];
    lines.push(
      dates ? "Valda dagar · " + dates.join(", ") : start + " – " + end,
    );
  }
  const schedules = new Map(quote.items.map((row) => [row.id, row.schedule]));
  for (const store of stores) {
    lines.push(
      [
        store.name,
        store.city,
        locationPeriod(store, selection),
        schedules.get(store.id),
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }
  return lines;
}

export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const config = pickerConfig(event);
  const body = await readBody(event);
  const identity = await pickerIdentity(event, db);
  const action = body?.action;
  if (action === "openShare") {
    const shared = await openShare(event, db, config, body.token);
    if (identity.role !== "customer" && shared.selection.willysDays)
      shared.selection.publicWillys = true;
    return shared;
  }
  if (action === "openOffer") {
    const offer = await openOffer(event, db, config, body.token);
    return {
      ...offer.view,
      canRequest:
        !offer.offerClaimed &&
        !offer.view.provisional &&
        validLeadTime(offer.quote),
    };
  }
  if (["listOffers", "loadOffer", "deleteOffer"].includes(action)) {
    if (identity.role === "customer") throw createError({ statusCode: 403 });
    return manageOffers(event, db, config, identity, body);
  }
  if (
    ![
      "share",
      "emailShare",
      "offer",
      "saveOffer",
      "updateOffer",
      "previewOffer",
      "emailOffer",
      "advice",
      "partner",
      "production",
    ].includes(action)
  )
    throw createError({ statusCode: 400 });
  if (
    [
      "offer",
      "saveOffer",
      "updateOffer",
      "previewOffer",
      "emailOffer",
      "partner",
      "production",
    ].includes(action) &&
    identity.role === "customer"
  )
    throw createError({ statusCode: 403 });
  const saving = ["offer", "saveOffer", "updateOffer"].includes(action);
  const reserve = async (key, total) =>
    reserveRequest(
      db,
      config,
      await pickerHash(
        (saving ? identity.email : clientIp(event)) + ":" + action,
      ),
      action + ":" + key,
      total,
      saving ? 30 : 3,
    );
  if (action === "advice" || action === "emailShare") {
    if (body.website || !validAddress(body.email))
      throw createError({
        statusCode: 400,
        message: "Kontrollera din e-postadress.",
      });
    const advice = action === "advice";
    if (!advice && identity.role !== "customer")
      throw createError({ statusCode: 403 });
    const selected = !advice || body.ids?.length;
    const request = selected
      ? await validatePickerSelection(db, identity, body)
      : null;
    if (request && body.expectedTotal !== request.quote.total)
      throw createError({
        statusCode: 409,
        message: "Priset har ändrats. Uppdatera kalkylen.",
      });
    const name = advice ? safeField(body.name, 100, true) : null;
    const question = advice ? safeField(body.question ?? "", 500) : null;
    await verifyTurnstile(event, body.challenge, "price_picker");
    const mail = await deliveryConfig(db, config, { requireRecipient: advice });
    const ref = await reserve(
      body.email.toLowerCase(),
      advice ? (request?.quote.total ?? 0) : "share",
    );
    if (advice) {
      await requireDelivery(
        mail,
        mail.to,
        "Rådgivning · " + ref,
        [
          name,
          body.email,
          question || "Jag vill ha hjälp med mitt kampanjval.",
          request
            ? campaignText(request)
            : "Jag behöver hjälp att välja platser och period.",
        ].join("\n"),
      );
    } else {
      // Only a server-generated public selection may be emailed. No message,
      // subject or URL supplied by the visitor is forwarded to the recipient.
      const { url } = await makeShare(event, config, request);
      await requireDelivery(
        mail,
        body.email,
        "ADinQ · Kampanjval",
        [
          campaignText(request),
          "Öppna kampanjvalet inom 30 dagar",
          url,
          "Priset räknas om när du öppnar länken. Ingen bokning har gjorts.",
        ].join("\n\n"),
      );
    }
    return { reference: ref };
  }
  if (action === "emailOffer") {
    const offer = await openOffer(event, db, config, body.token);
    if (
      offer.identity.email !== identity.email ||
      offer.identity.role !== identity.role
    )
      throw createError({ statusCode: 403 });
    if (offer.offerRevision !== (body.revision ?? 1) || offer.offerClaimed)
      throw createError({
        statusCode: 409,
        message: "Öppna den aktuella offerten innan du skickar den.",
      });
    if (!validAddress(body.email))
      throw createError({
        statusCode: 400,
        message: "Kontrollera kundens e-postadress.",
      });
    const mail = await deliveryConfig(db, config);
    await reserve(
      body.email.toLowerCase(),
      `${offer.offerRef}:${offer.offerRevision}`,
    );
    await requireDelivery(
      mail,
      body.email,
      "ADinQ · Offert " + offer.offerRef,
      offer.view.document +
        "\n\nÖppna offerten\n" +
        offerUrl(event, body.token),
    );
    return { ok: true };
  }
  const request = await validatePickerSelection(db, identity, body, {
    compare: action === "previewOffer" || saving,
  });
  const { selection, stores, quote } = request;
  if (action === "share") return makeShare(event, config, request);
  if (body.expectedTotal !== quote.total)
    throw createError({
      statusCode: 409,
      message: "Priset har ändrats. Uppdatera kalkylen.",
    });
  if (action === "previewOffer") return previewOffer(request);
  if (saving) {
    if (
      action === "offer" &&
      (!selection.materials?.length || !validLeadTime(quote))
    )
      throw createError({
        statusCode: 400,
        message: "Kontrollera pris, material och startdatum.",
      });
    await reserve(identity.email, crypto.randomUUID());
    return createOffer(event, config, request);
  }
  if (action === "production") {
    if (
      !selection.materials?.some((m) =>
        ["prod_portalen", "sb_portalen"].includes(m.id),
      )
    )
      throw createError({ statusCode: 403 });
    if (
      typeof body.script !== "string" ||
      !body.script.trim() ||
      body.script.length > 4000
    )
      throw createError({
        statusCode: 400,
        message: "Kontrollera manus och materiallänkar.",
      });
    const mail = await deliveryConfig(db, config);
    const ref = await reserve(identity.email, await pickerHash(body.script));
    await requireDelivery(
      mail,
      "produktion@adinq.se",
      "Portalen · Material " + ref,
      [
        identity.name,
        identity.email,
        identity.phone,
        quote.periods.map((p) => p.label).join(" + "),
        selection.seconds ? selection.seconds + " sekunder" : null,
        quote.tvShare?.label,
        quote.fixed?.note,
        ...scheduleLines(stores, selection, quote),
        body.script.trim(),
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return { reference: ref };
  }
  if (action === "partner") {
    const places = stores.filter(isPartner);
    if (!places.length || body.flow !== "butikstv")
      throw createError({ statusCode: 400 });
    if (!request.partnerEmail)
      throw createError({
        statusCode: 503,
        message: "Förfrågningar till Power Pictures är avstängda i CMS.",
      });
    const lines = scheduleLines(places, selection, quote);
    const mail = await deliveryConfig(db, config);
    await reserve(
      identity.email,
      await pickerHash(JSON.stringify([lines, selection.seconds])),
    );
    await requireDelivery(
      mail,
      request.partnerEmail,
      "ADinQ · Förfrågan om ledigt utrymme",
      [
        "Hej!",
        "Kan ni bekräfta tillgänglighet för följande platser?",
        ...lines,
        selection.seconds + " sekunder",
        quote.tvShare?.label,
        "Återkom gärna till " +
          [identity.name, identity.email, identity.phone]
            .filter(Boolean)
            .join(" · "),
      ].join("\n"),
    );
    return { ok: true };
  }
  throw createError({ statusCode: 400 });
});
