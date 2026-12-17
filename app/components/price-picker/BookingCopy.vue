<template>
  <div v-if="token" class="space-y-2 text-sm print:hidden">
    <button
      v-if="!message"
      class="px-0 underline"
      :disabled="busy"
      @click="copy"
    >
      {{ busy ? "Skickar …" : "Skicka en extra kopia till ADinQ" }}
    </button>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-else class="text-xs">
      Du kan skicka en extra kopia inom tio minuter. Det görs ingen ny
      beställning.
    </p>
  </div>
</template>
<script>
export default {
  props: { token: String, request: Function },
  data: () => ({ busy: false, message: "" }),
  methods: {
    async copy() {
      if (this.busy || this.message) return;
      this.busy = true;
      try {
        await this.request("booking", { action: "copy", token: this.token });
        this.message = "En extra kopia har skickats till ADinQ.";
      } catch {
        this.message =
          "Den extra kopian kunde inte bekräftas. Originalet är redan mottaget.";
      } finally {
        this.busy = false;
      }
    },
  },
};
</script>
