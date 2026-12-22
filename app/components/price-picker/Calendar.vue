<template>
  <div
    class="office:border-(--line) rounded border border-white/20 p-3 text-xs"
  >
    <div class="mb-3 flex items-center justify-between">
      <button
        type="button"
        class="secondary px-3"
        :disabled="!index"
        @click="index--"
        aria-label="Föregående månad"
      >
        ‹
      </button>
      <strong aria-live="polite" class="capitalize">{{ title }}</strong>
      <button
        type="button"
        class="secondary px-3"
        :disabled="index >= months.length - 1"
        @click="index++"
        aria-label="Nästa månad"
      >
        ›
      </button>
    </div>
    <div
      v-if="!weeks && !readOnly && days.length"
      class="mb-3 flex flex-wrap gap-2"
    >
      <button type="button" class="secondary px-2" @click="preset('all')">
        Alla dagar
      </button>
      <button type="button" class="secondary px-2" @click="preset('alternate')">
        Varannan dag
      </button>
      <button type="button" class="secondary px-2" @click="preset('mwf')">
        Mån + ons + fre
      </button>
      <span class="w-full text-neutral-300"
        >Snabbvalen gäller hela perioden {{ start }} – {{ end }}.</span
      >
    </div>
    <div v-if="weeks" class="grid gap-2 sm:grid-cols-2">
      <button
        v-for="week in weekOptions"
        :key="week.start"
        type="button"
        class="px-2 py-3 text-sm"
        :class="selected.has(week.start) ? 'white' : 'secondary'"
        :aria-pressed="selected.has(week.start)"
        @click="toggle(week.start)"
      >
        V. {{ week.number }} · {{ shortDate(week.start) }}–{{
          shortDate(week.end)
        }}
      </button>
      <p v-if="!weekOptions.length" class="col-span-full">
        Inga hela veckor ryms i den här vyn.
      </p>
    </div>
    <div v-else class="grid grid-cols-7 gap-1 text-center">
      <span
        v-for="name in ['Må', 'Ti', 'On', 'To', 'Fr', 'Lö', 'Sö']"
        :key="name"
        class="pb-2"
        >{{ name }}</span
      >
      <template v-for="(date, i) in visible" :key="date">
        <span
          v-if="readOnly"
          class="rounded py-2"
          :class="[
            !i && firstColumn,
            selected.has(date)
              ? 'bg-emerald-900 font-bold text-white'
              : 'text-neutral-300',
          ]"
        >
          <span aria-hidden="true"
            >{{ Number(date.slice(-2))
            }}{{ selected.has(date) ? " ✓" : "" }}</span
          >
          <span class="sr-only"
            >{{ date }} ·
            {{ selected.has(date) ? "Visning" : "Ingen visning" }}</span
          >
        </span>
        <button
          v-else
          type="button"
          class="min-h-9 rounded px-0 py-2 text-sm"
          :class="[
            !i && firstColumn,
            selected.has(date)
              ? 'office:bg-(--action) office:text-white bg-white text-black'
              : 'office:bg-(--secondary) office:text-(--ink) office:hover:bg-(--line) bg-neutral-700 hover:bg-neutral-600',
          ]"
          :aria-pressed="selected.has(date)"
          :aria-label="date"
          @click="toggle(date)"
        >
          {{ Number(date.slice(-2)) }}
        </button>
      </template>
    </div>
    <p v-if="readOnly" class="mt-3">
      ✓ = visning · {{ modelValue.length }}
      {{ modelValue.length === 1 ? "visningsdag" : "visningsdagar" }} totalt
    </p>
    <div v-else class="mt-3 flex items-center justify-between gap-2">
      <span>
        <template v-if="weeks">
          {{ modelValue.length / 7 }}
          {{ modelValue.length === 7 ? "vecka" : "veckor" }} ·
        </template>
        {{ modelValue.length }}
        {{ modelValue.length === 1 ? "vald dag" : "valda dagar" }}
      </span>
      <button
        type="button"
        class="px-0 underline"
        @click="$emit('update:modelValue', [])"
      >
        Rensa datum
      </button>
    </div>
  </div>
</template>
<script>
import { datesBetween, dateAt, epoch } from "#shared/price-picker/schedule.js";
import { calendarWeeks } from "~/utils/pricePicker.js";
export default {
  props: {
    start: String,
    end: String,
    modelValue: Array,
    weeks: Boolean,
    readOnly: Boolean,
  },
  emits: ["update:modelValue"],
  data: () => ({ index: 0 }),
  computed: {
    days() {
      try {
        return datesBetween(this.start, this.end);
      } catch {
        return [];
      }
    },
    months() {
      return [...new Set(this.days.map((d) => d.slice(0, 7)))];
    },
    visible() {
      return this.days.filter((d) => d.startsWith(this.months[this.index]));
    },
    weekOptions() {
      return calendarWeeks(this.visible, this.start, this.end);
    },
    firstColumn() {
      const columns = [
        "col-start-1",
        "col-start-2",
        "col-start-3",
        "col-start-4",
        "col-start-5",
        "col-start-6",
        "col-start-7",
      ];
      return columns[this.dayOfWeek(this.visible[0])];
    },
    selected() {
      return new Set(this.modelValue);
    },
    title() {
      return this.visible.length
        ? new Date(this.visible[0]).toLocaleDateString("sv-SE", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })
        : "Välj datum";
    },
  },
  watch: {
    start() {
      this.index = 0;
    },
    end() {
      this.index = 0;
    },
  },
  methods: {
    preset(kind) {
      this.$emit(
        "update:modelValue",
        this.days.filter(
          (d, i) =>
            kind === "all" ||
            (kind === "alternate"
              ? i % 2 === 0
              : [0, 2, 4].includes(this.dayOfWeek(d))),
        ),
      );
    },
    dayOfWeek(d) {
      return (new Date(d).getUTCDay() + 6) % 7;
    },
    shortDate(d) {
      return Number(d.slice(8)) + "/" + Number(d.slice(5, 7));
    },
    toggle(d) {
      const n = epoch(d);
      const next = new Set(this.selected);
      for (let i = 0; i < (this.weeks ? 7 : 1); i++) {
        const date = dateAt(n + i);
        this.selected.has(d) ? next.delete(date) : next.add(date);
      }
      this.$emit("update:modelValue", [...next].sort());
    },
  },
};
</script>
