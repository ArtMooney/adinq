<script setup>
import IconCalendar from "~icons/heroicons/calendar-days";
import IconCheck from "~icons/heroicons/check-circle";
</script>

<template>
  <div class="space-y-2.5 text-xs">
    <div
      v-if="tip && editable"
      class="space-y-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200 print:hidden"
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
        type="button"
        class="px-0 py-1 text-left underline"
        @click="$emit('extend', tip.days)"
      >
        Förläng rikspaketet till {{ tip.days / 7 }} veckor
      </button>
    </div>

    <section
      v-if="annual && !completed"
      class="space-y-1.5 rounded-xl border border-amber-500/40 bg-linear-to-br from-amber-400/10 to-orange-400/5 p-3 text-amber-200 print:hidden"
    >
      <div class="flex flex-wrap items-center justify-between gap-x-1 gap-y-1">
        <strong class="flex items-center gap-1.5">
          <IconCalendar aria-hidden="true" class="size-4" />
          {{
            units.length === 2
              ? "Vid ett helt år"
              : units[0]?.key === "weekly"
                ? "Vid 52 veckors visning"
                : "Vid 12 månaders visning"
          }}
        </strong>
        <span
          v-if="comparison.annualSelected"
          class="flex items-center gap-1 text-[11px] font-semibold text-emerald-200"
        >
          <IconCheck aria-hidden="true" class="size-4" /> Helår valt
        </span>
        <button
          v-else-if="editable"
          type="button"
          class="min-h-0 p-0 text-[11px] underline underline-offset-2"
          :disabled="!quote"
          @click="$emit('extend', null)"
        >
          Välj helår
        </button>
      </div>
      <div v-for="unit in units" :key="unit.key">
        <p class="flex flex-wrap items-baseline justify-between gap-x-2">
          <span
            >{{ units.length === 2 ? unit.label : "Kostnad" }} per
            {{ unit.word }}</span
          >
          <strong class="text-sm whitespace-nowrap tabular-nums"
            >{{ money(unit.annual) }}/{{ unit.suffix }}</strong
          >
        </p>
        <p
          v-if="unit.saving"
          class="text-[11px] font-semibold text-emerald-200"
        >
          {{ money(unit.saving) }} lägre per {{ unit.word }}
        </p>
      </div>
      <p
        class="flex flex-wrap justify-between gap-x-2 border-t border-amber-500/35 pt-1.5"
      >
        <span>Total årskostnad</span>
        <strong class="tabular-nums">{{ money(annual.total) }}</strong>
      </p>
    </section>

    <div
      aria-live="polite"
      class="space-y-2 rounded-xl bg-slate-950 p-3.5 text-slate-200 tabular-nums shadow-sm print:bg-transparent print:p-0 print:text-black print:shadow-none"
    >
      <div v-if="units.length" class="space-y-1 border-b border-slate-700 pb-2">
        <p
          v-if="units.length === 2"
          class="text-[11px] text-slate-300 print:text-black"
        >
          Jämförelsepris för sändningstid
        </p>
        <p
          v-for="unit in units"
          :key="unit.key"
          class="flex flex-wrap items-baseline justify-between gap-x-2"
        >
          <span>{{
            units.length === 2
              ? unit.label
              : comparison.shortPeriod
                ? "Kortare än en månad"
                : "Jämförelsepris per " + unit.word
          }}</span>
          <strong
            class="text-sm whitespace-nowrap text-[#fcd34d] print:text-black"
          >
            {{ money(unit.price)
            }}{{ comparison.shortPeriod ? " för perioden" : "/" + unit.suffix }}
          </strong>
        </p>
      </div>
      <div class="flex flex-wrap items-baseline justify-between gap-x-2">
        <strong class="text-sm">{{
          quote?.quoteCount ? "Delsumma" : "Pris för vald period"
        }}</strong>
        <div class="ml-auto text-right">
          <s
            v-if="quote?.discount && selection.customTotal == null"
            class="mr-1 text-slate-400 print:text-black"
          >
            {{ money(quote.regularTotal) }}
          </s>
          <strong class="text-xl text-white print:text-black">
            {{
              !quote?.total && quote?.quoteCount
                ? "Enligt separat offert"
                : money(quote?.total ?? 0)
            }}
          </strong>
        </div>
      </div>
      <p v-if="quote?.quoteCount" class="text-[#fcd34d] print:text-black">
        {{ quote.quoteCount }}
        {{ quote.quoteCount === 1 ? "plats tillkommer" : "platser tillkommer" }}
        enligt separat offert. Förfrågan är inte bindande.
      </p>
      <p class="text-[11px] leading-relaxed text-slate-300 print:text-black">
        Exkl. moms ·
        {{
          quote?.materialLines.length
            ? "Inklusive valt material"
            : completed || !editable
              ? "Kostnad för material tillkommer"
              : "Sändningstid, material väljs i steg 3"
        }}
      </p>
      <p
        v-if="until && quote"
        class="border-t border-slate-700 pt-2 text-[11px] text-[#fcd34d] print:hidden"
      >
        Offert giltig till och med {{ until }}
      </p>
    </div>
  </div>
</template>

<script>
export default {
  props: {
    quote: Object,
    selection: Object,
    money: Function,
    editable: Boolean,
    completed: Boolean,
    tv: Boolean,
    until: String,
  },
  emits: ["extend"],
  computed: {
    comparison() {
      return this.quote?.comparison || {};
    },
    tip() {
      return this.comparison.willysTip;
    },
    extraDays() {
      return this.tip.days - this.selection.willysDays;
    },
    annual() {
      if (!this.quote) return { total: 0 };
      return this.comparison.annualSelected
        ? this.quote
        : this.comparison.annual;
    },
    units() {
      const current = this.comparison;
      const annual = current.annualSelected ? current : current.annual;
      return [
        { key: "weekly", label: "Storbild", suffix: "v", word: "vecka" },
        {
          key: "monthly",
          label: this.tv ? "Butiks-TV" : "Inomhusskärm",
          suffix: "mån",
          word: "månad",
        },
      ]
        .filter(({ key }) =>
          this.quote
            ? current[key] != null
            : key === (this.tv ? "monthly" : "weekly"),
        )
        .map((unit) => ({
          ...unit,
          price: this.quote ? current[unit.key] : 0,
          annual: this.quote ? annual?.[unit.key] : 0,
          saving: current.savings?.[unit.key],
        }));
    },
  },
};
</script>
