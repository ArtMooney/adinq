<template>
  <section class="hidden break-before-page text-left text-black print:block">
    <h2 class="h4">ADinQ:s allmänna villkor</h2>
    <p class="mb-4 text-xs">
      {{ termsVersion }} ·
      {{
        accepted
          ? "Godkända i samband med beställningen."
          : "Gäller vid avtal. Underlaget är inte bindande."
      }}
    </p>
    <div class="columns-2 gap-6 text-[8pt] leading-snug">
      <template v-for="([tag, line], i) in lines" :key="i">
        <h3
          v-if="tag === 'h4'"
          class="font-body mt-2 mb-1 break-after-avoid text-[9pt] font-semibold"
        >
          {{ line }}
        </h3>
        <p v-else class="mb-1">{{ line }}</p>
      </template>
    </div>
  </section>
</template>
<script>
import { lines, termsVersion } from "#shared/price-picker/terms.js";
export default {
  props: { accepted: Boolean },
  data: () => ({ lines, termsVersion }),
};
</script>
