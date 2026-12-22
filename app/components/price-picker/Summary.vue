<template>
  <aside
    class="min-w-0 space-y-3 rounded bg-neutral-800 p-5 text-sm md:p-6 print:static print:max-w-none print:space-y-[6pt] print:bg-white print:p-0 print:text-[10pt] print:text-inherit"
    :class="{ 'lg:sticky lg:top-5': !completed }"
    :aria-busy="loading"
  >
    <header
      class="office:border-(--line) flex flex-wrap items-center justify-between gap-1.5 border-b border-white/20 pb-2.5"
    >
      <h2
        class="font-body m-0 text-[0.6875rem] leading-snug font-bold tracking-wider uppercase"
      >
        {{ completed ? "Din kampanj" : "Kampanjsammanställning" }}
      </h2>
      <span
        v-if="!completed"
        class="office:bg-(--selection) office:text-(--selected-ink) rounded bg-rose-400/10 px-2 py-1 text-[10px] font-semibold text-rose-200 print:hidden"
        >Realtidskalkyl</span
      >
    </header>
    <p v-if="selection.offerLabel" class="font-semibold wrap-anywhere">
      {{ selection.offerLabel }}
    </p>
    <dl
      class="grid grid-cols-2 gap-2 text-center text-[10px] font-medium tracking-wide uppercase tabular-nums"
    >
      <div
        v-for="[label, value] in [
          ['Valda platser', stores.length],
          ['Aktiva skärmar', reach?.screens],
        ]"
        :key="label"
        class="office:border-(--line) office:bg-(--tint) rounded-xl border border-white/10 bg-white/5 px-2 py-2.5"
      >
        <dt class="text-neutral-300 print:text-black">{{ label }}</dt>
        <dd class="mt-1 text-base leading-tight font-bold normal-case">
          {{ value == null ? "–" : value + " st" }}
        </dd>
      </div>
      <div
        class="office:bg-(--selection) office:text-(--selected-ink) col-span-full rounded-xl border border-rose-400/25 bg-rose-400/10 px-2 py-2.5 text-rose-100 print:text-black"
      >
        <dt>Uppskattad räckvidd / månad</dt>
        <dd class="mt-1 text-base leading-tight font-bold normal-case">
          <template v-if="reach && (reach.monthly || !stores.length)"
            >{{ reach.monthly.toLocaleString("sv-SE") }}
            {{ tv ? "besök" : "passager" }}</template
          >
          <template v-else>{{ reach ? "Ej angiven" : "–" }}</template>
        </dd>
        <dd v-if="!tv && reach?.views" class="mt-1 text-xs normal-case">
          {{ reach.views.toLocaleString("sv-SE") }} visningar per dag
        </dd>
      </div>
    </dl>
    <p v-if="reach?.missing" class="text-xs text-neutral-300 print:text-black">
      Besöksdata saknas för {{ reach.missing }}
      {{ reach.missing === 1 ? "plats" : "platser" }}.
    </p>
    <details v-if="stores.length" :open="completed" class="text-xs">
      <summary class="cursor-pointer font-medium">
        {{
          stores.length === 1
            ? stores[0].name
            : "Visa valda platser (" + stores.length + ")"
        }}
      </summary>
      <ul
        class="mt-2 max-h-36 overflow-auto text-xs leading-6 text-neutral-300 print:max-h-none print:columns-2 print:overflow-visible print:text-black"
      >
        <li v-for="store in stores" :key="store.id" class="break-inside-avoid">
          {{ store.name }}
          <span v-if="rowMap[store.id]?.total === null">
            · Enligt separat offert</span
          >
          <span v-if="quote && !loading && !error">{{
            locationDetails(store)
          }}</span>
          <span v-if="rowMap[store.id]?.schedule">
            · {{ rowMap[store.id].schedule }} ·
            {{ rowMap[store.id].activeDays }}
            {{ rowMap[store.id].activeDays === 1 ? "dag" : "dagar" }}</span
          >
          <span
            v-if="
              store.mediaType === 'storbild_led' &&
              Object.keys(selection.shares || {}).length
            "
          >
            · {{ shareText(shareRatio(store, selection), store) }}</span
          >
          <span v-if="selection.signPercent?.[store.id]">
            · {{ selection.signPercent[store.id] }} % visningsandel</span
          >
          <span v-if="completed">
            · {{ store.city }} · {{ store.screens }}
            {{
              store.doubleSided
                ? "dubbelsidig skärm"
                : store.screens === 1
                  ? "skärm"
                  : "skärmar"
            }}
            <span v-if="!tv">
              ·
              {{ store.mediaType === "golftv" ? "Inomhus" : "Storbild" }}</span
            >
          </span>
        </li>
      </ul>
    </details>
    <p v-if="error" class="text-red-300" role="alert">{{ error }}</p>
    <p v-else-if="loading" role="status">Beräknar pris …</p>
    <template v-else-if="quote || !stores.length">
      <div
        class="office:border-(--line) space-y-1.5 border-t border-white/15 pt-3 text-xs"
      >
        <p v-if="!stores.length" class="flex justify-between gap-2">
          <span class="text-neutral-300">Totalt antal dagar</span
          ><strong>0 dagar</strong>
        </p>
        <div v-for="period in quote?.periods" :key="period.label">
          <p class="flex flex-wrap justify-between gap-x-2">
            <span class="text-neutral-300 print:text-black"
              >{{ period.label
              }}<template
                v-if="
                  selection.halfSov &&
                  !Object.keys(selection.shares || {}).length &&
                  period.label === 'Storbild'
                "
              >
                · Halv visningsandel</template
              ></span
            >
            <strong
              >{{ dayCount(period) }}
              {{ dayCount(period) === 1 ? "dag" : "dagar" }}</strong
            >
          </p>
          <p class="mt-0.5 tabular-nums">
            {{ period.start }} – {{ period.end }}
          </p>
          <details v-if="period.dates" :open="completed">
            <summary class="cursor-pointer">Valda dagar</summary>
            {{ period.dates.join(", ") }}
          </details>
        </div>
        <p v-if="tv" class="flex justify-between gap-2">
          <span class="text-neutral-300 print:text-black">Filmlängd</span>
          <strong>{{
            selection.seconds
              ? selection.seconds.toLocaleString("sv-SE") + " sekunder"
              : "–"
          }}</strong>
        </p>
        <p class="flex flex-wrap justify-between gap-x-2">
          <span class="text-neutral-300 print:text-black"
            >Material och hantering</span
          >
          <strong v-if="!quote?.materialLines.length">{{
            completed || !editable ? "Ej valt" : "Väljs i steg 3"
          }}</strong>
        </p>
        <p
          v-for="item in quote?.materialLines"
          :key="item.id"
          class="flex justify-between gap-2"
        >
          <span class="min-w-0 font-medium wrap-anywhere"
            >{{ item.count }} × {{ item.name }}</span
          >
          <span
            v-if="
              completed &&
              selection.customTotal == null &&
              selection.customMaterial == null
            "
            class="shrink-0 tabular-nums"
            >{{ money(item.cost) }}</span
          >
        </p>
        <template v-if="!(preview && selection.customTotal != null)">
          <p
            class="flex flex-wrap justify-between gap-x-2"
            :class="{ 'print:hidden': selection.customTotal != null }"
          >
            <span class="text-neutral-300 print:text-black"
              >Material och produktion</span
            >
            <strong>{{ money(quote?.material ?? 0) }}</strong>
          </p>
          <p
            v-for="row in quote ? lines : []"
            :key="row.label"
            class="flex justify-between gap-3"
            :class="{
              'print:hidden': selection.customTotal != null,
              'text-emerald-200 print:text-black': row.value < 0,
            }"
          >
            <span class="wrap-anywhere">{{ row.label }}</span>
            <strong class="shrink-0 tabular-nums">{{
              money(row.value)
            }}</strong>
          </p>
        </template>
      </div>
      <template v-if="quote">
        <p v-if="quote.tvShare" class="text-xs">{{ quote.tvShare.label }}</p>
        <div
          v-if="quote.fixed"
          class="space-y-1 rounded border border-emerald-400/40 p-3 text-sm"
        >
          <strong
            >Fastpris {{ money(quote.fixed.monthly) }}/mån i
            {{ quote.fixed.months }} månader</strong
          >
          <p>{{ quote.fixed.note }}</p>
        </div>
        <PricePickerWeekGrid
          v-if="completed || !editable || preview"
          :rows="schedule"
        />
      </template>
      <PricePickerComparison
        :quote="quote"
        :selection="selection"
        :money="money"
        :tv="tv"
        :editable="editable"
        :completed="completed"
        :until="until"
        @extend="$emit('extend', $event)"
      />
      <div
        v-if="quote?.shortLead && !completed"
        class="space-y-1 text-amber-300 print:hidden"
      >
        <p
          v-if="quote.periods.some((p) => p.start < quote.minimumStart)"
          role="alert"
        >
          Tidigaste möjliga start är {{ quote.minimumStart }}. Välj ett senare
          datum.
        </p>
        <p v-else-if="!staff" role="status">
          Kort ledtid för produktion. Du kan gå vidare, men vi behöver bekräfta
          att materialet hinner bli klart.
        </p>
        <p>Rekommenderad start är {{ quote.earliest }}.</p>
        <a v-if="!staff" class="block underline" href="tel:0337222400"
          >Ring oss på 033-722 24 00</a
        >
        <button class="p-0 underline" @click="$emit('move', quote.earliest)">
          Flytta startdatum
        </button>
      </div>
    </template>
    <slot />
  </aside>
</template>
<script>
import {
  scheduleRows,
  shareRatio,
  shareText,
} from "#shared/price-picker/schedule.js";
import { periodLength } from "~/utils/pricePicker.js";
import { locationPeriod, screenFormat } from "#shared/price-picker/document.js";
export default {
  props: {
    preview: Boolean,
    staff: Boolean,
    completed: Boolean,
    editable: Boolean,
    quote: Object,
    selection: Object,
    stores: Array,
    money: Function,
    error: String,
    loading: Boolean,
    tv: Boolean,
    until: String,
  },
  emits: ["move", "extend"],
  methods: {
    locationDetails(store) {
      return [
        !this.tv && store.resolution && store.resolution + " px",
        !this.tv && screenFormat(store),
        locationPeriod(store, this.selection),
      ]
        .filter(Boolean)
        .map((text) => " · " + text)
        .join("");
    },
    shareRatio,
    shareText,
    dayCount: periodLength,
  },
  computed: {
    schedule() {
      return scheduleRows(this.stores, this.selection);
    },
    rowMap() {
      return Object.fromEntries(
        (this.quote?.items || []).map((r) => [r.id, r]),
      );
    },
    reach() {
      return !this.stores.length
        ? { screens: 0, monthly: 0 }
        : this.loading || this.error
          ? null
          : this.quote?.metrics;
    },

    lines() {
      const q = this.quote;
      const lines = [
        { label: "Butiks-TV", value: q.butikstv },
        { label: "Storbild", value: q.storbild_led },
        { label: "Inomhusskärm", value: q.golftv },
      ];
      if (q.adjustment)
        lines.push({
          label:
            this.selection.customTotal != null
              ? "Prisjustering"
              : q.fixed
                ? "Kampanjrabatt"
                : this.selection.discountLabel || "Rabatt",
          value: q.adjustment,
        });
      return lines.filter((row) => row.value);
    },
  },
};
</script>
