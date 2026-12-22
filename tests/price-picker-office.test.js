import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { parse } from "vue/compiler-sfc";

// Testa komponenternas Options API med styrda svar från offertregistret.
const app = new URL("../app/", import.meta.url);
const hooks = registerHooks({
  resolve(id, context, next) {
    return next(
      id.startsWith("~/") ? new URL(id.slice(2), app).href : id,
      context,
    );
  },
  load(url, context, next) {
    if (!url.startsWith(app.href) || !url.endsWith(".vue"))
      return next(url, context);
    const { descriptor, errors } = parse(readFileSync(new URL(url), "utf8"));
    assert.deepEqual(errors, []);
    return {
      format: "module",
      source: descriptor.script.content,
      shortCircuit: true,
    };
  },
});
const { default: list } =
  await import("../app/components/price-picker/SavedOffers.vue");
const { default: page } = await import("../app/pages/prisvaljare.vue");
hooks.deregister();

function drawer(request) {
  const events = [];
  return {
    ...list.data(),
    ...list.methods,
    $refs: {
      drawer: {
        open: false,
        showModal() {
          this.open = true;
        },
        close() {
          this.open = false;
        },
      },
      search: { focus() {} },
    },
    request,
    money: (amount) => amount + " kr",
    events,
    $emit: (...args) => events.push(args),
  };
}

test("Registret hämtar första sidan direkt, söker på alla sidor och undviker dubbletter", async () => {
  const requests = [];
  const pages = [
    { offers: [{ token: "a", title: "A" }], next: "b" },
    { offers: [], next: "c" },
    {
      offers: [
        { token: "a", title: "A" },
        { token: "d", title: "Örebro" },
      ],
      next: null,
    },
  ];
  const vm = drawer(async (_, body) => {
    requests.push(body.cursor);
    return pages.shift();
  });
  await vm.open();
  assert.deepEqual(requests, [null]);
  vm.search = "öre";
  await list.watch.search.call(vm, vm.search);
  assert.deepEqual(requests, [null, "b", "c"]);
  assert.deepEqual(
    list.computed.filtered.call(vm).map((o) => o.token),
    ["d"],
  );
  vm.search = "";
  assert.equal(list.computed.filtered.call(vm).length, 2);
});

test("Stängd offertdialog kan inte ersätta formuläret efter återöppning", async () => {
  const delayed = Promise.withResolvers();
  const vm = drawer(async (_, body) =>
    body.action === "loadOffer" ? delayed.promise : { offers: [], next: null },
  );
  await vm.open();
  const loading = vm.load({ token: "a", revision: 1 });
  vm.$refs.drawer.close();
  await vm.open();
  delayed.resolve({ token: "a" });
  await loading;
  assert.equal(vm.$refs.drawer.open, true);
  assert.equal(vm.busy, false);
  assert.deepEqual(vm.events, []);
});

test("Omräknade kopior kräver ett aktivt val innan formuläret ersätts", async (t) => {
  const copy = { copyReason: "Ändrat urval", total: 20, copyTotal: 25 };
  const vm = drawer(async () => copy);
  let prompt;
  let accept = false;
  globalThis.window = {
    confirm(message) {
      prompt = message;
      return accept;
    },
  };
  t.after(() => delete globalThis.window);
  vm.$refs.drawer.showModal();
  const original = { token: "a", revision: 1 };
  await vm.load(original);
  assert.match(prompt, /Ändrat urval.*20 kr.*25 kr/s);
  assert.deepEqual(vm.events, []);
  assert.equal(vm.$refs.drawer.open, true);
  accept = true;
  await vm.load(original);
  assert.deepEqual(vm.events, [["load", copy]]);
});

test("En ändrad aktiv offert spärrar både kontaktformulär och mobilknapp", () => {
  const vm = {
    canProceed: true,
    sending: false,
    preview: null,
    offerChanged: true,
  };
  assert.equal(page.computed.submissionDisabled.call(vm), true);
  vm.offerChanged = false;
  assert.equal(page.computed.submissionDisabled.call(vm), false);
  vm.preview = {};
  assert.equal(page.computed.submissionDisabled.call(vm), true);
});

test("Visa som offert håller isär offertnummer och ärendereferens", () => {
  const summary = {
    stores: [{ id: "a", name: "Butik", mediaType: "butikstv" }],
    selection: { start: "2090-01-01", months: 1, seconds: 10 },
    quote: {
      metrics: { screens: 1, monthly: 0 },
      materialLines: [],
      periods: [{ start: "2090-01-01", end: "2090-01-31", label: "Butiks-TV" }],
      butikstv: 10,
      total: 10,
    },
  };
  for (const offerRef of ["ADQ-2090-0001", undefined]) {
    const receipt = {
      summary,
      contact: {},
      reference: "ABC123",
      offerRef,
      date: "2090-01-01",
    };
    let doc;
    page.methods.receiptOffer.call({
      receipt,
      staff: true,
      catalog: { identity: {} },
      showDocument(value) {
        doc = value;
      },
    });
    assert.equal(doc.offer.sheet.header.ref, offerRef);
    assert.equal(doc.offer.sheet.header.reference, receipt.reference);
    assert.match(doc.text, /Ärendereferens ABC123/);
    assert.doesNotMatch(doc.text, /Offert ABC123/);
  }
});
