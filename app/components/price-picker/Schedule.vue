<template>
  <details
    class="office:border-(--line) rounded border border-white/25 p-4 text-sm"
  >
    <summary class="cursor-pointer font-semibold">
      Schema per plats · {{ Object.keys(schedules).length }} anpassade
    </summary>
    <div class="mt-4 space-y-4">
      <p class="text-xs text-neutral-300">
        Välj en plats för att ändra schemat. Markera flera för att fördela
        kampanjen mellan dem. En grupp med dagväxling räknas som en plats vid
        mängdrabatt. Utan markering gäller fördelningen alla platser. Om ingen
        prisbas är vald när du aktiverar dagväxling får platsen årspris när
        prisreglerna tillåter det. Ändra då prisbasen per plats för att byta.
      </p>
      <div v-if="stores.length > 1" class="space-y-3">
        <label class="flex items-center gap-2"
          ><input
            type="checkbox"
            :checked="selected.length === stores.length"
            @change="
              checked = $event.target.checked ? stores.map((s) => s.id) : []
            "
          />
          Markera alla · {{ selected.length }} markerade</label
        >
        <div class="flex flex-wrap gap-2">
          <button
            class="secondary px-3"
            :disabled="!rotated && targets.length < 2"
            @click="toggleRotation"
          >
            {{ rotated ? "Ta bort dagväxling" : "Aktivera dagväxling" }}
          </button>
          <button
            class="secondary px-3"
            :disabled="targets.length < 2 || targets.length > 7"
            @click="distribute('weekdays')"
          >
            Fördela veckodagar
          </button>
          <button
            class="secondary px-3"
            :disabled="targets.length < 2"
            @click="distribute('periods')"
          >
            Fördela i följd
          </button>
          <button
            v-if="Object.keys(schedules).length"
            class="px-2 underline"
            @click="clearTargets"
          >
            {{
              selected.length
                ? "Återställ markerade platser"
                : "Återställ fördelningen"
            }}
          </button>
        </div>
        <label
          >Längd per plats i följd<select
            v-model="span"
            class="mt-1 bg-neutral-900"
          >
            <option value="auto">Dela perioden jämnt</option>
            <option v-for="n in [1, 2, 4, 12]" :key="n" :value="'w' + n">
              {{ n }} v
            </option>
            <option v-for="n in [1, 2, 3, 6]" :key="'m' + n" :value="'m' + n">
              {{ n }} mån
            </option>
          </select></label
        >
        <p v-if="span === 'auto' && mixed" class="text-xs text-neutral-300">
          Vid fördelning i följd delas ett år från {{ selection.start }} jämnt
          mellan platserna. LED-skärmarna visas först.
        </p>
      </div>
      <p v-if="error" role="alert" class="text-amber-200">{{ error }}</p>
      <div
        class="office:divide-(--line) max-h-[32rem] divide-y divide-white/20 overflow-auto"
      >
        <div v-for="store in stores" :key="store.id" class="space-y-3 py-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="mb-0 flex items-center gap-2"
              ><input v-model="checked" type="checkbox" :value="store.id" />{{
                store.name
              }}</label
            >
            <select
              class="w-auto bg-neutral-900"
              :value="schedules[store.id]?.mode || 'all'"
              :aria-label="'Schema för ' + store.name"
              @change="change(store, $event.target.value)"
            >
              <option value="all">Alla dagar</option>
              <option value="periods">Egna perioder</option>
              <option value="weekdays">Veckodagar</option>
              <option value="interval">Intervall</option>
              <option value="dates">Välj datum</option>
              <option
                v-if="schedules[store.id]?.mode === 'rotation'"
                value="rotation"
              >
                Dagväxling
              </option>
            </select>
          </div>
          <template v-for="cfg in [schedules[store.id]]" :key="cfg?.mode">
            <div v-if="cfg?.mode === 'weekdays'" class="flex flex-wrap gap-3">
              <label
                v-for="n in [1, 2, 3, 4, 5, 6, 0]"
                :key="n"
                class="flex items-center gap-2"
                ><input v-model="cfg.weekdays" type="checkbox" :value="n" />{{
                  weekdays[n]
                }}</label
              >
            </div>
            <div
              v-else-if="cfg?.mode === 'interval'"
              class="flex flex-wrap gap-3"
            >
              <label
                >Var n:e dag
                <input
                  v-model.number="cfg.every"
                  class="w-20"
                  type="number"
                  min="2"
                  max="366"
              /></label>
              <label
                >Hoppa över från start
                <input
                  v-model.number="cfg.offset"
                  class="w-20"
                  type="number"
                  min="0"
                  :max="cfg.every - 1"
              /></label>
            </div>
            <PricePickerCalendar
              v-else-if="cfg?.mode === 'dates'"
              :model-value="selection.schedules[store.id].dates"
              @update:model-value="cfg.dates = $event"
              v-bind="ranges[store.id]"
            />
            <div v-else-if="cfg?.mode === 'periods'" class="space-y-3">
              <div
                v-for="(p, i) in cfg.periods"
                :key="i"
                class="flex flex-wrap items-end gap-2"
              >
                <PricePickerDateField
                  class="w-44"
                  v-model="p.start"
                  label="Från"
                />
                <PricePickerDateField
                  class="w-44"
                  v-model="p.end"
                  :min="p.start"
                  label="Till"
                />
                <button
                  class="px-2 underline"
                  @click="
                    cfg.periods.length > 1
                      ? cfg.periods.splice(i, 1)
                      : change(store, 'all')
                  "
                >
                  Ta bort
                </button>
              </div>
              <button class="secondary px-3" @click="add(store, cfg)">
                Lägg till period
              </button>
            </div>
            <button
              v-if="cfg?.mode === 'rotation' || cfg?.mode === 'interval'"
              type="button"
              class="secondary px-3"
              aria-haspopup="dialog"
              @click="showCalendar(store)"
            >
              Visa i kalender<span class="sr-only"> för {{ store.name }}</span>
            </button>
            <p v-if="cfg" class="text-xs text-neutral-300">
              {{ description(store.id) }}
            </p>
          </template>
        </div>
      </div>
      <button class="px-0 underline" @click="reset">
        Återställ alla scheman och prisbaser
      </button>
      <PricePickerWeekGrid
        v-for="rows in grids"
        :key="rows[0].periods ? 'periods' : 'weeks'"
        :rows="rows"
      />
    </div>
    <dialog
      ref="calendar"
      aria-labelledby="schedule-calendar-title"
      class="office:text-(--ink) fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,28rem)] overflow-auto rounded bg-neutral-900 p-4 text-white backdrop:bg-black/70"
      @close="preview = null"
    >
      <template v-if="preview">
        <header class="mb-3 flex items-center justify-between gap-3">
          <h3
            id="schedule-calendar-title"
            class="font-body mb-0 text-base font-semibold"
          >
            {{ preview.name }}
          </h3>
          <button
            type="button"
            class="secondary px-3"
            @click="$refs.calendar.close()"
          >
            Stäng
          </button>
        </header>
        <p>{{ preview.label }}</p>
        <p class="mb-3 text-xs text-neutral-300">
          Förhandsvisning · {{ preview.start }} – {{ preview.end }}
        </p>
        <PricePickerCalendar
          read-only
          :start="preview.start"
          :end="preview.end"
          :model-value="preview.dates"
        />
      </template>
    </dialog>
  </details>
</template>
<script>
import {
  distributeSchedules,
  nextStorePeriod,
  removeSchedules,
  scheduleGrids,
} from "~/utils/pricePicker.js";
import {
  rangeFor,
  dateAt,
  activePlan,
  activeNumbers,
  weekdays,
} from "#shared/price-picker/schedule.js";
export default {
  props: { options: Object, selection: Object, stores: Array },
  data: () => ({
    checked: [],
    weekdays,
    span: "auto",
    error: "",
    preview: null,
  }),
  computed: {
    selected() {
      return this.stores.filter((x) => this.checked.includes(x.id));
    },
    schedules() {
      return this.options.schedules;
    },
    ranges() {
      const result = {};
      for (const store of this.stores) {
        try {
          result[store.id] = rangeFor(store.mediaType, this.selection);
        } catch {
          result[store.id] = {};
        }
      }
      return result;
    },
    grids() {
      try {
        return scheduleGrids(this.stores, this.selection, true);
      } catch {
        return [];
      }
    },
    targets() {
      return this.selected.length ? this.selected : this.stores;
    },
    mixed() {
      return this.targets.some(
        (s) => s.mediaType !== this.targets[0].mediaType,
      );
    },
    rotated() {
      return this.targets.every(
        (s) => this.schedules[s.id]?.mode === "rotation",
      );
    },
  },
  methods: {
    async showCalendar(store) {
      this.error = "";
      try {
        const range = this.ranges[store.id];
        const plan = activePlan(range, this.selection.schedules?.[store.id]);
        this.preview = {
          ...range,
          name: store.name,
          label: plan.label,
          dates: activeNumbers(plan).map(dateAt),
        };
      } catch (e) {
        this.error = e.message;
        return;
      }
      await this.$nextTick();
      this.$refs.calendar?.showModal();
    },
    description(id) {
      try {
        return activePlan(this.ranges[id], this.selection.schedules?.[id])
          .label;
      } catch {
        return "Kontrollera valda datum";
      }
    },
    toggleRotation() {
      if (!this.rotated) return this.distribute("rotation");
      this.clearTargets();
    },
    clearTargets() {
      removeSchedules(
        this.schedules,
        this.targets.map((s) => s.id),
      );
      this.error = "";
      this.checked = [];
    },
    reset() {
      this.options.schedules = {};
      this.options.tiers = {};
      delete this.options.tierMonths;
      delete this.options.tierWeeks;
      this.checked = [];
      this.error = "";
      this.span = "auto";
    },
    change(store, mode) {
      this.error = "";
      removeSchedules(this.schedules, [store.id]);
      if (mode === "all") return;
      const defaults = {
        periods: { periods: [{ ...this.ranges[store.id] }] },
        weekdays: { weekdays: [1, 3, 5] },
        interval: { every: 2, offset: 0 },
        dates: { dates: [] },
      };
      this.schedules[store.id] = { mode, ...defaults[mode] };
    },
    add(store, cfg) {
      this.error = "";
      try {
        cfg.periods.push(
          nextStorePeriod(store.mediaType, cfg.periods.at(-1).end),
        );
      } catch {
        this.error = "Kontrollera periodens slutdatum.";
      }
    },
    distribute(mode) {
      this.error = "";
      try {
        const changes = distributeSchedules(
          this.targets,
          this.selection,
          mode,
          this.span,
        );
        removeSchedules(this.schedules, Object.keys(changes));
        Object.assign(this.schedules, changes);
        this.checked = [];
      } catch (e) {
        this.error = e.message;
      }
    },
  },
};
</script>
