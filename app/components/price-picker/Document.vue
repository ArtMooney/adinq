<template>
  <section
    class="mx-auto max-w-3xl space-y-6 print:max-w-none print:text-black"
  >
    <header
      class="flex flex-wrap items-center justify-between gap-3 border-b border-white/20 pb-4 print:border-black/20"
    >
      <h1 class="h3 mb-0">{{ title }}</h1>
      <button class="secondary px-4 print:hidden" @click="$emit('close')">
        {{ returnLabel || "Tillbaka till redigering" }}
      </button>
    </header>
    <p class="text-sm leading-6 break-words whitespace-pre-line">{{ text }}</p>
    <PricePickerWeekGrid
      v-for="(rows, index) in offer ? [offer.schedule] : schedules"
      :key="index"
      :rows="rows"
    />
    <PricePickerTermsAppendix v-if="offer" />
    <slot />
    <div class="flex flex-wrap gap-3 print:hidden">
      <button class="white" @click="print">Skriv ut eller spara som PDF</button>
      <button class="secondary px-4" @click="copy">Kopiera text</button>
      <p role="status">{{ message }}</p>
    </div>
  </section>
</template>
<script>
export default {
  props: {
    text: String,
    title: String,
    offer: Object,
    schedules: Array,
    returnLabel: String,
  },
  emits: ["close"],
  data: () => ({ message: "" }),
  methods: {
    print() {
      window.print();
    },
    async copy() {
      try {
        await navigator.clipboard.writeText(this.text);
        this.message = "Kopierat.";
      } catch {
        this.message = "Markera och kopiera texten.";
      }
    },
  },
};
</script>
