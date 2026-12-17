<template>
  <span class="block">
    <span v-if="store.broadcastHours" class="block"
      >Sändningstid · {{ store.broadcastHours }}</span
    >
    <span v-if="store.totalViewsPerDay" class="block">
      {{ dailyViews(store, selection).toLocaleString("sv-SE") }}
      visningar/dag
    </span>
    <span v-if="store.minViewsPerScreen" class="block">
      Minst
      {{
        dailyViews(store, selection, "minViewsPerScreen").toLocaleString(
          "sv-SE",
        )
      }}
      visningar per skärm och dag
    </span>
    <span v-if="store.fromPrice" class="block font-medium print:hidden">
      Från {{ store.fromPrice.toLocaleString("sv-SE") }} kr/{{
        store.timeUnit?.toLowerCase()
      }}
    </span>
    <span v-if="store.maxLoopAds" class="block print:hidden">
      Högst {{ store.maxLoopAds }} annonser per slinga ·
      {{ store.sellableSlots }} säljbara platser
    </span>
  </span>
</template>
<script>
import { dailyViews } from "#shared/price-picker/schedule.js";
export default {
  props: { store: Object, halfSov: Boolean, shares: Object },
  computed: {
    selection() {
      return { halfSov: this.halfSov, shares: this.shares };
    },
  },
  methods: { dailyViews },
};
</script>
