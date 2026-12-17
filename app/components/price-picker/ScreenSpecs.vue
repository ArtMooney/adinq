<template>
  <div class="text-sm">
    <h2 class="h5">Materialkrav per plats</h2>
    <ul class="divide-y divide-white/15">
      <li v-for="store in stores" :key="store.id" class="space-y-1 py-3">
        <p class="font-medium">{{ store.name }}</p>
        <p v-if="showViews && store.totalViewsPerDay" class="text-neutral-300">
          {{ viewsPerDay(store).toLocaleString("sv-SE") }} visningar per dag
        </p>
        <p class="text-neutral-300">
          <span v-if="store.resolution">{{ store.resolution }} px · </span>
          <span
            v-if="
              !store.supportsMotion &&
              !store.materialSpecNote?.startsWith('Endast stillbild')
            "
            >Endast stillbild ·
          </span>
          {{ store.stillFormat || "jpg, png" }}
          <span v-if="store.supportsMotion && store.motionFormat">
            · {{ store.motionFormat }}</span
          >
        </p>
        <p v-if="store.materialSpecNote">{{ store.materialSpecNote }}</p>
      </li>
    </ul>
  </div>
</template>

<script>
export default {
  props: {
    stores: Array,
    showViews: Boolean,
    halfSov: Boolean,
  },
  methods: {
    viewsPerDay(store) {
      return this.halfSov && store.mediaType === "storbild_led"
        ? Math.round(store.totalViewsPerDay / 2)
        : store.totalViewsPerDay;
    },
  },
};
</script>
