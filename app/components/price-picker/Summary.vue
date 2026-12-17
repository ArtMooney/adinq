<template>
  <aside
    class="min-w-0 space-y-5 rounded bg-neutral-800 p-5 text-sm md:p-6 lg:sticky lg:top-5 print:bg-white print:text-black"
    :aria-busy="loading"
  >
    <p class="hidden text-lg font-bold print:block">ADinQ · Prisförslag</p>
    <h2 class="h4 mb-0 font-semibold">Din kampanj</h2>
    <p v-if="!stores.length" class="text-neutral-300">
      Välj minst en plats för att se priset.
    </p>
    <template v-else>
      <details ref="locations" :open="stores.length <= 3">
        <summary class="cursor-pointer">
          {{ stores.length }} {{ stores.length === 1 ? "plats" : "platser" }} ·
          {{ screenCount }} {{ screenCount === 1 ? "skärm" : "skärmar" }}
        </summary>
        <ul
          class="mt-2 max-h-36 overflow-auto text-xs leading-6 text-neutral-300 print:max-h-none print:columns-2 print:overflow-visible print:text-black"
        >
          <li v-for="store in stores" :key="store.id">{{ store.name }}</li>
        </ul>
      </details>
      <p v-if="error" class="text-red-300" role="alert">{{ error }}</p>
      <p v-else-if="loading" role="status">Beräknar pris …</p>
      <template v-else-if="quote">
        <div v-for="period in quote.periods" :key="period.label">
          <p class="font-semibold">
            {{ period.label
            }}<span v-if="tv">
              · {{ selection.seconds.toLocaleString("sv-SE") }} s</span
            ><span v-else-if="selection.halfSov && period.label === 'Storbild'">
              · Halv visningsandel</span
            >
          </p>
          <p class="mt-1 text-neutral-300 print:text-black">
            {{ period.start }} – {{ period.end }}
          </p>
        </div>
        <div class="space-y-2 border-y border-white/20 py-4">
          <p
            v-for="row in lines"
            :key="row.label"
            class="flex justify-between gap-3"
            :class="{ 'print:hidden': selection.customTotal != null }"
          >
            <span>{{ row.label }}</span><span class="shrink-0 tabular-nums">{{
              money(row.value)
            }}</span>
          </p>
          <p
            v-for="item in chosen"
            :key="item.id"
            class="text-xs text-neutral-300 print:text-black"
          >
            {{ item.count }} × {{ item.name }}
          </p>
        </div>
        <div aria-live="polite">
          <p class="text-neutral-300 print:text-black">Totalt exkl. moms</p>
          <strong class="mt-1 block text-3xl tabular-nums">{{
            money(quote.total)
          }}</strong>
          <p v-if="quote.quoteCount" class="mt-2 text-amber-300 print:hidden">
            Ange ett offertpris i adminverktygen för
            {{ quote.quoteCount }} återstående platser.
          </p>
          <p
            v-else-if="!chosen.length"
            class="mt-2 text-xs text-neutral-300 print:text-black"
          >
            Kostnad för material tillkommer.
          </p>
        </div>
        <div
          v-if="selection.start < quote.earliest"
          class="space-y-1 text-amber-300 print:hidden"
        >
          <p>Tidigaste start med dina val är {{ quote.earliest }}.</p>
          <button class="p-0 underline" @click="$emit('move', quote.earliest)">
            Flytta startdatum
          </button>
        </div>
      </template>
    </template>
    <slot />
  </aside>
</template>
<script>
export default {
  props: {
    quote: Object,
    selection: Object,
    stores: Array,
    money: Function,
    error: String,
    loading: Boolean,
    tv: Boolean,
  },
  emits: ["move"],
  methods: {
    print() {
      const list = this.$refs.locations;
      const open = list.open;
      list.open = true;
      window.print();
      list.open = open;
    },
  },
  computed: {
    screenCount() {
      return this.stores.reduce((sum, s) => sum + s.screens, 0);
    },
    chosen() {
      return this.selection.materials.map((m) => ({
        ...m,
        name: this.quote.materialOptions.find((o) => o.id === m.id)?.name,
      }));
    },
    lines() {
      const q = this.quote;
      const lines = [
        { label: "Butiks-TV", value: q.butikstv },
        { label: "Storbild", value: q.storbild_led },
        { label: "Inomhusskärm", value: q.golftv },
        { label: "Material", value: q.material },
      ];
      const difference = q.total - lines.reduce((sum, r) => sum + r.value, 0);
      if (difference)
        lines.push({
          label:
            this.selection.customTotal != null ? "Prisjustering" : "Rabatt",
          value: difference,
        });
      return lines.filter((row) => row.value);
    },
  },
};
</script>
