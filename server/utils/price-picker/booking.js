import { sql } from "drizzle-orm";
import { createError } from "h3";
import { sendEmail } from "../mailgun/send-email.js";
import { pickerHash } from "./hash.js";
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
    requireContact(
      /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(
        address,
      ),
      "Kontrollera e-postadresserna.",
    );
    return address;
  };
  const digits = /^(?:16|19|20)?(\d{6})-?(\d{4})$/.exec(field("orgNr", 13));
  const orgNr = digits && digits[1] + digits[2];
  // Luhn, även för enskild firma och nummer med sekelsiffra.
  const checksum =
    orgNr &&
    [...orgNr].reduce((sum, digit, index) => {
      const n = Number(digit) * (index % 2 === 0 ? 2 : 1);
      return sum + (n > 9 ? n - 9 : n);
    }, 0);
  requireContact(
    orgNr && orgNr !== "0000000000" && checksum % 10 === 0,
    "Kontrollera organisationsnumret.",
  );
  const phone = field("phone", 30);
  requireContact(
    /^\+?[\d ()-]+$/.test(phone) && /^\d{6,15}$/.test(phone.replace(/\D/g, "")),
    "Kontrollera telefonnumret.",
  );
  const payment = field("payment", 30);
  requireContact(
    paymentChoices(periods).includes(payment),
    "Välj betalningsintervall.",
  );
  const notes = input.notes ?? "";
  requireContact(typeof notes === "string" && notes.length <= 2000);
  return {
    company: field("company", 150),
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

async function reserveRequest(db, secret, ip, orgNr, total) {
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
  const cutoff = now - 600_000;
  await db.run(
    sql`DELETE FROM price_picker_requests WHERE created_at <= ${cutoff}`,
  );
  // Check and reserve in a single write so simultaneous clicks cannot both send.
  const result = await db.get(sql`
    INSERT INTO price_picker_requests (ref, client, fingerprint, created_at)
    SELECT ${reference}, ${client}, ${fingerprint}, ${now}
    WHERE NOT EXISTS (
      SELECT 1 FROM price_picker_requests WHERE fingerprint = ${fingerprint} AND created_at > ${now - 120_000}
    ) AND (SELECT count(*) FROM price_picker_requests WHERE client = ${client} AND created_at > ${cutoff}) < 3
    RETURNING ref
  `);
  if (!result)
    throw createError({
      statusCode: 429,
      message: "Vänta en stund innan du skickar en ny förfrågan.",
    });
  return reference;
}

function requestText(contact, { stores, selection, quote, identity, periods }) {
  const screens = stores.map((store) => {
    const line = quote.items?.find((item) => item.id === store.id);
    const amount = line?.total != null ? ` · ${line.total} kr` : "";
    return `${store.name} (${store.city}, ${store.id})${amount}`;
  });
  const materials = (selection.materials ?? []).map(({ id, count }) => {
    const item = quote.materialOptions.find((option) => option.id === id);
    return `${count} × ${item.name} (${item.id})`;
  });
  return [
    "Icke bindande bokningsförfrågan",
    identity.role === "customer"
      ? "Från webbplatsen"
      : `Handläggare ${identity.name} (${identity.email})`,
    "",
    ...periods.map(({ label, start, end }) => `${label} · ${start} – ${end}`),
    stores[0].mediaType === "butikstv"
      ? `Filmlängd ${selection.seconds} sekunder`
      : null,
    selection.halfSov ? "Halv SoV" : null,
    ...screens,
    "",
    ...materials,
    `Sändningstid ${quote.butikstv + quote.storbild_led + quote.golftv} kr`,
    `Produktion ${quote.material} kr`,
    `Rabatt ${quote.discount} kr`,
    `Beräknad summa exkl. moms ${quote.total} kr`,
    "",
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
  const { db, ip, config, quote } = request;
  const contact = contactDetails(request.contact, request.periods);
  const { emailFrom, emailTo, mailgunApiKey, cmsSessionPassword } = config;
  if (!emailFrom || !emailTo || !mailgunApiKey || !cmsSessionPassword) {
    throw createError({
      statusCode: 503,
      message: "Bokningsförfrågningar är tillfälligt avstängda.",
    });
  }
  const message = requestText(contact, request);
  const reference = await reserveRequest(
    db,
    cmsSessionPassword,
    ip,
    contact.orgNr,
    quote.total,
  );
  const deliver = (to, subject, text) =>
    sendEmail(emailFrom, to, subject, text, mailgunApiKey)
      .then((response) => Boolean(response?.id))
      .catch(() => false);
  if (!(await deliver(emailTo, `Bokningsförfrågan ${reference}`, message))) {
    throw createError({
      statusCode: 502,
      message:
        "Det gick inte att bekräfta leveransen. Försök igen om en stund.",
    });
  }
  const confirmed = await deliver(
    contact.email,
    `ADinQ har tagit emot din förfrågan ${reference}`,
    `Tack för din förfrågan! Ditt referensnummer är ${reference}. Vi återkommer till dig. Ingen bokning har gjorts.`,
  );
  return { reference, confirmed };
}
