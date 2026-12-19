<template>
  <form class="mt-3 space-y-3" @submit.prevent="send">
    <label class="block"
      >Ditt namn<input
        class="mt-1 w-full"
        v-model.trim="name"
        required
        maxlength="100"
    /></label>
    <label class="block"
      >Din e-postadress<input
        class="mt-1 w-full"
        type="email"
        v-model.trim="email"
        required
        maxlength="254"
    /></label>
    <label class="block"
      >Vad vill du ha hjälp med? (valfritt)
      <input
        v-model.trim="question"
        class="mt-1 w-full"
        maxlength="500"
        placeholder="Till exempel en annan sändningsperiod"
      />
    </label>
    <input
      v-model="website"
      type="text"
      name="website"
      class="hidden"
      autocomplete="off"
      tabindex="-1"
      aria-hidden="true"
    />
    <TurnstileChallenge
      action="price_picker"
      v-if="active && site"
      ref="challenge"
      :site="site"
      @change="challenge = $event"
    />
    <button
      class="secondary w-full px-3"
      :disabled="disabled || busy || (!!site && !challenge)"
    >
      {{
        payload?.ids.length ? "Skicka urval för rådgivning" : "Be om rådgivning"
      }}
    </button>
    <p
      v-if="feedback"
      :role="failure ? 'alert' : 'status'"
      :class="failure ? 'text-red-300' : 'text-emerald-200'"
    >
      {{ feedback }}
    </p>
  </form>
</template>

<script>
export default {
  props: {
    active: { type: Boolean, default: true },
    site: String,
    request: Function,
    disabled: Boolean,
    payload: Object,
    total: Number,
  },
  emits: ["reload"],
  data: () => ({
    name: "",
    email: "",
    question: "",
    website: "",
    challenge: "",
    busy: false,
    failure: false,
    feedback: "",
  }),
  watch: {
    active() {
      this.challenge = "";
    },
    payload() {
      this.feedback = "";
    },
  },
  methods: {
    async send() {
      if (
        this.busy ||
        this.disabled ||
        !this.active ||
        (this.site && !this.challenge)
      )
        return;
      this.busy = true;
      this.feedback = "";
      this.failure = false;
      const payload = this.payload;
      try {
        await this.request("campaign", {
          ...payload,
          action: "advice",
          expectedTotal: this.total,
          name: this.name,
          email: this.email,
          question: this.question,
          challenge: this.challenge,
          website: this.website,
        });
        if (this.payload === payload)
          this.feedback = payload?.ids.length
            ? "Ditt urval har skickats till ADinQ."
            : "Din fråga har skickats till ADinQ.";
      } catch (error) {
        if (error.status === 401) this.$emit("reload");
        this.failure = true;
        this.feedback =
          error.data?.message || "Kunde inte skicka frågan. Försök igen.";
      } finally {
        this.$refs.challenge?.reset();
        this.busy = false;
      }
    },
  },
};
</script>
