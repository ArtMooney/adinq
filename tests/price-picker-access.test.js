import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ServerResponse } from "node:http";
import { registerHooks } from "node:module";
import test from "node:test";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as h3 from "h3";

// Load the actual Nitro handlers with Nuxt aliases and an in-memory Drizzle client.
const server = new URL("../server/", import.meta.url);
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id === "~~/server/db/client")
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
  userName: "mock",
  userPass: "mock",
  emailFrom: "test@example.invalid",
  mailgunApiKey: "mock",
  cmsSessionPassword: "test-only-campaign-draft-key-longer-than-32",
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
hooks.deregister();

const email = "test@example.invalid";
const request = { action: "request", email };
const login = (code) => ({ action: "login", email, code });

function setup(t) {
  const db = drizzle(":memory:");
  const sql = db.$client;
  db.batch = (queries) => sql.transaction(() => queries.map((q) => q.all()))();
  for (const migration of ["0006_price_picker", "0007_price_picker_images"]) {
    sql.exec(
      readFileSync(
        new URL(`../migrations/${migration}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  sql.exec(`INSERT INTO price_picker_staff (title, email, role) VALUES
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
  ]) {
    sql.exec(
      readFileSync(
        new URL(`../migrations/${migration}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  const messages = [];
  globalThis.$fetch = async (_, { body }) => messages.push(body);
  t.after(() => {
    delete globalThis.$fetch;
    sql.close();
  });
  async function call(body, headers = {}, handler = body ? session : catalog) {
    const req = {
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Basic " + btoa("mock:mock"),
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
      env: { DB: db },
      request: { url: "https://example.invalid/" },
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
    assert.equal(mail.get("to"), "Test@example.invalid");
    return mail.get("text").match(/\b[a-f0-9]{12}\b/)[0];
  }
  return { sql, messages, call, code };
}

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
      '$.supportsMotion', 1, '$.materialSpecNote', 'Minst 24 pixlar', '$.totalViewsPerDay', 612)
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
  assert.equal(led.supportsMotion, true);
  assert.equal(led.materialSpecNote, "Minst 24 pixlar");
  assert.equal(golf.screens, 2);
  assert.equal(golf.doubleSided, false);
  const seller = await call(login(await code()));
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
  await assert.rejects(call(request, { authorization: "" }), {
    statusCode: 401,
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

test("Rikspaketet kräver hela den synliga kedjan även med filtrerade databasfrågor", async (t) => {
  const { call, code } = setup(t);
  const body = {
    flow: "butikstv",
    ids: ["a"],
    selection: { start: "2090-01-01", seconds: 10, willysDays: 1 },
  };
  assert.equal((await call(body, {}, quote)).data.total, 12);
  const { cookie } = await call(login(await code()));
  await assert.rejects(call(body, { cookie }, quote), { statusCode: 400 });
  const result = await call({ ...body, ids: ["b", "a"] }, { cookie }, quote);
  assert.equal(result.data.total, 12);
  await assert.rejects(call({ ...body, ids: ["a", "c"] }, { cookie }, quote), {
    statusCode: 400,
  });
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
