<template>
  <div class="w-full space-y-3">
    <div class="grid gap-3 sm:grid-cols-3">
      <label
        >Prissättning<select
          :value="mode"
          class="mt-1 bg-neutral-900"
          @change="changeMode($event.target.value)"
        >
          <option value="unitPrices">Per vecka</option>
          <option value="signTotals">Totalt för skylten</option>
        </select></label
      >
      <label
        >{{ mode === "unitPrices" ? "Veckopris" : "Totalpris" }} (kr)<input
          type="number"
          class="mt-1 w-full"
          min="1"
          placeholder="Separat offert"
          v-model.number="options[mode][id]"
      /></label>
      <label
        >Visningsandel (%)<input
          type="number"
          class="mt-1 w-full"
          min="0.1"
          max="100"
          step="0.1"
          v-model.number="options.signPercent[id]"
      /></label>
    </div>
    <p v-if="!options[mode][id]" class="text-xs text-neutral-300">
      Lämna priset tomt för separat offert. Skylten ingår då i förfrågan men
      beloppet tillkommer.
    </p>
    <p v-else class="text-xs text-neutral-300">
      Vid byte mellan veckopris och totalpris behålls beloppet i fältet.
      <template v-if="mode === 'unitPrices'"
        >Minst en vecka debiteras.</template
      >
    </p>
    <div class="flex flex-wrap gap-3 text-xs">
      <button
        class="secondary px-3"
        :disabled="
          busy || !Number.isInteger(options[mode][id]) || options[mode][id] < 1
        "
        @click="load('save')"
      >
        Spara pris
      </button>
      <button class="px-1 underline" :disabled="busy" @click="load('read')">
        Visa prishistorik
      </button>
    </div>
    <p v-if="message" role="status" class="text-xs">{{ message }}</p>
    <div v-if="rows.length" class="max-h-32 overflow-auto">
      <button
        v-for="(row, i) in rows"
        :key="i"
        class="block px-0 py-2 text-left text-xs underline"
        @click="apply(row)"
      >
        {{ new Date(row.savedAt).toLocaleDateString("sv-SE") }} ·
        {{ row.amount.toLocaleString("sv-SE") }} kr
        {{ row.mode === "unitPrices" ? "/ vecka" : "totalt" }}
        <span v-if="row.weeks">
          för
          {{ row.weeks.toLocaleString("sv-SE", { maximumFractionDigits: 2 }) }}
          v</span
        >
        {{ row.percent ? "· " + row.percent + " %" : "" }}
      </button>
    </div>
  </div>
</template>
<script>
import { screenWeeks } from "#shared/price-picker/schedule.js";
export default {
  props: { selection: Object, options: Object, id: String, request: Function },
  data() {
    return {
      mode:
        this.options.signTotals[this.id] != null ? "signTotals" : "unitPrices",
      busy: false,
      rows: [],
      message: "",
    };
  },
  watch: {
    options() {
      this.mode =
        this.options.signTotals[this.id] != null ? "signTotals" : "unitPrices";
    },
  },
  methods: {
    changeMode(mode) {
      const amount = this.options[this.mode][this.id];
      this.clear();
      this.mode = mode;
      if (amount != null) this.options[mode][this.id] = amount;
    },
    clear() {
      delete this.options.unitPrices[this.id];
      delete this.options.signTotals[this.id];
    },
    apply(row) {
      this.clear();
      this.mode = row.mode;
      this.options[row.mode][this.id] = row.amount;
      this.options.signPercent[this.id] = row.percent ?? "";
    },
    async load(action) {
      this.busy = true;
      try {
        this.rows = await this.request("history", {
          action,
          id: this.id,
          mode: this.mode,
          amount: this.options[this.mode][this.id],
          weeks:
            action === "save" && this.mode === "signTotals"
              ? screenWeeks(this.selection)
              : undefined,
          percent: this.options.signPercent[this.id] || null,
        });
        this.message = this.rows.length
          ? (action === "save" ? "Priset är sparat. " : "") +
            "Välj ett pris för att använda det."
          : "Inga sparade priser ännu.";
      } catch {
        this.message = "Kunde inte läsa eller spara priset.";
      } finally {
        this.busy = false;
      }
    },
  },
};
</script>
