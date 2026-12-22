<template>
  <div class="space-y-6 text-sm">
    <div
      v-if="tv && !willys && !fixed"
      class="flex flex-wrap gap-2"
      role="group"
      aria-label="Snabbval för kampanjlängd"
    >
      <button
        v-for="n in [1, 3, 6, 12]"
        :key="n"
        type="button"
        class="px-3"
        :class="period.months === n ? 'white' : 'secondary'"
        :aria-pressed="period.months === n"
        @click="period.months = n"
      >
        {{ n }} {{ n === 1 ? "månad" : "månader" }}
      </button>
    </div>
    <div class="grid gap-5 sm:grid-cols-2">
      <PricePickerDateField
        v-model="start"
        :max="willys && period.pick ? pickedDates[0] : undefined"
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
          :value="period.pick"
          class="mt-2 bg-neutral-900"
          @change="changePick($event.target.value)"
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
        :min="pickedDates.at(-1) || start"
        :max="campaignEnd(start, maxCampaignDays)"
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
        <select
          v-model="period.months"
          :disabled="fixed"
          class="mt-2 bg-neutral-900"
        >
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
        v-model="pickedDates"
        :start="start"
        :end="calendarEnd"
        :weeks="period.pick === 'weeks'"
      />
    </div>
    <div v-if="fixed" class="text-sm">
      Filmlängden är {{ period.seconds }} sekunder. Välj bort fastpriset i
      säljpanelen för att ändra längd eller schema.
    </div>
    <div v-else-if="tv">
      <h3 class="h5">Filmlängd</h3>
      <p v-if="willys && willysPrices" class="mb-3 text-xs text-neutral-300">
        Rikspaketets pris för valda dagar, före rabatt och exklusive material
        och moms.
      </p>
      <div
        :class="
          willys
            ? 'grid grid-cols-2 gap-2 xl:grid-cols-4'
            : 'flex flex-wrap gap-2'
        "
      >
        <button
          v-for="s in lengths"
          :key="s"
          :class="period.seconds === s ? 'white' : 'secondary'"
          class="px-3"
          type="button"
          :aria-pressed="period.seconds === s"
          @click="period.seconds = s"
        >
          {{ String(s).replace(".", ",") }} s
          <span
            v-if="willys && willysPrices"
            class="mt-1 block font-semibold tabular-nums"
          >
            {{ willysPrices[s] == null ? "–" : money(willysPrices[s]) }}
          </span>
          <span v-if="loop" class="mt-1 block text-xs">{{ sov(s) }}</span>
        </button>
        <button
          v-if="willys"
          type="button"
          class="px-3"
          :class="!lengths.includes(period.seconds) ? 'white' : 'secondary'"
          :aria-pressed="!lengths.includes(period.seconds)"
          :disabled="
            !period.willysCustomSeconds ||
            period.willysCustomSeconds > maxSeconds ||
            period.willysCustomSeconds < 5 ||
            period.willysCustomSeconds % 0.5 !== 0
          "
          @click="period.seconds = period.willysCustomSeconds"
        >
          Egen längd
          <span
            v-if="willysPrices"
            class="mt-1 block font-semibold tabular-nums"
          >
            {{
              willysPrices[period.willysCustomSeconds] == null
                ? "–"
                : money(willysPrices[period.willysCustomSeconds])
            }}
          </span>
          <span
            v-if="loop && period.willysCustomSeconds"
            class="mt-1 block text-xs"
            >{{ sov(period.willysCustomSeconds) }}</span
          >
        </button>
      </div>
      <label class="mt-5 flex flex-wrap items-center gap-3"
        >Egen längd i sekunder
        <input
          type="number"
          :value="willys ? period.willysCustomSeconds : period.seconds"
          @input="setSeconds($event.target)"
          @blur="clampSeconds($event.target)"
          inputmode="decimal"
          min="5"
          :max="maxSeconds"
          step="0.5"
          class="w-24"
        />
        <span v-if="loop && period.seconds && !willys" class="text-sm">{{
          sov(period.seconds)
        }}</span>
      </label>
      <p class="text-xs text-neutral-300">
        Med dina val kan filmen vara högst {{ maxSeconds }} sekunder.
      </p>
      <fieldset
        v-if="role === 'admin' && loop && !willys"
        class="office:border-(--line) mt-4 space-y-3 rounded border border-white/20 p-4"
      >
        <legend class="px-2 font-semibold">Visningsandel för Butiks-TV</legend>
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="[value, label] in [
              ['quarter', 'Kvart'],
              ['half', 'Halv'],
              ['', 'Hel'],
              ['double', 'Dubbel'],
            ]"
            :key="value"
            class="px-3"
            type="button"
            :class="(options.tvSov || '') === value ? 'white' : 'secondary'"
            :aria-pressed="(options.tvSov || '') === value"
            @click="options.tvSov = value"
          >
            {{ label }}
          </button>
          <label class="mb-0 flex items-center gap-2"
            >Egen andel (%)
            <input
              type="number"
              inputmode="decimal"
              min="0.05"
              max="50"
              step="0.01"
              class="w-24"
              placeholder="%"
              :value="typeof options.tvSov === 'number' ? options.tvSov : ''"
              @change="setShare($event.target)"
            />
          </label>
        </div>
        <p v-if="share" class="font-semibold">
          {{ share.label }} ·
          {{
            share.pricePercent.toLocaleString("sv-SE", {
              maximumFractionDigits: 2,
            })
          }}
          % av ordinarie pris
        </p>
        <p class="text-xs text-neutral-300">
          Andelen styr hur ofta filmen visas. Egen andel anges i procent av hela
          slingan ({{ loop }} s), begränsad till 0,05–5 gånger normal visning.
        </p>
      </fieldset>
      <div
        v-if="
          limited.length || restricted.length || (willys && period.seconds > 15)
        "
        role="status"
        class="mt-3 space-y-2 rounded border border-amber-400/40 p-3 text-sm text-amber-100"
      >
        <p v-if="restricted.length">
          {{ storeNames(restricted) }} tillåter högst 10 sekunder
          {{ role === "customer" ? "i webbformuläret" : "i kundläget" }}.
          <template v-if="role === 'admin'"
            >Säljare kan välja upp till 15 sekunder och admin upp till 20
            sekunder för dessa butiker.</template
          >
          <template v-else-if="role === 'sales'"
            >Som säljare kan du välja upp till 15 sekunder för dessa
            butiker.</template
          >
        </p>
        <p v-if="limited.length">
          {{ storeNames(limited) }} tillåter högst 15 sekunder.
        </p>
        <p v-if="willys && period.seconds > 15">
          Willys rikspaket gäller för filmer på högst 15 sekunder.
        </p>
        <p v-if="role === 'customer' || (willys && period.seconds > 15)">
          Behöver du längre sändningstid? Ring
          <a class="underline" href="tel:0337222400">033-722 24 00</a>.
        </p>
      </div>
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
import { campaignEnd, periodLength, startField } from "~/utils/pricePicker.js";
import {
  maxCampaignDays,
  tvShareRatio,
} from "#shared/price-picker/schedule.js";
export default {
  data: () => ({ maxCampaignDays }),
  computed: {
    start: {
      get() {
        if (this.period.pick) return this.period.calendarStart;
        return this.period[startField(this.period, this.tv, this.hasWeeks)];
      },
      set(value) {
        if (this.period.pick) this.period.calendarStart = value;
        else {
          const field = startField(this.period, this.tv, this.hasWeeks);
          // Ett tomt huvudfält ska inte återgå till en borttagen skylts datum.
          this.period[field] = field === "indoorStart" && !value ? null : value;
        }
      },
    },
    lengths() {
      return (this.willys ? [7.5, 10, 15] : [5, 7.5, 10, 15, 20]).filter(
        (n) => n <= this.maxSeconds,
      );
    },
    restricted() {
      return this.stores.filter(
        (store) =>
          (this.role === "customer"
            ? store.maxSeconds
            : store.publicMaxSeconds) === 10,
      );
    },
    limited() {
      return this.stores.filter(
        (store) => store.maxSeconds === 15 && !this.restricted.includes(store),
      );
    },
    pickedDates: {
      get() {
        return this.period.pick === "weeks"
          ? this.period.weekDates
          : this.period.dates;
      },
      set(dates) {
        if (this.period.pick === "weeks") this.period.weekDates = dates;
        else this.period.dates = dates;
      },
    },
    calendarEnd: {
      get() {
        if (!this.start) return "";
        const end = campaignEnd(this.start, this.period.calendarDays ?? 366);
        return this.pickedDates.at(-1) > end ? this.pickedDates.at(-1) : end;
      },
      set(end) {
        this.period.calendarDays =
          end && this.start ? periodLength({ start: this.start, end }) : 366;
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
    changePick(mode) {
      this.period.pick = mode;
      if (!mode) return;
      this.period.calendarStart ||= this.period.start;
      if (
        this.pickedDates[0] < this.start ||
        (this.pickedDates.length &&
          this.pickedDates.at(-1) > campaignEnd(this.start, maxCampaignDays))
      )
        this.start = this.pickedDates[0];
    },
    clampSeconds(input) {
      const n = input.valueAsNumber;
      const value = Number.isFinite(n)
        ? Math.min(this.maxSeconds, Math.max(5, Math.round(n * 2) / 2))
        : Math.min(this.maxSeconds, 10);
      input.value = String(value);
      this.setSeconds(input);
    },
    setShare(input) {
      const n = input.valueAsNumber;
      this.options.tvSov = Number.isFinite(n)
        ? Math.min(50, Math.max(0.05, Math.round(n * 100) / 100))
        : "";
      input.value = String(this.options.tvSov);
    },
    setSeconds(input) {
      const seconds = input.value === "" ? "" : input.valueAsNumber;
      this.period.seconds = seconds;
      if (this.willys) this.period.willysCustomSeconds = seconds;
    },
    storeNames(stores) {
      const names = stores
        .slice(0, 3)
        .map((s) => s.name)
        .join(", ");
      return stores.length > 3
        ? names + " och " + (stores.length - 3) + " till"
        : names;
    },
    sov(seconds) {
      return (
        (
          (seconds *
            100 *
            (this.options?.tvSov && seconds > 0
              ? tvShareRatio({ tvSov: this.options.tvSov, seconds }, this.loop)
              : 1)) /
          this.loop
        ).toLocaleString("sv-SE", {
          maximumFractionDigits: 2,
        }) + " % SoV"
      );
    },
  },
  props: {
    role: String,
    options: Object,
    fixed: Boolean,
    share: Object,
    money: Function,
    willysPrices: Object,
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
