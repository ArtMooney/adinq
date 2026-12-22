<template>
  <div
    class="office:border-(--line) fixed inset-x-0 bottom-0 z-[1100] flex items-center justify-between gap-3 border-t border-white/20 bg-neutral-900 px-4 pt-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] text-sm shadow-lg lg:hidden print:hidden"
  >
    <button
      type="button"
      class="min-w-0 p-0 text-left"
      aria-label="Visa kampanjsammanställning"
      aria-haspopup="dialog"
      @click="open"
    >
      <span class="block text-xs text-neutral-300">
        {{ summary.stores.length }}
        {{ summary.stores.length === 1 ? "plats" : "platser" }}
        <template v-if="quote"> · {{ periodLabel }}</template>
        <span aria-hidden="true">⌃</span>
      </span>
      <template v-if="quote">
        <s
          v-if="quote.discount && summary.selection.customTotal == null"
          class="mr-1 text-xs text-neutral-300"
          >{{ summary.money(quote.regularTotal) }}</s
        >
        <strong class="tabular-nums">{{
          !quote.total && quote.quoteCount
            ? "Enligt separat offert"
            : summary.money(quote.total) + " exkl. moms"
        }}</strong>
        <span
          v-if="quote.quoteCount && quote.total"
          class="block text-xs text-amber-200"
          >Separat offert tillkommer</span
        >
        <span v-else-if="quote.shortLead" class="block text-xs text-amber-200">
          {{
            quote.periods.some((p) => p.start < quote.minimumStart)
              ? "Välj senare start"
              : "Kort ledtid för produktion"
          }}
        </span>
      </template>
      <span v-else>{{
        summary.loading
          ? "Beräknar …"
          : summary.error
            ? "Kontrollera dina val"
            : "Din kampanj"
      }}</span>
    </button>
    <slot />
    <dialog
      ref="panel"
      class="office:text-(--ink) fixed inset-x-0 bottom-0 mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-xl rounded-t-lg bg-neutral-800 text-white backdrop:bg-black/60"
      aria-label="Kampanjsammanställning"
      @close="expanded = false"
    >
      <div class="sticky top-0 z-10 flex justify-end bg-neutral-800 px-5 pt-4">
        <button
          type="button"
          class="secondary px-3"
          @click="$refs.panel.close()"
        >
          Stäng
        </button>
      </div>
      <PricePickerSummary
        v-if="expanded"
        v-bind="summary"
        @extend="$emit('extend', $event)"
        @move="$emit('move', $event)"
      >
        <button
          v-if="!summary.preview"
          class="secondary w-full px-3"
          type="button"
          @click="showActions"
        >
          Prisförslag, PDF och hjälp
        </button>
      </PricePickerSummary>
    </dialog>
  </div>
</template>
<script>
import { periodLength } from "~/utils/pricePicker.js";
export default {
  props: { summary: Object },
  emits: ["extend", "move", "actions"],
  data: () => ({ expanded: false }),
  computed: {
    quote() {
      return this.summary.loading || this.summary.error
        ? null
        : this.summary.quote;
    },
    periodLabel() {
      return this.quote.periods
        .map((p) => {
          const days = periodLength(p);
          return days + (days === 1 ? " dag" : " dagar");
        })
        .join(" + ");
    },
  },
  methods: {
    showActions() {
      this.$refs.panel.close();
      this.$emit("actions");
    },
    open() {
      this.expanded = true;
      this.$refs.panel.showModal();
    },
  },
};
</script>
