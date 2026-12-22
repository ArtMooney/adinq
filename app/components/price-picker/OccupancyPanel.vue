<template>
  <div class="space-y-3 text-sm print:hidden">
    <div
      v-if="over.length"
      role="alert"
      class="rounded border border-red-400/50 bg-red-500/10 p-4 text-red-100"
    >
      <strong
        >Beläggningen överstiger 100 % på {{ over.length }}
        {{ over.length === 1 ? "plats" : "platser" }}</strong
      >
      <p class="mt-1 text-xs">
        Kontrollera utrymmet innan du bokar. Du kan fortfarande fortsätta.
      </p>
      <ul class="mt-2 max-h-36 space-y-1 overflow-auto text-xs">
        <li v-for="{ store, row } in over" :key="store.id">
          {{ store.name }}<span v-if="row.periods"> · {{ row.periods }}</span> ·
          Topp {{ pct(row.peakBase) }} + {{ pct(row.added) }} =
          {{ pct(row.peak) }} · {{ row.loop }} s slinga
        </li>
      </ul>
    </div>
    <details
      :open="expanded"
      class="office:border-(--line) rounded border border-white/20 p-4"
    >
      <summary class="cursor-pointer font-semibold">
        Beläggning för valda platser
      </summary>
      <p class="mt-3 text-xs text-neutral-300">
        <template v-if="entries.some(({ row }) => !row?.periods)">
          Grundperiod {{ occupancy.period.start }} –
          {{ occupancy.period.end }} ·
        </template>
        Uppdaterad
        {{ occupancy.updatedAt.slice(0, 10) }}
      </p>
      <p class="my-2 text-xs text-neutral-300">
        Snitt och topp inkluderar kampanjen för de dagar som har data.
      </p>
      <ul
        class="office:divide-(--line) max-h-80 divide-y divide-white/15 overflow-auto"
      >
        <li
          v-for="{ store, row } in entries"
          :key="store.id"
          class="space-y-1 py-3"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <strong class="font-medium">{{ store.name }}</strong>
            <PricePickerOccupancyBadge :row="row" />
          </div>
          <p v-if="row?.periods" class="text-xs">{{ row.periods }}</p>
          <template v-if="row?.days">
            <p class="text-xs tabular-nums">
              Snitt {{ pct(row.averageBase) }} + {{ pct(row.added) }} =
              <strong>{{ pct(row.average) }}</strong> · Topp
              <strong>{{ pct(row.peak) }}</strong>
            </p>
            <p class="text-xs text-neutral-300">
              {{ row.loop }} s slinga ·
              <span
                :class="{
                  'text-amber-200':
                    row.days < (row.activeDays ?? occupancy.period.days),
                }"
              >
                Data för {{ row.days }} av
                {{ row.activeDays ?? occupancy.period.days }} dagar
              </span>
            </p>
          </template>
          <p v-else class="text-xs text-neutral-300">
            Ingen beläggningsdata för vald period.
          </p>
        </li>
      </ul>
      <button
        type="button"
        class="secondary mt-3 px-3 py-2 text-xs"
        @click="$emit('refresh')"
      >
        Uppdatera beläggning
      </button>
    </details>
  </div>
</template>

<script>
import { occupancyPercent as pct } from "~/utils/occupancy";

export default {
  props: { occupancy: Object, stores: Array, expanded: Boolean },
  emits: ["refresh"],
  computed: {
    entries() {
      return this.stores.map((store) => ({
        store,
        row: this.occupancy.rows[store.id],
      }));
    },
    over() {
      return this.entries.filter(({ row }) => row?.over);
    },
  },
  methods: { pct },
};
</script>
