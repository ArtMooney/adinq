import { termsVersion } from "../shared/price-picker/terms.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ServerResponse } from "node:http";
import { registerHooks } from "node:module";
import test from "node:test";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as h3 from "h3";
import {
  sealPickerData,
  unsealPickerData,
} from "../server/utils/price-picker/sealed.js";

// Load the actual Nitro handlers with Nuxt aliases and an in-memory Drizzle client.
const server = new URL("../server/", import.meta.url);
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id === "~~/server/db/client" || id === "~~/server/db/client.ts")
      return {
        shortCircuit: true,
        url: "data:text/javascript,export const useDrizzle = db => db",
      };
    if (id.startsWith("~~/server/")) id = id.replace("~~/server/", server.href);
    if (
      context.parentURL?.startsWith(server.href) &&
      /^(file:|\.)/.test(id) &&
      !/\.[jt]s$/.test(id)
    )
      id += id.endsWith("/db/schema") ? ".ts" : ".js";
    return next(id, context);
  },
});
const config = {
  mailgunApiKey: "mock",
  mailgunDomain: "mail.example.invalid",
  mailgunBaseUrl: "https://mail.example.invalid/",
  pickerSecret: "test-only-campaign-draft-key-longer-than-32",
};
for (const name of [
  "defineEventHandler",
  "getHeaders",
  "readBody",
  "setResponseHeader",
  "getCookie",
  "setCookie",
  "deleteCookie",
  "createError",
])
  globalThis[name] = h3[name];
globalThis.useRuntimeConfig = () => config;
const { fieldsConfig, cmsTables, schema } =
  await import("../server/cms.config.ts");
const { default: unsubscribe } = await import("../server/api/unsubscribe.js");
const { default: contactForm } = await import("../server/api/contact.js");
const { default: session } =
  await import("../server/api/price-picker/session.post.js");
const { default: catalog } =
  await import("../server/api/price-picker/catalog.get.js");
const { default: quote } =
  await import("../server/api/price-picker/quote.post.js");
const { default: draft } =
  await import("../server/api/price-picker/draft.post.js");
const { default: occupancy } =
  await import("../server/api/price-picker/occupancy.post.js");
const { default: booking } =
  await import("../server/api/price-picker/booking.post.js");
const { default: campaign } =
  await import("../server/api/price-picker/campaign.post.js");
const { default: profile } =
  await import("../server/api/price-picker/profile.post.js");
const { default: history } =
  await import("../server/api/price-picker/history.post.js");
const { cleanupPickerData } =
  await import("../server/utils/price-picker/cleanup.js");
hooks.deregister();

const email = "test@example.invalid";
const request = { action: "request", email };
const login = (code) => ({ action: "login", email, code });

const previewOrigin = "https://price-picker-adinq.framecore.workers.dev";

function setup(t, env = {}, origin = "https://example.invalid") {
  const db = drizzle(":memory:");
  const sql = db.$client;
  db.batch = (queries) =>
    sql.transaction(() => queries.map((q) => q.prepare().execute().sync()))();
  for (const migration of ["0006_price_picker", "0007_price_picker_images"]) {
    sql.exec(
      readFileSync(
        new URL(`../migrations/${migration}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  sql.exec(`CREATE TABLE medarbetare (email TEXT, phone TEXT);
    INSERT INTO medarbetare VALUES ('test@example.invalid','070-123 45 67');
    INSERT INTO price_picker_staff (title, email, role) VALUES
    ('Sälj', 'Test@example.invalid', 'Säljare'), ('Av', 'off@example.invalid', 'Inaktiv')`);
  const place = (id, fields = {}) => ({
    id,
    name: id,
    chain: "Willys",
    mediaType: "butikstv",
    salesOnly: false,
    adminOnly: false,
    ...fields,
  });
  sql.prepare("INSERT INTO price_picker_catalog VALUES (1, ?)").run(
    JSON.stringify({
      butiksTv: [
        place("a", { playerId: "ADQPLY001", loopSeconds: 100 }),
        place("b", {
          salesOnly: true,
          priceRule: "Test",
          playerId: "AQVPLY002",
        }),
        place("c", { adminOnly: true, playerId: "ADQPLY003" }),
      ],
      storbild: [
        {
          ...place("led", { chain: "" }),
          loopSeconds: 100,
          spotLength: 10,
          playerId: "ADQPLY001,AQVPLY002",
          mediaType: "storbild_led",
          priceModel: "LED Vecka (Borås)",
        },
      ],
      pricing: {
        campaigns: [],
        rules: {},
        standardPrices: { m1: { len10: 100 } },
        specialPrices: { Test: { m1: { len10: 80, len20: null } } },
        priceRuleMarkups: {},
        butiksTvAdjustments: {},
        multiStoreDiscounts: { nonProv: [0, 0, 0] },
        willysRiks: { d1: { len10: 12 } },
        roundingStep: 1,
        storbild: { borasLedWeekly: { 1: 23 } },
      },
      materials: [
        {
          id: "ready",
          name: "Exempel",
          flow: "storbild",
          price: 2,
          days: 2,
          salesOnly: false,
          adminOnly: false,
        },
      ],
    }),
  );
  sql.prepare("INSERT INTO price_picker_occupancy VALUES (1, ?)").run(
    JSON.stringify({
      updatedAt: "2090-01-01",
      players: {
        ADQPLY001: { "2090-01-01": 10, "2090-02-01": 95 },
        AQVPLY002: { "2090-01-01": 20, "2090-01-02": 15 },
        ADQPLY003: { "2090-01-01": 90 },
      },
    }),
  );
  for (const migration of [
    "0008_price_picker_tables",
    "0009_remove_price_picker_snapshots",
    "0010_price_picker_offers",
    "0011_price_picker_booking_settings",
    "0012_price_picker_history_weeks",
    "0013_price_picker_staff_phone",
    "0014_settings",
    "0015_settings_admin",
    "0016_settings_email_to",
    "0017_cms_auth_attempts",
    "0018_settings_unsubscribe_to",
    "0019_price_picker_cleanup_indexes",
    "0020_price_picker_staff_sessions",
  ]) {
    sql.exec(
      readFileSync(
        new URL(`../migrations/${migration}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  sql.exec(
    "INSERT INTO settings (id, email_from, email_to, unsubscribe_to) VALUES (1, 'Sender <sender@example.invalid>', 'bookings@example.invalid', 'unsubscribe@example.invalid')",
  );
  const messages = [];
  globalThis.$fetch = async (_, { body }) => {
    messages.push(body);
    return { id: "mock" };
  };
  t.after(() => {
    delete globalThis.$fetch;
    sql.close();
  });
  async function call(body, headers = {}, handler = body ? session : catalog) {
    const req = {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        "content-length": String(
          body ? Buffer.byteLength(JSON.stringify(body)) : 0,
        ),
        ...headers,
      },
      body,
    };
    const res = new ServerResponse(req);
    const event = h3.createEvent(req, res);
    event.context.cloudflare = {
      env: { DB: db, ...env },
      request: { url: origin + "/" },
    };
    event.waitUntil = (promise) => (event.delivery = promise);
    const data = await handler(event);
    await event.delivery;
    assert.match(res.getHeader("cache-control"), /no-store/);
    const header = res.getHeader("set-cookie");
    return { data, header, cookie: header?.split(";")[0] };
  }
  async function code() {
    await call(request);
    const mail = messages.at(-1);
    assert.equal(mail.get("from"), "Sender <sender@example.invalid>");
    assert.equal(mail.get("to"), "Test@example.invalid");
    return mail.get("text").match(/\b[a-f0-9]{12}\b/)[0];
  }
  return { db, sql, messages, call, code };
}

test("Daglig rensning tar bara bort utgångna offerter, reservationer och CMS-försök", async (t) => {
  const { db, sql } = setup(t);
  sql.exec(`
    INSERT INTO price_picker_offers VALUES ('old','x',1000000), ('new','y',1000001);
    INSERT INTO price_picker_requests VALUES
      ('old','a','b',400000), ('copy-old','c','d',400000), ('new','e','f',400001);
    INSERT INTO cms_auth_attempts (bucket,expires_at) VALUES ('old',1000000), ('new',1000001);
  `);
  await cleanupPickerData(db, 1_000_000);
  await cleanupPickerData(db, 1_000_000);
  for (const query of [
    "SELECT token_hash FROM price_picker_offers",
    "SELECT ref FROM price_picker_requests",
    "SELECT bucket FROM cms_auth_attempts",
  ]) {
    assert.deepEqual(sql.prepare(query).pluck().all(), ["new"]);
  }
});

test("Rensning bevarar giltiga koder och sessioner på samma rad oberoende av varandra", async (t) => {
  const { db, sql } = setup(t);
  sql.exec(`
    INSERT INTO price_picker_sessions (email,code_hash,requested_at,attempts,token_hash,expires_at) VALUES
      ('expired-code','old',400000,1,NULL,NULL),
      ('expired-session',NULL,0,1,'old',1000000),
      ('code','new',400001,4,'expired',1000000),
      ('session','old',400000,2,'valid',1000001),
      ('both','fresh',400001,2,'active',1000001);
  `);
  await cleanupPickerData(db, 1_000_000);
  assert.deepEqual(
    sql
      .prepare(
        "SELECT email,code_hash,attempts,token_hash,expires_at FROM price_picker_sessions ORDER BY email",
      )
      .raw()
      .all(),
    [
      ["both", "fresh", 2, "active", 1000001],
      ["code", "new", 4, null, null],
      ["session", null, 0, "valid", 1000001],
    ],
  );
});

test("CMS kan använda inloggningsräknarna utan att exponera dem i admin", (t) => {
  const { db, sql } = setup(t);
  const attempts = schema.cmsAuthAttempts;
  assert.equal(
    cmsTables.some(({ id }) => id === "cmsAuthAttempts"),
    false,
  );
  db.insert(attempts).values({ bucket: "test", expiresAt: 12345 }).run();
  assert.deepEqual(db.select().from(attempts).get(), {
    id: 1,
    bucket: "test",
    expiresAt: 12345,
  });
  assert.deepEqual(
    sql
      .pragma("index_list(cms_auth_attempts)")
      .map(({ name }) => name)
      .sort(),
    ["cms_auth_bucket_expiry", "cms_auth_expiry"],
  );
});

test("Prisväljarens inställningar har en enda redigerbar post i CMS", () => {
  const table = cmsTables.find(({ id }) => id === "price_picker_settings");
  assert.equal(table.viewMode, "list");
  assert.equal(table.singleRow, true);
});

test("CMS visar tidigare Excel-val som Standard och följer de sparade rabattreglerna", async (t) => {
  const { db, sql, call, code } = setup(t);
  const { commissionTier, maxDiscount, maxCommissionDiscount } =
    fieldsConfig.price_picker_settings;
  const settings = schema.price_picker_settings;
  const options = commissionTier.select_options.map(({ value }) => value);
  assert.deepEqual(options, ["Standard", "Tillåt", "Varna", "Neka"]);
  for (const field of [maxDiscount, maxCommissionDiscount])
    assert.match(field.label, /tomt = Standard/);

  const rules = {
    maxSellerDiscountPct: 15,
    maxSellerProvDiscountPct: 8,
    allowSellerProvTierOverride: "warn",
  };
  sql
    .prepare("UPDATE price_picker_rules SET value = ? WHERE key = 'rules'")
    .run(JSON.stringify(rules));
  sql.exec("UPDATE price_picker_settings SET commission_tier = 'Excel'");
  assert.equal(
    (await db.select().from(settings).get()).commissionTier,
    "Standard",
  );
  const { cookie } = await call(login(await code()));
  const currentRules = async () => (await call(null, { cookie })).data.rules;
  assert.deepEqual(await currentRules(), rules);
  for (const [value, policy] of [
    ["Tillåt", "allow"],
    ["Varna", "warn"],
    ["Neka", "deny"],
    ["Standard", "warn"],
  ]) {
    const [saved] = await db
      .update(settings)
      .set({ commissionTier: value })
      .returning();
    assert.equal(saved.commissionTier, value);
    assert.deepEqual(await currentRules(), {
      ...rules,
      allowSellerProvTierOverride: policy,
    });
  }
});

test("CMS-valen matchar databasens standardvärden och bara översta raden styr bokningsläget", async (t) => {
  const { call, sql } = setup(t);
  const { bookingMode, partnerEmail } = fieldsConfig.price_picker_settings;
  assert.equal(partnerEmail.type, "email");
  assert.equal(partnerEmail.required, false);
  const [enquiry, order] = bookingMode.select_options;
  const row = sql
    .prepare("SELECT booking_mode, partner_email FROM price_picker_settings")
    .get();
  assert.equal(row.booking_mode, enquiry.value);
  assert.equal(row.partner_email, null);
  sql
    .prepare(
      "INSERT INTO price_picker_settings (title,channels,default_flow,booking_mode,sort_order) VALUES ('Reserv','Båda','Välj medium',?,2)",
    )
    .run(order.value);
  assert.equal((await call()).data.binding, false);
  sql.exec(
    "UPDATE price_picker_settings SET sort_order=0 WHERE title='Reserv'",
  );
  assert.equal((await call()).data.binding, true);
});

test("CMS styr start- och platsbilder oberoende av prisimport och synlighet", async (t) => {
  const { call, sql } = setup(t);
  sql.exec(`UPDATE price_picker_settings SET butikstv_image='Butik 1.png', storbild_image='Skylt.webp';
    INSERT INTO price_picker_images (title, marketplace_id, photo) VALUES
      ('Test', 'led', 'Borås 1-123.JPG'), ('Dold', 'hidden', 'privat.jpg')`);
  const view = (await call()).data;
  assert.equal(view.startImages.butikstv, "/cms-files/Butik%201.png");
  assert.equal(view.startImages.storbild, "/cms-files/Skylt.webp");
  assert.equal(view.storbild[0].photo, "/cms-files/Bor%C3%A5s%201-123.JPG");
  assert.doesNotMatch(JSON.stringify(view), /privat\.jpg|marketplaceId/);

  sql.exec(`UPDATE price_picker_images SET photo='ny.jpeg' WHERE marketplace_id='led';
    UPDATE price_picker_locations SET details=json_set(details, '$.photo', '1_gammal.jpg') WHERE id='led'`);
  assert.equal((await call()).data.storbild[0].photo, "/cms-files/ny.jpeg");
  sql.exec(`UPDATE price_picker_images SET photo='' WHERE marketplace_id='led';
    UPDATE price_picker_settings SET butikstv_image=NULL, storbild_image='../bild.jpg'`);
  const cleared = (await call()).data;
  assert.equal(cleared.storbild[0].photo, undefined);
  assert.equal(cleared.startImages.butikstv, undefined);
  assert.equal(cleared.startImages.storbild, undefined);
});

test("Katalogen räknar dubbelsidiga skyltar en gång och begränsar offertuppgifter till admin", async (t) => {
  const { call, sql, code } = setup(t);
  sql.exec(`UPDATE price_picker_locations SET details=json_set(details, '$.screens', 2);
    UPDATE price_picker_locations SET details=json_set(details,
      '$.supportsMotion', 1, '$.materialSpecNote', 'Minst 24 pixlar', '$.totalViewsPerDay', 612, '$.minViewsPerScreen',306, '$.broadcastHours','06–23','$.fromPrice',98765,'$.timeUnit','Vecka','$.maxLoopAds',16,'$.sellableSlots',11)
      WHERE id='led';
    INSERT INTO price_picker_locations (flow, id, sort_order, name, chain, sales_only, admin_only, details) VALUES
      ('storbild','golf',1,'Golf','',0,0,'{"mediaType":"golftv","screens":2}'),
      ('storbild','offer',2,'Offert','',0,1,'{"mediaType":"storbild_offert","screens":2,"materialSpecNote":"Specialkrav"}');
    INSERT INTO price_picker_images (title, marketplace_id, photo) VALUES ('Offert','offer','offert.jpg')`);
  const customer = (await call()).data;
  assert.equal(customer.butikstv[0].screens, 2);
  const [led, golf] = customer.storbild;
  assert.equal(led.screens, 1);
  assert.equal(led.doubleSided, true);
  assert.equal(led.totalViewsPerDay, 612);
  assert.equal(led.broadcastHours, "06–23");
  assert.equal(led.minViewsPerScreen, 306);
  assert.doesNotMatch(
    JSON.stringify(customer),
    /fromPrice|timeUnit|maxLoopAds|sellableSlots/,
  );
  assert.equal(led.supportsMotion, true);
  assert.equal(led.materialSpecNote, "Minst 24 pixlar");
  assert.equal(golf.screens, 2);
  assert.equal(golf.doubleSided, false);
  const seller = await call(login(await code()));
  const staffScreen = (await call(null, { cookie: seller.cookie })).data
    .storbild[0];
  assert.equal(staffScreen.fromPrice, 98765);
  assert.equal(staffScreen.sellableSlots, 11);
  for (const view of [
    customer,
    (await call(null, { cookie: seller.cookie })).data,
  ]) {
    assert.equal(view.storbild.length, 2);
    assert.doesNotMatch(
      JSON.stringify(view),
      /Specialkrav|offert\.jpg|priceModel/,
    );
  }
  sql.exec("UPDATE price_picker_staff SET role='Administratör' WHERE id=1");
  const { cookie } = await call(login(await code()));
  const offer = (await call(null, { cookie })).data.storbild.find(
    (s) => s.id === "offer",
  );
  assert.equal(offer.photo, "/cms-files/offert.jpg");
  assert.equal(offer.materialSpecNote, "Specialkrav");
  assert.equal(offer.doubleSided, true);
  assert.equal(offer.screens, 1);
});

test("Besökssiffror följer platsens behörighet utan att exponera rådata", async (t) => {
  const { call, sql, code } = setup(t);
  sql.exec(`UPDATE price_picker_locations SET details=json_set(details,
    '$.footfall', 700, '$.dailyVisitors', 100, '$.internalNote', 'Internt');
    UPDATE price_picker_locations SET details=json_set(details,'$.footfall',77777) WHERE id='b'`);
  const { data } = await call();
  assert.equal(data.butikstv[0].footfall, 700);
  assert.equal(data.storbild[0].dailyVisitors, 100);
  assert.doesNotMatch(JSON.stringify(data), /77777|Internt/);
  const { cookie } = await call(login(await code()));
  const staff = (await call(null, { cookie })).data;
  assert.equal(staff.butikstv[1].footfall, 77777);
  assert.doesNotMatch(JSON.stringify(staff), /Internt/);
});

test("Interna platser och provision markeras bara i personalkatalogen", async (t) => {
  const { call, sql, code } = setup(t);
  sql.exec(
    "UPDATE price_picker_locations SET details=json_set(details,'$.hasCommission',1) WHERE id IN ('a','b')",
  );
  const customer = (await call()).data;
  assert.doesNotMatch(JSON.stringify(customer), /hasCommission|internal/);
  const { cookie } = await call(login(await code()));
  const staff = (await call(null, { cookie })).data;
  assert.deepEqual(
    staff.butikstv.map((s) => [s.id, s.internal, s.hasCommission]),
    [
      ["a", false, true],
      ["b", true, true],
    ],
  );
});

test("Ett utkast återställer bara kampanjval och prövas på nytt mot dagens katalog", async (t) => {
  const { call, sql, messages } = setup(t);
  const selection = {
    start: "2090-01-01",
    weeks: 4,
    materials: [{ id: "ready", count: 2 }],
  };
  const body = { flow: "storbild", ids: ["led"], step: 2, selection };
  const { data, cookie } = await call(
    {
      ...body,
      action: "save",
      contact: { email: "hidden@example.invalid" },
      selection: {
        ...selection,
        total: 1,
        customField: "hidden",
        accepted: true,
      },
    },
    {},
    draft,
  );
  assert.ok(data.expires > Date.now());
  assert.equal(cookie, undefined);
  assert.doesNotMatch(data.token, /2090-01-01|hidden|storbild/);
  const saved = { action: "restore", token: data.token };
  const restored = await call(saved, {}, draft);
  assert.deepEqual(restored.data, body);
  sql.exec("UPDATE price_picker_materials SET price=10 WHERE id='ready'");
  assert.equal((await call(restored.data, {}, quote)).data.material, 20);
  await assert.rejects(call({ ...saved, token: data.token + "x" }, {}, draft), {
    statusCode: 400,
  });
  sql.exec("UPDATE price_picker_locations SET admin_only=1 WHERE id='led'");
  await assert.rejects(call(saved, {}, draft), { statusCode: 400 });
  assert.equal(messages.length, 0);
});

test("Willysutkast behåller veckor och dagar separat, bara aktiva datum påverkar kalkylen", async (t) => {
  const { call } = setup(t);
  const start = "2090-01-15";
  const selection = {
    start,
    seconds: 10,
    willysDays: 1,
    willysDates: [start],
    willysWeeks: false,
    materials: [],
  };
  const weekDates = Array.from({ length: 7 }, (_, i) => "2090-01-0" + (i + 2));
  const willysCalendar = {
    start: weekDates[0],
    rangeStart: "2090-02-01",
    days: 3,
    calendarDays: 90,
    customSeconds: 12.5,
    weekDates,
  };
  const body = {
    action: "save",
    flow: "butikstv",
    ids: ["a"],
    selection,
    willysCalendar,
  };
  const saved = await call(
    {
      ...body,
      willysCalendar: { ...willysCalendar, contact: "hidden", total: 1 },
    },
    {},
    draft,
  );
  const restored = await call(
    { action: "restore", token: saved.data.token },
    {},
    draft,
  );
  assert.deepEqual(restored.data.willysCalendar, willysCalendar);
  assert.deepEqual(restored.data.selection, selection);
  const { data } = await call(restored.data, {}, quote);
  assert.equal(data.total, 12);
  assert.deepEqual(data.periods[0].dates, [start]);
  assert.equal(data.willysCalendar, undefined);
  await assert.rejects(
    call(
      { ...body, willysCalendar: { weekDates: weekDates.slice(1) } },
      {},
      draft,
    ),
    { statusCode: 400 },
  );
});

test("Säljutkast är knutna till kontot och rollen även om token kopieras", async (t) => {
  const { call, code, sql, messages } = setup(t);
  const { cookie } = await call(login(await code()));
  const body = {
    action: "save",
    flow: "butikstv",
    ids: ["b"],
    selection: { start: "2090-01-01", months: 1, seconds: 10, discountPct: 5 },
  };
  await assert.rejects(call(body, {}, draft), { statusCode: 400 });
  const { data } = await call(body, { cookie }, draft);
  const saved = { action: "restore", token: data.token };
  assert.equal(
    (await call(saved, { cookie }, draft)).data.selection.discountPct,
    5,
  );
  await assert.rejects(call(saved, {}, draft), { statusCode: 400 });
  sql.exec(
    "INSERT INTO price_picker_staff(title,email,role) VALUES ('Kollega','colleague@example.invalid','Säljare')",
  );
  await call({ action: "request", email: "colleague@example.invalid" });
  const otherCode = messages
    .at(-1)
    .get("text")
    .match(/\b[a-f0-9]{12}\b/)[0];
  const other = await call({
    action: "login",
    email: "colleague@example.invalid",
    code: otherCode,
  });
  await assert.rejects(call(saved, { cookie: other.cookie }, draft), {
    statusCode: 400,
  });
  sql.exec("UPDATE price_picker_staff SET role='Administratör' WHERE id=1");
  const admin = await call(login(await code()));
  await assert.rejects(call(saved, { cookie: admin.cookie }, draft), {
    statusCode: 400,
  });
});

test("Kundens val kontrolleras mot CMS och serverns pris både vid beräkning och bokning", async (t) => {
  const { call, sql, messages } = setup(t);
  const body = {
    role: "admin",
    flow: "storbild",
    ids: ["led"],
    selection: {
      start: "2090-01-01",
      weeks: 2,
      materials: [{ id: "ready", count: 1 }],
    },
  };
  const result = await call(body, {}, quote);
  assert.equal(result.data.total, 48);
  assert.ok(!result.data.items);
  await assert.rejects(call(body, {}, occupancy), { statusCode: 403 });
  await assert.rejects(call({ ...body, expectedTotal: 1 }, {}, booking), {
    statusCode: 409,
  });
  assert.equal(messages.length, 0);
  await assert.rejects(
    call({ ...body, flow: "butikstv", ids: ["b"] }, {}, quote),
    { statusCode: 400 },
  );
  sql.exec("UPDATE price_picker_settings SET channels='Butiks-TV'");
  assert.deepEqual((await call()).data.storbild, []);
  await assert.rejects(call(body, {}, quote), { statusCode: 400 });
});

test("Inaktiva och okända får inget mejl. Försök och utskick begränsas", async (t) => {
  const { call, sql, code, messages } = setup(t);
  await assert.rejects(call(request, { "sec-fetch-site": "cross-site" }), {
    statusCode: 403,
  });
  await assert.rejects(call(request, { origin: "https://other.invalid" }), {
    statusCode: 403,
  });
  for (const address of ["off@example.invalid", "missing@example.invalid"]) {
    assert.deepEqual((await call({ ...request, email: address })).data, {
      ok: true,
    });
    await assert.rejects(call({ ...login("test"), email: address }), {
      statusCode: 401,
    });
  }
  assert.equal(messages.length, 0);
  const first = await code();
  await call(request);
  assert.equal(messages.length, 1);
  for (let i = 0; i < 5; i++)
    await assert.rejects(call(login("test")), { statusCode: 401 });
  await assert.rejects(call(login(first)), { statusCode: 401 });
  sql.exec("UPDATE price_picker_sessions SET requested_at = 0");
  const second = await code();
  sql.exec("UPDATE price_picker_sessions SET requested_at = 0");
  await assert.rejects(call(login(second)), { statusCode: 401 });
});

test("Engångskoden gäller en gång. Endast aktiva sessioner ser säljplatser", async (t) => {
  const { call, code, sql } = setup(t);
  const publicView = (await call()).data;
  assert.deepEqual(
    publicView.butikstv.map((s) => s.id),
    ["a"],
  );
  assert.doesNotMatch(JSON.stringify(publicView), /playerId|rules|campaigns/);
  const body = login(await code());
  const { cookie, header } = await call(body);
  for (const flag of [
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
    "Path=/api/price-picker",
  ])
    assert.ok(header.includes(flag), flag);
  await assert.rejects(call(body), { statusCode: 401 });
  const seller = (await call(null, { cookie })).data;
  assert.equal(seller.identity.role, "sales");
  assert.deepEqual(
    seller.butikstv.map((s) => s.id),
    ["a", "b"],
  );
  await call({ action: "logout" }, { cookie });
  assert.deepEqual((await call(null, { cookie })).data, publicView);
  const next = await call(login(await code()));
  sql.exec("UPDATE price_picker_sessions SET expires_at = 0");
  assert.deepEqual(
    (await call(null, { cookie: next.cookie })).data,
    publicView,
  );
});

test("En komplett CMS-sparning bevarar kod och session tills e-post eller roll ändras", async (t) => {
  const { sql, code, call } = setup(t);
  const { cookie } = await call(login(await code()));
  sql.exec("UPDATE price_picker_sessions SET requested_at = 0");
  const nextCode = await code();
  sql.exec(`UPDATE price_picker_staff SET title='Nytt namn', phone='0739876543',
    email='Test@example.invalid', role='Säljare' WHERE id=1`);
  const { identity } = (await call(null, { cookie })).data;
  assert.equal(identity.name, "Nytt namn");
  assert.equal(identity.phone, "073-987 65 43");
  const next = await call(login(nextCode));
  sql.exec(
    "UPDATE price_picker_staff SET email='new@example.invalid' WHERE id=1",
  );
  assert.equal(
    sql.prepare("SELECT count(*) AS n FROM price_picker_sessions").get().n,
    0,
  );
  sql.exec(
    "UPDATE price_picker_staff SET email='Test@example.invalid' WHERE id=1",
  );
  assert.equal(
    (await call(null, { cookie: next.cookie })).data.identity.role,
    "customer",
  );
});

test("CMS tillåter en roll per adress och återkallar åtkomst vid rollbyte och borttagning", async (t) => {
  const { sql, code, call } = setup(t);
  assert.throws(
    () =>
      sql.exec(`INSERT INTO price_picker_staff (title, email, role)
    VALUES ('Dubblett', 'test@example.invalid', 'Administratör')`),
    /UNIQUE/,
  );
  const seller = await call(login(await code()));
  sql.exec("UPDATE price_picker_staff SET role='Administratör' WHERE id=1");
  assert.equal(
    (await call(null, { cookie: seller.cookie })).data.identity.role,
    "customer",
  );
  const admin = await call(login(await code()));
  const data = (await call(null, { cookie: admin.cookie })).data;
  assert.equal(data.identity.role, "admin");
  assert.equal(data.butikstv.length, 3);
  sql.exec("DELETE FROM price_picker_staff WHERE id=1");
  assert.equal(
    sql.prepare("SELECT count(*) AS n FROM price_picker_sessions").get().n,
    0,
  );
});

test("Migrerade prisnivåer bevarar standardpris, specialpris och saknade längder", async (t) => {
  const { call, sql, code } = setup(t);
  const body = {
    flow: "butikstv",
    ids: ["a"],
    selection: { start: "2090-01-01", seconds: 10, months: 1 },
  };
  const special = { ...body, ids: ["b"] };
  assert.equal((await call(body, {}, quote)).data.total, 100);
  await assert.rejects(call(special, {}, quote), { statusCode: 400 });
  const { cookie } = await call(login(await code()));
  assert.equal((await call(special, { cookie }, quote)).data.total, 80);
  const { rates } = sql
    .prepare(
      "SELECT rates FROM price_picker_prices WHERE category='specialPrices' AND rate_card='Test' AND tier='m1'",
    )
    .get();
  assert.deepEqual(JSON.parse(rates), { len10: 80, len20: null });
});

test("Butiks-TV använder standardpris även när importen saknar alla specialpriser", async (t) => {
  const { call, sql, code } = setup(t);
  const body = {
    flow: "butikstv",
    ids: ["a"],
    selection: { start: "2090-01-01", seconds: 10, months: 1 },
  };
  sql.exec("DELETE FROM price_picker_prices WHERE category='specialPrices'");
  assert.equal((await call(body, {}, quote)).data.total, 100);
  const { cookie } = await call(login(await code()));
  assert.equal(
    (await call({ ...body, ids: ["b"] }, { cookie }, quote)).data.total,
    100,
  );
  sql.exec("DELETE FROM price_picker_prices WHERE category='standardPrices'");
  await assert.rejects(call(body, {}, quote), { statusCode: 400 });
});

test("Rikspaketet kräver hela den synliga kedjan även med filtrerade databasfrågor", async (t) => {
  const { call, code } = setup(t);
  const body = {
    flow: "butikstv",
    ids: ["a"],
    selection: { start: "2090-01-01", seconds: 10, willysDays: 1 },
  };
  const customer = (
    await call({ ...body, willysCustomSeconds: 12.5 }, {}, quote)
  ).data;
  assert.equal(customer.total, 12);
  assert.deepEqual(customer.willysPrices, {
    7.5: 12,
    10: 12,
    12.5: 12,
    15: 12,
  });
  assert.equal(customer.items, undefined);
  const { cookie } = await call(login(await code()));
  await assert.rejects(call(body, { cookie }, quote), { statusCode: 400 });
  const result = await call({ ...body, ids: ["b", "a"] }, { cookie }, quote);
  assert.equal(result.data.total, 12);
  await assert.rejects(call({ ...body, ids: ["a", "c"] }, { cookie }, quote), {
    statusCode: 400,
  });
});

test("Delat Willys-paket behåller hela kundens urval genom säljarens utkast, offert och bokning", async (t) => {
  const { call, code, sql, messages } = setup(t);
  sql.exec(`UPDATE price_picker_materials SET flow='butikstv', id='btv_ready';
    UPDATE price_picker_locations SET name='Intern butik' WHERE id='b';`);
  const body = {
    flow: "butikstv",
    ids: ["a"],
    step: 3,
    selection: {
      start: "2090-01-01",
      seconds: 10,
      willysDays: 1,
      materials: [{ id: "btv_ready", count: 1 }],
    },
  };
  const share = (await call({ ...body, action: "share" }, {}, campaign)).data;
  const token = new URLSearchParams(new URL(share.url).hash.slice(1)).get(
    "kampanj",
  );
  const open = { action: "openShare", token };
  assert.deepEqual((await call(open, {}, campaign)).data, body);
  const { cookie } = await call(login(await code()));
  const shared = (await call(open, { cookie }, campaign)).data;
  assert.deepEqual(shared.ids, body.ids);
  assert.equal((await call(shared, { cookie }, quote)).data.total, 14);
  await assert.rejects(call({ ...shared, ids: ["b"] }, { cookie }, quote), {
    statusCode: 400,
  });
  await assert.rejects(
    call({ ...shared, ids: ["a", "b"] }, { cookie }, quote),
    { statusCode: 400 },
  );
  const saved = (await call({ ...shared, action: "save" }, { cookie }, draft))
    .data;
  const restored = (
    await call({ action: "restore", token: saved.token }, { cookie }, draft)
  ).data;
  const offer = (
    await call(
      { ...restored, action: "offer", until, expectedTotal: 14 },
      { cookie },
      campaign,
    )
  ).data;
  assert.doesNotMatch(offer.document, /Intern butik/);
  await call(
    { offerToken: offer.token, contact, expectedTotal: 14 },
    {},
    booking,
  );
  assert.doesNotMatch(messages.at(-1).get("text"), /Intern butik/);
  sql.exec("UPDATE price_picker_locations SET sales_only=0 WHERE id='b'");
  await assert.rejects(call(shared, { cookie }, quote), { statusCode: 400 });
});

test("Pris och beläggning läser bara valda platser och spelare", async (t) => {
  const { call, code, sql } = setup(t);
  const { cookie } = await call(login(await code()));
  // Unrelated rows must never reach Drizzle's JSON decoder.
  sql.exec(`UPDATE price_picker_locations SET details='invalid' WHERE id='a';
    UPDATE price_picker_player_occupancy SET days='invalid' WHERE player_id='ADQPLY003'`);
  const body = {
    flow: "storbild",
    ids: ["led"],
    selection: { start: "2090-01-01", weeks: 1 },
  };
  const expected = {
    updatedAt: "2090-01-01",
    period: { start: "2090-01-01", end: "2090-01-07", days: 7 },
    rows: {
      led: {
        peak: 30,
        peakBase: 20,
        days: 2,
        today: null,
        color: "gray",
        average: 27.5,
        averageBase: 17.5,
        loop: 100,
        added: 10,
        low: true,
        over: false,
      },
    },
  };
  assert.deepEqual((await call(body, { cookie }, occupancy)).data, expected);
  const half = await call(
    { ...body, selection: { ...body.selection, halfSov: true } },
    { cookie },
    occupancy,
  );
  assert.equal(half.data.rows.led.peak, 25);
  sql.exec(
    "DELETE FROM price_picker_player_occupancy WHERE player_id != 'ADQPLY003'",
  );
  assert.deepEqual((await call(body, { cookie }, occupancy)).data, {
    ...expected,
    rows: {},
  });
});

test("Beläggning kräver en aktiv säljare eller administratör och följer plats- och kanalbehörigheter", async (t) => {
  const { call, sql, code } = setup(t);
  const query = {
    flow: "butikstv",
    selection: { start: "2090-01-01", months: 1, seconds: 10 },
  };
  const denied = (cookie) =>
    assert.rejects(
      call(
        { ...query, role: "admin", staffView: true },
        cookie ? { cookie } : {},
        occupancy,
      ),
      { statusCode: 403 },
    );
  await denied();
  const seller = await call(login(await code()));
  const result = await call(query, { cookie: seller.cookie }, occupancy);
  assert.deepEqual(Object.keys(result.data.rows).sort(), ["a", "b"]);
  assert.doesNotMatch(
    JSON.stringify(result.data),
    /ADQPLY|AQVPLY|playerId|priceRule/,
  );
  assert.equal(result.data.rows.b.loop, 120);
  await assert.rejects(
    call({ ...query, ids: ["c"] }, { cookie: seller.cookie }, occupancy),
    { statusCode: 400 },
  );
  sql.exec("UPDATE price_picker_staff SET role='Administratör' WHERE id=1");
  await denied(seller.cookie);
  const { cookie } = await call(login(await code()));
  assert.deepEqual(
    Object.keys((await call(query, { cookie }, occupancy)).data.rows).sort(),
    ["a", "b", "c"],
  );
  sql.exec("UPDATE price_picker_settings SET channels='Storbild'");
  await denied(cookie);
  sql.exec(
    "UPDATE price_picker_settings SET channels='Båda'; UPDATE price_picker_sessions SET expires_at=0",
  );
  await denied(cookie);
});

test("Dagens mätning hålls isär från vald period. Tomma dagar ersätts inte med gamla värden", async (t) => {
  const { call, sql, code } = setup(t);
  const { cookie } = await call(login(await code()));
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
  sql
    .prepare(
      "UPDATE price_picker_player_occupancy SET days=? WHERE player_id='ADQPLY001'",
    )
    .run(JSON.stringify({ [today]: 40, "2090-01-02": 95 }));
  const query = {
    flow: "butikstv",
    selection: { start: "2090-01-01", months: 1, seconds: 10 },
  };
  const { data } = await call(query, { cookie }, occupancy);
  assert.equal(data.rows.a.today, 40);
  assert.equal(data.rows.a.peak, 105);
  assert.equal(data.rows.a.color, "red");
  assert.equal(data.rows.a.days, 1);
  query.selection.start = "2091-01-01";
  const missing = (await call(query, { cookie }, occupancy)).data.rows.a;
  assert.equal(missing.today, 40);
  assert.equal(missing.days, 0);
  assert.equal(missing.average, null);
  assert.equal(missing.low, false);
  query.selection.seconds = -1;
  await assert.rejects(call(query, { cookie }, occupancy), { statusCode: 400 });
});
const proposal = {
  flow: "storbild",
  ids: ["led"],
  selection: {
    start: "2090-01-01",
    weeks: 2,
    materials: [{ id: "ready", count: 1 }],
  },
  expectedTotal: 48,
};
const contact = {
  orgNr: "999999-9999",
  payment: "Förskott",
  company: "Test AB",
  name: "Exempel",
  email: "customer@example.invalid",
  invoiceEmail: "invoice@example.invalid",
  phone: "0710000000",
  accepted: true,
};
const until = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

test("Kampanjlänkar använder lokal adress, egen Worker eller ordinarie sajt", async (t) => {
  const production = "https://www.adinq.se";
  for (const [origin, expected] of [
    ["http://localhost:3000", "http://localhost:3000"],
    ["http://127.0.0.1:8787", "http://127.0.0.1:8787"],
    [previewOrigin, previewOrigin],
    [
      "https://next-adinq.framecore.workers.dev",
      "https://next-adinq.framecore.workers.dev",
    ],
    [production, production],
    ["https://adinq.se", production],
    ["https://other.workers.dev", production],
    [previewOrigin + ".example.invalid", production],
  ]) {
    const { call } = setup(t, {}, origin);
    const { data } = await call(
      { ...proposal, action: "share" },
      { "x-forwarded-host": "other.invalid" },
      campaign,
    );
    assert.ok(data.url.startsWith(expected + "/prisvaljare/#kampanj="), origin);
  }
});

test("Delning innehåller endast publika kampanjval. Profilen sparas separat utan godkännande", async (t) => {
  const { call } = setup(t);
  const { data } = await call(
    { ...proposal, action: "share", step: 2, contact },
    {},
    campaign,
  );
  const token = new URLSearchParams(new URL(data.url).hash.slice(1)).get(
    "kampanj",
  );
  assert.ok(token);
  assert.doesNotMatch(data.url, /Test AB|customer|invoice/);
  const restored = (await call({ action: "openShare", token }, {}, campaign))
    .data;
  assert.deepEqual(restored, {
    flow: proposal.flow,
    ids: proposal.ids,
    selection: proposal.selection,
    step: 2,
  });
  await assert.rejects(
    call({ action: "openShare", token: token + "x" }, {}, campaign),
    { statusCode: 410 },
  );
  const saved = (await call({ action: "save", profile: contact }, {}, profile))
    .data;
  assert.doesNotMatch(saved.token, /customer|invoice/);
  const fields = (
    await call({ action: "restore", token: saved.token }, {}, profile)
  ).data;
  assert.equal(fields.company, contact.company);
  assert.equal(fields.accepted, undefined);
  await assert.rejects(
    call({ action: "openShare", token: saved.token }, {}, campaign),
    { statusCode: 410 },
  );
});

test("Offert är knuten till säljare, ursprungsval och slutdatum. Kundvyn saknar interna priser", async (t) => {
  const { call, code, sql, messages } = setup(t, {}, previewOrigin);
  const { cookie } = await call(login(await code()));
  const body = { ...proposal, action: "offer", company: "Kundföretag", until };
  await assert.rejects(call(body, {}, campaign), { statusCode: 403 });
  const offer = (await call(body, { cookie }, campaign)).data;
  assert.equal(
    offer.url,
    previewOrigin + "/prisvaljare/#offert=" + offer.token,
  );
  const read = { action: "openOffer", token: offer.token };
  const view = (await call(read, {}, campaign)).data;
  assert.match(view.document, /Kundföretag/);
  assert.match(view.document, /Sändningstid Storbild LED · 46 kr/);
  assert.match(view.document, /Jämförelsepris · 24 kr\/vecka/);
  assert.match(view.document, /Helår · 23 kr\/vecka · 1\s198 kr\/år/);
  assert.equal(view.total, 48);
  assert.doesNotMatch(
    JSON.stringify(view),
    /tier|basePrice|unitPrice|items|occupancy|commission|sealed/i,
  );
  assert.ok(!offer.url.includes("Kundföretag"));
  assert.ok(
    !sql
      .prepare("SELECT sealed FROM price_picker_offers")
      .get()
      .sealed.includes("Kundföretag"),
  );
  await assert.rejects(call({ ...read, token: "0".repeat(72) }, {}, campaign), {
    statusCode: 410,
  });
  const send = { ...read, action: "emailOffer", email: contact.email };
  await assert.rejects(call(send, {}, campaign), { statusCode: 403 });
  await assert.rejects(
    call(
      { ...send, email: "extra@example.org,b@example.org" },
      { cookie },
      campaign,
    ),
    { statusCode: 400 },
  );
  await call(send, { cookie }, campaign);
  assert.equal(messages.at(-1).get("to"), contact.email);
  assert.ok(messages.at(-1).get("text").includes(offer.url));
  const order = {
    offerToken: offer.token,
    contact,
    expectedTotal: 48,
    selection: { customTotal: 1 },
    ids: ["a"],
  };
  await assert.rejects(call({ ...order, expectedTotal: 1 }, {}, booking), {
    statusCode: 409,
  });
  await call(order, {}, booking);
  assert.deepEqual(
    messages.slice(-3).map((x) => x.get("to")),
    ["bookings@example.invalid", contact.email, "Test@example.invalid"],
  );
  assert.match(messages.at(-2).get("text"), /48 kr/);
  assert.equal(messages.at(-2).get("h:Reply-To"), "bookings@example.invalid");
  assert.doesNotMatch(messages.at(-2).get("text"), /invoice|999999|tier/);
  sql.exec(
    "UPDATE price_picker_prices SET rates='99' WHERE category='storbild'",
  );
  await assert.rejects(call(read, {}, campaign), { statusCode: 409 });
  sql.exec("UPDATE price_picker_offers SET expires_at=1");
  await assert.rejects(call(read, {}, campaign), { statusCode: 410 });
});

test("Offertens synliga delpriser är låsta även om totalsumman är oförändrad", async (t) => {
  const { call, sql, code, messages } = setup(t);
  sql.exec(`
    UPDATE price_picker_staff SET role='Administratör' WHERE id=1;
    INSERT INTO price_picker_locations VALUES
      ('storbild','golf',1,'Klubbhuset','',0,0,'{"mediaType":"golftv"}');
    INSERT INTO price_picker_prices VALUES ('storbild','golfTvMonthly','1','54');
  `);
  const { cookie } = await call(login(await code()));
  const body = {
    ...proposal,
    action: "offer",
    until,
    ids: ["led", "golf"],
    selection: { ...proposal.selection, months: 1 },
    expectedTotal: 102,
  };
  const { data: offer } = await call(body, { cookie }, campaign);
  const read = { action: "openOffer", token: offer.token };
  const view = (await call(read, {}, campaign)).data;
  assert.match(view.document, /Sändningstid Storbild LED · 46 kr/);
  assert.match(view.document, /Sändningstid Inomhusskärm · 54 kr/);
  const { data: fixed } = await call(
    { ...body, selection: { ...body.selection, customTotal: 102 } },
    { cookie },
    campaign,
  );
  assert.doesNotMatch(fixed.document, /Sändningstid/);
  sql.exec(`
    UPDATE price_picker_prices SET rates='30' WHERE rate_card='borasLedWeekly';
    UPDATE price_picker_prices SET rates='40' WHERE rate_card='golfTvMonthly';
  `);
  const updated = (await call(body, { cookie }, quote)).data;
  assert.equal(updated.total, view.total);
  assert.equal(updated.storbild_led, 60);
  const sent = messages.length;
  await assert.rejects(call(read, {}, campaign), { statusCode: 409 });
  await assert.rejects(
    call(
      { ...read, action: "emailOffer", email: contact.email },
      { cookie },
      campaign,
    ),
    { statusCode: 409 },
  );
  await assert.rejects(
    call(
      { offerToken: offer.token, contact, expectedTotal: view.total },
      {},
      booking,
    ),
    { statusCode: 409 },
  );
  assert.equal(messages.length, sent);
  assert.equal(
    (await call({ ...read, token: fixed.token }, {}, campaign)).data.document,
    fixed.document,
  );
});

test("Ändrade skärmkrav stoppar öppning, utskick och bokning även med oförändrat pris", async (t) => {
  const { call, sql, code, messages } = setup(t);
  const { cookie } = await call(login(await code()));
  sql.exec(`UPDATE price_picker_locations SET details=json_set(details,
    '$.supportsMotion',json('true'),'$.motionFormat','MP4, 10 sek') WHERE id='led'`);
  const { data: offer } = await call(
    { ...proposal, action: "offer", until },
    { cookie },
    campaign,
  );
  const read = { action: "openOffer", token: offer.token };
  const order = {
    offerToken: offer.token,
    contact,
    expectedTotal: proposal.expectedTotal,
  };
  assert.match((await call(read, {}, campaign)).data.document, /MP4, 10 sek/);
  const sent = messages.length;
  for (const change of [
    "'$.loopSeconds',120",
    "'$.loopSeconds',100,'$.motionFormat','MP4, 7 sek'",
    "'$.supportsMotion',json('false'),'$.motionFormat',''",
  ]) {
    sql.exec(
      `UPDATE price_picker_locations SET details=json_set(details,${change}) WHERE id='led'`,
    );
    assert.equal(
      (await call(proposal, { cookie }, quote)).data.total,
      proposal.expectedTotal,
    );
    await assert.rejects(call(read, {}, campaign), { statusCode: 409 });
    await assert.rejects(
      call(
        { ...read, action: "emailOffer", email: contact.email },
        { cookie },
        campaign,
      ),
      { statusCode: 409 },
    );
    await assert.rejects(call(order, {}, booking), { statusCode: 409 });
  }
  assert.equal(messages.length, sent);
});

function offerEvent() {
  const req = { headers: {} };
  return h3.createEvent(req, new ServerResponse(req));
}

test("En tidigare offert med hash utan delpriser kan fortfarande öppnas och kontrolleras", async (t) => {
  const { call, sql, code } = setup(t);
  const { cookie } = await call(login(await code()));
  const { data: offer } = await call(
    { ...proposal, action: "offer", until },
    { cookie },
    campaign,
  );
  const row = sql.prepare("SELECT sealed FROM price_picker_offers").get();
  const saved = await unsealPickerData(
    offerEvent(),
    config,
    "offer",
    row.sealed,
  );
  delete saved.termsHashVersion;
  // Hash för samma testoffert före införandet av separata mediepriser i kontrollen.
  saved.termsHash =
    "7d8907a80cd1e50bd85323bb41558d9709b3c086b570878420835bf698ad8855";
  const sealed = await sealPickerData(offerEvent(), config, "offer", saved);
  sql.prepare("UPDATE price_picker_offers SET sealed=?").run(sealed);
  const read = { action: "openOffer", token: offer.token };
  assert.equal((await call(read, {}, campaign)).data.document, offer.document);
  sql.exec(
    "UPDATE price_picker_locations SET details=json_set(details,'$.loopSeconds',120) WHERE id='led'",
  );
  await assert.rejects(call(read, {}, campaign), { statusCode: 409 });
});

test("Äldre offertformat går att öppna tills skärmen byter från film till stillbild", async (t) => {
  const { call, sql, code } = setup(t);
  const { cookie } = await call(login(await code()));
  sql.exec(`UPDATE price_picker_locations SET details=json_set(details,
    '$.supportsMotion',json('true'),'$.motionFormat','MP4, 10 sek') WHERE id='led'`);
  const { data: offer } = await call(
    { ...proposal, action: "offer", until },
    { cookie },
    campaign,
  );
  const row = sql.prepare("SELECT sealed FROM price_picker_offers").get();
  const saved = await unsealPickerData(
    offerEvent(),
    config,
    "offer",
    row.sealed,
  );
  delete saved.termsHash;
  delete saved.termsHashVersion;
  saved.text = [
    "1 plats · 1 skärm",
    "Storbild · 2090-01-01 – 2090-01-14",
    "led · Storbild · Hel visningsandel",
    "1 × Exempel",
    "Sändningstid 46 kr",
    "Produktion 2 kr",
    "Summa exkl. moms 48 kr",
  ].join("\n");
  const read = () =>
    call({ action: "openOffer", token: offer.token }, {}, campaign);
  for (const line of [
    "led · Storbild · 1 skärm · 10 s · Hel visningsandel",
    "led · Storbild · 1 skärm · 10 s · MP4, 10 sek · Hel visningsandel · 2090-01-01 – 2090-01-14",
  ]) {
    saved.document = offer.document.replace(/^led · .*$/m, line);
    const sealed = await sealPickerData(offerEvent(), config, "offer", saved);
    sql.prepare("UPDATE price_picker_offers SET sealed=?").run(sealed);
    assert.equal((await read()).data.document, saved.document);
    sql.exec(
      "UPDATE price_picker_locations SET details=json_set(details,'$.supportsMotion',json('false')) WHERE id='led'",
    );
    await assert.rejects(read(), { statusCode: 409 });
    sql.exec(
      "UPDATE price_picker_locations SET details=json_set(details,'$.supportsMotion',json('true')) WHERE id='led'",
    );
  }
});

test("Offert och bokning använder säljarens CMS-nummer även när klienten skickar ett annat", async (t) => {
  const { call, code, sql, messages } = setup(t);
  const { cookie } = await call(login(await code()));
  const identity = async () => (await call(null, { cookie })).data.identity;
  assert.equal(fieldsConfig.price_picker_staff.phone.required, false);
  assert.equal((await call()).data.identity.phone, undefined);
  sql.exec("DELETE FROM medarbetare");
  assert.equal((await identity()).phone, "070-123 45 67");
  sql.exec("UPDATE price_picker_staff SET phone='+46739876543' WHERE id=1");
  assert.equal((await identity()).phone, "073-987 65 43");
  const body = { ...proposal, sellerPhone: "070-111 11 11" };
  for (const action of ["previewOffer", "offer"]) {
    const { data } = await call(
      { ...body, action, until },
      { cookie },
      campaign,
    );
    assert.match(data.document, /073-987 65 43/);
    assert.doesNotMatch(data.document, /070-111 11 11/);
  }
  await call({ ...body, contact }, { cookie }, booking);
  const confirmation = messages.find(
    (mail) => mail.get("to") === contact.email,
  );
  assert.match(confirmation.get("text"), /Kontakt på ADinQ .*073-987 65 43/);
  assert.doesNotMatch(confirmation.get("text"), /070-111 11 11/);
});

test("Saknat eller ogiltigt säljarnummer utelämnas utan att blockera offerten", async (t) => {
  const { call, code, sql } = setup(t);
  const { cookie } = await call(login(await code()));
  for (const phone of [null, "felaktigt"]) {
    sql.prepare("UPDATE price_picker_staff SET phone=? WHERE id=1").run(phone);
    assert.equal((await call(null, { cookie })).data.identity.phone, "");
    const { data } = await call(
      { ...proposal, action: "previewOffer", until },
      { cookie },
      campaign,
    );
    assert.match(data.document, /^Säljare · Sälj · Test@example\.invalid$/m);
  }
});

test("En separat offert kan begäras men saknade priser får inte bli bindande nollpriser", async (t) => {
  const { call, code, sql, messages } = setup(t);
  sql.exec(
    "UPDATE price_picker_staff SET role='Administratör' WHERE id=1; UPDATE price_picker_locations SET admin_only=1,details=json_set(details,'$.mediaType','storbild_offert') WHERE id='led'",
  );
  const { cookie } = await call(login(await code()));
  const body = {
    ...proposal,
    expectedTotal: 2,
    action: "offer",
    until,
  };
  const { data } = await call(body, { cookie }, campaign);
  assert.match(data.document, /Enligt separat offert/);
  assert.match(data.document, /Delsumma/);
  assert.match(data.document, /070-123 45 67/);
  const view = (
    await call({ action: "openOffer", token: data.token }, {}, campaign)
  ).data;
  assert.equal(view.separate, true);
  assert.ok(view.payments.includes("Årsvis"));
  const order = { offerToken: data.token, contact, expectedTotal: view.total };
  sql.exec(
    "UPDATE price_picker_settings SET booking_mode='Bindande beställning'",
  );
  await assert.rejects(call({ ...order, binding: true }, {}, booking), {
    statusCode: 409,
  });
  await call(order, {}, booking);
  assert.match(messages.at(-2).get("text"), /Enligt separat offert/);
  assert.match(messages.at(-2).get("text"), /Ingen bokning/);
});
test("Rekommenderad produktionstid ger en varning men grundgränsen för start gäller", async (t) => {
  const { call, sql, code, messages } = setup(t);
  const { cookie } = await call(login(await code()));
  const start = (await call(proposal, {}, quote)).data.minimumStart;
  sql.exec("UPDATE price_picker_materials SET days=20 WHERE id='ready'");
  const body = { ...proposal, selection: { ...proposal.selection, start } };
  const q = (await call(body, {}, quote)).data;
  assert.ok(q.shortLead && q.earliest > start);
  const offer = (
    await call({ ...body, action: "offer", until }, { cookie }, campaign)
  ).data;
  const view = (
    await call({ action: "openOffer", token: offer.token }, {}, campaign)
  ).data;
  assert.equal(view.canRequest, true);
  assert.equal(view.shortLead, true);
  await assert.rejects(
    call(
      {
        ...body,
        selection: { ...body.selection, start: "2000-01-01" },
        contact,
      },
      {},
      booking,
    ),
    { statusCode: 400 },
  );
  await call({ ...body, contact }, {}, booking);
  assert.match(messages.at(-1).get("text"), /Kort ledtid/);
});
test("En delad offert visar jämförelsepriset för LED-skärmens egna fyra veckor", async (t) => {
  const { call, code } = setup(t);
  const { cookie } = await call(login(await code()));
  const selection = {
    ...proposal.selection,
    weeks: 12,
    schedules: {
      led: {
        mode: "periods",
        periods: [{ start: proposal.selection.start, end: "2090-01-28" }],
      },
    },
  };
  const q = (await call({ ...proposal, selection }, { cookie }, quote)).data;
  assert.equal(q.total, 4 * 23 + 2);
  assert.deepEqual(q.comparison, { weekly: 24 });
  const { data } = await call(
    { ...proposal, selection, action: "offer", expectedTotal: q.total, until },
    { cookie },
    campaign,
  );
  const view = (
    await call({ action: "openOffer", token: data.token }, {}, campaign)
  ).data;
  assert.match(
    view.document,
    /Jämförelsepris · 24 kr\/vecka \(inkl\. material\)/,
  );
  assert.doesNotMatch(view.document, /Helår/);
});

test("Offertens veckor visar publika sändningsdagar utan interna priser", async (t) => {
  const { call, code } = setup(t);
  const { cookie } = await call(login(await code()));
  const selection = {
    ...proposal.selection,
    schedules: { led: { mode: "interval", every: 2, offset: 0 } },
  };
  const q = (await call({ ...proposal, selection }, { cookie }, quote)).data;
  const body = {
    ...proposal,
    selection,
    action: "offer",
    expectedTotal: q.total,
    until,
  };
  const { data } = await call(body, { cookie }, campaign);
  const view = (
    await call({ action: "openOffer", token: data.token }, {}, campaign)
  ).data;
  assert.deepEqual(view.schedule, data.schedule);
  assert.match(view.document, /Jämförelsepris · 13 kr\/vecka/);
  assert.doesNotMatch(view.document, /Helår/);
  assert.deepEqual(view.schedule, [
    {
      name: "led",
      start: "2090-01-01",
      mask: "1010101010101",
      every: 2,
      anchor: "2090-01-01",
    },
  ]);
});
test("Power Pictures kräver en giltig CMS-adress och får bara sina egna platser", async (t) => {
  const { call, code, sql, messages } = setup(t);
  sql.exec(
    "UPDATE price_picker_locations SET name='PP - Partner' WHERE id='b'",
  );
  const { cookie } = await call(login(await code()));
  const body = {
    action: "partner",
    flow: "butikstv",
    ids: ["a", "b"],
    selection: { months: 1, start: "2090-01-01", seconds: 10 },
    expectedTotal: 180,
    contact,
    partnerEmail: "ignored@example.invalid",
  };
  await assert.rejects(call(body, {}, campaign), { statusCode: 403 });
  const before = messages.length;
  const setRecipient = sql.prepare(
    "UPDATE price_picker_settings SET partner_email=?",
  );
  for (const address of [null, "", "a@example.invalid,b@example.invalid"]) {
    setRecipient.run(address);
    assert.equal((await call(null, { cookie })).data.canContactPartner, false);
    await assert.rejects(call(body, { cookie }, campaign), { statusCode: 503 });
  }
  assert.equal(messages.length, before);
  const recipient = "partner@example.invalid";
  setRecipient.run(recipient);
  const customer = (await call()).data;
  const staff = (await call(null, { cookie })).data;
  assert.equal(customer.canContactPartner, undefined);
  assert.equal(staff.canContactPartner, true);
  for (const data of [
    customer,
    staff,
    (await call(body, { cookie }, quote)).data,
  ])
    assert.equal(JSON.stringify(data).includes(recipient), false);
  await call(body, { cookie }, campaign);
  const mail = messages.at(-1);
  assert.equal(mail.get("to"), recipient);
  assert.match(mail.get("text"), /PP - Partner/);
  assert.doesNotMatch(mail.get("text"), /customer|Test AB|180 kr|999999/);
  setRecipient.run("");
  await assert.rejects(call(body, { cookie }, campaign), { statusCode: 503 });
  assert.equal(messages.length, before + 1);
});
test("Power Pictures får endast respektive partnerbutiks egna datum", async (t) => {
  const { call, code, sql, messages } = setup(t);
  sql.exec(`
    UPDATE price_picker_settings SET partner_email='partner@example.invalid';
    UPDATE price_picker_locations SET name='PP - Partner' WHERE id='b';
  `);
  const { cookie } = await call(login(await code()));
  const march = {
    mode: "periods",
    periods: [{ start: "2090-03-01", end: "2090-03-31" }],
  };
  for (const [schedules, expected, excluded] of [
    [{ a: march }, /2090-01-01 – 2090-01-31/, /2090-03/],
    [{ b: march }, /2090-03-01 – 2090-03-31/, /2090-01/],
    [
      { a: march, b: { mode: "dates", dates: ["2090-01-05", "2090-01-12"] } },
      /2090-01-05, 2090-01-12/,
      /2090-03|2090-01-31/,
    ],
  ]) {
    const body = {
      action: "partner",
      flow: "butikstv",
      ids: ["a", "b"],
      selection: { months: 1, start: "2090-01-01", seconds: 10, schedules },
    };
    const { data } = await call(body, { cookie }, quote);
    await call({ ...body, expectedTotal: data.total }, { cookie }, campaign);
    const text = messages.at(-1).get("text");
    assert.match(text, /PP - Partner/);
    assert.match(text, expected);
    assert.doesNotMatch(text, excluded);
  }
});
test("En avaktiverad säljares offert kan inte öppnas eller användas för en beställning", async (t) => {
  const { call, sql, code, messages } = setup(t);
  const { cookie } = await call(login(await code()));
  const { data } = await call(
    { ...proposal, action: "offer", until },
    { cookie },
    campaign,
  );
  sql.exec("UPDATE price_picker_staff SET role='Inaktiv' WHERE id=1");
  await assert.rejects(
    call({ action: "openOffer", token: data.token }, {}, campaign),
    { statusCode: 410 },
  );
  await assert.rejects(
    call({ offerToken: data.token, contact, expectedTotal: 48 }, {}, booking),
    { statusCode: 410 },
  );
  assert.equal(messages.length, 1);
});
test("Enskilda Willys-dagar följer med till partner och produktion utan mellanliggande dagar", async (t) => {
  const { call, sql, code, messages } = setup(t);
  sql.exec(`UPDATE price_picker_settings SET partner_email='partner@example.invalid';
    UPDATE price_picker_locations SET name='PP - Partner' WHERE id='b';
    UPDATE price_picker_locations SET name='Egen butik' WHERE id='a';
    UPDATE price_picker_materials SET id='prod_portalen', flow='butikstv', sales_only=1;
    INSERT INTO price_picker_prices VALUES ('willysRiks','','d2','{"len10":21}');`);
  const { cookie } = await call(login(await code()));
  const body = {
    flow: "butikstv",
    ids: ["a", "b"],
    expectedTotal: 23,
    selection: {
      start: "2090-01-04",
      willysDays: 2,
      willysDates: ["2090-01-04", "2090-01-25"],
      seconds: 10,
      materials: [{ id: "prod_portalen", count: 1 }],
    },
  };
  config.devMailTo = "dev@example.invalid";
  t.after(() => delete config.devMailTo);
  for (const action of ["partner", "production"]) {
    await call({ ...body, action, script: "Manus" }, { cookie }, campaign);
    assert.deepEqual(messages.at(-1).getAll("to"), [config.devMailTo]);
    const text = messages.at(-1).get("text");
    assert.match(text, /Valda dagar · 2090-01-04, 2090-01-25/);
    assert.doesNotMatch(text, /2090-01-04 – 2090-01-25|23 kr/);
    assert.match(text, /PP - Partner/);
    assert.match(text, /070-123 45 67/);
    assert.equal(text.includes("Egen butik"), action === "production");
  }
});

test("Produktionsunderlaget anger butikernas grundperiod, veckodagar och separata delperioder", async (t) => {
  const { call, sql, code, messages } = setup(t);
  sql.exec(`UPDATE price_picker_materials SET id='prod_portalen', flow='butikstv', sales_only=1;
    UPDATE price_picker_locations SET name='Butik ' || id;`);
  const { cookie } = await call(login(await code()));
  const body = {
    flow: "butikstv",
    ids: ["a", "b"],
    selection: {
      start: "2090-01-01",
      months: 1,
      seconds: 10,
      materials: [{ id: "prod_portalen", count: 1 }],
      schedules: {
        a: { mode: "weekdays", weekdays: [1, 3] },
        b: {
          mode: "periods",
          periods: [
            { start: "2090-03-01", end: "2090-03-07" },
            { start: "2090-03-21", end: "2090-03-28" },
          ],
        },
      },
    },
  };
  const q = (await call(body, { cookie }, quote)).data;
  await call(
    { ...body, action: "production", script: "Manus", expectedTotal: q.total },
    { cookie },
    campaign,
  );
  const text = messages.at(-1).get("text");
  assert.match(text, /Butik a .*2090-01-01 – 2090-01-31 · Mån, Ons/);
  assert.match(
    text,
    /Butik b .*2090-03-01 – 2090-03-07, 2090-03-21 – 2090-03-28/,
  );
  assert.doesNotMatch(text, /2090-01-01 – 2090-03-28/);
});

test("Manus kräver säljbehörighet och Portalen. Produktion får inga priser eller fakturauppgifter", async (t) => {
  const { call, code, sql, messages } = setup(t);
  const { cookie } = await call(login(await code()));
  const body = {
    ...proposal,
    action: "production",
    script: "Manus och materiallänk",
    contact,
  };
  await assert.rejects(call(body, { cookie }, campaign), { statusCode: 403 });
  sql.exec(
    "UPDATE price_picker_materials SET id='sb_portalen', sales_only=1 WHERE id='ready'",
  );
  body.selection = {
    ...proposal.selection,
    materials: [{ id: "sb_portalen", count: 1 }],
  };
  await assert.rejects(call(body, {}, campaign), { statusCode: 403 });
  await call(body, { cookie }, campaign);
  const mail = messages.at(-1);
  assert.equal(mail.get("to"), "produktion@adinq.se");
  assert.match(mail.get("text"), /Manus och materiallänk/);
  assert.doesNotMatch(
    mail.get("text"),
    /48 kr|invoice|customer|999999|Test AB/,
  );
});
test("En extra intern kopia kan bara begäras en gång med originalets text och referens", async (t) => {
  const { call, messages, sql } = setup(t);
  const { data } = await call({ ...proposal, contact }, {}, booking);
  assert.ok(data.copyToken);
  assert.equal(messages[0].get("from"), "Sender <sender@example.invalid>");
  sql.exec(
    "UPDATE settings SET email_from = 'changed@example.invalid', email_to = 'new@example.invalid'",
  );
  assert.doesNotMatch(data.copyToken, /Test AB|invoice|customer/);
  const copy = {
    action: "copy",
    token: data.copyToken,
    email: "other@example.invalid",
    message: "falsk text",
  };
  await assert.rejects(
    call({ ...copy, token: copy.token + "x" }, {}, booking),
    { statusCode: 410 },
  );
  await call(copy, {}, booking);
  await assert.rejects(call(copy, {}, booking), { statusCode: 410 });
  assert.equal(messages.length, 3);
  assert.equal(messages[2].get("from"), "changed@example.invalid");
  assert.equal(messages[2].get("to"), "new@example.invalid");
  assert.equal(messages[2].get("h:Reply-To"), contact.email);
  assert.equal(messages[2].get("text"), messages[0].get("text"));
  assert.equal(
    messages[2].get("subject"),
    "Extra kopia · " + messages[0].get("subject"),
  );
});
test("Mejlad kampanjlänk skapas av servern och saknar fritext och fakturauppgifter", async (t) => {
  const { call, messages } = setup(t, {}, previewOrigin);
  const data = {
    ...proposal,
    action: "emailShare",
    email: contact.email,
    contact,
    url: "https://other.invalid",
    name: "Fritext",
    question: "Fritext",
  };
  await assert.rejects(call({ ...data, website: "spam" }, {}, campaign), {
    statusCode: 400,
  });
  await assert.rejects(
    call(
      { ...data, email: "a@example.invalid,b@example.invalid" },
      {},
      campaign,
    ),
    { statusCode: 400 },
  );
  await call(data, {}, campaign);
  assert.equal(messages.length, 1);
  const text = messages[0].get("text");
  assert.equal(messages[0].get("to"), contact.email);
  assert.doesNotMatch(
    text,
    /other\.invalid|Fritext|999999|Test AB|invoice|customer/,
  );
  const url = new URL(text.split("\n").find((x) => x.startsWith("https://")));
  assert.equal(url.origin, previewOrigin);
  const token = new URLSearchParams(url.hash.slice(1)).get("kampanj");
  const restored = await call({ action: "openShare", token }, {}, campaign);
  assert.deepEqual(restored.data.selection, proposal.selection);
  await assert.rejects(call(data, {}, campaign), { statusCode: 429 });
});
test("Kontakt och avregistrering avvisar andra metoder och anrop från andra webbplatser", async () => {
  for (const handler of [contactForm, unsubscribe]) {
    for (const [method, headers, statusCode] of [
      ["GET", {}, 405],
      ["POST", { origin: "https://other.invalid" }, 403],
      ["POST", { "sec-fetch-site": "cross-site" }, 403],
    ]) {
      const event = h3.createEvent({ method, headers });
      event.context.cloudflare = { request: new Request(previewOrigin) };
      await assert.rejects(handler(event), { statusCode });
    }
  }
});

test("Oläsliga formulär stoppas före verifiering och utskick", async (t) => {
  const { db, messages } = setup(t);
  globalThis.readFormData = async () => {
    throw new TypeError("Invalid form data");
  };
  t.after(() => delete globalThis.readFormData);
  for (const handler of [contactForm, unsubscribe]) {
    const event = h3.createEvent({ method: "POST", headers: {} });
    event.context.cloudflare = {
      env: { DB: db },
      request: new Request(previewOrigin),
    };
    await assert.rejects(handler(event), { statusCode: 400 });
  }
  assert.equal(messages.length, 0);
});

test("Avregistrering använder sin egen CMS-mottagare och stoppar utskick vid ogiltig adress", async (t) => {
  const { db, sql, messages } = setup(t);
  assert.equal(fieldsConfig.settings.unsubscribeTo.type, "email");
  assert.equal(fieldsConfig.settings.unsubscribeTo.required, true);
  globalThis.readFormData = async () =>
    new Map([
      ["email", "visitor@example.invalid"],
      ["unsubscribeTo", "ignored@example.invalid"],
    ]);
  t.after(() => delete globalThis.readFormData);
  const event = h3.createEvent({ method: "POST", headers: {} });
  event.context.cloudflare = {
    env: { DB: db },
    request: new Request(previewOrigin),
  };
  const update = sql.prepare(
    "UPDATE settings SET unsubscribe_to = ? WHERE id = 1",
  );
  for (const address of [
    "",
    "invalid",
    "a@example.invalid,b@example.invalid",
  ]) {
    update.run(address);
    await assert.rejects(unsubscribe(event), { statusCode: 503 });
  }
  assert.equal(messages.length, 0);
  sql.exec("UPDATE settings SET email_to = ''");
  update.run(" changed@example.invalid ");
  await unsubscribe(event);
  assert.equal(messages[0].get("to"), "changed@example.invalid");
});

test("Kontakt, tackmejl och avregistrering går bara till testadressen när den är satt", async (t) => {
  const { db, sql, messages } = setup(t);
  assert.equal(fieldsConfig.settings.emailTo.type, "email");
  assert.equal(fieldsConfig.settings.emailTo.required, true);
  globalThis.readFormData = async () =>
    new Map([
      ["email", "visitor@example.invalid"],
      ["message", "Test"],
      ["emailTo", "ignored@example.invalid"],
    ]);
  t.after(() => {
    delete globalThis.readFormData;
    delete config.devMailTo;
  });
  const event = h3.createEvent({ method: "POST", headers: {} });
  event.context.cloudflare = {
    env: { DB: db },
    request: new Request(previewOrigin),
  };
  sql.exec("UPDATE settings SET email_to = ''");
  await assert.rejects(contactForm(event), { statusCode: 503 });
  assert.equal(messages.length, 0);
  sql.exec("UPDATE settings SET email_to = ' contact@example.invalid '");
  await contactForm(event);
  config.devMailTo = " dev@example.invalid ";
  await contactForm(event);
  await unsubscribe(event);
  assert.deepEqual(
    messages.map((m) => [m.get("from"), m.get("to")]),
    [
      ["Sender <sender@example.invalid>", "contact@example.invalid"],
      ["contact@example.invalid", "visitor@example.invalid"],
      ["Sender <sender@example.invalid>", "dev@example.invalid"],
      ["contact@example.invalid", "dev@example.invalid"],
      ["Sender <sender@example.invalid>", "dev@example.invalid"],
    ],
  );
  assert.equal(
    sql.prepare("SELECT email_to FROM settings").get().email_to,
    " contact@example.invalid ",
  );
});

test("Inloggningskod, bokning, kundkvitto, säljarkopior och rådgivning går bara till testadressen", async (t) => {
  const { call, messages } = setup(t);
  config.devMailTo = "dev@example.invalid";
  t.after(() => delete config.devMailTo);
  await call(request);
  const code = messages[0].get("text").match(/\b[a-f0-9]{12}\b/)[0];
  const { cookie } = await call(login(code));
  const { data } = await call({ ...proposal, contact }, { cookie }, booking);
  assert.equal(data.copied, true);
  await call({ action: "copy", token: data.copyToken }, { cookie }, booking);
  await call(
    { action: "advice", name: contact.name, email: contact.email },
    {},
    campaign,
  );
  assert.equal(messages.length, 7);
  for (const message of messages) {
    assert.deepEqual(message.getAll("to"), [config.devMailTo]);
    assert.deepEqual(message.getAll("h:Reply-To"), [config.devMailTo]);
    assert.equal(message.has("cc") || message.has("bcc"), false);
  }
});

test("Inloggningskoder kräver ingen intern mottagare", async (t) => {
  const { sql, code } = setup(t);
  sql.exec("UPDATE settings SET email_to = ''");
  await code();
});

test("Rådgivning kan begäras före första platsvalet", async (t) => {
  const { call, messages } = setup(t);
  await call(
    {
      action: "advice",
      name: contact.name,
      email: contact.email,
      ids: [],
      question: "Kan jag välja andra datum?",
    },
    {},
    campaign,
  );
  assert.equal(messages[0].get("to"), "bookings@example.invalid");
  assert.equal(messages[0].get("from"), "Sender <sender@example.invalid>");
  assert.match(messages[0].get("text"), /Kan jag välja andra datum/);
});
test("Inloggningskoder skickas via den gemensamma Mailgun-konfigurationen", async (t) => {
  const { call } = setup(t);
  const urls = [];
  globalThis.$fetch = async (url) => {
    urls.push(url);
    return { id: "mock" };
  };
  await call(request);
  assert.deepEqual(urls, [
    "https://mail.example.invalid/v3/mail.example.invalid/messages",
  ]);
});

test("Kontakt och avregistrering kräver Turnstile för rätt formulär och värd", async (t) => {
  const { db, messages } = setup(t);
  const event = h3.createEvent({
    method: "POST",
    headers: { origin: new URL(previewOrigin).origin },
  });
  const env = {
    DB: db,
    NUXT_TURNSTILE_SITE: "site",
    NUXT_TURNSTILE_SECRET: "server-secret",
  };
  event.context.cloudflare = {
    env,
    request: new Request(previewOrigin, {
      headers: { "cf-connecting-ip": "192.0.2.1" },
    }),
  };
  t.after(() => {
    delete globalThis.readFormData;
  });
  const mailFetch = globalThis.$fetch;
  const verified = [];
  globalThis.$fetch = async (url, options) => {
    if (url !== "https://challenges.cloudflare.com/turnstile/v0/siteverify")
      return mailFetch(url, options);
    const token = options.body.get("response");
    verified.push(token);
    if (token === "offline") throw new Error("offline");
    return {
      success:
        options.body.get("secret") === "server-secret" && token !== "invalid",
      hostname:
        token === "wrong-host"
          ? "other.invalid"
          : new URL(previewOrigin).hostname,
      action: token.startsWith("unsubscribe") ? "unsubscribe" : "contact",
    };
  };
  const submit = (handler, token) => {
    globalThis.readFormData = async () => {
      const body = new FormData();
      body.set("email", "visitor@example.invalid");
      body.set("message", "Hej");
      body.set("clientip", "untrusted");
      body.set("cf-turnstile-response", "hidden-token");
      if (token) body.set("challenge", token);
      return body;
    };
    return handler(event);
  };
  for (const handler of [contactForm, unsubscribe]) {
    for (const token of [
      "",
      "x".repeat(2049),
      "invalid",
      "wrong-host",
      "offline",
    ]) {
      await assert.rejects(submit(handler, token), { statusCode: 400 });
    }
  }
  assert.deepEqual(verified, [
    "invalid",
    "wrong-host",
    "offline",
    "invalid",
    "wrong-host",
    "offline",
  ]);
  await assert.rejects(submit(contactForm, "unsubscribe-token"), {
    statusCode: 400,
  });
  await assert.rejects(submit(unsubscribe, "contact-token"), {
    statusCode: 400,
  });
  env.NUXT_TURNSTILE_SITE = "";
  await assert.rejects(submit(unsubscribe, "unsubscribe-token"), {
    statusCode: 503,
  });
  assert.equal(messages.length, 0);

  env.NUXT_TURNSTILE_SITE = "site";
  await submit(contactForm, "contact-token");
  await submit(unsubscribe, "unsubscribe-token");
  assert.equal(messages.length, 3);
  assert.match(messages[0].get("text"), /192\.0\.2\.1/);
  assert.equal(messages[2].get("to"), "unsubscribe@example.invalid");
  for (const message of messages)
    assert.doesNotMatch(message.get("text"), /-token|server-secret|untrusted/);
});

function enableTurnstile(t) {
  config.turnstileSecret = "mock-server-secret";
  config.turnstileSite = "mock-site";
  t.after(() => {
    delete config.turnstileSecret;
    delete config.turnstileSite;
  });
  const original = globalThis.$fetch;
  globalThis.$fetch = async (url, args) => {
    if (!url.includes("siteverify")) return original(url, args);
    const token = args.body.get("response");
    return {
      success:
        args.body.get("secret") === "mock-server-secret" && token !== "invalid",
      hostname: token === "wrong-host" ? "other.invalid" : "example.invalid",
      action: token === "wrong-action" ? "other" : "price_picker",
    };
  };
}
test("Rådgivning med Turnstile kräver prisväljarens egen nyckel och fungerar utan CMS-nyckel", async (t) => {
  const env = {
    NUXT_CMS_SESSION_PASSWORD: "cms-only-key-longer-than-32-characters",
  };
  const { call, messages } = setup(t, env);
  enableTurnstile(t);
  const original = config.pickerSecret;
  delete config.pickerSecret;
  t.after(() => {
    config.pickerSecret = original;
  });
  const body = {
    action: "advice",
    name: contact.name,
    email: contact.email,
    challenge: "advice-ok",
  };
  await assert.rejects(call(body, {}, campaign), { statusCode: 503 });
  env.NUXT_PICKER_SECRET = "too-short";
  await assert.rejects(call(body, {}, campaign), { statusCode: 503 });
  assert.equal(messages.length, 0);

  delete env.NUXT_CMS_SESSION_PASSWORD;
  env.NUXT_PICKER_SECRET = "preview-picker-key-longer-than-32-characters";
  const { data } = await call();
  assert.ok(!JSON.stringify(data).includes(env.NUXT_PICKER_SECRET));
  await call(body, {}, campaign);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].get("to"), "bookings@example.invalid");
});

test("Kampanjlänkar överlever byte av CMS-nyckel men inte byte av prisväljarens nyckel", async (t) => {
  const env = {
    NUXT_CMS_SESSION_PASSWORD: "first-cms-key-longer-than-32-characters",
    NUXT_PICKER_SECRET: "first-picker-key-longer-than-32-characters",
  };
  const { call } = setup(t, env);
  const { data } = await call({ ...proposal, action: "share" }, {}, campaign);
  const token = new URLSearchParams(new URL(data.url).hash.slice(1)).get(
    "kampanj",
  );
  const open = () => call({ action: "openShare", token }, {}, campaign);
  env.NUXT_CMS_SESSION_PASSWORD = "another-cms-key-longer-than-32-characters";
  assert.deepEqual((await open()).data.selection, proposal.selection);
  env.NUXT_PICKER_SECRET = "another-picker-key-longer-than-32-characters";
  await assert.rejects(open(), { statusCode: 410 });
});

test("Turnstile visar bara webbplatsnyckeln och stoppar ofullständig konfiguration", async (t) => {
  const { call, messages } = setup(t);
  enableTurnstile(t);
  const { data } = await call();
  assert.equal(data.turnstileSite, "mock-site");
  assert.doesNotMatch(JSON.stringify(data), /mock-server-secret/);
  config.turnstileSecret = "";
  await assert.rejects(call({ ...proposal, contact }, {}, booking), {
    statusCode: 503,
  });
  assert.equal(messages.length, 0);
});
test("Bokning och mejlad kampanjlänk kräver en giltig Turnstile-kontroll för rätt värd", async (t) => {
  const { call, messages } = setup(t);
  enableTurnstile(t);
  const order = { ...proposal, contact };
  const share = { ...proposal, action: "emailShare", email: contact.email };
  for (const [body, handler] of [
    [order, booking],
    [share, campaign],
  ]) {
    for (const challenge of ["", "invalid", "wrong-host"]) {
      await assert.rejects(call({ ...body, challenge }, {}, handler), {
        statusCode: 400,
      });
    }
  }
  assert.equal(messages.length, 0);
  await call({ ...order, challenge: "order-ok" }, {}, booking);
  await call({ ...share, challenge: "share-ok" }, {}, campaign);
  assert.equal(messages.length, 3);
});
test("Rådgivning skickas endast internt och skyddas av Turnstile när aktiverat", async (t) => {
  const { call, messages } = setup(t);
  enableTurnstile(t);
  const data = {
    ...proposal,
    action: "advice",
    name: contact.name,
    email: contact.email,
  };
  await assert.rejects(call(data, {}, campaign), { statusCode: 400 });
  await assert.rejects(
    call({ ...data, challenge: "wrong-action" }, {}, campaign),
    { statusCode: 400 },
  );
  await call({ ...data, challenge: "advice-ok" }, {}, campaign);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].get("to"), "bookings@example.invalid");
});
test("Admin kan spara och läsa priser för offertskyltar. Andra roller nekas", async (t) => {
  const { call, code, sql } = setup(t);
  const body = {
    action: "save",
    mode: "signTotals",
    id: "led",
    amount: 1234,
    percent: 2,
    weeks: 4.5,
  };
  await assert.rejects(call(body, {}, history), { statusCode: 403 });
  sql.exec(
    "UPDATE price_picker_staff SET role='Administratör' WHERE id=1;UPDATE price_picker_locations SET details=json_set(details,'$.mediaType','storbild_offert') WHERE id='led'",
  );
  const { cookie } = await call(login(await code()));
  await assert.rejects(call({ ...body, amount: 0 }, { cookie }, history), {
    statusCode: 400,
  });
  await assert.rejects(call({ ...body, weeks: 500 }, { cookie }, history), {
    statusCode: 400,
  });
  const entry = (await call(body, { cookie }, history)).data[0];
  assert.equal(entry.weeks, 4.5);
  assert.equal(
    (await call({ action: "read", id: "led" }, { cookie }, history)).data[0]
      .amount,
    1234,
  );
});
test("Historiken behåller 20 priser per skylt och rensas när skylten eller kontot tas bort", async (t) => {
  const { db, sql, call, code } = setup(t);
  sql.exec(`
    UPDATE price_picker_staff SET role='Administratör' WHERE id=1;
    UPDATE price_picker_locations SET details=json_set(details,'$.mediaType','storbild_offert') WHERE id='led';
  `);
  const { cookie } = await call(login(await code()));
  for (let amount = 1; amount <= 21; amount++) {
    await call(
      { action: "save", id: "led", mode: "unitPrices", amount },
      { cookie },
      history,
    );
  }
  const count = () =>
    sql.prepare("SELECT count(*) FROM price_picker_sign_history").pluck().get();
  assert.equal(count(), 20);
  // The same marketplace ID in Butiks-TV does not represent a Storbild sign.
  sql.exec(`INSERT INTO price_picker_sign_history (staff_key,location,amount,mode,saved_at)
    SELECT staff_key,'a',1,mode,saved_at FROM price_picker_sign_history LIMIT 1`);
  const now = Date.now() + 1;
  await cleanupPickerData(db, now);
  assert.equal(count(), 20);
  sql.exec("DELETE FROM price_picker_staff WHERE id=1");
  await cleanupPickerData(db, now);
  assert.equal(count(), 0);
});

test("Beläggning tar med sändningsdagarna och visningsandelen för vald skärm", async (t) => {
  const { call, code } = setup(t);
  const { cookie } = await call(login(await code()));
  const selection = {
    start: "2090-01-01",
    weeks: 1,
    schedules: { led: { mode: "dates", dates: ["2090-01-02"] } },
    shares: { led: "quarter" },
  };
  const result = (
    await call(
      { flow: "storbild", ids: ["led"], selection },
      { cookie },
      occupancy,
    )
  ).data;
  assert.equal(result.rows.led.days, 1);
  assert.equal(result.rows.led.peakBase, 15);
  assert.equal(result.rows.led.added, 2.5);
});
test("Beläggningsvarningen har platsens datum även utanför grundperioden", async (t) => {
  const { call, code } = setup(t);
  const { cookie } = await call(login(await code()));
  const selection = {
    start: "2090-01-01",
    weeks: 1,
    schedules: {
      led: {
        mode: "periods",
        periods: [{ start: "2090-02-01", end: "2090-02-02" }],
      },
    },
  };
  const { data } = await call(
    { flow: "storbild", ids: ["led"], selection },
    { cookie },
    occupancy,
  );
  assert.equal(data.rows.led.over, true);
  assert.equal(data.rows.led.activeDays, 2);
  assert.equal(data.rows.led.periods, "2090-02-01 – 2090-02-02");
});
test("Bindande läge kräver uttryckliga godkännanden på servern och kan inte väljas av anroparen", async (t) => {
  const { call, messages, sql } = setup(t);
  const order = { ...proposal, binding: true, contact };
  assert.equal((await call()).data.binding, false);
  await assert.rejects(call(order, {}, booking), { statusCode: 409 });
  sql.exec(
    "UPDATE price_picker_settings SET booking_mode='Bindande beställning'",
  );
  assert.equal((await call()).data.binding, true);
  await assert.rejects(call({ ...order, binding: false }, {}, booking), {
    statusCode: 409,
  });
  for (const missing of [
    { authorized: false, terms: true },
    { authorized: true, terms: false },
    { authorized: true, terms: true, accepted: false },
  ])
    await assert.rejects(
      call(
        { ...order, contact: { ...contact, termsVersion, ...missing } },
        {},
        booking,
      ),
      { statusCode: 400 },
    );
  assert.equal(messages.length, 0);
  await assert.rejects(
    call(
      {
        ...order,
        contact: {
          ...contact,
          terms: true,
          authorized: true,
          termsVersion: "tidigare",
        },
      },
      {},
      booking,
    ),
    { statusCode: 400 },
  );
  await call(
    {
      ...order,
      contact: { ...contact, terms: true, authorized: true, termsVersion },
    },
    {},
    booking,
  );
  assert.match(messages[0].get("text"), /firmateckningsbehörighet/);
  assert.match(messages[1].get("text"), /beställning/);
  assert.match(messages[1].get("text"), /11\. Driftstörningar/);
});

test("En preliminär offert utan material är en säljarkopia utan utskick, länk eller lagring", async (t) => {
  const { call, code, sql, messages } = setup(t);
  const { cookie } = await call(login(await code()));
  const count = messages.length;
  const body = {
    ...proposal,
    action: "previewOffer",
    until,
    selection: { ...proposal.selection, materials: [] },
    expectedTotal: 46,
  };
  await assert.rejects(call(body, {}, campaign), { statusCode: 403 });
  await assert.rejects(
    call({ ...body, expectedTotal: 0 }, { cookie }, campaign),
    { statusCode: 409 },
  );
  await assert.rejects(
    call({ ...body, action: "offer" }, { cookie }, campaign),
    { statusCode: 400 },
  );
  const { data } = await call(body, { cookie }, campaign);
  assert.match(data.document, /Preliminär offert/);
  assert.match(data.document, /Helår · 23 kr\/vecka · 1\s196 kr\/år/);
  assert.match(data.document, /46 kr \(material tillkommer\)/);
  assert.equal(data.token, undefined);
  assert.equal(data.url, undefined);
  assert.equal(
    sql.prepare("SELECT COUNT(*) AS n FROM price_picker_offers").get().n,
    0,
  );
  assert.equal(messages.length, count);
});
test("Utkast sparar tillåten fakturering och säljarens offertdatum utan kontakt eller samtycke", async (t) => {
  const { call, code } = setup(t);
  const { cookie } = await call(login(await code()));
  const body = {
    ...proposal,
    action: "save",
    step: 3,
    selection: { ...proposal.selection, weeks: 16 },
    payment: "Kvartalsvis",
    until,
    contact,
    accepted: true,
  };
  async function restore(body, headers) {
    const { data } = await call(body, headers, draft);
    return (
      await call({ action: "restore", token: data.token }, headers, draft)
    ).data;
  }
  const staff = await restore(body, { cookie });
  assert.equal(staff.payment, body.payment);
  assert.equal(staff.until, until);
  assert.equal(staff.contact, undefined);
  assert.equal(staff.accepted, undefined);
  const customer = await restore(body, {});
  assert.equal(customer.payment, body.payment);
  assert.equal(customer.until, undefined);
  const other = await restore(
    { ...body, payment: "Årsvis", until: "2000-01-01" },
    { cookie },
  );
  assert.equal(other.payment, undefined);
  assert.equal(other.until, "");
});
