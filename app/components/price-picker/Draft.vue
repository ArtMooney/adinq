<template>
  <div
    v-if="hasSelection || saved || error"
    class="office:border-(--line) office:mb-4 office:rounded-[0.875rem] office:bg-(--paper) office:py-2 mb-6 flex flex-wrap items-center justify-between gap-3 rounded border border-white/20 px-4 py-3 text-sm print:hidden"
  >
    <div
      class="space-y-1"
      :class="{
        'office:flex office:flex-wrap office:items-center office:gap-x-4 office:space-y-0':
          hasSelection,
      }"
    >
      <p v-if="saved" class="font-medium" role="status">
        {{ current ? "Utkast sparat" : "Sparat utkast" }} ·
        {{
          new Date(saved.at).toLocaleString("sv-SE", {
            dateStyle: "short",
            timeStyle: "short",
          })
        }}
      </p>
      <p
        class="text-xs text-neutral-300"
        :class="{ 'office:hidden': hasSelection }"
      >
        Ett utkast sparas i den här webbläsaren i 30 dagar, utan
        kontaktuppgifter.
      </p>
      <label
        v-if="hasSelection"
        class="office:my-0 mt-2 flex items-center gap-2 text-xs"
      >
        <input v-model="automatic" type="checkbox" @change="preference" />Spara
        ändringar automatiskt
      </label>
      <p
        v-if="hasSelection && saved && !savedPayload"
        class="text-xs text-amber-200"
      >
        Du har ett äldre utkast. Uppdatera det manuellt för att ersätta det.
      </p>
      <p v-if="error" role="alert" class="text-red-300">{{ error }}</p>
    </div>
    <div class="flex flex-wrap gap-3">
      <button
        v-if="hasSelection"
        class="secondary px-3 py-2"
        :disabled="busy || disabled || current"
        @click="save"
      >
        {{ saved ? "Uppdatera utkast" : "Spara utkast" }}
      </button>
      <button
        v-else-if="saved"
        class="white px-3 py-2"
        :disabled="busy"
        @click="restore"
      >
        Återställ utkast
      </button>
      <button
        v-if="saved"
        class="px-0 py-2 underline"
        :disabled="busy"
        @click="remove"
      >
        Radera utkast
      </button>
    </div>
  </div>
</template>

<script>
export default {
  props: {
    draftKey: String,
    payload: Object,
    step: Number,
    request: Function,
    disabled: Boolean,
  },
  emits: ["restore"],
  data: () => ({
    saved: null,
    savedPayload: null,
    busy: false,
    error: "",
    automatic: true,
    timer: null,
    revision: 0,
    paused: false,
  }),
  computed: {
    key() {
      return "adinq.prisvaljare.v1." + (this.draftKey || "customer");
    },
    hasSelection() {
      return this.payload.ids.length > 0;
    },
    matches() {
      return this.savedPayload === JSON.stringify(this.payload);
    },
    pending() {
      return (
        this.hasSelection &&
        !this.disabled &&
        !this.current &&
        this.automatic &&
        !this.paused &&
        (!this.saved || this.savedPayload) &&
        !this.busy
      );
    },
    current() {
      return this.matches && this.saved?.step === this.step;
    },
  },
  watch: {
    pending: "schedule",
    step: "schedule",
    payload() {
      this.paused = false;
      this.schedule();
    },
  },
  beforeUnmount() {
    this.revision++;
    clearTimeout(this.timer);
  },
  mounted() {
    try {
      this.automatic = localStorage.getItem(this.key + ".auto") !== "off";
      const saved = JSON.parse(localStorage.getItem(this.key));
      if (
        saved?.expires > Date.now() &&
        typeof saved.token === "string" &&
        Number.isFinite(saved.at)
      )
        this.saved = saved;
      else if (saved) localStorage.removeItem(this.key);
    } catch {
      this.error = "Det gick inte att läsa utkast i den här webbläsaren.";
    }
  },
  methods: {
    schedule() {
      clearTimeout(this.timer);
      if (this.pending)
        this.timer = setTimeout(() => {
          if (this.pending) this.save();
        }, 1000);
    },
    preference() {
      try {
        localStorage.setItem(this.key + ".auto", this.automatic ? "on" : "off");
      } catch {}
      this.paused = false;
      this.schedule();
    },
    async save() {
      if (this.busy || this.disabled) return;
      const revision = ++this.revision;
      this.busy = true;
      this.error = "";
      const { payload, step } = this;
      try {
        const draft = await this.request("draft", {
          ...payload,
          step,
          action: "save",
        });
        if (payload !== this.payload || revision !== this.revision) return;
        const saved = { ...draft, step, at: Date.now() };
        localStorage.setItem(this.key, JSON.stringify(saved));
        this.saved = saved;
        this.savedPayload = JSON.stringify(payload);
      } catch {
        this.paused = true;
        this.error =
          "Utkastet kunde inte sparas. Kontrollera anslutningen och att webbläsaren tillåter lagring.";
      } finally {
        this.busy = false;
      }
    },
    async restore() {
      this.busy = true;
      this.error = "";
      try {
        const draft = await this.request("draft", {
          action: "restore",
          token: this.saved.token,
        });
        if (this.hasSelection) return;
        this.$emit("restore", draft);
        await this.$nextTick();
        this.savedPayload = JSON.stringify(this.payload);
      } catch (error) {
        this.error =
          error.status === 400
            ? "Utkastet har gått ut eller innehåller val som inte längre är tillgängliga. Starta en ny kampanj."
            : "Kunde inte hämta utkastet. Försök igen.";
      } finally {
        this.busy = false;
      }
    },
    remove() {
      this.revision++;
      clearTimeout(this.timer);
      this.paused = true;
      try {
        localStorage.removeItem(this.key);
        this.saved = null;
        this.savedPayload = null;
        this.error = "";
      } catch {
        this.error = "Det gick inte att radera utkastet.";
      }
    },
  },
};
</script>
