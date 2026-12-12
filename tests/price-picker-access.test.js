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
  sql.prepare("INSERT INTO price_picker_catalog VALUES (1, ?)").run(
    JSON.stringify({
      butiksTv: [
        { id: "a", playerId: "private" },
        { id: "b", salesOnly: true },
        { id: "c", adminOnly: true },
      ],
      storbild: [
        {
          id: "led",
          mediaType: "storbild_led",
          priceModel: "LED Vecka (Borås)",
        },
      ],
      pricing: {
        campaigns: [],
        rules: {},
        storbild: { borasLedWeekly: { 1: 23 } },
      },
      materials: [
        { id: "ready", name: "Exempel", flow: "storbild", price: 2, days: 2 },
      ],
    }),
  );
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
    UPDATE price_picker_catalog SET data=json_set(data, '$.storbild[0].photo', '1_gammal.jpg')`);
  assert.equal((await call()).data.storbild[0].photo, "/cms-files/ny.jpeg");
  sql.exec(`UPDATE price_picker_images SET photo='' WHERE marketplace_id='led';
    UPDATE price_picker_settings SET butikstv_image=NULL, storbild_image='../bild.jpg'`);
  const cleared = (await call()).data;
  assert.equal(cleared.storbild[0].photo, undefined);
  assert.equal(cleared.startImages.butikstv, undefined);
  assert.equal(cleared.startImages.storbild, undefined);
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
