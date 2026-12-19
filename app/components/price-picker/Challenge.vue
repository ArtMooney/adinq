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
  props: { site: String },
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
        if (!this.$refs.slot || this.id != null) return;
        this.id = api.render(this.$refs.slot, {
          // Non-Interactive is selected on the Cloudflare widget for this sitekey.
          sitekey: this.site,
          appearance: "always",
          execution: "render",
          size: this.size,
          language: "sv",
          action: "price_picker",
          callback: (token) => {
            this.failed = false;
            this.$emit("change", token);
          },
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
