<template>
  <details
    class="rounded border border-white/25 bg-neutral-800 p-4 text-sm print:hidden"
  >
    <summary class="cursor-pointer font-semibold">
      {{ admin ? "Adminverktyg" : "Säljarverktyg" }}
    </summary>
    <div class="mt-5 grid gap-4 sm:grid-cols-2">
      <label v-if="campaigns.length"
        >Kampanj
        <select v-model="options.campaignId" class="mt-1 bg-neutral-900">
          <option value="">Ingen kampanj</option>
          <option v-for="c in campaigns" :key="c.id" :value="c.id">
            {{ c.name }}
          </option>
        </select>
      </label>
      <div v-if="!options.campaignId">
        <p>Rabatt på sändningstid</p>
        <div class="mt-1 flex gap-2">
          <select
            v-model="discountField"
            class="w-23 shrink-0 bg-neutral-900"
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
      <label v-if="hasMonths"
        >Prisbas per månad
        <select v-model="options.tierMonths" class="mt-1 bg-neutral-900">
          <option value="">Automatisk</option>
          <option v-for="n in [1, 3, 6, 12]" :key="n" :value="n">
            {{ n }} mån
          </option>
        </select>
      </label>
      <template v-if="hasLed">
        <label
          >Prisbas per vecka
          <select v-model="options.tierWeeks" class="mt-1 bg-neutral-900">
            <option value="">Automatisk</option>
            <option v-for="n in [1, 4, 10, 12, 20, 26, 52]" :key="n" :value="n">
              {{ n }} v
            </option>
          </select>
        </label>
        <label class="flex items-center gap-3"
          ><input type="checkbox" v-model="options.halfSov" />Halv visningsandel
          (LED)</label
        >
      </template>
      <template v-if="admin">
        <label
          >Specialpris material (kr)<input
            type="number"
            v-model.number="options.customMaterial"
            min="0"
            placeholder="Ordinarie"
            class="mt-1 w-full placeholder:text-neutral-400"
        /></label>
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
    <div class="my-4 flex flex-wrap gap-3">
      <button
        class="secondary px-4"
        :disabled="!quote || loading"
        @click="occupancy"
      >
        {{ loading ? "Hämtar …" : "Kontrollera beläggning" }}
      </button>
      <button class="transparent px-3" @click="$emit('reset')">
        Återställ prisval
      </button>
    </div>
    <p v-if="stats" class="mb-3 text-xs">
      Högsta beläggning inklusive kampanjen för dagar med data. Uppdaterad
      {{ stats.updatedAt.slice(0, 10) }}.
    </p>
    <p v-if="failed" role="alert">Beläggningen kunde inte hämtas.</p>
    <div class="max-h-80 divide-y divide-white/15 overflow-auto">
      <div
        v-for="store in stores"
        :key="store.id"
        class="flex flex-wrap items-center justify-between gap-2 py-3"
      >
        <div>
          <p>{{ store.name }}</p>
          <p v-if="rows[store.id]" class="text-xs text-neutral-300">
            {{ rows[store.id].hasCommission ? "Provision · " : "" }}
            <span v-if="!willys && rows[store.id].unitPrice != null">
              {{ money(rows[store.id].unitPrice) }}/{{
                store.mediaType.startsWith("storbild_") ? "vecka" : "månad"
              }}
              ·
            </span>
            {{
              rows[store.id].total == null
                ? "Offert krävs"
                : money(rows[store.id].total)
            }}
            <span v-if="rows[store.id].tierWarning" class="text-amber-300">
              · Ändrad prisbas vid provision</span
            >
          </p>
          <p
            v-if="stats"
            class="text-xs"
            :class="
              stats.rows[store.id]?.peak > 100
                ? 'text-red-300'
                : 'text-neutral-300'
            "
          >
            {{
              stats.rows[store.id]
                ? stats.rows[store.id].peak +
                  " % under " +
                  stats.rows[store.id].days +
                  " kontrollerade dagar"
                : "Ingen beläggningsdata"
            }}
          </p>
        </div>
        <label v-if="admin && !willys" class="mb-0 text-xs">
          Kr/{{ store.mediaType.startsWith("storbild_") ? "vecka" : "månad" }}
          <input
            v-model.number="options.unitPrices[store.id]"
            type="number"
            min="0"
            class="ml-1 w-26 p-2 placeholder:text-neutral-400"
            :placeholder="rows[store.id]?.unitPrice ?? 'Offert'"
          />
        </label>
      </div>
    </div>
  </details>
</template>
<script>
export default {
  props: {
    catalog: Object,
    options: Object,
    stores: Array,
    quote: Object,
    request: Function,
    payload: Object,
    hasMonths: Boolean,
    hasLed: Boolean,
    willys: Boolean,
    money: Function,
  },
  emits: ["reset"],
  data() {
    return {
      loading: false,
      stats: null,
      failed: false,
      discountField: this.options.discountKr ? "discountKr" : "discountPct",
    };
  },
  computed: {
    admin() {
      return this.catalog.identity.role === "admin";
    },
    campaigns() {
      return this.catalog.campaigns.filter(
        (c) => c.flow === "all" || c.flow === this.payload.flow,
      );
    },
    rows() {
      return Object.fromEntries(
        (this.quote?.items || []).map((item) => [item.id, item]),
      );
    },
  },
  watch: {
    payload() {
      this.stats = null;
      this.failed = false;
    },
  },
  methods: {
    clearDiscount() {
      delete this.options.discountPct;
      delete this.options.discountKr;
    },
    async occupancy() {
      const payload = this.payload;
      this.loading = true;
      this.failed = false;
      try {
        const stats = await this.request("occupancy", payload);
        if (this.payload === payload) this.stats = stats;
      } catch {
        this.failed = true;
      } finally {
        this.loading = false;
      }
    },
  },
};
</script>
