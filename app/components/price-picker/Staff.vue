<template>
  <details
    class="mt-3 border-t border-(--line) pt-2.5 text-xs print:hidden [&_label]:mb-0"
  >
    <summary class="cursor-pointer font-semibold">
      {{ admin ? "Adminverktyg" : "Säljarverktyg" }} · Priser och rabatter
    </summary>
    <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div v-if="!options.campaignId">
        <p>Rabatt på sändningstid</p>
        <div class="mt-1 flex gap-2">
          <select
            v-model="discountField"
            class="w-23 shrink-0"
            aria-label="Rabattyp"
            @change="clearDiscount"
          >
            <option value="discountPct">%</option>
            <option value="discountKr">kr</option>
          </select>
          <input
            v-model.number="options[discountField]"
            aria-label="Rabatt på sändningstid"
            type="number"
            min="0"
            :max="discountField === 'discountPct' ? 100 : undefined"
            class="min-w-0 flex-1"
          />
        </div>
        <span v-if="!admin" class="mt-2 block text-xs text-neutral-300"
          >Max {{ catalog.rules.maxSellerDiscountPct }} %, vid provision
          {{ catalog.rules.maxSellerProvDiscountPct }} %.</span
        >
        <label v-else class="mt-3 flex items-center gap-2">
          <input type="checkbox" v-model="options.excludeCommission" />
          Undanta platser med provision
        </label>
      </div>
      <label v-if="!options.campaignId"
        >Rabattens namn<input
          v-model.trim="options.discountLabel"
          maxlength="80"
          placeholder="Exempelvis introduktionsrabatt"
          class="mt-1 w-full"
      /></label>
      <label v-if="hasMonths"
        >Prisbas per månad
        <select
          :value="options.tierMonths ?? ''"
          @change="options.tierMonths = Number($event.target.value) || ''"
          class="mt-1"
        >
          <option value="">Automatisk</option>
          <option v-for="n in [1, 3, 6, 12]" :key="n" :value="n">
            {{ n }} mån
          </option>
        </select>
      </label>
      <template v-if="hasLed">
        <label
          >Prisbas per vecka
          <select
            :value="options.tierWeeks ?? ''"
            @change="options.tierWeeks = Number($event.target.value) || ''"
            class="mt-1"
          >
            <option value="">Automatisk</option>
            <option v-for="n in [1, 4, 10, 12, 20, 26, 52]" :key="n" :value="n">
              {{ n }} v
            </option>
          </select>
        </label>
        <fieldset class="space-y-2 sm:col-span-2">
          <legend>Visningsandel för alla LED-skärmar</legend>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              v-for="half in [false, true]"
              :key="String(half)"
              class="px-3"
              :class="
                !Object.keys(options.shares).length &&
                !!options.halfSov === half
                  ? 'white'
                  : 'secondary'
              "
              @click="
                options.halfSov = half;
                options.shares = {};
              "
            >
              {{ half ? "Halv andel" : "Hel andel" }}
            </button>
          </div>
          <p class="text-xs text-neutral-300">
            Valet ersätter individuella visningsandelar.
          </p>
        </fieldset>
      </template>
      <template v-if="admin"
        ><label
          >Rubrik i kundofferten<input
            class="mt-1 w-full"
            maxlength="80"
            v-model.trim="options.offerLabel"
        /></label>
        <div>
          <label class="mb-1"
            >Specialpris material (kr)<input
              type="number"
              v-model.number="options.customMaterial"
              min="0"
              placeholder="Ordinarie"
              class="mt-1 w-full placeholder:text-neutral-400"
          /></label>
          <button
            type="button"
            class="px-0 py-1 text-xs underline"
            @click="
              options.customMaterial = options.customMaterial === 0 ? '' : 0
            "
          >
            {{
              options.customMaterial === 0
                ? "Återställ materialpris"
                : "Gratis material"
            }}
          </button>
        </div>
        <label
          >Fast totalpris (kr)<input
            type="number"
            v-model.number="options.customTotal"
            min="0"
            placeholder="Beräknat"
            class="mt-1 w-full placeholder:text-neutral-400"
        /></label>
      </template>
    </div>
    <details v-if="stores.length" class="mt-2">
      <summary class="cursor-pointer">
        Kalkyl och prisval per plats ({{ stores.length }})
      </summary>
      <button class="transparent my-4 px-3" @click="$emit('reset')">
        Återställ prisval
      </button>
      <p class="mb-3 text-xs text-neutral-300">
        Schema, prisbas och visningsandel ligger kvar.
        <template v-if="admin">Även kampanj och rabatt behålls.</template>
      </p>
      <button
        v-if="!willys && commissionStores.length"
        class="secondary my-2 px-3"
        @click="autoCommission"
      >
        Sätt provisionsbutiker på Auto
      </button>
      <div
        class="office:divide-(--line) max-h-80 divide-y divide-white/15 overflow-auto"
      >
        <div
          v-for="store in stores"
          :key="store.id"
          class="flex flex-wrap items-center justify-between gap-2 py-3"
        >
          <div>
            <p>{{ store.name }}</p>
            <p v-if="rows[store.id]" class="text-xs text-neutral-300">
              {{ rows[store.id].hasCommission ? "Provision · " : "" }}
              <span v-if="rows[store.id].tier"
                >Prisbas {{ rows[store.id].tier }}
                {{ store.mediaType === "storbild_led" ? "v" : "mån" }} ·
              </span>
              <span v-if="!willys && rows[store.id].unitPrice != null">
                {{ money(rows[store.id].unitPrice) }}/{{
                  store.mediaType.startsWith("storbild_") ? "vecka" : "månad"
                }}
                ·
              </span>
              {{
                rows[store.id].total == null
                  ? "Enligt separat offert"
                  : money(rows[store.id].total)
              }}
              <span v-if="rows[store.id].tierWarning" class="text-amber-300">
                · Ändrad prisbas vid provision</span
              >
            </p>
          </div>
          <PricePickerSignPrice
            v-if="admin && store.mediaType === 'storbild_offert'"
            :options="options"
            :request="request"
            :id="store.id"
            :selection="selection"
          />
          <template
            v-else-if="!willys && store.mediaType !== 'storbild_offert'"
          >
            <label class="mb-0 text-xs"
              >Prisbas
              <select
                class="mt-1"
                :value="
                  options.tiers[store.id] ??
                  (options.schedules[store.id]?.annualTier ? 'annual' : '')
                "
                @change="setTier(store.id, $event.target.value)"
              >
                <option
                  v-if="options.schedules[store.id]?.annualTier"
                  disabled
                  value="annual"
                >
                  Årspris vid dagväxling
                </option>
                <option value="">Gemensam</option>
                <option value="auto">Auto för platsen</option>
                <option
                  v-for="n in store.mediaType === 'storbild_led'
                    ? rows[store.id]?.weekTiers
                    : [1, 3, 6, 12]"
                  :key="n"
                  :value="n"
                >
                  {{ n }} {{ store.mediaType === "storbild_led" ? "v" : "mån" }}
                </option>
              </select>
            </label>
            <label
              v-if="store.mediaType === 'storbild_led'"
              class="mb-0 text-xs"
              >Visningsandel
              <select
                class="mt-1"
                :value="
                  typeof options.shares[store.id] === 'number'
                    ? 'custom'
                    : options.shares[store.id] || ''
                "
                @change="setShare(store, $event.target.value)"
              >
                <option value="">Gemensam</option>
                <option value="quarter">Kvart</option>
                <option value="half">Halv</option>
                <option value="full">Hel</option>
                <option value="double">Dubbel</option>
                <option
                  v-if="store.loopSeconds && store.spotLength"
                  value="custom"
                >
                  Egen % av slingan
                </option>
              </select>
              <input
                v-if="typeof options.shares[store.id] === 'number'"
                type="number"
                class="mt-1 w-24"
                min="0.1"
                max="50"
                step="0.01"
                :value="options.shares[store.id]"
                aria-label="Önskad visningsandel i procent"
                @change="
                  options.shares[store.id] = Math.max(
                    0.1,
                    Math.min(50, Number($event.target.value)),
                  )
                "
              />
              <span
                v-if="store.loopSeconds && store.spotLength"
                class="mt-1 block"
                role="status"
              >
                {{ shareInfo(store) }}
              </span>
            </label>
            <label v-if="admin" class="mb-0 text-xs">
              Kr/{{
                store.mediaType.startsWith("storbild_") ? "vecka" : "månad"
              }}
              <input
                v-model.number="options.unitPrices[store.id]"
                type="number"
                min="0"
                class="ml-1 w-26 p-2 placeholder:text-neutral-400"
                :placeholder="rows[store.id]?.unitPrice ?? 'Offert'"
              /> </label
          ></template>
        </div>
      </div>
    </details>
  </details>
</template>
<script>
import {
  fullSharePercent,
  sharePercent,
  shareRatio,
} from "#shared/price-picker/schedule.js";
export default {
  props: {
    catalog: Object,
    selection: Object,
    options: Object,
    request: Function,
    stores: Array,
    quote: Object,
    flow: String,
    hasMonths: Boolean,
    hasLed: Boolean,
    willys: Boolean,
    money: Function,
  },
  emits: ["reset"],
  data() {
    return {
      discountField: this.options.discountKr ? "discountKr" : "discountPct",
    };
  },
  computed: {
    admin() {
      return this.catalog.identity.role === "admin";
    },
    commissionStores() {
      return this.stores.filter(
        (s) =>
          s.mediaType !== "storbild_offert" && this.rows[s.id]?.hasCommission,
      );
    },
    rows() {
      return Object.fromEntries(
        (this.quote?.items || []).map((item) => [item.id, item]),
      );
    },
  },
  methods: {
    setTier(id, value) {
      const cfg = this.options.schedules[id];
      if (cfg?.mode === "rotation") cfg.annualTier = false;
      if (!value) delete this.options.tiers[id];
      else this.options.tiers[id] = value === "auto" ? value : Number(value);
    },
    autoCommission() {
      for (const s of this.commissionStores) this.setTier(s.id, "auto");
    },
    setShare(store, value) {
      if (!value) {
        delete this.options.shares[store.id];
        return;
      }
      this.options.shares[store.id] =
        value === "custom" ? Math.min(50, fullSharePercent(store)) : value;
    },
    shareInfo(store) {
      const percent = sharePercent(store, shareRatio(store, this.selection));
      const requested = this.selection.shares?.[store.id];
      const limited = typeof requested === "number" && requested !== percent;
      return (
        (limited ? "Andelen begränsas till " : "Faktisk andel ") +
        percent.toLocaleString("sv-SE") +
        " % av slingan"
      );
    },
    clearDiscount() {
      delete this.options.discountPct;
      delete this.options.discountKr;
    },
  },
};
</script>
