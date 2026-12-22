import {
  organizationNumber,
  validPhone,
} from "#shared/price-picker/contact.js";
import { termsText, termsVersion } from "#shared/price-picker/terms.js";
import { sql } from "drizzle-orm";
import { createError } from "h3";
import {
  deliver,
  deliveryConfig,
  requireDelivery,
  safeField,
} from "./communication.js";
import { validAddress } from "../mailgun/email-settings.js";
import { campaignText } from "#shared/price-picker/document.js";
import { pickerHash } from "./hash.js";
import { pickerRequestWindow } from "./expiry.js";
import {
  requirePickerSecret,
  sealPickerData,
  unsealPickerData,
} from "./sealed.js";
import { paymentChoices } from "./periods.js";

function requireContact(valid, message = "Kontrollera kontaktuppgifterna.") {
  if (!valid) throw createError({ statusCode: 400, message });
}

function contactDetails(input, periods) {
  requireContact(input?.accepted === true && !input.website);
  const field = (name, max, optional = false) => {
    const raw = input[name] ?? "";
    requireContact(typeof raw === "string" && raw.length <= max);
    const value = raw.trim();
    requireContact(
      (optional || value.length) && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value),
    );
    return value;
  };
  const email = (key) => {
    const address = field(key, 254);
    requireContact(validAddress(address), "Kontrollera e-postadresserna.");
    return address;
  };
  const orgNr = organizationNumber(field("orgNr", 13));
  requireContact(orgNr, "Kontrollera organisationsnumret.");
  const phone = field("phone", 30);
  requireContact(validPhone(phone), "Kontrollera telefonnumret.");
  const payment = field("payment", 30);
  requireContact(
    paymentChoices(periods).includes(payment),
    "Välj betalningsintervall.",
  );
  const notes = input.notes ?? "";
  requireContact(typeof notes === "string" && notes.length <= 2000);
  return {
    company: field("company", 150),
    popularName: safeField(input.popularName ?? "", 150),
    name: field("name", 100),
    orgNr,
    phone,
    payment,
    email: email("email"),
    invoiceEmail: email("invoiceEmail"),
    reference: field("reference", 100, true),
    notes: notes.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").trim(),
  };
}

export async function reserveRequest(db, config, ip, orgNr, total, limit = 3) {
  const secret = requirePickerSecret(config);
  const now = Date.now();
  const client = await pickerHash(`${secret}:booking:ip:${ip}`);
  const fingerprint = await pickerHash(
    `${secret}:booking:offer:${orgNr}:${total}`,
  );
  const reference = crypto
    .randomUUID()
    .replaceAll("-", "")
    .slice(0, 12)
    .toUpperCase();
  const cutoff = now - pickerRequestWindow;
  await db.run(
    sql`DELETE FROM price_picker_requests WHERE created_at <= ${cutoff}`,
  );
  // Check and reserve in a single write so simultaneous clicks cannot both send.
  const result = await db.get(sql`
    INSERT INTO price_picker_requests (ref, client, fingerprint, created_at)
    SELECT ${reference}, ${client}, ${fingerprint}, ${now}
    WHERE NOT EXISTS (
      SELECT 1 FROM price_picker_requests WHERE fingerprint = ${fingerprint} AND created_at > ${now - 120_000}
    ) AND (SELECT count(*) FROM price_picker_requests WHERE client = ${client} AND created_at > ${cutoff}) < ${limit}
    RETURNING ref
  `);
  if (!result)
    throw createError({
      statusCode: 429,
      message: "Vänta en stund innan du skickar en ny förfrågan.",
    });
  return reference;
}

function requestText(contact, request, summary) {
  const { stores, quote, identity, binding } = request;
  const totals = new Map(quote.items?.map((row) => [row.id, row.total]));
  return [
    binding
      ? "Beställning · Villkor och firmateckningsbehörighet bekräftade " +
        new Date().toISOString()
      : "Icke bindande bokningsförfrågan",
    binding ? "Villkorsversion " + termsVersion : null,
    request.offerRef ? "Offert " + request.offerRef : null,
    identity.role === "customer"
      ? "Från webbplatsen"
      : ["Handläggare " + identity.name, identity.email, identity.phone]
          .filter(Boolean)
          .join(" · "),
    quote.shortLead
      ? "Kort ledtid. Bekräfta produktionsstart med kunden."
      : null,
    "",
    summary,
    ...stores.map((s) =>
      [s.id, s.name, totals.get(s.id)].filter((x) => x != null).join(" · "),
    ),
    "",
    contact.popularName,
    `${contact.company} · ${contact.orgNr}`,
    `${contact.name} · ${contact.email} · ${contact.phone}`,
    `Fakturering ${contact.payment} · ${contact.invoiceEmail}`,
    contact.reference ? `Fakturareferens ${contact.reference}` : null,
    contact.notes ? `Kommentar från kund – ${contact.notes}` : null,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

export async function sendBooking(request) {
  const { db, ip, config, quote, binding } = request;
  const contact = contactDetails(request.contact, request.periods);
  if (!config.mailgunApiKey) {
    throw createError({
      statusCode: 503,
      message: "Bokningsförfrågningar är tillfälligt avstängda.",
    });
  }
  if (binding)
    requireContact(
      request.contact.authorized === true &&
        request.contact.terms === true &&
        request.contact.termsVersion === termsVersion,
      "Bekräfta villkoren och din behörighet.",
    );
  const summary = campaignText({ ...request, booking: true });
  const message = requestText(contact, request, summary);
  const mail = await deliveryConfig(db, config, { requireRecipient: true });
  const reference = await reserveRequest(
    db,
    config,
    ip,
    contact.orgNr,
    quote.total,
  );
  const title = binding ? "Beställning" : "Bokningsförfrågan";
  const subject = title + " " + reference;
  const seller =
    request.identity.role !== "customer" ? request.identity.email : null;
  const receiptReplyTo =
    validAddress(seller) && /@adinq\.se$/i.test(seller) ? seller : mail.to;
  // Prepare the optional copy before sending. A failed copy must never cause
  // the browser to retry an order already accepted by Mailgun.
  const copyToken = request.event
    ? await sealPickerData(request.event, config, "copy", {
        reference,
        subject,
        message,
        seller,
        replyTo: contact.email,
      })
    : undefined;
  if (request.offerHash) {
    const claimed = await db.get(sql`UPDATE price_picker_offers
      SET order_ref=${reference}, order_mode='pending'
      WHERE token_hash=${request.offerHash} AND revision=${request.offerRevision}
        AND order_ref IS NULL AND expires_at>${Date.now()} RETURNING order_ref`);
    if (!claimed)
      throw createError({
        statusCode: 409,
        message: "Offerten har ändrats eller redan använts.",
      });
  }
  try {
    await requireDelivery(mail, mail.to, subject, message, contact.email);
  } catch (error) {
    if (request.offerHash)
      await db.run(sql`UPDATE price_picker_offers SET order_ref=NULL, order_mode=NULL
        WHERE token_hash=${request.offerHash} AND order_ref=${reference} AND order_mode='pending'`);
    throw error;
  }
  if (request.offerHash) {
    // Mailgun har tagit emot ärendet. Behåll låset även om statusen inte kan sparas.
    try {
      await db.run(sql`UPDATE price_picker_offers
        SET ordered_at=${Date.now()}, order_mode=${binding ? "order" : "enquiry"}
        WHERE token_hash=${request.offerHash} AND order_ref=${reference} AND order_mode='pending'`);
    } catch {
      console.error(
        "Kunde inte bekräfta offertstatus för levererat ärende",
        reference,
      );
    }
  }
  const confirmation = binding
    ? "Tack för din beställning. Du har godkänt ADinQ:s allmänna villkor och bekräftat din behörighet."
    : "Tack för din förfrågan! Vi återkommer till dig. Ingen bokning har gjorts.";
  const confirmed = await deliver(
    mail,
    contact.email,
    "ADinQ · " + subject,
    [
      confirmation,
      "Ditt referensnummer är " + reference + ".",
      ...(seller
        ? [
            [
              "Kontakt på ADinQ",
              request.identity.name,
              seller,
              request.identity.phone,
            ]
              .filter(Boolean)
              .join(" · "),
          ]
        : []),
      ...(quote.shortLead
        ? ["Kort ledtid. Vi återkommer om startdatumet."]
        : []),
      request.offerRef ? "Offert " + request.offerRef : "",
      "",
      summary,
      "Betalningsintervall · " + contact.payment,
      ...(binding
        ? ["", "ADinQ:s allmänna villkor · " + termsVersion, termsText]
        : []),
    ].join("\n"),
    receiptReplyTo,
  );
  const copied =
    seller && seller.toLowerCase() !== mail.to.toLowerCase()
      ? validAddress(seller) &&
        (await deliver(
          mail,
          seller,
          "Säljarkopia · " + subject,
          message,
          contact.email,
        ))
      : true;
  return {
    reference,
    confirmed,
    copyToken,
    ...(request.identity.role !== "customer" && !request.offerRef
      ? { copied }
      : {}),
  };
}

// One extra internal copy of an existing order. Recipients and text never
// come from the copy form. Keep the original reservation for duplicate checks.
export async function sendBookingCopy(event, db, config, token) {
  const { reference, subject, message, seller, replyTo } =
    await unsealPickerData(event, config, "copy", token);
  const mail = await deliveryConfig(db, config, { requireRecipient: true });
  const result = await db.get(sql`
    INSERT INTO price_picker_requests (ref, client, fingerprint, created_at)
    SELECT 'copy-' || ref, 'copy-' || client, 'copy-' || fingerprint, created_at
    FROM price_picker_requests
    WHERE ref = ${reference} AND created_at > ${Date.now() - pickerRequestWindow}
    ON CONFLICT(ref) DO NOTHING RETURNING ref
  `);
  if (!result)
    throw createError({
      statusCode: 410,
      message: "Kopian har redan begärts eller tiden har gått ut.",
    });
  const title = "Extra kopia · " + subject;
  await requireDelivery(mail, mail.to, title, message, replyTo);
  if (
    seller &&
    validAddress(seller) &&
    seller.toLowerCase() !== mail.to.toLowerCase()
  ) {
    const active = await db.get(
      sql`SELECT 1 FROM price_picker_staff WHERE email = ${seller} AND role IN ('Säljare', 'Administratör')`,
    );
    if (active) await deliver(mail, seller, title, message, replyTo);
  }
  return { ok: true };
}
