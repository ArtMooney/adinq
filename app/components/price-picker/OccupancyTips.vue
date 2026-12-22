<template>
  <section
    v-if="tips"
    class="rounded border border-sky-400/30 bg-sky-400/5 p-4 text-sm print:hidden"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="mb-1 font-sans text-sm font-semibold text-sky-200">
          Säljtips i närheten
        </h2>
        <p class="text-xs text-neutral-300">Under 30 % i snitt med vald film</p>
      </div>
      <div class="flex gap-1" role="group" aria-label="Sökradie för säljtips">
        <button
          v-for="mil in [5, 10, 15, 20]"
          :key="mil"
          type="button"
          class="rounded px-2 py-1.5 text-xs"
          :class="
            radius === mil
              ? 'office:bg-[#bae6fd] office:text-sky-900 bg-sky-200 text-neutral-950'
              : 'office:bg-(--tint) bg-white/5 hover:bg-white/15'
          "
          :aria-pressed="radius === mil"
          @click="radius = mil"
        >
          {{ mil }} mil
        </button>
      </div>
    </div>
    <p v-if="willys && tips.length" class="mt-3 text-xs text-amber-200">
      Om du lägger till en butik lämnar du rikspaketet och priset räknas om.
    </p>
    <ul
      v-if="tips.length"
      class="office:divide-(--line) mt-3 divide-y divide-white/10"
    >
      <li
        v-for="{ store, km, closest, row } in tips"
        :key="store.id"
        class="flex flex-wrap items-center gap-3 py-3 last:pb-0"
      >
        <div class="min-w-0 grow">
          <strong class="font-medium">{{ store.name }}</strong>
          <p class="text-xs text-neutral-300">
            {{
              (km / 10).toLocaleString("sv-SE", { maximumFractionDigits: 1 })
            }}
            mil från {{ closest.name }} · {{ store.screens }}
            {{ store.screens === 1 ? "skärm" : "skärmar" }}
            <span v-if="store.footfall">
              · {{ store.footfall.toLocaleString("sv-SE") }} besök/vecka
            </span>
          </p>
        </div>
        <PricePickerOccupancyHint
          class="text-xs font-medium text-sky-200"
          :text="'Utan kampanjen ' + pct(row.averageBase)"
          >{{ pct(row.average) }} med film</PricePickerOccupancyHint
        >
        <button
          type="button"
          class="secondary px-3 py-1.5 text-xs"
          :aria-label="'Lägg till ' + store.name"
          @click="$emit('add', store.id)"
        >
          + Lägg till
        </button>
      </li>
    </ul>
    <p v-else class="mt-3 text-xs">
      Inga andra butiker med låg beläggning inom {{ radius }} mil.
    </p>
  </section>
</template>

<script>
import { nearbyStores, occupancyPercent as pct } from "~/utils/occupancy";
export default {
  props: { stores: Array, selected: Array, rows: Object, willys: Boolean },
  emits: ["add"],
  data() {
    return { radius: 10 };
  },
  computed: {
    tips() {
      return nearbyStores(this.stores, this.selected, this.rows, this.radius);
    },
  },
  methods: { pct },
};
</script>
