<script setup>
import IconTv from "~icons/heroicons/tv";
import IconScreen from "~icons/heroicons/computer-desktop";
import IconMoon from "~icons/heroicons/moon";
import IconSun from "~icons/heroicons/sun";
import IconEye from "~icons/heroicons/eye";
import IconPlus from "~icons/heroicons/plus";
import IconCopy from "~icons/heroicons/link";
</script>
<template>
  <header
    class="top-0 z-40 mb-4 bg-(--paper) shadow-[0_1px_0_var(--line),0_0_0_100vmax_var(--paper)] [clip-path:inset(0_-100vmax_-1px)] sm:sticky print:hidden"
  >
    <div class="flex min-h-16 flex-wrap items-center gap-2 py-2 sm:gap-3">
      <NuxtLink to="/" aria-label="ADinQ startsida" class="h-8 w-25 shrink-0">
        <img
          v-if="dark"
          src="~/assets/images/adinq-office-dark.webp"
          alt="ADinQ"
          class="h-auto w-full"
          width="100"
          height="31"
        />
        <img
          v-else
          src="~/assets/images/adinq-office.webp"
          alt="ADinQ"
          class="h-auto w-full"
          width="100"
          height="31"
        />
      </NuxtLink>
      <div class="mr-auto border-l border-(--line) pl-3">
        <strong class="block text-sm">Bokningsportal</strong>
        <span class="text-xs text-neutral-300"
          >{{ identity.role === "admin" ? "Administratör" : "Säljare" }} ·
          {{ identity.name }}</span
        >
      </div>
      <div
        class="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-between"
      >
        <button
          v-if="flow && !receipt"
          class="secondary hidden items-center gap-2 px-3 md:flex"
          @click="openTools"
        >
          <span
            v-if="changed"
            class="size-2 rounded-full bg-amber-500"
            aria-label="Osparade ändringar"
          />
          {{ active?.ref || "Offertverktyg" }}
        </button>
        <slot />
        <button
          class="secondary p-2"
          :aria-label="dark ? 'Ljust tema' : 'Mörkt tema'"
          :title="dark ? 'Ljust tema' : 'Mörkt tema'"
          @click="$emit('theme')"
        >
          <IconSun v-if="dark" class="size-4" /><IconMoon
            v-else
            class="size-4"
          />
        </button>
        <PricePickerLogin
          :identity="identity"
          :request="request"
          compact
          @change="$emit('session')"
        />
      </div>
    </div>
  </header>
  <section
    ref="tools"
    v-if="!receipt"
    class="office-tools mb-4 scroll-mt-2 rounded-2xl border border-[#263650] bg-linear-115 from-[#101a2d] to-[#1e2c43] p-3 text-xs shadow-[0_4px_10px_#0f172a10] sm:scroll-mt-20 sm:px-4 sm:py-3.5 print:hidden"
  >
    <div class="flex flex-wrap items-center gap-2">
      <p v-if="!flow" class="mr-auto text-sm font-medium">
        Välkommen, {{ identity.name }}
      </p>
      <div v-else class="mr-auto flex flex-wrap items-center gap-1.5">
        <button
          v-for="c in choices"
          :key="c.flow"
          :aria-pressed="flow === c.flow"
          class="flex items-center gap-2 px-3 hover:bg-slate-700 aria-pressed:bg-slate-700 aria-pressed:text-rose-200"
          :disabled="busy"
          @click="flow !== c.flow && $emit('switch', c.flow)"
        >
          <IconTv v-if="c.flow === 'butikstv'" class="size-4" /><IconScreen
            v-else
            class="size-4"
          />
          {{ c.title }}
        </button>
      </div>
      <PricePickerSavedOffers
        :request="request"
        :money="money"
        :admin="identity.role === 'admin'"
        :has-changes="hasChanges"
        :disabled="busy"
        @reload="$emit('session')"
        @load="$emit('load', $event)"
        @remove="$emit('remove', $event)"
      />
      <button
        v-if="flow"
        class="secondary flex items-center gap-2 px-3"
        :disabled="busy"
        @click="$emit('preview')"
      >
        <IconEye class="size-4" /> Kundvy
      </button>
      <button
        v-if="flow"
        class="white flex items-center gap-2 px-3"
        :disabled="busy"
        @click="$emit('new')"
      >
        <IconPlus class="size-4" /> Ny kundoffert
      </button>
    </div>
    <details
      v-if="flow"
      :open="expanded"
      @toggle="expanded = $event.target.open"
    >
      <summary class="mt-3 cursor-pointer font-semibold">
        Offert och prisinställningar
        <span v-if="active">· {{ active.ref }}</span>
      </summary>
      <div
        class="mt-3 grid grid-cols-1 items-end gap-3 border-t border-(--line) pt-2.5"
        :class="
          campaigns.length
            ? 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_11rem] min-[84rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_12rem_auto]'
            : 'sm:grid-cols-[minmax(0,1fr)_11rem] lg:grid-cols-[minmax(0,1fr)_12rem_auto]'
        "
      >
        <label v-if="campaigns.length" class="mb-0 min-w-0">
          Kampanj
          <select
            class="mt-1"
            :value="campaignId || ''"
            @change="changeCampaign($event.target)"
            aria-label="Kampanj"
          >
            <option value="">Ingen kampanj</option>
            <option v-for="c in campaigns" :key="c.id" :value="c.id">
              {{ c.name }}
            </option>
          </select>
        </label>
        <label class="mb-0 min-w-0">
          <span class="mb-1 block">Internt offertnamn</span>
          <input
            :value="title"
            @input="$emit('update:title', $event.target.value)"
            class="w-full"
            :placeholder="
              active?.title || (company || 'Offert ' + today) + ' · löpnummer'
            "
            maxlength="160"
          />
        </label>
        <PricePickerDateField
          ref="validity"
          class="[&>div]:mt-1"
          :model-value="until"
          @update:model-value="$emit('update:until', $event)"
          :min="today"
          :max="latest"
          label="Offert giltig t.o.m."
        />
        <div
          class="flex flex-wrap items-center gap-2"
          :class="
            campaigns.length
              ? 'sm:max-[84rem]:col-span-full sm:max-[84rem]:justify-end'
              : 'sm:max-lg:col-span-full'
          "
        >
          <div
            class="flex gap-1"
            role="group"
            aria-label="Snabbval för offertens giltighet"
          >
            <button
              type="button"
              class="secondary px-2"
              v-for="days in [14, 30]"
              :key="days"
              @click="setUntil(days)"
            >
              +{{ days }} dagar
            </button>
            <button type="button" class="px-1 underline" @click="setUntil(0)">
              Rensa
            </button>
          </div>
          <button
            class="white px-3"
            :disabled="!canSave || busy"
            @click="$emit('save', false)"
          >
            Spara ny offert
          </button>
          <button
            v-if="active"
            class="secondary px-3"
            :disabled="!canSave || busy || !changed"
            @click="$emit('save', true)"
          >
            Uppdatera aktiv
          </button>
        </div>
      </div>
      <div v-if="active" class="mt-2 flex flex-wrap items-center gap-3">
        <strong>{{ active.ref }}</strong>
        <span v-if="changed" class="text-amber-200">Ändringar ej sparade</span>
        <button v-else class="px-0 underline" @click="$emit('show')">
          Visa offert
        </button>
        <button
          v-if="!changed"
          class="flex items-center gap-1 px-0 underline"
          @click="copy"
        >
          <IconCopy class="size-4" />{{
            copied ? "Länken kopierad" : "Kopiera kundlänk"
          }}
        </button>
        <button
          class="px-0 underline"
          :disabled="busy"
          @click="$emit('detach')"
        >
          Släpp aktiv offert
        </button>
        <input
          v-if="manual && !changed"
          class="w-full"
          readonly
          :value="active.url"
          aria-label="Kundlänk"
          @focus="$event.target.select()"
        />
      </div>
      <p v-if="error" role="alert" class="mt-2 text-red-200">{{ error }}</p>
      <p v-else-if="message" role="status" class="mt-2 text-emerald-200">
        {{ message }}
      </p>
      <slot name="controls" />
    </details>
  </section>
</template>
<script>
import { dateAt, epoch } from "#shared/price-picker/schedule.js";
export default {
  props: {
    campaigns: Array,
    campaignId: String,
    identity: Object,
    request: Function,
    money: Function,
    flow: String,
    choices: Array,
    dark: Boolean,
    receipt: Boolean,
    busy: Boolean,
    hasChanges: Boolean,
    canSave: Boolean,
    active: Object,
    changed: Boolean,
    title: String,
    company: String,
    until: String,
    error: String,
    message: String,
  },
  emits: [
    "campaign",
    "theme",
    "session",
    "new",
    "switch",
    "load",
    "remove",
    "preview",
    "save",
    "show",
    "detach",
    "update:title",
    "update:until",
  ],
  data() {
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "Europe/Stockholm",
    });
    return {
      today,
      expanded:
        import.meta.client && window.matchMedia("(min-width: 768px)").matches,
      latest: dateAt(epoch(today) + 365),
      copied: false,
      manual: false,
    };
  },
  watch: {
    active() {
      this.copied = this.manual = false;
    },
    error(value) {
      if (value) this.openTools();
    },
    message(value) {
      if (value) this.expanded = true;
    },
  },
  methods: {
    setUntil(days) {
      // Använd samma val som kalendern så att Rensa även tar bort ogiltig text.
      this.$refs.validity.pick(days ? dateAt(epoch(this.today) + days) : "");
    },
    openTools() {
      this.expanded = true;
      this.$nextTick(() =>
        this.$refs.tools?.scrollIntoView({ block: "start" }),
      );
    },
    async changeCampaign(input) {
      this.$emit("campaign", input.value);
      await this.$nextTick();
      input.value = this.campaignId || "";
    },
    async copy() {
      try {
        await navigator.clipboard.writeText(this.active.url);
        this.copied = true;
      } catch {
        this.manual = true;
      }
    },
  },
};
</script>
