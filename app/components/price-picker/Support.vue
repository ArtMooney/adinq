<script setup>
import IconChat from "~icons/heroicons/chat-bubble-left-right";
import IconPhone from "~icons/heroicons/phone";
import IconEmail from "~icons/heroicons/envelope";
import IconArrow from "~icons/heroicons/arrow-up-right";
</script>
<template>
  <section
    class="office:border-(--line) office:bg-(--tint) space-y-2 rounded-xl border border-white/15 bg-white/5 p-3 text-xs"
  >
    <div class="flex items-start gap-2">
      <span
        class="office:bg-(--paper) office:text-(--selected-ink) rounded-xl bg-rose-400/10 p-2 text-rose-200"
      >
        <IconChat class="size-4" aria-hidden="true" />
      </span>
      <div>
        <strong>{{
          staff ? "Hjälp med kampanjen" : "Vill du ha hjälp med upplägget?"
        }}</strong>
        <p class="mt-1 leading-relaxed text-neutral-300">
          {{
            staff
              ? "Kontakta ADinQ Support vid frågor om material eller bokning."
              : "Våra mediasäljare hjälper dig att välja platser och period."
          }}
        </p>
      </div>
    </div>
    <a
      v-if="company.phone"
      :href="'tel:' + company.phone.replace(/[^+0-9]/g, '')"
      class="office:border-(--line) office:bg-(--paper) flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2.5 font-semibold hover:underline"
    >
      <IconPhone
        class="office:text-(--selected-ink) size-4 shrink-0 text-rose-200"
        aria-hidden="true"
      />
      Ring oss på {{ company.phone }}
      <IconArrow
        class="ml-auto size-3.5 shrink-0 text-neutral-300"
        aria-hidden="true"
      />
    </a>
    <a
      v-if="company.email"
      :href="'mailto:' + company.email"
      class="office:border-(--line) office:bg-(--paper) flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2.5 font-semibold wrap-anywhere hover:underline"
    >
      <IconEmail
        class="office:text-(--selected-ink) size-4 shrink-0 text-rose-200"
        aria-hidden="true"
      />
      Mejla {{ company.email }}
      <IconArrow
        class="ml-auto size-3.5 shrink-0 text-neutral-300"
        aria-hidden="true"
      />
    </a>
    <NuxtLink
      v-if="!company.phone && !company.email"
      class="block underline"
      to="/kontakta-oss"
      >Kontakta ADinQ</NuxtLink
    >
    <slot />
    <div
      class="office:border-(--line) flex flex-wrap justify-between gap-x-1 border-t border-white/15 pt-2 text-[10px] text-neutral-300"
    >
      <span>Borås och Eskilstuna</span>
      <span>Vardagar 08.00–17.00</span>
    </div>
  </section>
</template>
<script>
import { useStaticContentStore } from "~/stores/static-content.js";

export default {
  props: { staff: Boolean },
  computed: {
    company() {
      return (
        useStaticContentStore().getContentByTitle("component - CompanyInfo")
          .content || {}
      );
    },
  },
};
</script>
