<template>
  <div
    v-if="hasSelection || saved || error"
    class="mb-6 flex flex-wrap items-center justify-between gap-3 rounded border border-white/20 px-4 py-3 text-sm print:hidden"
  >
    <div class="space-y-1">
      <p v-if="saved" class="font-medium" role="status">
        {{ current ? "Utkast sparat" : "Sparat utkast" }} ·
        {{
          new Date(saved.at).toLocaleString("sv-SE", {
            dateStyle: "short",
            timeStyle: "short",
          })
        }}
      </p>
      <p class="text-xs text-neutral-300">
        Ett utkast sparas i den här webbläsaren i 30 dagar, utan
        kontaktuppgifter.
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
  data: () => ({ saved: null, savedPayload: null, busy: false, error: "" }),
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
    current() {
      return this.matches && this.saved?.step === this.step;
    },
  },
  mounted() {
    try {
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
    async save() {
      this.busy = true;
      this.error = "";
      const { payload, step } = this;
      try {
        const draft = await this.request("draft", {
          ...payload,
          step,
          action: "save",
        });
        if (payload !== this.payload) return;
        const saved = { ...draft, step, at: Date.now() };
        localStorage.setItem(this.key, JSON.stringify(saved));
        this.saved = saved;
        this.savedPayload = JSON.stringify(payload);
      } catch {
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
