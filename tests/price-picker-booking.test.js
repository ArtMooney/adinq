import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { sendBooking } from "../server/utils/price-picker/booking.js";
import { campaignPeriods } from "../server/utils/price-picker/periods.js";
import { campaignText, portalGuide } from "../shared/price-picker/document.js";

function setup(t) {
  const db = drizzle(":memory:");
  db.$client.exec(
    readFileSync(
      new URL("../migrations/0006_price_picker.sql", import.meta.url),
      "utf8",
    ),
  );
  for (const migration of ["0014_settings", "0016_settings_email_to"]) {
    db.$client.exec(
      readFileSync(
        new URL(`../migrations/${migration}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  db.$client.exec(
    "INSERT INTO settings (id, email_from, email_to) VALUES (1, 'mail@example.invalid', 'owner@example.invalid')",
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
      mailgunApiKey: "mock",
      mailgunDomain: "mg.example.invalid",
      mailgunBaseUrl: "https://api.example.invalid/",
      pickerSecret: "test-only-booking-key-longer-than-32",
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
      metrics: { screens: 1, monthly: 0, missing: 1, views: 0 },
      total: 17,
      media: 15,
      butikstv: 15,
      storbild_led: 0,
      golftv: 0,
      discount: 0,
      material: 2,
      materialLines: [{ id: "x", name: "Paket", count: 2, cost: 2 }],
    },
  };
  return { request, messages };
}

test("Bokning och kvitto använder de gemensamma Mailgun-inställningarna", async (t) => {
  const { request } = setup(t);
  const urls = [];
  globalThis.$fetch = async (url) => {
    urls.push(url);
    return { id: "mock" };
  };
  await sendBooking(request);
  const expected = "https://api.example.invalid/v3/mg.example.invalid/messages";
  assert.deepEqual(urls, [expected, expected]);
});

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
  assert.deepEqual(
    messages.map((m) => m.get("from")),
    ["mail@example.invalid", "mail@example.invalid"],
  );
  assert.equal(messages[0].get("to"), "owner@example.invalid");
  assert.equal(messages[0].get("h:Reply-To"), request.contact.email);
  assert.match(messages[0].get("text"), /2 × Paket/);
  assert.match(messages[0].get("text"), /Bara för mottagaren/);
  assert.equal(messages[1].get("to"), request.contact.email);
  assert.equal(messages[1].get("h:Reply-To"), "owner@example.invalid");
  assert.ok(messages[1].get("text").includes(reference));
  assert.match(messages[1].get("text"), /2 × Paket/);
  assert.doesNotMatch(messages[1].get("text"), /Så fungerar Portalen/);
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

test("Felaktig testadress stoppar utskicket och en tom adress använder CMS", async (t) => {
  const { request, messages } = setup(t);
  request.config.devMailTo = "one@example.invalid,two@example.invalid";
  await assert.rejects(sendBooking(request), { statusCode: 503 });
  assert.equal(messages.length, 0);
  request.config.devMailTo = "   ";
  await sendBooking(request);
  assert.equal(messages[0].get("to"), "owner@example.invalid");
});

test("Ogiltig mottagare i CMS stoppar utskick före reservation", async (t) => {
  const { request, messages } = setup(t);
  for (const recipient of [
    "",
    "  ",
    "fel",
    "owner@example.invalid,other@example.invalid",
    "mail@example.invalid\nBcc: extra@example.invalid",
  ]) {
    request.db.$client
      .prepare("UPDATE settings SET email_to = ?")
      .run(recipient);
    await assert.rejects(sendBooking(request), { statusCode: 503 });
  }
  assert.equal(messages.length, 0);
  assert.equal(
    request.db.$client
      .prepare("SELECT count(*) AS n FROM price_picker_requests")
      .get().n,
    0,
  );
});

test("En ogiltig avsändare stoppar mejl innan förfrågan reserveras", async (t) => {
  const { request, messages } = setup(t);
  for (const sender of [
    "  ",
    "mail@example.invalid\nBcc: extra@example.invalid",
  ]) {
    request.db.$client
      .prepare("UPDATE settings SET email_from = ?")
      .run(sender);
    await assert.rejects(sendBooking(request), { statusCode: 503 });
  }
  request.db.$client.exec("DELETE FROM settings");
  await assert.rejects(sendBooking(request), { statusCode: 503 });
  assert.equal(messages.length, 0);
  assert.equal(
    request.db.$client
      .prepare("SELECT count(*) AS n FROM price_picker_requests")
      .get().n,
    0,
  );
});

test("Svar på kvittot går till ADinQ-säljaren och svar på interna kopior till kunden", async (t) => {
  const { request, messages } = setup(t);
  request.identity = { role: "sales", email: "saljare@adinq.se" };
  request.contact.replyTo = "ignored@example.invalid";
  await sendBooking(request);
  assert.deepEqual(
    messages.map((m) => m.get("h:Reply-To")),
    [request.contact.email, request.identity.email, request.contact.email],
  );
});

test("Bokningen kopplar omordnade priser och scheman till rätt plats", async (t) => {
  const { request, messages } = setup(t);
  request.identity = { role: "sales", email: "seller@example.invalid" };
  request.stores = [
    { id: "a", mediaType: "butikstv", name: "Torget" },
    { id: "b", mediaType: "butikstv", name: "Hamnen" },
  ];
  request.quote.items = [
    { id: "b", schedule: "Fre", activeDays: 4, total: 15 },
    { id: "a", schedule: "Mån", activeDays: 4, total: 0 },
  ];
  await sendBooking(request);
  const internal = messages[0].get("text");
  assert.match(internal, /Torget · Mån · 4 dagar\nHamnen · Fre · 4 dagar/);
  assert.match(internal, /a · Torget · 0\nb · Hamnen · 15/);
  assert.doesNotMatch(
    messages[1].get("text"),
    /a · Torget · 0|b · Hamnen · 15/,
  );
});

test("Bokningsmejl och kvitto anger rätt grundperiod mellan andra skyltars delperioder", async (t) => {
  const periods = [
    { start: "2030-01-01", end: "2030-01-28" },
    { start: "2030-04-01", end: "2030-04-28" },
  ];
  for (const month of ["02", "03"]) {
    const { request, messages } = setup(t);
    request.identity = { role: "sales", email: "seller@example.invalid" };
    request.stores = [
      { id: "a", mediaType: "storbild_led", name: "Svista" },
      { id: "b", mediaType: "storbild_led", name: "Arena" },
    ];
    request.selection = {
      start: `2030-${month}-01`,
      weeks: 4,
      schedules: { b: { mode: "periods", periods } },
    };
    request.periods = campaignPeriods(request.stores, request.selection);
    request.quote.materialLines = [];
    request.quote.material = 0;
    request.quote.total = request.quote.media;
    request.quote.items = [
      { id: "a", schedule: "Alla dagar", activeDays: 28 },
      {
        id: "b",
        schedule: periods.map((p) => p.start + " – " + p.end).join(", "),
        activeDays: 56,
      },
    ];
    await sendBooking(request);
    assert.equal(messages.length, 3);
    for (const mail of messages) {
      const line = mail
        .get("text")
        .split("\n")
        .find((s) => s.startsWith("Svista"));
      assert.ok(line.includes(`2030-${month}-01 – 2030-${month}-28`));
      assert.match(
        mail.get("text"),
        /Arena .*2030-01-01 – 2030-01-28, 2030-04-01 – 2030-04-28/,
      );
    }
  }
});

test("Portalens instruktioner för Butiks-TV följer med både bokning och kvitto", async (t) => {
  const { request, messages } = setup(t);
  request.selection.materials = [{ id: "prod_portalen", count: 1 }];
  request.quote.materialLines = [
    { id: "prod_portalen", name: "Portalen", count: 1, cost: 2 },
  ];
  await sendBooking(request);
  assert.equal(messages.length, 2);
  for (const mail of messages) {
    const text = mail.get("text");
    assert.match(text, /JPG eller PNG/);
    assert.match(text, /1920 × 1080/);
    assert.match(text, /speakerinspelning.*manus för 5 sekunder/);
    assert.match(text, /Skicka eget ljud till ADinQ/);
    assert.ok(text.includes(portalGuide));
  }
  assert.doesNotMatch(campaignText(request), /Så fungerar Portalen/);
});

test("Storbildsmejl anger rätt materialformat per skärm även utan Portalen", async (t) => {
  for (const id of ["sb_portalen", "sb_ready"]) {
    const { request, messages } = setup(t);
    request.identity = { role: "sales", email: "seller@example.invalid" };
    request.stores = [
      {
        id: "a",
        mediaType: "storbild_led",
        name: "Svista",
        resolution: "640x320",
        supportsMotion: false,
      },
      {
        id: "b",
        mediaType: "storbild_led",
        name: "Arena",
        resolution: "512x384",
        supportsMotion: true,
        motionFormat: "mp4, 7 sek",
      },
    ];
    request.selection = {
      start: "2030-01-01",
      weeks: 4,
      materials: [{ id, count: 1 }],
    };
    request.periods = campaignPeriods(request.stores, request.selection);
    request.quote.materialLines = [{ id, name: "Material", count: 1, cost: 2 }];
    await sendBooking(request);
    assert.equal(messages.length, 3);
    for (const mail of messages) {
      const text = mail.get("text");
      assert.match(text, /Svista .*640x320.*Endast stillbild/);
      assert.match(text, /Arena .*512x384.*mp4, 7 sek/);
      assert.equal(text.includes("MP4 utan ljud"), id === "sb_portalen");
      assert.equal(text.includes(portalGuide), id === "sb_portalen");
      assert.doesNotMatch(text, /speakerinspelning/);
    }
    // Samma jämförelsetext ska fungera för redan utfärdade offertlänkar.
    assert.doesNotMatch(
      campaignText({ ...request, includeLocationDates: false }),
      /Endast stillbild|mp4, 7 sek|Så fungerar Portalen/,
    );
  }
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
