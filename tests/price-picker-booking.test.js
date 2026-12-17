import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { sendBooking } from "../server/utils/price-picker/booking.js";

function setup(t) {
  const db = drizzle(":memory:");
  db.$client.exec(
    readFileSync(
      new URL("../migrations/0006_price_picker.sql", import.meta.url),
      "utf8",
    ),
  );
  const messages = [];
  globalThis.$fetch = async (_, { body }) => {
    messages.push(body);
    return { id: "mock" };
  };
  t.after(() => {
    delete globalThis.$fetch;
    db.$client.close();
  });
  const request = {
    db,
    ip: "192.0.2.1",
    identity: { role: "customer" },
    config: {
      emailFrom: "mail@example.invalid",
      emailTo: "owner@example.invalid",
      mailgunApiKey: "mock",
      cmsSessionPassword: "mock",
    },
    contact: {
      company: "Exempel",
      orgNr: "999999-9999",
      name: "Test",
      email: "customer@example.invalid",
      phone: "000-000000",
      invoiceEmail: "invoice@example.invalid",
      accepted: true,
      payment: "Förskott",
      notes: "Bara för mottagaren",
    },
    periods: [{ label: "Butiks-TV", start: "2030-01-01", end: "2030-01-31" }],
    stores: [
      { id: "a", mediaType: "butikstv", name: "Butik", city: "Teststad" },
    ],
    selection: { seconds: 5, materials: [{ id: "x", count: 2 }] },
    quote: {
      total: 17,
      butikstv: 15,
      storbild_led: 0,
      golftv: 0,
      discount: 0,
      material: 2,
      materialOptions: [{ id: "x", name: "Paket" }],
    },
  };
  return { request, messages };
}

test("Kontaktuppgifter, medgivande och mottagare valideras före utskick", async (t) => {
  const { request, messages } = setup(t);
  for (const invalid of [
    { accepted: "true" },
    { company: " " },
    { website: "spam" },
    { payment: "annan" },
    { orgNr: "999999-9998" },
    { invoiceEmail: "x" },
    { phone: "inga siffror" },
    { email: "a@example.invalid,b@example.invalid" },
    { email: "a@example.invalid\r\nBcc: spam" },
  ]) {
    await assert.rejects(
      sendBooking({ ...request, contact: { ...request.contact, ...invalid } }),
      { statusCode: 400 },
    );
  }
  assert.equal(messages.length, 0);
});

test("En samtidig förfrågan levereras en gång och kundkvittot visar kampanj utan privata uppgifter", async (t) => {
  const { request, messages } = setup(t);
  const results = await Promise.allSettled([
    sendBooking(request),
    sendBooking(request),
  ]);
  assert.equal(
    results.find((r) => r.status === "rejected").reason.statusCode,
    429,
  );
  const { reference, confirmed } = results.find(
    (r) => r.status === "fulfilled",
  ).value;
  assert.equal(confirmed, true);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].get("to"), request.config.emailTo);
  assert.match(messages[0].get("text"), /2 × Paket/);
  assert.match(messages[0].get("text"), /Bara för mottagaren/);
  assert.equal(messages[1].get("to"), request.contact.email);
  assert.ok(messages[1].get("text").includes(reference));
  assert.match(messages[1].get("text"), /2 × Paket/);
  assert.match(messages[1].get("text"), /17 kr/);
  assert.doesNotMatch(
    messages[1].get("text"),
    /Bara för mottagaren|Exempel|invoice@example|999999|000-000000/,
  );
  const row = request.db.$client
    .prepare("SELECT * FROM price_picker_requests")
    .get();
  assert.match(row.client, /^[a-f0-9]{64}$/);
  assert.match(row.fingerprint, /^[a-f0-9]{64}$/);
  await assert.rejects(sendBooking({ ...request, ip: "192.0.2.2" }), {
    statusCode: 429,
  });
});

test("Begränsning per klient upphör efter tio minuter", async (t) => {
  const { request } = setup(t);
  const send = (total) =>
    sendBooking({ ...request, quote: { ...request.quote, total } });
  for (let i = 0; i < 3; i++) await send(i);
  await assert.rejects(send(3), { statusCode: 429 });
  request.db.$client.exec(
    "UPDATE price_picker_requests SET created_at = created_at - 600001",
  );
  assert.equal((await send(3)).confirmed, true);
});

test("Fel hos mottagaren ger inget kvitto, och kvittofel stoppar inte en mottagen förfrågan", async (t) => {
  const { request } = setup(t);
  let calls = 0;
  globalThis.$fetch = async () => {
    if (++calls === 2) return { id: "mock" };
    throw new Error("mock");
  };
  await assert.rejects(sendBooking(request), { statusCode: 502 });
  assert.equal(calls, 1);
  request.quote.total++;
  assert.equal((await sendBooking(request)).confirmed, false);
  assert.equal(calls, 3);
});
