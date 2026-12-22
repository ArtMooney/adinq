<template>
  <PricePickerOccupancyHint
    class="inline-flex shrink-0 items-center rounded border px-2 py-0.5 text-xs font-medium tabular-nums print:hidden"
    :class="colors[row?.color] || colors.gray"
    :text="description"
  >
    <template v-if="!row || row.external">{{
      row?.external || "Extern"
    }}</template>
    <template v-else>
      {{ row.today == null ? "Idag saknas data" : "Idag " + pct(row.today) }}
      <span v-if="row.over">&nbsp;· &gt;100 %</span>
    </template>
  </PricePickerOccupancyHint>
</template>

<script>
import { occupancyPercent as pct } from "~/utils/occupancy";

export default {
  props: { row: Object },
  data() {
    return {
      colors: {
        blue: "border-sky-400/30 bg-sky-400/10 text-sky-200",
        green: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
        orange: "border-orange-400/40 bg-orange-400/10 text-orange-200",
        red: "border-red-400/50 bg-red-400/15 text-red-200",
        gray: "border-white/15 office:border-(--line) bg-white/5 office:bg-(--tint) text-neutral-300",
      },
    };
  },
  computed: {
    description() {
      const row = this.row;
      if (!row || row.external)
        return "Extern skärm eller ingen ansluten spelare.";
      if (!row.days) return "Ingen beläggningsdata för vald period.";
      return `Snitt ${pct(row.averageBase)} + ${pct(row.added)} = ${pct(row.average)} med kampanjen. Topp ${pct(row.peak)}. Slinga ${row.loop} s. Underlag för ${row.days} dagar.`;
    },
  },
  methods: { pct },
};
</script>
