<template>
  <div class="space-y-6 text-sm">
    <div class="grid gap-5 sm:grid-cols-2">
      <PricePickerDateField
        v-model="period.start"
        :max="willys && period.pick ? period.dates[0] : undefined"
        :label="
          willys && period.pick
            ? 'Kalender från'
            : hasWeeks
              ? 'Startdatum för storbild'
              : 'Startdatum'
        "
      />
      <label v-if="willys"
        >Välj dagar<select
          v-model="period.pick"
          class="mt-2 bg-neutral-900"
          @change="period.dates = []"
        >
          <option value="">Sammanhängande period</option>
          <option value="weeks">Välj hela veckor</option>
          <option value="dates">Välj enskilda dagar</option>
        </select></label
      >
      <label v-if="willys && !period.pick"
        >Antal dagar i rikspaketet
        <input
          v-model.number="period.days"
          type="number"
          min="1"
          :max="maxCampaignDays"
          class="mt-2 w-full"
        />
      </label>
      <PricePickerDateField
        v-if="willys && !period.pick"
        v-model="willysEnd"
        label="Slutdatum för rikspaketet"
        :min="period.start"
        :max="campaignEnd(period.start, maxCampaignDays)"
      />
      <PricePickerDateField
        v-if="willys && period.pick"
        v-model="calendarEnd"
        label="Kalender till"
        :min="period.dates.at(-1) || period.start"
        :max="campaignEnd(period.start, maxCampaignDays)"
      />
      <label v-if="hasWeeks"
        >Ange längd för storbild<select
          v-model="period.byDate"
          class="mt-2 bg-neutral-900"
        >
          <option :value="false">Hela veckor</option>
          <option :value="true">Eget slutdatum</option>
        </select></label
      >
      <PricePickerDateField
        v-if="hasWeeks && period.byDate"
        v-model="period.ledEnd"
        label="Slutdatum för storbild"
        :min="period.start"
      />
      <div v-if="hasWeeks && hasMonths">
        <PricePickerDateField
          v-model="period.indoorStart"
          label="Startdatum för inomhusskärm"
        />
        <p class="mt-1 text-xs">Lämna tomt för samma start som storbild.</p>
      </div>
      <label v-if="hasWeeks && !period.byDate"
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
          <option v-if="tv" :value="0">Eget slutdatum eller antal dagar</option>
        </select>
      </label>
      <template v-if="tv && !willys && !period.months">
        <PricePickerDateField
          v-model="period.end"
          label="Slutdatum"
          :min="period.start"
          :max="campaignEnd(period.start, maxCampaignDays)"
        />
        <label
          >Antal dagar inklusive startdagen
          <input
            type="number"
            min="1"
            :max="maxCampaignDays"
            class="mt-2 block w-full"
            :value="totalDays"
            @input="
              period.end = campaignEnd(
                period.start,
                $event.target.valueAsNumber,
              )
            "
          />
        </label>
      </template>
    </div>
    <p class="text-xs text-neutral-300">
      Välj datum i kalendern eller skriv ÅÅMMDD eller ÅÅÅÅMMDD.
    </p>
    <div v-if="willys && !period.pick" class="flex flex-wrap gap-2">
      <button
        v-for="n in [1, 2, 3, 4, 5, 6, 7, 28, 70]"
        :key="n"
        type="button"
        class="px-3"
        :aria-pressed="period.days === n"
        :class="period.days === n ? 'white' : 'secondary'"
        @click="period.days = n"
      >
        {{ n > 7 ? n / 7 + " veckor" : n === 1 ? "1 dag" : n + " dagar" }}
      </button>
    </div>
    <div v-if="hasWeeks && !period.byDate" class="flex flex-wrap gap-2">
      <button
        v-for="n in [1, 4, 10, 12, 20, 26, 52]"
        :key="n"
        type="button"
        class="px-3"
        :aria-pressed="period.weeks === n"
        :class="period.weeks === n ? 'white' : 'secondary'"
        @click="period.weeks = n"
      >
        {{ n }} {{ n === 1 ? "vecka" : "veckor" }}
      </button>
    </div>
    <div v-if="willys && period.pick">
      <p class="mb-3">
        Markera
        {{
          period.pick === "weeks"
            ? "hela veckor, måndag till söndag"
            : "enskilda dagar"
        }}. Priset baseras på antalet valda dagar.
      </p>
      <PricePickerCalendar
        v-model="period.dates"
        :start="period.start"
        :end="calendarEnd"
        :weeks="period.pick === 'weeks'"
      />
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
          <span v-if="loop" class="mt-1 block text-xs">{{ sov(s) }}</span>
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
        <span v-if="loop && period.seconds" class="text-sm">{{
          sov(period.seconds)
        }}</span>
      </label>
      <p class="text-xs text-neutral-300">
        Med dina val kan filmen vara högst {{ maxSeconds }} sekunder.
      </p>
    </div>
    <PricePickerScreenSpecs
      v-else
      :stores="stores"
      show-views
      :half-sov="halfSov"
      :shares="shares"
    />
  </div>
</template>
<script>
import { campaignEnd, periodLength } from "~/utils/pricePicker.js";
import { maxCampaignDays } from "#shared/price-picker/schedule.js";
export default {
  data: () => ({ maxCampaignDays }),
  computed: {
    calendarEnd: {
      get() {
        const { start, dates, calendarDays = 366 } = this.period;
        if (!start) return "";
        const end = campaignEnd(start, calendarDays);
        return dates.at(-1) > end ? dates.at(-1) : end;
      },
      set(end) {
        this.period.calendarDays =
          end && this.period.start
            ? periodLength({ start: this.period.start, end })
            : 366;
      },
    },
    willysEnd: {
      get() {
        return campaignEnd(this.period.start, this.period.days);
      },
      set(end) {
        this.period.days =
          end && this.period.start
            ? periodLength({ start: this.period.start, end })
            : "";
      },
    },
    totalDays() {
      const n = periodLength({
        start: this.period.start,
        end: this.period.end,
      });
      return n > 0 ? n : "";
    },
  },
  methods: {
    campaignEnd,
    sov(seconds) {
      return (
        ((seconds * 100) / this.loop).toLocaleString("sv-SE", {
          maximumFractionDigits: 2,
        }) + " % SoV"
      );
    },
  },
  props: {
    loop: Number,
    period: Object,
    shares: Object,
    stores: Array,
    hasMonths: Boolean,
    hasWeeks: Boolean,
    tv: Boolean,
    willys: Boolean,
    halfSov: Boolean,
    maxSeconds: Number,
  },
};
</script>
