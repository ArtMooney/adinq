<script setup>
import IconArrow from "~icons/heroicons/arrow-right";
import IconBack from "~icons/heroicons/arrow-left";
useNoIndexSeo("Prisväljaren – ADinQ");
definePageMeta({ keepalive: false });
</script>

<template>
  <main
    id="prisvaljare"
    class="mx-auto w-full max-w-7xl px-4 py-10 sm:px-8 sm:py-16"
  >
    <div v-if="!catalog" class="py-24 text-center" role="status">
      <h1 class="h2">Prisväljaren</h1>
      <p v-if="unavailable">
        Vi kan inte hämta prislistan just nu.
        <NuxtLink to="/kontakta-oss" class="underline">Kontakta oss</NuxtLink>
        för ett prisförslag.
      </p>
      <p v-else>Hämtar platser …</p>
    </div>
    <template v-else>
      <PricePickerDraft
        v-if="!receipt"
        ref="draft"
        :draft-key="catalog.draftKey"
        :request="request"
        :payload="payload"
        :step="step"
        :disabled="!quote || loading || !!priceError || sending"
        @restore="restoreDraft"
      />
      <div v-if="!flow" class="mx-auto max-w-5xl py-6 sm:py-10">
        <header class="mb-10 text-center">
          <p
            class="mb-4 text-sm font-medium tracking-widest text-red-400 uppercase"
          >
            Prisväljaren
          </p>
          <h1 class="mb-5 text-4xl sm:text-5xl">Var vill du synas?</h1>
          <p class="mx-auto max-w-xl text-neutral-300">
            Välj platser, period och material för att beräkna priset.
          </p>
        </header>
        <div v-if="choices.length" class="grid gap-6 md:grid-cols-2">
          <button
            v-for="choice in choices"
            :key="choice.flow"
            class="group relative flex flex-col overflow-hidden rounded border border-white/25 bg-neutral-800 p-0 text-left hover:border-white/70 focus-visible:outline-2"
            @click="choose(choice.flow)"
          >
            <div class="relative w-full overflow-hidden">
              <NuxtImg
                :src="catalog.startImages[choice.flow] || choice.image"
                alt=""
                class="aspect-2/1 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                sizes="500px md:520px"
                width="1000"
                height="500"
                format="webp"
              />
              <span
                class="absolute bottom-4 left-5 rounded bg-neutral-950/85 px-3 py-1.5 text-xs font-medium"
                >{{ catalog[choice.flow].length }} {{ choice.unit }}</span
              >
            </div>
            <div class="flex grow flex-col items-start p-6 sm:p-8">
              <span class="h3 mb-2 font-semibold">{{ choice.title }}</span>
              <span class="mb-7 text-base leading-relaxed text-neutral-300">{{
                choice.description
              }}</span>
              <span class="mt-auto flex items-center gap-3 font-medium"
                >{{ choice.cta
                }}<IconArrow
                  class="size-5 text-red-400 transition-transform group-hover:translate-x-1"
              /></span>
            </div>
          </button>
        </div>
        <p v-else class="text-center">
          Prisväljaren är stängd för tillfället.
          <NuxtLink to="/kontakta-oss" class="underline">Kontakta oss</NuxtLink>
        </p>
      </div>

      <div
        v-else-if="receipt"
        class="mx-auto max-w-2xl space-y-6 py-16 text-center"
      >
        <h1 class="h2 print:text-black">Tack för din förfrågan!</h1>
        <p role="status" class="print:text-black">
          Förfrågan är inte bindande. Vi återkommer om din kampanj. Ditt
          referensnummer är
          <strong>{{ receipt.reference }}</strong>.
        </p>
        <p class="print:hidden">
          {{
            receipt.confirmed
              ? "Vi har skickat ett kvitto till din e-postadress."
              : "Vi tog emot din förfrågan men kunde inte skicka kvittot. Spara referensnumret."
          }}
        </p>
        <PricePickerSummary
          ref="summary"
          class="text-left"
          completed
          :money="money"
          v-bind="receipt.summary"
        >
          <div class="space-y-1 border-t border-white/20 pt-4 break-words">
            <h3 class="font-body mb-2 text-base font-semibold">
              Beställare och fakturering
            </h3>
            <p>{{ receipt.contact.company }} · {{ receipt.contact.orgNr }}</p>
            <p>{{ receipt.contact.name }} · {{ receipt.contact.phone }}</p>
            <p>{{ receipt.contact.email }}</p>
            <p>Fakturaadress · {{ receipt.contact.invoiceEmail }}</p>
            <p>Betalningsintervall · {{ receipt.contact.payment }}</p>
            <p v-if="receipt.contact.reference">
              Fakturareferens · {{ receipt.contact.reference }}
            </p>
            <p v-if="receipt.contact.notes" class="whitespace-pre-line">
              {{ receipt.contact.notes }}
            </p>
            <p v-if="staff">Kontakt på ADinQ · {{ catalog.identity.name }}</p>
          </div>
          <PricePickerPortalInfo
            v-if="hasPortal"
            :tv="tv"
            :seconds="period.seconds"
            :stores="stores"
          />
        </PricePickerSummary>
        <div class="flex flex-wrap justify-center gap-3 print:hidden">
          <button class="secondary" @click="$refs.summary.print()">
            Skriv ut eller spara som PDF
          </button>
          <button class="white" @click="choose(catalog.defaultFlow)">
            Ny kampanj
          </button>
        </div>
      </div>
      <div v-else ref="wizard" class="scroll-mt-5">
        <div
          class="mb-5 flex flex-wrap items-center justify-between gap-4 print:hidden"
        >
          <button
            v-if="choices.length > 1"
            class="flex items-center gap-2 p-0 text-neutral-300 hover:text-white"
            :disabled="sending"
            @click="choose('')"
          >
            <IconBack class="size-4" />Byt medium
          </button>
          <span class="text-sm text-neutral-300"
            >Prisväljaren / {{ tv ? "Butiks-TV" : "Storbild" }}</span
          >
        </div>
        <nav
          class="mb-8 grid grid-cols-4 border-b border-white/15 print:hidden"
          aria-label="Kampanjsteg"
        >
          <button
            v-for="(label, i) in steps"
            :key="label"
            :aria-current="step === i ? 'step' : undefined"
            :disabled="i > step || sending"
            :class="
              step === i
                ? 'border-red-500'
                : 'border-transparent disabled:text-neutral-400'
            "
            class="flex flex-col items-center gap-2 rounded-none border-b-2 px-0 py-4 text-xs transition-none sm:flex-row sm:text-sm"
            @click="go(i)"
          >
            <span
              class="flex size-7 items-center justify-center rounded-full"
              :class="step === i ? 'bg-white text-black' : 'bg-neutral-800'"
              >{{ i + 1 }}</span>{{ label }}
          </button>
        </nav>

        <div
          class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10 print:block"
        >
          <section class="min-w-0 space-y-5 print:hidden">
            <h1 class="h3 mb-5">{{ headings[step] }}</h1>
            <template v-if="step === 0">
              <div
                v-if="packages.length || (tv && catalog.willys)"
                class="space-y-2"
              >
                <h2 class="font-body mb-0 text-sm font-semibold">Snabbpaket</h2>
                <div class="flex flex-wrap gap-2">
                  <button
                    v-if="tv && catalog.willys"
                    :class="willys ? 'white' : 'secondary'"
                    class="px-3 py-2 text-sm"
                    :aria-pressed="willys"
                    @click="toggleWillys"
                  >
                    {{ willys ? "Ta bort rikspaket" : "Välj rikspaket" }} · Alla
                    Willys
                  </button>
                  <button
                    v-for="group in packages"
                    :key="group.name"
                    :aria-pressed="group.active"
                    :class="group.active ? 'white' : 'secondary'"
                    class="px-3 py-2 text-sm"
                    @click="selectStores(group.active ? [] : group.ids, false)"
                  >
                    {{ group.name }} · {{ group.ids.length }}
                  </button>
                </div>
                <p class="text-xs text-neutral-300">
                  Ett snabbpaket ersätter ditt urval. Välj samma paket igen för
                  att avmarkera.
                </p>
              </div>
              <PricePickerLocations
                :key="flow"
                :stores="catalog[flow]"
                :flow="flow"
                :occupancy="staff ? occupancy : null"
                :model-value="ids"
                @update:model-value="selectStores($event, false)"
              />
              <PricePickerOccupancyTips
                v-if="staff && occupancy && tv && stores.length"
                :willys="willys"
                :stores="catalog.butikstv"
                :selected="stores"
                :rows="occupancy.rows"
                @add="selectStores([...ids, $event], false)"
              />
            </template>
            <PricePickerPeriod
              v-if="step === 1"
              :period="period"
              :tv="tv"
              :has-months="hasMonths"
              :has-weeks="hasWeeks"
              :willys="willys"
              :half-sov="!!options.halfSov"
              :stores="stores"
              :max-seconds="maxSeconds"
            />
            <template v-if="step === 2">
              <PricePickerScreenSpecs v-if="!tv" :stores="stores" />
              <p class="text-sm text-neutral-300">
                Välj kvalitetssäkring för färdigt material eller låt oss
                producera din reklam. Ange antal för varje val.
                <a
                  class="mt-2 block w-fit text-white underline underline-offset-4"
                  href="/media-produktion#media-gallery"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Se exempelfilmer för {{ tv ? "Butiks-TV" : "storbild" }} ↗
                </a>
              </p>
              <PricePickerPortalInfo
                v-if="hasPortal"
                :tv="tv"
                :seconds="period.seconds"
                :stores="stores"
              />
              <div
                v-for="option in availableMaterials"
                :key="option.id"
                class="grid grid-cols-[1fr_auto] items-center gap-4 rounded border p-4"
                :class="
                  counts[option.id]
                    ? 'border-white/60 bg-neutral-800'
                    : 'border-white/20'
                "
              >
                <div>
                  <h2 class="font-body mb-1 text-base leading-6 font-semibold">
                    {{ option.name }}
                  </h2>
                  <p v-if="option.subtitle" class="text-sm text-neutral-300">
                    {{ option.subtitle }}
                  </p>
                  <p
                    v-if="option.id === 'btv_ready'"
                    class="mt-1 text-xs text-neutral-300"
                  >
                    Högst {{ option.maxCount }} färdiga filmer totalt, inklusive
                    filmer med ljudläggning.
                  </p>
                  <p class="my-2 text-sm">
                    {{ money(option.price) }} · {{ option.days }} arbetsdagar
                  </p>
                  <details
                    v-if="option.description"
                    class="text-sm text-neutral-300"
                  >
                    <summary class="cursor-pointer">Läs mer</summary>
                    <p class="mt-2 whitespace-pre-line">
                      {{ option.description }}
                    </p>
                  </details>
                </div>
                <label class="text-xs"
                  >Antal<input
                    type="number"
                    min="0"
                    :max="materialLimit(option)"
                    :value="counts[option.id] || 0"
                    class="mt-2 block w-17 px-2 py-2 text-base"
                    :aria-label="'Antal ' + option.name"
                    @input="changeCount(option, $event.target)"
                /></label>
              </div>
              <p
                v-if="!payload.selection.materials.length"
                class="text-sm text-neutral-300"
              >
                Välj minst en artikel för att gå vidare.
              </p>
            </template>
            <PricePickerPortalInfo
              v-if="step === 3 && hasPortal"
              :tv="tv"
              :seconds="period.seconds"
              :stores="stores"
            />
            <PricePickerContact
              v-show="step === 3"
              :payments="quote?.payments || []"
              :disabled="!canProceed || sending"
              :busy="sending"
              :error="sendError"
              @submit="send"
            />
            <template v-if="staff">
              <p
                v-if="occupancyError"
                role="alert"
                class="text-sm text-amber-200"
              >
                {{ occupancyError }}
                <button class="px-2 py-0 underline" @click="refreshOccupancy">
                  Försök igen
                </button>
              </p>
              <p
                v-else-if="!occupancy && occupancyQuery"
                role="status"
                class="text-sm text-neutral-300"
              >
                Hämtar beläggning …
              </p>
              <PricePickerOccupancyPanel
                v-if="occupancy && stores.length"
                :stores="stores"
                :occupancy="occupancy"
                :expanded="step === 1"
                @refresh="refreshOccupancy"
              />
            </template>
            <PricePickerStaff
              v-if="staff && stores.length && step < 3"
              :catalog="catalog"
              :options="options"
              :stores="stores"
              :flow="flow"
              :quote="quote"
              :has-months="hasMonths"
              :has-led="hasLed"
              :willys="willys"
              :money="money"
              @reset="resetOptions"
            />
          </section>

          <PricePickerSummary
            ref="summary"
            :quote="quote"
            :selection="payload.selection"
            :tv="tv"
            :stores="stores"
            :loading="loading"
            :error="priceError"
            :money="money"
            :editable="step < 3"
            @extend="extendPeriod"
            @move="moveCampaignStart(period, $event, willys)"
          >
            <PricePickerPortalInfo
              v-if="step === 3 && hasPortal"
              class="hidden print:block"
              :tv="tv"
              :seconds="period.seconds"
              :stores="stores"
            />
            <div class="flex flex-wrap gap-2 print:hidden">
              <button
                v-if="step"
                class="transparent px-3"
                :disabled="sending"
                @click="go(step - 1)"
              >
                Tillbaka
              </button>
              <button
                v-if="step < 3"
                class="white ml-auto flex items-center gap-2 px-4"
                :disabled="!canProceed"
                @click="go(step + 1)"
              >
                Fortsätt<IconArrow class="size-4" />
              </button>
            </div>
            <button
              v-if="step === 3 && canProceed"
              class="w-full px-0 py-1 text-neutral-300 underline print:hidden"
              @click="$refs.summary.print()"
            >
              Skriv ut eller spara som PDF
            </button>
          </PricePickerSummary>
        </div>
      </div>
      <PricePickerLogin
        :identity="catalog.identity"
        :request="request"
        class="mt-10 print:hidden"
        @change="changeSession"
      />
    </template>
  </main>
</template>

<script>
import { materialForSelection } from "#shared/price-picker/materials.js";
import { campaignEnd, moveCampaignStart } from "~/utils/pricePicker.js";
import { quickPackages } from "~/utils/pricePickerLocations.js";

const currency = new Intl.NumberFormat("sv-SE", {
  style: "currency",
  currency: "SEK",
  maximumFractionDigits: 0,
});
function initialPeriod() {
  return {
    start: new Date(Date.now() + 14 * 86400000).toLocaleDateString("sv-SE", {
      timeZone: "Europe/Stockholm",
    }),
    end: "",
    seconds: 10,
    weeks: 4,
    months: 12,
    days: 7,
  };
}
function filledValues(obj) {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== "" && v != null),
  );
}
export default {
  data() {
    return {
      apiConfig: useRuntimeConfig().public,
      catalog: null,
      unavailable: false,
      flow: "",
      step: 0,
      ids: [],
      willys: false,
      period: initialPeriod(),
      counts: {},
      options: { unitPrices: {} },
      quote: null,
      loading: false,
      priceError: "",
      timer: null,
      sessionTimer: null,
      occupancy: null,
      occupancyTimer: null,
      occupancyError: "",
      sending: false,
      sendError: "",
      receipt: null,
      steps: ["Platser", "Period", "Material", "Kontakt"],
      headings: [
        "Välj platser",
        "Välj period och format",
        "Reklammaterial och produktion",
        "Kontakt och fakturering",
      ],
    };
  },
  computed: {
    choices() {
      return [
        {
          flow: "butikstv",
          title: "Butiks-TV",
          image: "grocery-shopping.jpg",
          unit: "butiker",
          description:
            "Nå kunderna i matbutiken med reklamfilm och ljud. Välj enskilda butiker eller ett rikspaket.",
          cta: "Välj butiker",
        },
        {
          flow: "storbild",
          title: "Storbild",
          image: "led-screen-gislaved-hq.jpg",
          unit: "platser",
          description:
            "Syns på stora LED-skyltar utomhus eller skärmar inomhus. Välj plats och annonsformat.",
          cta: "Välj skärmar",
        },
      ].filter((c) => this.catalog[c.flow].length);
    },
    tv() {
      return this.flow === "butikstv";
    },
    staff() {
      return ["sales", "admin"].includes(this.catalog?.identity.role);
    },
    packages() {
      return quickPackages(this.catalog[this.flow], this.flow, this.staff).map(
        (group) => ({
          ...group,
          active:
            !this.willys &&
            this.ids.length === group.ids.length &&
            group.ids.every((id) => this.ids.includes(id)),
        }),
      );
    },
    occupancyQuery() {
      if (!this.staff || !this.flow || this.receipt) return null;
      const { start, seconds, days, weeks, months, end } = this.period;
      if (!start) return null;
      const selection = { start };
      if (this.tv) {
        selection.seconds = seconds;
        if (this.willys) selection.willysDays = days;
        else if (months) selection.months = months;
        else if (end) selection.end = end;
        else return null;
      } else {
        selection.weeks = weeks;
        selection.halfSov = !!this.options.halfSov;
      }
      // Location picks, filters, discounts and materials reuse the same stats.
      return JSON.stringify({ flow: this.flow, selection });
    },
    stores() {
      return (this.catalog?.[this.flow] || []).filter((s) =>
        this.ids.includes(s.id),
      );
    },
    hasMonths() {
      return this.tv
        ? !this.willys
        : this.stores.some((s) => s.mediaType === "golftv");
    },
    hasWeeks() {
      return this.stores.some((s) => s.mediaType.startsWith("storbild_"));
    },
    hasLed() {
      return this.stores.some((s) => s.mediaType === "storbild_led");
    },
    hasPortal() {
      return (
        this.staff && !!this.counts[this.tv ? "prod_portalen" : "sb_portalen"]
      );
    },
    maxSeconds() {
      return Math.min(
        this.willys ? 15 : 20,
        ...this.stores.map((s) => s.maxSeconds),
      );
    },
    payload() {
      const { start, end, seconds, months, weeks, days } = this.period;
      const selection = {
        start,
        materials: Object.entries(this.counts)
          .filter(([, count]) => count)
          .map(([id, count]) => ({ id, count })),
      };
      if (this.tv) selection.seconds = seconds;
      if (this.willys) selection.willysDays = days;
      if (this.hasWeeks) selection.weeks = weeks;
      if (this.hasMonths) {
        if (months) selection.months = months;
        else selection.end = end;
      }
      if (this.staff)
        Object.assign(selection, filledValues(this.options), {
          unitPrices: filledValues(this.options.unitPrices),
        });
      return {
        flow: this.flow,
        ids: this.ids,
        selection,
        staffView: this.staff,
      };
    },
    availableMaterials() {
      return (this.quote?.materialOptions || []).filter(
        (o) => !o.requires || this.counts[o.requires],
      );
    },
    canProceed() {
      if (this.step === 0) return this.stores.length > 0;
      if (!this.quote || this.loading || this.priceError) return false;
      if (this.step === 1) return true;
      return (
        this.payload.selection.materials.length > 0 &&
        this.period.start >= this.quote.earliest &&
        !this.quote.quoteCount
      );
    },
  },
  watch: {
    payload: "refreshQuote",
    occupancyQuery: "refreshOccupancy",
    "period.seconds": "syncMaterials",
  },
  mounted() {
    if ("BroadcastChannel" in window) {
      this.channel = new BroadcastChannel("adinq-picker");
      this.channel.onmessage = this.loadCatalog;
    }
    this.loadCatalog();
    window.addEventListener("pageshow", this.onPageShow);
  },
  beforeUnmount() {
    clearTimeout(this.timer);
    clearTimeout(this.sessionTimer);
    clearTimeout(this.occupancyTimer);
    this.channel?.close();
    window.removeEventListener("pageshow", this.onPageShow);
  },
  methods: {
    moveCampaignStart,
    extendPeriod(days) {
      if (this.willys) this.period.days = days;
      else {
        if (this.hasMonths) this.period.months = 12;
        if (this.hasWeeks) this.period.weeks = 52;
      }
    },
    refreshOccupancy() {
      clearTimeout(this.occupancyTimer);
      this.occupancy = null;
      this.occupancyError = "";
      const query = this.occupancyQuery;
      if (!query) return;
      const catalog = this.catalog;
      const current = () =>
        this.catalog === catalog &&
        this.occupancyQuery === query &&
        this.occupancyTimer === timer;
      const timer = setTimeout(async () => {
        try {
          const stats = await this.request("occupancy", JSON.parse(query));
          if (current()) this.occupancy = stats;
        } catch (error) {
          if (!current()) return;
          if ([401, 403].includes(error.status)) return this.loadCatalog();
          this.occupancyError =
            error.status === 400
              ? "Kontrollera kampanjens period och format för att se beläggningen."
              : "Beläggningen kunde inte hämtas.";
        }
      }, 200);
      this.occupancyTimer = timer;
    },
    money: (value) => currency.format(value),
    request(path, body) {
      const { userName, userPass } = this.apiConfig;
      return $fetch("/api/price-picker/" + path, {
        method: body ? "POST" : "GET",
        body,
        retry: 0,
        headers: { Authorization: "Basic " + btoa(userName + ":" + userPass) },
      });
    },
    onPageShow(event) {
      if (event.persisted) this.loadCatalog();
    },
    changeSession() {
      this.channel?.postMessage("refresh");
      this.loadCatalog();
    },
    async loadCatalog() {
      clearTimeout(this.sessionTimer);
      this.unavailable = false;
      this.catalog = null;
      this.choose("");
      try {
        this.catalog = await this.request("catalog");
        if (this.staff) {
          this.sessionTimer = setTimeout(
            this.loadCatalog,
            this.catalog.identity.sessionRemaining,
          );
        }
        this.choose(this.catalog.defaultFlow);
      } catch {
        this.unavailable = true;
      }
    },
    choose(flow) {
      this.flow = flow;
      this.step = 0;
      this.period = initialPeriod();
      this.receipt = null;
      this.sendError = "";
      this.ids = [];
      this.willys = false;
      this.counts = {};
      this.resetOptions();
      if (import.meta.client) window.scrollTo(0, 0);
    },
    restoreDraft({ flow, ids, selection, step }) {
      const {
        start,
        end,
        seconds,
        weeks,
        months,
        willysDays,
        materials,
        unitPrices,
        ...options
      } = selection;
      this.choose(flow);
      this.period = {
        start,
        end: end || "",
        seconds: seconds ?? 10,
        weeks: weeks ?? 4,
        months: end ? 0 : (months ?? 12),
        days: willysDays ?? 7,
      };
      if (this.staff)
        this.options = { ...options, unitPrices: unitPrices || {} };
      this.counts = Object.fromEntries(
        materials.map(({ id, count }) => [id, count]),
      );
      this.selectStores(ids, !!willysDays);
      this.step = step;
    },
    selectStores(ids, willys) {
      if (this.willys && !willys) {
        this.period.months = 0;
        this.period.end = campaignEnd(this.period.start, this.period.days);
      }
      this.ids = ids;
      this.willys = willys;
      if (this.tv)
        this.period.seconds = Math.min(
          this.maxSeconds,
          this.period.seconds || 10,
        );
      this.syncMaterials();
      for (const id of Object.keys(this.options.unitPrices)) {
        if (willys || !ids.includes(id)) delete this.options.unitPrices[id];
      }
      if (!this.hasMonths) delete this.options.tierMonths;
      if (!this.hasLed) {
        delete this.options.tierWeeks;
        delete this.options.halfSov;
      }
    },
    syncMaterials() {
      if (!this.stores.length) return;
      for (const [id, count] of Object.entries(this.counts)) {
        const next = materialForSelection(
          id,
          this.stores,
          this.period.seconds,
          this.staff,
        );
        if (next === id) continue;
        delete this.counts[id];
        if (next && count) this.counts[next] = count;
      }
    },
    resetOptions() {
      this.options = { unitPrices: {} };
    },
    toggleWillys() {
      this.selectStores(
        this.willys
          ? []
          : this.catalog.butikstv
              .filter((s) => s.chain === "Willys")
              .map((s) => s.id),
        !this.willys,
      );
    },
    materialLimit({ id, maxCount }) {
      if (id === "btv_ready")
        return maxCount - (this.counts.btv_ready_audio || 0);
      if (id === "btv_ready_audio")
        return maxCount - (this.counts.btv_ready || 0);
      return maxCount;
    },
    changeCount(option, input) {
      const count = input.valueAsNumber;
      this.counts[option.id] = Number.isInteger(count)
        ? Math.max(0, Math.min(this.materialLimit(option), count))
        : 0;
      if (input.value) input.value = this.counts[option.id];
      if (!this.counts[option.id])
        for (const item of this.quote.materialOptions)
          if (item.requires === option.id) delete this.counts[item.id];
    },
    refreshQuote() {
      clearTimeout(this.timer);
      const payload = this.payload;
      this.priceError = "";
      this.sendError = "";
      this.loading = !!payload.ids.length && payload.selection.end !== "";
      if (!this.loading) {
        this.quote = null;
        if (payload.ids.length)
          this.priceError = "Ange ett slutdatum för kampanjen.";
        return;
      }
      this.timer = setTimeout(async () => {
        try {
          const next = await this.request("quote", payload);
          if (this.payload === payload) this.quote = next;
        } catch (error) {
          if (this.payload === payload && error.status === 401 && this.staff) {
            this.loadCatalog();
          } else if (this.payload === payload)
            this.priceError =
              error.status === 400
                ? error.data.message
                : "Kunde inte beräkna priset. Försök igen.";
        } finally {
          if (this.payload === payload) this.loading = false;
        }
      }, 180);
    },
    go(index) {
      this.step = index;
      this.$refs.wizard.scrollIntoView({ block: "start" });
    },
    async send(contact) {
      if (this.sending || !this.canProceed) return;
      this.sending = true;
      this.sendError = "";
      try {
        const summary = {
          quote: this.quote,
          selection: this.payload.selection,
          stores: this.stores,
          tv: this.tv,
        };
        const catalog = this.catalog;
        const submitted = { ...contact };
        const response = await this.request("booking", {
          ...this.payload,
          contact: submitted,
          expectedTotal: this.quote.total,
        });
        if (catalog !== this.catalog) return;
        if (this.$refs.draft?.matches) this.$refs.draft.remove();
        this.receipt = { ...response, summary, contact: submitted };
        window.scrollTo(0, 0);
      } catch (error) {
        if (error.status === 401 && this.staff) return this.loadCatalog();
        if (error.status === 409) this.refreshQuote();
        this.sendError = [400, 409, 429, 502, 503].includes(error.status)
          ? error.data.message
          : "Förfrågan kunde inte skickas. Försök igen om en stund.";
      } finally {
        this.sending = false;
      }
    },
  },
};
</script>

<style>
@media print {
  body:has(#prisvaljare) #navbar,
  #prisvaljare ~ div {
    display: none;
  }
  body:has(#prisvaljare),
  div:has(> #prisvaljare) {
    background: white;
  }
}
</style>
