<template>
  <button
    type="button"
    class="px-0 text-xs underline"
    aria-haspopup="dialog"
    @click="
      open = true;
      $refs.help.showModal();
    "
  >
    Hjälp
  </button>
  <dialog
    ref="help"
    aria-labelledby="picker-help-title"
    class="office:text-(--ink) fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,28rem)] overflow-auto rounded bg-neutral-900 p-5 text-left text-sm text-white backdrop:bg-black/70"
    @close="open = false"
  >
    <div class="mb-4 flex items-center justify-between gap-2">
      <h2 class="h5 mb-0" id="picker-help-title">Behöver du hjälp?</h2>
      <button type="button" class="px-0 underline" @click="$refs.help.close()">
        Stäng
      </button>
    </div>
    <p>
      Kontakta ADinQ Support eller vår produktionsavdelning om du har frågor om
      kampanjer eller material.
    </p>
    <p class="mt-3">
      Ring
      <a class="font-semibold underline" href="tel:0337222400">033-722 24 00</a>
      vardagar 08.00–17.00.
    </p>
    <PricePickerAdvice
      v-if="open && !preview"
      :request="request"
      :site="site"
      @reload="$emit('reload')"
    />
  </dialog>
</template>
<script>
export default {
  props: { request: Function, site: String, preview: Boolean },
  emits: ["reload"],
  data: () => ({ open: false }),
};
</script>
