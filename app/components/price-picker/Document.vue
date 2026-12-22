<template>
  <section
    class="office:picker-panel office:mt-6 office:p-[clamp(1rem,3vw,2rem)] mx-auto max-w-3xl space-y-6 print:max-w-none print:text-inherit"
  >
    <header
      class="office:border-(--line) flex flex-wrap items-center justify-between gap-3 border-b border-white/20 pb-4 print:mb-[8pt] print:border-black/20 print:pb-0"
      :class="{ 'print:hidden': offer?.sheet }"
    >
      <h1 class="h3 mb-0">{{ title }}</h1>
      <button class="secondary px-4 print:hidden" @click="$emit('close')">
        {{ returnLabel || "Tillbaka till redigering" }}
      </button>
    </header>
    <PricePickerOfferSheet
      v-if="offer?.sheet"
      :sheet="offer.sheet"
      :schedule="offer.schedule"
    />
    <PricePickerTermsAppendix v-else-if="terms" standalone />
    <div
      v-else
      class="space-y-4 text-sm leading-6 break-words print:space-y-[5pt] print:text-[9.5pt] print:leading-[1.35]"
    >
      <p
        v-for="(line, index) in text.split('\n\n')"
        :key="index"
        class="whitespace-pre-line print:break-inside-avoid"
      >
        {{ line }}
      </p>
    </div>
    <PricePickerWeekGrid
      v-for="(rows, index) in schedules"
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
    terms: Boolean,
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
