<script setup>
import IconGlobe from "~icons/heroicons/globe-europe-africa";
import IconCheck from "~icons/heroicons/check";
import IconArrow from "~icons/heroicons/arrow-right";
</script>

<template>
  <section
    aria-label="Willys rikspaket"
    class="flex flex-wrap items-center gap-3 rounded-2xl border bg-linear-to-r from-emerald-500/10 to-transparent p-3 text-sm sm:px-4"
    :class="
      active
        ? 'border-emerald-500 ring-1 ring-emerald-500'
        : 'border-emerald-500/40'
    "
  >
    <div class="flex min-w-0 flex-1 items-center gap-3 max-sm:basis-full">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white"
      >
        <IconCheck v-if="active" aria-hidden="true" class="size-5 stroke-2" />
        <IconGlobe v-else aria-hidden="true" class="size-5 stroke-2" />
      </span>
      <div>
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <strong
            >Rikspaket ·
            {{
              customerSelection ? "Kundens Willys-urval" : "Alla Willys"
            }}</strong
          >
          <span
            class="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-emerald-200"
          >
            {{ count }} {{ count === 1 ? "butik" : "butiker" }}
          </span>
        </div>
        <p v-if="!active" class="mt-1 text-xs text-neutral-300">
          <template v-if="price"
            >Fast rikspris från
            <strong class="whitespace-nowrap">{{ price }}</strong> · </template
          >Välj 1–7 dagar, hela veckor eller enskilda dagar.
          <span v-if="replaces">Paketet ersätter ditt urval.</span>
        </p>
        <p v-else class="mt-1 text-xs text-emerald-200" role="status">
          Rikspaket valt<span v-if="canSelect">
            ·
            <button
              type="button"
              class="min-h-0 p-0 text-xs underline underline-offset-2"
              @click="$emit('individual')"
            >
              Byt till styckpris per butik
            </button>
          </span>
        </p>
      </div>
    </div>
    <button
      v-if="canSelect"
      type="button"
      class="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 max-sm:w-full"
      :aria-pressed="active"
      @click="$emit('toggle')"
    >
      {{ active ? "Avmarkera alla Willys" : "Välj alla Willys" }}
      <IconArrow v-if="!active" aria-hidden="true" class="size-4 stroke-2" />
    </button>
    <button
      v-else
      type="button"
      class="secondary px-3"
      @click="$emit('individual')"
    >
      Byt till styckpris per butik
    </button>
    <slot />
  </section>
</template>

<script>
export default {
  props: {
    count: Number,
    price: String,
    active: Boolean,
    customerSelection: Boolean,
    canSelect: Boolean,
    replaces: Boolean,
  },
  emits: ["toggle", "individual"],
};
</script>
