<script setup>
import IconLock from "~icons/heroicons/lock-closed";
</script>
<template>
  <div class="text-sm print:hidden">
    <button
      v-if="identity.role === 'customer'"
      class="transparent mx-auto flex items-center gap-2 px-2 text-neutral-300"
      @click="$refs.login.showModal()"
    >
      <IconLock class="size-4" /> Intern inloggning
    </button>
    <div v-else class="flex flex-wrap items-center justify-center gap-3">
      <span v-if="!compact"
        >{{ identity.name }} ·
        {{ identity.role === "admin" ? "Administratör" : "Säljare" }}</span
      >
      <button
        class="secondary px-3 py-2"
        :disabled="busy"
        @click="submit('logout')"
      >
        Logga ut
      </button>
    </div>
    <p v-if="error && identity.role !== 'customer'" role="alert">{{ error }}</p>
    <dialog
      ref="login"
      class="office:text-(--ink) m-auto w-md max-w-[94vw] rounded bg-neutral-900 p-6 text-white backdrop:bg-black/80"
      aria-labelledby="login-title"
      @close="reset"
    >
      <h2 id="login-title" class="h4">Intern inloggning</h2>
      <form
        class="space-y-5"
        @submit.prevent="submit(requested ? 'login' : 'request')"
      >
        <label
          >E-postadress
          <input
            v-model.trim="email"
            required
            type="email"
            autocomplete="email"
            class="mt-2 w-full"
            :disabled="requested"
          />
        </label>
        <template v-if="requested">
          <p>
            Om du har behörighet får du en kod via mejl. Koden gäller i tio
            minuter.
          </p>
          <label
            >Engångskod<input
              ref="code"
              v-model.trim="code"
              class="mt-2 w-full"
              required
              maxlength="12"
              autocomplete="one-time-code"
          /></label>
          <button type="button" class="p-0 underline" @click="reset">
            Byt e-postadress
          </button>
        </template>
        <p v-if="error" role="alert" class="text-red-300">{{ error }}</p>
        <div class="flex justify-between gap-3">
          <button
            type="button"
            class="transparent px-3"
            @click="$refs.login.close()"
          >
            Avbryt
          </button>
          <button class="white" :disabled="busy">
            {{ requested ? "Logga in" : "Skicka kod" }}
          </button>
        </div>
      </form>
    </dialog>
  </div>
</template>

<script>
export default {
  props: {
    compact: Boolean,
    identity: { type: Object, required: true },
    request: { type: Function, required: true },
  },
  emits: ["change"],
  data: () => ({
    email: "",
    code: "",
    error: "",
    busy: false,
    requested: false,
  }),
  methods: {
    reset() {
      this.requested = false;
      this.code = "";
      this.error = "";
    },
    async submit(action) {
      this.error = "";
      this.busy = true;
      try {
        await this.request("session", {
          action,
          email: this.email,
          code: this.code,
        });
        if (action === "request") {
          this.requested = true;
          await this.$nextTick();
          this.$refs.code.focus();
        } else {
          this.$refs.login.close();
          this.$emit("change");
        }
      } catch {
        this.error =
          action === "login"
            ? "Felaktig eller utgången kod."
            : "Något gick fel. Försök igen.";
      } finally {
        this.busy = false;
      }
    },
  },
};
</script>
