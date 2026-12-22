<template>
  <form class="space-y-3 text-sm print:hidden" @submit.prevent="send">
    <label class="block"
      >Kundens e-postadress
      <input
        v-model.trim="recipient"
        class="mt-1 w-full"
        type="email"
        required
        maxlength="254"
      />
    </label>
    <button
      class="white w-full px-3"
      :disabled="disabled || offer.busy || !recipient || sent"
    >
      {{ offer.busy ? "Skickar …" : "Skicka offert till kund" }}
    </button>
    <p v-if="sent" role="status">
      Offerten har skickats till {{ offer.sentTo }}.
    </p>
    <p v-if="offer.error" class="text-red-300" role="alert">
      {{ offer.error }}
    </p>
  </form>
</template>
<script>
export default {
  props: {
    request: Function,
    offer: Object,
    contact: Object,
    disabled: Boolean,
  },
  emits: ["reload"],
  data() {
    return { recipient: this.contact.email || "" };
  },
  computed: {
    sent() {
      return this.offer.sentTo && this.offer.sentTo === this.recipient;
    },
  },
  methods: {
    async send() {
      const { offer, recipient: email } = this;
      if (this.disabled || this.sent || offer.busy || !email) return;
      offer.error = "";
      offer.busy = true;
      try {
        await this.request("campaign", {
          action: "emailOffer",
          token: offer.token,
          revision: offer.revision,
          email,
        });
        offer.sentTo = email;
      } catch (e) {
        if (e.status === 401) this.$emit("reload");
        offer.error = e.data?.message || "Offerten kunde inte skickas.";
      } finally {
        offer.busy = false;
      }
    },
  },
};
</script>
