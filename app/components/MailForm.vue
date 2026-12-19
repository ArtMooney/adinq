<template>
  <form
    method="post"
    class="flex flex-col items-stretch justify-start gap-4"
    @submit.prevent="send"
  >
    <slot />
    <TurnstileChallenge
      v-if="site"
      ref="turnstile"
      :site="site"
      :action="action"
      @change="challenge = $event"
    />
    <div class="flex justify-start pt-8">
      <button
        type="submit"
        class="white text-black! disabled:cursor-wait disabled:opacity-60"
        :disabled="busy || (!!site && !challenge)"
      >
        {{ busy ? "Skickar …" : "Skicka" }}
      </button>
    </div>
    <p v-if="error" role="alert" class="bg-red-800 p-4">{{ error }}</p>
    <slot name="notice" />
  </form>
</template>

<script>
import { emailValidator } from "~/utils/emailValidator.js";

export default {
  props: {
    action: { type: String, required: true },
  },
  emits: ["sent"],
  data() {
    const config = useRuntimeConfig().public;
    return {
      site: config.turnstileSite,
      userName: config.userName,
      userPass: config.userPass,
      challenge: "",
      busy: false,
      error: "",
    };
  },
  methods: {
    async send(event) {
      if (this.busy || (this.site && !this.challenge)) return;
      const form = event.currentTarget;
      if (!emailValidator(form)) {
        this.error = "Kontrollera att e-postadressen är korrekt.";
        return;
      }

      const body = new FormData(form);
      body.set("pageuri", window.location.href);
      body.set("pagename", document.title);
      if (this.site) body.set("challenge", this.challenge);
      this.busy = true;
      this.error = "";
      try {
        await $fetch("/api/" + this.action, {
          method: "POST",
          headers: {
            Authorization: "Basic " + btoa(this.userName + ":" + this.userPass),
          },
          body,
        });
        this.$emit("sent");
        if (this.action === "contact")
          this.$router.push({ hash: "#kontakta-oss" });
      } catch (error) {
        this.error =
          ([400, 429].includes(error.status) && error.data?.message) ||
          "Det gick inte att skicka formuläret. Försök igen.";
        this.$refs.turnstile?.reset();
      } finally {
        this.busy = false;
      }
    },
  },
};
</script>
