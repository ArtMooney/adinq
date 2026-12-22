<template>
  <details
    class="office:border-(--line) col-span-full rounded border border-white/25 p-4 text-sm"
  >
    <summary class="cursor-pointer font-semibold">
      ADinQ:s allmänna villkor
    </summary>
    <div class="my-4 max-h-80 space-y-3 overflow-auto pr-3">
      <p
        v-for="([tag, line], i) in lines"
        :key="i"
        :class="tag === 'h4' ? 'pt-2 font-semibold' : ''"
      >
        {{ line }}
      </p>
    </div>
    <button
      type="button"
      class="secondary px-3"
      @click="
        $emit('print', {
          title: 'ADinQ:s allmänna villkor',
          text: termsText,
          terms: true,
        })
      "
    >
      Skriv ut eller spara villkoren som PDF
    </button>
  </details>
</template>
<script>
import { lines, termsText } from "#shared/price-picker/terms.js";
export default { emits: ["print"], data: () => ({ lines, termsText }) };
</script>
