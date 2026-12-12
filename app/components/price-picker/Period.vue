<template>
  <div class="space-y-6 text-sm">
    <div class="grid gap-5 sm:grid-cols-2">
      <label
        >Startdatum
        <input
          v-model="period.start"
          type="date"
          class="mt-2 block w-full min-w-0 scheme-dark"
        />
      </label>
      <label v-if="willys"
        >Antal dagar i rikspaketet
        <input
          v-model.number="period.days"
          type="number"
          min="1"
          max="366"
          class="mt-2 w-full"
        />
      </label>
      <label v-if="hasWeeks"
        >Antal veckor för storbild
        <input
          v-model.number="period.weeks"
          type="number"
          min="1"
          max="52"
          class="mt-2 w-full"
        />
      </label>
      <label v-if="hasMonths"
        >{{ tv ? "Kampanjlängd" : "Period för inomhusskärm" }}
        <select v-model="period.months" class="mt-2 bg-neutral-900">
          <option v-for="n in [1, 3, 6, 12]" :key="n" :value="n">
            {{ n }} {{ n === 1 ? "månad" : "månader" }}
          </option>
          <option v-if="tv" :value="0">Eget slutdatum</option>
        </select>
      </label>
      <label v-if="tv && !willys && !period.months"
        >Slutdatum
        <input
          v-model="period.end"
          type="date"
          :min="period.start"
          class="mt-2 block w-full min-w-0 scheme-dark"
        />
      </label>
    </div>
    <div v-if="tv">
      <h3 class="h5">Filmlängd</h3>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="s in [5, 7.5, 10, 15, 20].filter((n) => n <= maxSeconds)"
          :key="s"
          :class="period.seconds === s ? 'white' : 'secondary'"
          class="px-5"
          :aria-pressed="period.seconds === s"
          @click="period.seconds = s"
        >
          {{ String(s).replace(".", ",") }} s
        </button>
      </div>
      <label class="mt-5 flex flex-wrap items-center gap-3"
        >Egen längd i sekunder
        <input
          type="number"
          v-model.number="period.seconds"
          min="5"
          :max="maxSeconds"
          step="0.5"
          class="w-24"
        />
      </label>
      <p class="text-xs text-neutral-300">
        Med dina val kan filmen vara högst {{ maxSeconds }} sekunder.
      </p>
    </div>
    <ul v-else class="divide-y divide-white/15">
      <li v-for="store in stores" :key="store.id" class="py-3">
        <p>{{ store.name }}</p>
        <p v-if="store.totalViewsPerDay" class="text-neutral-300">
          {{ store.totalViewsPerDay.toLocaleString("sv-SE") }} visningar per dag
        </p>
        <p class="text-neutral-300">
          {{
            [store.resolution, store.stillFormat, store.motionFormat]
              .filter(Boolean)
              .join(" · ")
          }}
        </p>
      </li>
    </ul>
  </div>
</template>
<script>
export default {
  props: {
    period: Object,
    stores: Array,
    hasMonths: Boolean,
    hasWeeks: Boolean,
    tv: Boolean,
    willys: Boolean,
    maxSeconds: Number,
  },
};
</script>
