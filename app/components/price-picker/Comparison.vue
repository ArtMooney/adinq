<template>
  <div v-if="units.length || (tip && editable)" class="space-y-3 text-sm">
    <div
      v-if="tip && editable"
      class="space-y-1 rounded bg-emerald-950 p-3 text-emerald-100 print:hidden"
    >
      <p class="font-semibold">
        {{ extraDays }} extra {{ extraDays === 1 ? "dag" : "dagar" }}
        {{
          tip.extraCost > 0
            ? "för " + money(tip.extraCost)
            : "utan extra kostnad"
        }}
      </p>
      <button
        class="px-0 py-1 text-left underline"
        @click="$emit('extend', tip.days)"
      >
        Förläng rikspaketet till {{ tip.days / 7 }} veckor
      </button>
    </div>
    <div v-if="units.length" class="space-y-1">
      <p class="text-xs text-neutral-300 print:text-black">
        {{
          units.length === 2
            ? "Jämförelsepris för sändningstid"
            : material
              ? "Jämförelsepris inklusive material"
              : "Jämförelsepris"
        }}
      </p>
      <p
        v-for="unit in units"
        :key="unit.key"
        class="flex justify-between gap-2"
      >
        <span>{{ unit.label }}</span>
        <strong class="tabular-nums"
          >{{ money(unit.price)
          }}{{
            comparison.shortPeriod ? " för perioden" : "/" + unit.suffix
          }}</strong
        >
      </p>
    </div>
    <div
      v-if="comparison.annual && !completed"
      class="space-y-1 border-l-2 border-neutral-500 pl-3 print:hidden"
    >
      <p class="flex flex-wrap justify-between gap-x-2">
        <span>Helår</span>
        <span class="tabular-nums">{{ money(comparison.annual.total) }}</span>
      </p>
      <div v-for="unit in units" :key="unit.key" class="text-xs">
        <span class="text-neutral-300"
          >{{ money(unit.annual) }}/{{ unit.suffix }}</span
        >
        <span
          v-if="!comparison.shortPeriod && unit.price - unit.annual > 10"
          class="ml-1 text-emerald-300"
        >
          · {{ money(unit.price - unit.annual) }} lägre per
          {{ unit.suffix === "v" ? "vecka" : "månad" }}
        </span>
      </div>
      <button
        v-if="editable"
        class="px-0 py-1 underline"
        @click="$emit('extend', null)"
      >
        Välj helår
      </button>
    </div>
  </div>
</template>

<script>
export default {
  props: {
    comparison: Object,
    money: Function,
    days: Number,
    material: Number,
    editable: Boolean,
    completed: Boolean,
    tv: Boolean,
  },
  emits: ["extend"],
  computed: {
    tip() {
      return this.comparison.willysTip;
    },
    extraDays() {
      return this.tip.days - this.days;
    },
    units() {
      return [
        { key: "weekly", label: "Storbild", suffix: "v" },
        {
          key: "monthly",
          label: this.tv ? "Butiks-TV" : "Inomhusskärm",
          suffix: "mån",
        },
      ]
        .filter((unit) => this.comparison[unit.key] != null)
        .map((unit) => ({
          ...unit,
          price: this.comparison[unit.key],
          annual: this.comparison.annual?.[unit.key],
        }));
    },
  },
};
</script>
