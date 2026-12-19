<template>
  <div v-if="site" class="col-span-full min-w-0">
    <div ref="slot"></div>
    <p v-if="failed" class="text-red-300" role="alert">
      Säkerhetskontrollen kunde inte slutföras.
      <button class="underline" type="button" @click="load">Försök igen</button>
    </p>
  </div>
</template>
<script>
let loader;
function ready() {
  if (window.turnstile?.render) return Promise.resolve(window.turnstile);
  if (!loader)
    loader = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      const fail = () => {
        loader = null;
        script.remove();
        reject();
      };
      // Async scripts must use the load event instead of turnstile.ready().
      script.onload = () => {
        if (window.turnstile?.render) resolve(window.turnstile);
        else fail();
      };
      script.onerror = fail;
      document.head.appendChild(script);
    });
  return loader;
}
export default {
  props: {
    site: { type: String, required: true },
    action: { type: String, required: true },
  },
  emits: ["change"],
  data: () => ({ id: null, size: null, failed: false }),
  mounted() {
    if (!this.$refs.slot) return;
    this.observer = new ResizeObserver(([entry]) => {
      const { width } = entry.contentRect;
      if (!width) return;
      // Turnstile's flexible widget needs at least 300 px, even in the sidebar.
      const size = width < 300 ? "compact" : "flexible";
      if (size === this.size) return;
      this.size = size;
      this.load();
    });
    this.observer.observe(this.$refs.slot);
  },
  activated() {
    if (this.$refs.slot) this.observer?.observe(this.$refs.slot);
  },
  deactivated() {
    this.observer?.disconnect();
    this.size = null;
    this.remove();
    this.$emit("change", "");
  },
  beforeUnmount() {
    this.observer?.disconnect();
    this.remove();
  },
  methods: {
    remove() {
      if (this.id != null) window.turnstile.remove(this.id);
      this.id = null;
    },
    async load() {
      if (!this.site) return;
      this.failed = false;
      this.$emit("change", "");
      this.remove();
      try {
        const api = await ready();
        if (!this.$refs.slot || !this.size || this.id != null) return;
        this.id = api.render(this.$refs.slot, {
          sitekey: this.site,
          appearance: "interaction-only",
          "response-field": false,
          execution: "render",
          size: this.size,
          language: "sv",
          action: this.action,
          callback: (token) => {
            this.failed = false;
            this.$emit("change", token);
          },
          "timeout-callback": () => this.$emit("change", ""),
          "expired-callback": () => this.$emit("change", ""),
          "error-callback": () => {
            this.failed = true;
            this.$emit("change", "");
            return true;
          },
        });
      } catch {
        this.failed = true;
      }
    },
    reset() {
      this.$emit("change", "");
      if (this.id != null) window.turnstile.reset(this.id);
    },
  },
};
</script>
