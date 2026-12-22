<template>
  <div class="mt-3 flex flex-wrap gap-3 text-sm print:hidden">
    <button
      v-for="film in films"
      :key="film.url"
      type="button"
      class="p-0 text-left underline underline-offset-4"
      @click="show(film)"
    >
      {{ film.title }}
    </button>
    <dialog
      ref="player"
      aria-label="Film om Portalen"
      class="office:text-(--ink) fixed inset-0 m-auto w-[min(94vw,48rem)] rounded bg-neutral-900 p-4 text-white backdrop:bg-black/70"
      @close="current = null"
    >
      <template v-if="current">
        <header class="mb-3 flex items-center justify-between gap-3">
          <h3 class="font-body mb-0 text-base font-semibold">
            {{ current.title }}
          </h3>
          <button
            type="button"
            class="secondary px-3"
            @click="$refs.player.close()"
          >
            Stäng
          </button>
        </header>
        <p v-if="option" class="mb-3">
          {{ option.name }} · {{ price }} · {{ option.days }} arbetsdagar
        </p>
        <iframe
          class="aspect-video w-full bg-black"
          :src="current.url"
          :title="current.title"
          referrerpolicy="no-referrer"
          allowfullscreen
        ></iframe>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
          <a
            :href="current.url"
            class="underline"
            target="_blank"
            rel="noopener noreferrer"
            >Öppna filmen i ny flik</a
          >
          <button
            v-if="option"
            class="white px-4"
            type="button"
            :disabled="count >= option.maxCount"
            @click="select"
          >
            {{
              count >= option.maxCount
                ? "Maxantal valt"
                : count
                  ? "Lägg till ett paket till"
                  : "Lägg till Portalen"
            }}
          </button>
        </div>
      </template>
    </dialog>
  </div>
</template>
<script>
import { portalGuide } from "#shared/price-picker/document.js";
export default {
  props: { option: Object, count: Number, price: String },
  emits: ["select"],
  data: () => ({
    films: [
      {
        title: "Vad är Portalen? (1 min)",
        url: "https://qcard.adinq.se/?i=1795387002",
      },
      {
        title: "Användarguide (4 min)",
        url: portalGuide,
      },
    ],
    current: null,
  }),
  methods: {
    show(film) {
      this.current = film;
      this.$nextTick(() => this.$refs.player?.showModal());
    },
    select() {
      if (this.count < this.option.maxCount) this.$emit("select");
      this.$refs.player.close();
    },
  },
};
</script>
