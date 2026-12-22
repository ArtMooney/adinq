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
  <div class="office:space-y-2 space-y-4 text-sm">
    <div
      class="office:gap-2.5 office:text-xs office:min-[85rem]:grid-cols-[1.55fr_repeat(5,minmax(0,1fr))] grid grid-cols-2 gap-3 md:grid-cols-3"
    >
      <label class="col-span-2 mb-0 md:col-span-1">
        Sök plats
        <input
          v-model.trim="search"
          type="search"
          aria-label="Sök på ort, namn eller adress"
          placeholder="Ort, namn eller adress"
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
          ref="city"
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
          @change="changeRadius"
          class="mt-1 w-full bg-neutral-900 disabled:opacity-60"
        >
          <option :value="0">Ingen radie</option>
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
      <button type="button" class="px-0 underline" @click="resetFilters">
        Återställ filter
      </button>
      <button
        v-if="showMap && markers.length"
        type="button"
        class="px-0 underline"
        @click="resetMap"
      >
        Återställ kartvy
      </button>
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
        <!-- OSM kräver Referer. Dela bara sajtens ursprung, även på offertlänkar. -->
        <LTileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          :options="{ referrerPolicy: 'strict-origin' }"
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
        >
          <LTooltip>{{ store.name }}</LTooltip>
          <LPopup>
            <div class="w-50 text-sm leading-5 text-neutral-900">
              <div class="mb-1 text-xs font-medium text-red-800">
                {{
                  store.mediaType === "butikstv"
                    ? store.chain
                    : store.mediaType === "golftv"
                      ? "Inomhusskärm"
                      : "Storbild"
                }}
              </div>
              <strong>{{ store.name }}</strong><br />
              <span
                v-if="store.internal || store.hasCommission"
                class="block text-xs font-medium text-amber-900"
              >
                {{ staffLabels(store) }}
              </span>
              {{ [store.address, store.city].filter(Boolean).join(", ") }}<br />
              {{
                store.doubleSided
                  ? "1 dubbelsidig skärm"
                  : store.screens +
                    (store.screens === 1 ? " skärm" : " skärmar")
              }}
              <span v-if="store.resolution"> · {{ store.resolution }} px</span>
              <span v-if="store.maxSeconds">
                · {{ flow === "butikstv" ? "Max " : ""
                }}{{ store.maxSeconds }} s</span
              >
              <PricePickerScreenFacts
                v-if="flow === 'storbild'"
                :store="store"
                :half-sov="halfSov && selected.has(store.id)"
                :shares="shares"
              />
              <span v-if="store.footfall || store.dailyVisitors"
                ><br />
                {{
                  (store.footfall || store.dailyVisitors).toLocaleString(
                    "sv-SE",
                  )
                }}
                {{
                  store.mediaType.startsWith("storbild_")
                    ? "passager"
                    : "besök"
                }}/{{ store.footfall ? "vecka" : "dag" }}
              </span>
              <div class="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  class="office:text-(--ink) rounded bg-neutral-900 px-3 py-2 text-xs text-white"
                  :aria-pressed="selected.has(store.id)"
                  @click.stop="toggle([store])"
                >
                  {{
                    selected.has(store.id)
                      ? "Ta bort från kampanjen"
                      : "Välj plats"
                  }}
                </button>
                <button
                  v-if="store.photo"
                  type="button"
                  class="p-0 text-xs underline"
                  @click.stop="showPhoto(store)"
                >
                  Visa bild
                </button>
              </div>
            </div>
          </LPopup>
        </LCircleMarker>
      </LMap>
    </div>
    <p v-else-if="showMap && filtered.length">Inga träffar har kartposition.</p>

    <div class="flex flex-wrap items-center gap-x-5 gap-y-1">
      <button
        type="button"
        class="px-0 py-2 underline disabled:opacity-50"
        :disabled="selected.size === stores.length"
        @click="
          $emit(
            'update:modelValue',
            stores.map((store) => store.id),
          )
        "
      >
        Välj alla ({{ stores.length }})
      </button>
      <button
        type="button"
        class="px-0 py-2 underline disabled:opacity-50"
        :disabled="!selected.size"
        @click="$emit('update:modelValue', [])"
      >
        Avmarkera alla
      </button>
      <button
        v-if="filtered.length && filtered.length < stores.length"
        type="button"
        class="secondary px-3 py-2"
        @click="toggle(filtered)"
      >
        {{ allSelected ? "Avmarkera alla träffar" : "Välj alla träffar" }}
      </button>
    </div>
    <div
      v-if="filtered.length"
      class="office:border-(--line) office:rounded-none office:border-0 overflow-hidden rounded border border-white/20"
    >
      <ul
        ref="results"
        class="office:divide-(--line) office:grid office:max-h-150 office:grid-cols-1 office:gap-2 office:divide-y-0 office:p-1 office:sm:grid-cols-2 office:xl:grid-cols-3 max-h-96 divide-y divide-white/15 overflow-y-auto"
      >
        <li
          v-for="store in filtered"
          :key="store.id"
          class="office:items-start office:rounded-xl office:border office:border-(--line) office:wrap-anywhere office:hover:border-(--muted) office:hover:bg-(--tint) office:has-checked:border-(--action) office:has-checked:bg-(--selection) flex items-center hover:bg-white/5"
          :class="{ 'bg-white/10': selected.has(store.id) }"
        >
          <label
            class="office:grid-cols-[auto_minmax(0,1fr)] office:items-start office:self-stretch office:gap-x-2.5 office:gap-y-1.5 office:p-3 mb-0 grid min-w-0 flex-1 cursor-pointer grid-cols-[auto_1fr] items-center gap-x-3 p-4 sm:grid-cols-[auto_1fr_auto]"
          >
            <input
              type="checkbox"
              class="office:mt-0.5 row-span-2 focus-visible:ring-2 sm:row-span-1"
              :checked="selected.has(store.id)"
              @change="toggle([store])"
            />
            <span class="min-w-0 flex-1">
              <strong
                class="office:font-semibold flex items-center gap-2 font-medium"
              >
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
              <span
                v-if="store.internal || store.hasCommission"
                class="mt-1 block w-fit rounded border border-amber-400/40 px-2 py-0.5 text-xs font-medium text-amber-200 print:hidden"
                >{{ staffLabels(store) }}</span
              >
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
              class="office:col-start-2 office:justify-start flex flex-wrap items-center gap-2 text-xs text-neutral-300 sm:justify-end"
            >
              <span>
                <template v-if="store.doubleSided"
                  >1 dubbelsidig skärm</template
                >
                <template v-else>
                  {{ store.screens }}
                  {{ store.screens === 1 ? "skärm" : "skärmar" }}
                </template>
                <span v-if="store.maxSeconds">
                  · {{ flow === "butikstv" ? "Max " : ""
                  }}{{ store.maxSeconds }} s</span
                >
                <PricePickerScreenFacts
                  v-if="flow === 'storbild'"
                  :store="store"
                  :half-sov="halfSov && selected.has(store.id)"
                  :shares="shares"
                />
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
            class="office:mt-1 mr-3 p-0"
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
      class="office:text-(--ink) m-auto w-2xl max-w-[94vw] rounded bg-neutral-900 p-4 text-white backdrop:bg-black/80"
      :aria-label="preview?.name"
      @keydown.left.prevent="previousPhoto(-1)"
      @keydown.right.prevent="previousPhoto(1)"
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
        <div class="my-4 flex flex-wrap items-center justify-between gap-2">
          <button
            v-if="photos.length > 1"
            class="secondary px-3"
            @click="previousPhoto(-1)"
          >
            Föregående
          </button>
          <button class="white px-4" @click="toggle([preview])">
            {{ selected.has(preview.id) ? "Ta bort skylt" : "Välj skylt" }}
          </button>
          <button
            v-if="photos.length > 1"
            class="secondary px-3"
            @click="previousPhoto(1)"
          >
            Nästa bild
          </button>
        </div>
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
    halfSov: Boolean,
    shares: Object,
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
        radius: this.city ? this.radius : 0,
      });
    },
    photos() {
      return this.filtered.filter((s) => s.photo);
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
    staffLabels(store) {
      return [
        store.internal && "Intern plats",
        store.hasCommission && "Provision",
      ]
        .filter(Boolean)
        .join(" · ");
    },
    previousPhoto(delta) {
      const pictures = this.photos;
      const pos = pictures.findIndex((s) => s.id === this.preview?.id);
      if (pictures.length)
        this.preview =
          pictures[(pos + delta + pictures.length) % pictures.length];
    },
    resetFilters() {
      this.search = "";
      this.filters = { chain: "", region: "" };
      this.onlySelected = false;
      this.city = "";
      this.changeCity();
    },
    changeRadius() {
      if (!this.radius) this.city = "";
      if (this.radius && !this.city) {
        this.city =
          this.stores.find(
            (s) => this.selected.has(s.id) && s.city && hasPosition(s),
          )?.city || "";
        if (!this.city) {
          this.$refs.city.focus();
          return;
        }
      }
      this.changeCity();
    },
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
    resetMap() {
      this.$refs.map?.leafletObject?.setView([62, 15], 5);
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
