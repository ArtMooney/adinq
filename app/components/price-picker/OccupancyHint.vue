<script setup>
const hintId = useId();
</script>

<template>
  <span
    tabindex="0"
    :aria-describedby="position ? hintId : undefined"
    @mouseenter="show"
    @mouseleave="hide"
    @focus="show"
    @blur="hide"
  >
    <slot />
    <Teleport v-if="position" to="body">
      <span
        :id="hintId"
        role="tooltip"
        :style="position"
        :class="{ '-translate-y-full': above }"
        class="pointer-events-none fixed z-50 w-max max-w-[min(18rem,calc(100vw-2rem))] rounded-md border border-white/20 bg-neutral-950 px-3 py-2 text-xs leading-relaxed text-white shadow-lg print:hidden"
      >
        {{ text }}
      </span>
    </Teleport>
  </span>
</template>

<script>
export default {
  props: { text: { type: String, required: true } },
  data: () => ({ position: null, above: false }),
  beforeUnmount() {
    if (this.position) this.hide();
  },
  methods: {
    show(event) {
      if (this.position) return;
      const rect = event.currentTarget.getBoundingClientRect();
      this.above = rect.top >= 120;
      this.position = {
        right: `clamp(1rem, 100vw - ${rect.right}px, 100vw - 19rem)`,
        top: `${this.above ? rect.top - 6 : rect.bottom + 6}px`,
      };
      window.addEventListener("scroll", this.hide, true);
      window.addEventListener("resize", this.hide);
      window.addEventListener("keydown", this.onKeydown);
    },
    onKeydown(event) {
      if (event.key === "Escape") this.hide();
    },
    hide() {
      this.position = null;
      window.removeEventListener("scroll", this.hide, true);
      window.removeEventListener("resize", this.hide);
      window.removeEventListener("keydown", this.onKeydown);
    },
  },
};
</script>
