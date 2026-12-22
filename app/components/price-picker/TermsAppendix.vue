<template>
  <section
    class="text-left"
    :class="
      standalone
        ? 'text-sm'
        : 'hidden text-black print:block print:break-before-page'
    "
  >
    <h2 v-if="!standalone" class="h4">ADinQ:s allmänna villkor</h2>
    <p class="mb-4 text-xs print:mb-[5pt] print:text-[8pt]">
      {{ termsVersion }}
      <template v-if="!standalone">
        ·
        {{
          accepted
            ? "Godkända i samband med beställningen."
            : "Gäller vid avtal. Underlaget är inte bindande."
        }}</template
      >
    </p>
    <div
      class="print:columns-2 print:[orphans:2] print:[widows:2]"
      :class="
        standalone
          ? 'space-y-3 print:gap-[16pt] print:space-y-[5pt] print:text-[10pt] print:leading-[1.35]'
          : 'print:gap-[13pt] print:text-[8pt] print:leading-[1.18]'
      "
    >
      <template v-for="([tag, line], i) in lines" :key="i">
        <h3
          v-if="tag === 'h4'"
          class="font-body mt-2 mb-1 break-after-avoid font-semibold print:font-[Arial,sans-serif] print:font-bold"
          :class="
            standalone
              ? 'text-base print:mt-[8pt] print:mb-[2pt] print:text-[11pt]'
              : 'print:mt-[4pt] print:mb-[1pt] print:text-[8.5pt]'
          "
        >
          {{ line }}
        </h3>
        <p
          v-else
          class="mb-1"
          :class="standalone ? 'print:mb-[5pt]' : 'print:mb-[2pt]'"
        >
          {{ line }}
        </p>
      </template>
    </div>
  </section>
</template>
<script>
import { lines, termsVersion } from "#shared/price-picker/terms.js";
export default {
  props: { accepted: Boolean, standalone: Boolean },
  data: () => ({ lines, termsVersion }),
};
</script>
