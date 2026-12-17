<script setup>
import IconMap from "~icons/heroicons/map";

const { imageBaseUrl } = useRuntimeConfig().public;
const chainLogos = new Map([
  ["Willys", `${imageBaseUrl}/pins/willys.png`],
  ["ICA", `${imageBaseUrl}/pins/ica.png`],
  ["Coop", `${imageBaseUrl}/pins/coop.png`],
  ["Hemköp", `${imageBaseUrl}/pins/hemkop.png`],
]);
</script>

<template>
  <div class="space-y-4 text-sm">
    <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
      <label class="col-span-2 mb-0 md:col-span-1">
        Sök plats
        <input
          v-model.trim="search"
          type="search"
          aria-label="Sök på ort, namn eller adress"
          placeholder="Sök på ort, namn eller adress"
          class="mt-1 w-full min-w-0 placeholder:text-neutral-400"
          @keydown.enter.prevent
        />
      </label>
      <label
        v-for="field in ['chain', 'region']"
        :key="field"
        class="mb-0 min-w-0"
      >
        {{
          field === "region" ? "Region" : flow === "butikstv" ? "Kedja" : "Typ"
        }}
        <select
          v-model="filters[field]"
          class="mt-1 w-full min-w-0 truncate bg-neutral-900 pr-10"
          :aria-label="labels[field]"
        >
          <option value="">{{ labels[field] }}</option>
          <option v-for="value in options[field]" :key="value">
            {{ value }}
          </option>
        </select>
      </label>
      <label class="mb-0 min-w-0">
        Nära ort
        <select
          v-model="city"
          class="mt-1 w-full truncate bg-neutral-900 pr-10"
          @change="changeCity"
        >
          <option value="">Alla orter</option>
          <option v-for="name in cities" :key="name">{{ name }}</option>
        </select>
      </label>
      <label class="mb-0 min-w-0">
        Radie
        <select
          v-model="radius"
          :disabled="!city"
          class="mt-1 w-full bg-neutral-900 disabled:opacity-60"
        >
          <option v-if="!city" :value="0">Välj ort</option>
          <option v-for="km in [10, 25, 50, 100]" :key="km" :value="km">
            {{ km }} km
          </option>
        </select>
      </label>
      <label class="col-span-2 mb-0 min-w-0 md:col-span-1">
        Sortera efter
        <select
          v-model="sort"
          class="mt-1 w-full truncate bg-neutral-900 pr-10"
        >
          <option v-if="city" value="distance">Närmast först</option>
          <option value="city">Ort A–Ö</option>
          <option value="name">Namn A–Ö</option>
          <option value="footfall">Högst räckvidd</option>
          <option value="screens">Flest skärmar</option>
        </select>
      </label>
    </div>
    <p v-if="city" class="text-xs text-neutral-300">
      Avståndet räknas från platsernas mittpunkt i {{ city }}. Platser utan
      kartposition ingår inte.
      <button
        class="px-1 py-0 underline"
        @click="
          city = '';
          changeCity();
        "
      >
        Rensa radie
      </button>
    </p>

    <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
      <span aria-live="polite">
        {{ filtered.length }}
        {{ filtered.length === 1 ? "träff" : "träffar" }} · {{ selected.size }}
        {{ selected.size === 1 ? "vald" : "valda" }}
      </span>
      <label class="mb-0 flex cursor-pointer items-center gap-2">
        <input
          v-model="onlySelected"
          type="checkbox"
          class="focus-visible:ring-2"
        />
        Visa bara valda
      </label>
      <button
        type="button"
        class="secondary flex items-center gap-2 px-4 py-2 sm:ml-auto"
        :aria-expanded="showMap"
        @click="showMap = !showMap"
      >
        <IconMap aria-hidden="true" class="size-5" />
        {{ showMap ? "Dölj karta" : "Visa karta" }}
      </button>
    </div>

    <div
      v-if="showMap && markers.length"
      class="isolate h-80 overflow-hidden rounded"
    >
      <LMap
        ref="map"
        :use-global-leaflet="false"
        :options="{ scrollWheelZoom: false }"
        @ready="fitMap"
      >
        <LTileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          :max-zoom="19"
        />
        <LCircleMarker
          v-for="store in markers"
          :key="store.id"
          :lat-lng="[store.lat, store.lng]"
          :radius="selected.has(store.id) ? 11 : 8"
          color="white"
          :weight="2"
          :fill-color="selected.has(store.id) ? '#15803d' : '#e44b50'"
          :fill-opacity="1"
          @click="toggle([store])"
        >
          <LTooltip>{{ store.name }}</LTooltip>
        </LCircleMarker>
      </LMap>
    </div>
    <p v-else-if="showMap && filtered.length">Inga träffar har kartposition.</p>

    <div
      v-if="filtered.length"
      class="overflow-hidden rounded border border-white/20"
    >
      <button
        type="button"
        class="w-full rounded-none bg-neutral-800 px-4 text-left font-semibold hover:bg-neutral-700"
        @click="toggle(filtered)"
      >
        {{ allSelected ? "Avmarkera alla träffar" : "Välj alla träffar" }}
      </button>
      <ul
        ref="results"
        class="max-h-96 divide-y divide-white/15 overflow-y-auto"
      >
        <li
          v-for="store in filtered"
          :key="store.id"
          class="flex items-center hover:bg-white/5"
          :class="{ 'bg-white/10': selected.has(store.id) }"
        >
          <label
            class="mb-0 grid min-w-0 flex-1 cursor-pointer grid-cols-[auto_1fr] items-center gap-x-3 p-4 sm:grid-cols-[auto_1fr_auto]"
          >
            <input
              type="checkbox"
              class="row-span-2 focus-visible:ring-2 sm:row-span-1"
              :checked="selected.has(store.id)"
              @change="toggle([store])"
            />
            <span class="min-w-0 flex-1">
              <strong class="flex items-center gap-2 font-medium">
                {{ store.name }}
                <!-- Show only the circular logo at the top of the map pin. -->
                <img
                  v-if="flow === 'butikstv' && chainLogos.has(store.chain)"
                  :src="chainLogos.get(store.chain)"
                  alt=""
                  width="20"
                  height="20"
                  class="size-5 shrink-0 rounded-full object-cover object-top"
                  @error="$event.target.hidden = true"
                />
              </strong>
              <span class="text-xs text-neutral-300">
                {{ store.address || store.city }}
                <span v-if="city">
                  · {{ Math.round(distances.get(store.id)) }} km</span
                >
              </span>
              <span
                v-if="store.footfall"
                class="block text-xs text-neutral-300"
              >
                {{ store.footfall.toLocaleString("sv-SE") }}
                {{
                  store.mediaType === "storbild_led" ||
                  store.mediaType === "storbild_offert"
                    ? "passager"
                    : "besök"
                }}/vecka
                <span v-if="store.dailyVisitors">
                  · {{ store.dailyVisitors.toLocaleString("sv-SE") }}/dag</span
                >
              </span>
            </span>
            <span
              class="flex flex-wrap items-center gap-2 text-xs text-neutral-300 sm:justify-end"
            >
              <span>
                <template v-if="store.doubleSided"
                  >1 dubbelsidig skärm</template
                >
                <template v-else>
                  {{ store.screens }}
                  {{ store.screens === 1 ? "skärm" : "skärmar" }}
                </template>
                <span v-if="store.maxSeconds"> · {{ store.maxSeconds }} s</span>
              </span>
              <PricePickerOccupancyBadge
                v-if="occupancy"
                :row="occupancy.rows[store.id]"
              />
            </span>
          </label>
          <button
            v-if="flow === 'storbild' && store.photo"
            type="button"
            class="mr-3 p-0"
            :aria-label="`Visa bild på ${store.name}`"
            @click="showPhoto(store)"
          >
            <NuxtImg
              :src="store.photo"
              width="144"
              height="96"
              fit="cover"
              alt=""
              loading="lazy"
              class="h-12 w-18 rounded object-cover"
            />
          </button>
        </li>
      </ul>
    </div>
    <p v-else class="rounded bg-neutral-800 p-6 text-center">
      {{
        onlySelected && !selected.size
          ? "Du har inte valt några platser än."
          : "Inga platser matchar din sökning."
      }}
    </p>

    <p v-if="occupancy" class="text-xs text-neutral-300 print:hidden">
      Dagens beläggning · Uppdaterad {{ occupancy.updatedAt.slice(0, 10) }}.
      Rött betyder att kampanjen skulle överskrida 100 % under vald period.
    </p>
    <dialog
      ref="photo"
      class="m-auto w-2xl max-w-[94vw] rounded bg-neutral-900 p-4 text-white backdrop:bg-black/80"
      :aria-label="preview?.name"
      @close="preview = null"
    >
      <template v-if="preview">
        <div class="mb-3 flex items-center justify-between gap-3">
          <strong>{{ preview.name }}</strong>
          <button
            class="secondary px-4 py-2"
            type="button"
            @click="$refs.photo.close()"
          >
            Stäng
          </button>
        </div>
        <NuxtImg
          :src="preview.photo"
          width="1250"
          :alt="preview.name"
          class="max-h-[55vh] w-full object-contain"
        />
        <p class="my-2 text-neutral-300">
          {{
            [preview.screenSize, preview.resolution].filter(Boolean).join(" · ")
          }}
        </p>
        <p>{{ preview.description }}</p>
        <p v-if="preview.materialSpecNote" class="mt-2 text-sm">
          {{ preview.materialSpecNote }}
        </p>
      </template>
    </dialog>
  </div>
</template>

<script>
import { hasPosition } from "~/utils/occupancy.js";
import {
  cityDistances,
  filterLocations,
} from "~/utils/pricePickerLocations.js";

export default {
  props: {
    occupancy: Object,
    stores: { type: Array, required: true },
    flow: { type: String, required: true },
    modelValue: { type: Array, required: true },
  },
  emits: ["update:modelValue"],

  data() {
    return {
      search: "",
      filters: { chain: "", region: "" },
      sort: "city",
      city: "",
      radius: 0,
      onlySelected: false,
      showMap: false,
      preview: null,
    };
  },

  computed: {
    labels() {
      return {
        chain: this.flow === "butikstv" ? "Alla kedjor" : "Alla typer",
        region: "Alla regioner",
      };
    },
    options() {
      const values = (field) =>
        [
          ...new Set(this.stores.map((store) => store[field]).filter(Boolean)),
        ].sort((a, b) => a.localeCompare(b, "sv"));
      return { chain: values("chain"), region: values("region") };
    },
    selected() {
      return new Set(this.modelValue);
    },
    cities() {
      return [
        ...new Set(
          this.stores
            .filter(hasPosition)
            .map((s) => s.city)
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b, "sv"));
    },
    distances() {
      return cityDistances(this.stores, this.city);
    },
    filtered() {
      return filterLocations(this.stores, {
        ...this.filters,
        search: this.search,
        sort: this.sort,
        selected: this.onlySelected ? this.selected : null,
        distances: this.distances,
        radius: this.radius,
      });
    },
    allSelected() {
      return this.filtered.every((store) => this.selected.has(store.id));
    },
    markers() {
      return this.filtered.filter(hasPosition);
    },
  },

  watch: {
    markers: "fitMap",
    filtered() {
      if (this.$refs.results) this.$refs.results.scrollTop = 0;
    },
  },

  methods: {
    changeCity() {
      this.radius = this.city ? this.radius || 25 : 0;
      this.sort = this.city ? "distance" : "city";
    },
    async showPhoto(store) {
      this.preview = store;
      await this.$nextTick();
      this.$refs.photo.showModal();
    },
    toggle(stores) {
      const next = new Set(this.selected);
      const remove = stores.every((store) => next.has(store.id));
      for (const { id } of stores) remove ? next.delete(id) : next.add(id);
      this.$emit("update:modelValue", [...next]);
    },
    fitMap() {
      if (!this.markers.length) return;
      this.$refs.map?.leafletObject?.fitBounds(
        this.markers.map((store) => [store.lat, store.lng]),
        { padding: [20, 20], maxZoom: 14, animate: false },
      );
    },
  },
};
</script>
