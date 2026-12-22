<template>
  <div
    v-if="rows?.length"
    class="office:border-(--line) min-w-0 space-y-3 border-t border-white/20 pt-4 text-xs"
  >
    <h3 class="font-body mb-0 text-sm font-semibold">
      {{ overview ? "Periodöversikt" : "Visningsschema" }}
    </h3>
    <template v-if="overview">
      <p>
        {{ overview.days }} aktiva dagar totalt ({{
          overview.months.toLocaleString("sv-SE", { maximumFractionDigits: 1 })
        }}
        mån)
      </p>
      <table class="w-full text-left">
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Dagar</th>
            <th scope="col">Samtidiga platser</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="slice in overview.slices"
            :key="slice.start"
            class="office:border-(--line) border-t border-white/15 align-top print:break-inside-avoid"
          >
            <th scope="row" class="py-2 pr-2 font-normal">
              {{ slice.start }} – {{ slice.end }}
            </th>
            <td class="py-2 pr-2 text-center">{{ slice.days }}</td>
            <td class="py-2">
              {{ slice.names.length }} · {{ slice.names.join(", ") }}
            </td>
          </tr>
        </tbody>
      </table>
    </template>
    <template v-else>
      <p
        v-if="rotation && (start > first || last < end)"
        class="print:break-after-avoid"
      >
        Tabellen visar ett exempel på dagväxlingen under
        {{ dateAt(start) }} – {{ dateAt(last) }}. Schemat gäller för hela den
        angivna perioden för varje plats.
      </p>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          class="secondary px-3 print:hidden"
          aria-label="Föregående vecka"
          :disabled="!page"
          @click="page--"
        >
          ‹
        </button>
        <span aria-live="polite">{{ dateAt(start) }} – {{ dateAt(last) }}</span>
        <button
          type="button"
          class="secondary px-3 print:hidden"
          aria-label="Nästa vecka"
          :disabled="last >= end"
          @click="page++"
        >
          ›
        </button>
      </div>
      <div
        v-for="week in weeks"
        :key="week.start"
        class="max-h-80 overflow-auto print:max-h-none print:overflow-visible"
      >
        <table class="w-full text-center">
          <caption v-if="weeks.length > 1" class="mb-1 text-left font-semibold">
            {{
              dateAt(week.start)
            }}
            –
            {{
              dateAt(week.start + week.dates.length - 1)
            }}
          </caption>
          <thead>
            <tr>
              <th class="pr-1 text-left" scope="col">Plats</th>
              <th
                v-for="date in week.dates"
                :key="date"
                scope="col"
                class="px-0.5 pb-1 text-[11px]"
              >
                {{ weekdays[(((date + 4) % 7) + 7) % 7] }}<br />{{
                  dateAt(date).slice(-2)
                }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, i) in week.rows"
              :key="i"
              class="office:border-(--line) border-t border-white/15 print:break-inside-avoid"
            >
              <th
                scope="row"
                class="max-w-40 py-2 pr-1 text-left font-normal break-words"
              >
                {{ row.name }}
              </th>
              <td
                v-for="(on, j) in row.days"
                :key="j"
                class="px-0.5"
                :class="
                  on
                    ? 'bg-emerald-900 font-bold text-white print:bg-white print:text-black'
                    : ''
                "
                :aria-label="on ? 'Visning' : 'Ingen visning'"
              >
                {{ on ? "✓" : "–" }}
              </td>
            </tr>
          </tbody>
          <tfoot v-if="rows.length > 1">
            <tr class="office:border-(--line) border-t border-white/25">
              <th scope="row" class="pt-1 text-left">Antal platser</th>
              <td v-for="(date, i) in week.dates" :key="date" class="pt-1">
                {{ week.rows.filter((row) => row.days[i]).length }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p>✓ = visning den dagen.</p>
    </template>
  </div>
</template>
<script>
import {
  dateAt,
  epoch,
  weekdays,
  periodOverview,
} from "#shared/price-picker/schedule.js";
export default {
  props: { rows: Array },
  data: () => ({ page: 0, weekdays }),
  computed: {
    overview() {
      return periodOverview(this.rows);
    },
    rotation() {
      return Math.max(...this.rows.map((row) => row.every || 0));
    },
    first() {
      const start = Math.min(
        ...this.rows.map((r) => epoch(r.anchor || r.start)),
      );
      return this.rotation ? start : start - ((((start + 3) % 7) + 7) % 7);
    },
    end() {
      return Math.max(
        ...this.rows.map((r) => epoch(r.start) + r.mask.length - 1),
      );
    },
    start() {
      return this.first + this.page * 7;
    },
    last() {
      return this.rotation
        ? Math.min(this.end, this.start + 7 * Math.min(this.rotation, 3) - 1)
        : this.start + 6;
    },
    weeks() {
      const weeks = [];
      for (let start = this.start; start <= this.last; start += 7) {
        const dates = Array.from(
          { length: Math.min(7, this.last - start + 1) },
          (_, i) => start + i,
        );
        const rows = this.rows.map((row) => {
          const first = epoch(row.start);
          return {
            name: row.name,
            days: dates.map((date) => row.mask[date - first] === "1"),
          };
        });
        weeks.push({ start, dates, rows });
      }
      return weeks;
    },
  },
  watch: {
    rows() {
      this.page = 0;
    },
  },
  methods: { dateAt },
};
</script>
