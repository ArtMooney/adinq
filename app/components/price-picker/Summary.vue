<template>
  <aside
    class="min-w-0 space-y-4 rounded bg-neutral-800 p-5 text-sm md:p-6 print:bg-white print:text-black"
    :class="{ 'lg:sticky lg:top-5': !completed }"
    :aria-busy="loading"
  >
    <p v-if="!completed" class="hidden text-lg font-bold print:block">
      ADinQ · Prisförslag
    </p>
    <h2 class="h4 mb-0 font-semibold">
      {{ selection.offerLabel || "Din kampanj" }}
    </h2>
    <p v-if="!stores.length" class="text-neutral-300">
      Välj minst en plats för att se priset.
    </p>
    <template v-else>
      <details ref="locations" :open="completed || stores.length <= 3">
        <summary class="cursor-pointer">
          {{ stores.length }} {{ stores.length === 1 ? "plats" : "platser" }} ·
          {{ screenCount }} {{ screenCount === 1 ? "skärm" : "skärmar" }}
        </summary>
        <ul
          class="mt-2 max-h-36 overflow-auto text-xs leading-6 text-neutral-300 print:max-h-none print:columns-2 print:overflow-visible print:text-black"
        >
          <li
            v-for="store in stores"
            :key="store.id"
            class="break-inside-avoid"
          >
            {{ store.name }}
            <span v-if="rowMap[store.id]?.total === null">
              · Enligt separat offert</span
            >
            <span
              v-if="quote && !loading && !error"
              :class="{ 'hidden print:inline': !completed }"
              >{{ locationDetails(store) }}</span
            >
            <span v-if="rowMap[store.id]?.schedule">
              · {{ rowMap[store.id].schedule }} ·
              {{ rowMap[store.id].activeDays }} dagar</span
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
                {{
                  store.mediaType === "golftv" ? "Inomhus" : "Storbild"
                }}</span
              >
            </span>
          </li>
        </ul>
      </details>
      <div class="space-y-1 text-neutral-300 print:text-black">
        <p v-if="reach.monthly">
          Uppskattad räckvidd
          <strong class="block text-white print:text-black"
            >{{ reach.monthly.toLocaleString("sv-SE") }}
            {{ tv ? "besök" : "passager" }}/månad</strong
          >
        </p>
        <p v-if="reach.missing" class="text-xs">
          Besöksdata saknas för {{ reach.missing }}
          {{ reach.missing === 1 ? "plats" : "platser" }}.
        </p>
        <p v-if="!tv && reach.views">
          {{ reach.views.toLocaleString("sv-SE") }} visningar per dag
        </p>
      </div>
      <p v-if="error" class="text-red-300" role="alert">{{ error }}</p>
      <p v-else-if="loading" role="status">Beräknar pris …</p>
      <template v-else-if="quote">
        <div v-for="period in quote.periods" :key="period.label">
          <p class="font-semibold">
            {{ period.label
            }}<span v-if="tv">
              · {{ selection.seconds.toLocaleString("sv-SE") }} s</span
            ><span
              v-else-if="
                selection.halfSov &&
                !Object.keys(selection.shares || {}).length &&
                period.label === 'Storbild'
              "
            >
              · Halv visningsandel</span
            >
          </p>
          <p class="mt-1 text-neutral-300 print:text-black">
            {{ period.start }} – {{ period.end }}
            <span v-if="completed || period.activeDays">
              · {{ dayCount(period) }}
              {{ dayCount(period) === 1 ? "dag" : "dagar" }}</span
            >
          </p>
          <p v-if="period.dates" class="mt-1 text-xs">
            {{ period.dates.join(", ") }}
          </p>
        </div>
        <PricePickerWeekGrid
          v-if="completed || !editable || preview"
          :rows="schedule"
        />
        <div class="space-y-2 border-y border-white/20 py-4">
          <p
            v-for="row in lines"
            :key="row.label"
            class="flex justify-between gap-3"
            :class="{ 'print:hidden': selection.customTotal != null }"
          >
            <span>{{ row.label }}</span><span class="shrink-0 tabular-nums">{{
              money(row.value)
            }}</span>
          </p>
          <p
            v-for="item in chosen"
            :key="item.id"
            class="text-xs text-neutral-300 print:text-black"
          >
            {{ item.count }} × {{ item.name
            }}<span
              v-if="
                completed &&
                selection.customTotal == null &&
                selection.customMaterial == null
              "
            >
              · {{ money(item.cost) }}</span
            >
          </p>
        </div>
        <div aria-live="polite">
          <p
            v-if="quote.total || !quote.quoteCount"
            class="text-neutral-300 print:text-black"
          >
            {{ quote.quoteCount ? "Delsumma" : "Totalt" }} exkl. moms
          </p>
          <strong class="mt-1 block text-3xl tabular-nums">{{
            !quote.total && quote.quoteCount
              ? "Enligt separat offert"
              : money(quote.total)
          }}</strong>
          <p
            v-if="quote.quoteCount"
            class="mt-2 text-amber-300 print:text-black"
          >
            {{ quote.quoteCount }}
            {{
              quote.quoteCount === 1 ? "plats tillkommer" : "platser tillkommer"
            }}
            enligt separat offert. Förfrågan är inte bindande.
          </p>
          <p
            v-if="!chosen.length"
            class="mt-2 text-xs text-neutral-300 print:text-black"
          >
            Kostnad för material tillkommer.
          </p>
        </div>
        <PricePickerComparison
          v-if="quote.comparison"
          :comparison="quote.comparison"
          :days="selection.willysDays"
          :money="money"
          :material="quote.material"
          :tv="tv"
          :editable="editable"
          :completed="completed"
          @extend="$emit('extend', $event)"
        />
        <div
          v-if="quote.shortLead && !completed"
          class="space-y-1 text-amber-300 print:hidden"
        >
          <p
            v-if="quote.periods.some((p) => p.start < quote.minimumStart)"
            role="alert"
          >
            Tidigaste möjliga start är {{ quote.minimumStart }}. Välj ett senare
            datum.
          </p>
          <p v-else role="status">
            Kort ledtid för produktion. Du kan gå vidare, men vi behöver
            bekräfta att materialet hinner bli klart.
          </p>
          <p>Rekommenderad start är {{ quote.earliest }}.</p>
          <a class="block underline" href="tel:0337222400"
            >Ring oss på 033-722 24 00</a
          >
          <button class="p-0 underline" @click="$emit('move', quote.earliest)">
            Flytta startdatum
          </button>
        </div>
      </template>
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
import { campaignReach } from "~/utils/pricePickerLocations.js";
export default {
  props: {
    preview: Boolean,
    completed: Boolean,
    editable: Boolean,
    quote: Object,
    selection: Object,
    stores: Array,
    money: Function,
    error: String,
    loading: Boolean,
    tv: Boolean,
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
    print() {
      const list = this.$refs.locations;
      const open = list.open;
      list.open = true;
      window.print();
      list.open = open;
    },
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
      return campaignReach(
        this.stores,
        this.selection.halfSov,
        this.selection.shares,
      );
    },
    screenCount() {
      return this.stores.reduce((sum, s) => sum + s.screens, 0);
    },
    chosen() {
      return this.selection.materials.map((m) => {
        const option = this.quote.materialOptions.find((o) => o.id === m.id);
        return { ...m, name: option?.name, cost: m.count * option?.price };
      });
    },
    lines() {
      if (this.preview && this.selection.customTotal != null) return [];
      const q = this.quote;
      const lines = [
        { label: "Butiks-TV", value: q.butikstv },
        { label: "Storbild", value: q.storbild_led },
        { label: "Inomhusskärm", value: q.golftv },
        { label: "Material", value: q.material },
      ];
      const difference = q.total - lines.reduce((sum, r) => sum + r.value, 0);
      if (difference)
        lines.push({
          label:
            this.selection.customTotal != null
              ? "Prisjustering"
              : this.selection.discountLabel || "Rabatt",
          value: difference,
        });
      return lines.filter((row) => row.value);
    },
  },
};
</script>
