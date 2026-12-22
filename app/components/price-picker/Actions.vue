<script setup>
import IconPdf from "~icons/heroicons/document-arrow-down";
</script>
<template>
  <div class="space-y-3 text-sm print:hidden">
    <button
      v-if="step < 3"
      type="button"
      class="secondary flex w-full items-center justify-center gap-2 px-2"
      :disabled="
        !payload.ids.length ||
        busy ||
        disabled ||
        (staff &&
          !offer &&
          (until === null || (until && (until < today || until > latest))))
      "
      @click="showProposal"
    >
      <IconPdf class="size-4 shrink-0" aria-hidden="true" />
      {{ offer ? "Visa offert" : "Visa prisförslag" }} eller spara PDF
    </button>
    <div
      v-if="partner"
      class="space-y-2 rounded border border-amber-400/40 p-3 text-amber-100"
    >
      <strong>Kontrollera ledigt utrymme hos Power Pictures</strong>
      <p class="text-xs">
        Frågan innehåller bara partnerplatser, period, filmlängd och din
        kontaktadress.
      </p>
      <button
        class="secondary w-full px-3"
        :disabled="disabled || busy"
        @click="run('partner')"
      >
        Fråga Power Pictures
      </button>
    </div>
    <details v-if="portal">
      <summary class="cursor-pointer">Skicka underlag till produktion</summary>
      <label class="mt-3 block"
        >Manus, röstönskemål eller materiallänk<textarea
          class="mt-1 w-full"
          v-model="script"
          maxlength="4000"
          rows="5"
        />
      </label>
      <button
        class="secondary w-full px-3"
        :disabled="disabled || busy || !script.trim()"
        @click="run('production')"
      >
        Skicka till ADinQ Produktion
      </button>
    </details>
    <template v-if="staff && payload.ids.length">
      <button
        class="secondary w-full px-3"
        :disabled="disabled"
        @click="$emit('internal')"
      >
        Visa intern säljarkalkyl
      </button>
      <details v-if="step === 3 || offer" :open="step === 3">
        <summary class="cursor-pointer font-semibold">Offert till kund</summary>
        <div class="mt-3 space-y-3">
          <p v-if="step === 3" class="text-xs text-neutral-300">
            Ange kundens företag, namn och e-post i kontaktformuläret. Offerten
            är ett prisförslag och skickas separat.
          </p>
          <p v-else class="text-xs text-neutral-300">
            Du kan skriva ut ett prisförslag eller spara en offert i säljpanelen
            ovan.
          </p>
          <p v-if="until">Offerten gäller t.o.m. {{ until }}</p>
          <p v-else class="text-xs text-amber-200">
            Ange giltighetsdatum i säljpanelen.
          </p>
          <button
            v-if="!offer"
            class="secondary w-full px-3"
            :disabled="
              busy ||
              disabled ||
              !canProceed ||
              !until ||
              until < today ||
              until > latest
            "
            @click="$emit('save')"
          >
            Spara och visa offert
          </button>
          <template v-else>
            <button
              v-if="step === 3"
              class="secondary w-full px-3"
              @click="preview"
            >
              Visa offert eller spara PDF
            </button>
            <button
              class="px-0 underline"
              @click="
                link = offer.url;
                copy(link);
              "
            >
              Kopiera kundlänk
            </button>
            <PricePickerOfferMail
              :offer="offer"
              :contact="contact"
              :request="request"
              :disabled="disabled || busy"
              @reload="$emit('reload')"
            />
          </template>
        </div>
      </details>
    </template>
    <template v-else-if="!staff">
      <button
        v-if="payload.ids.length"
        class="secondary w-full px-3"
        :disabled="busy || disabled"
        @click="run('share')"
      >
        Dela kampanjlänk
      </button>
    </template>
    <div v-if="link" class="space-y-2">
      <label class="block"
        >{{ offer ? "Offertlänk" : "Kampanjlänk"
        }}<input
          class="mt-1 w-full"
          :value="link"
          readonly
          @focus="$event.target.select()"
      /></label>
      <p class="text-xs text-neutral-300">
        {{
          offer
            ? "Alla med länken kan läsa offerten fram till giltighetsdatumet."
            : "Länken gäller i 30 dagar och innehåller enbart kampanjval. Priset räknas om när länken öppnas."
        }}
      </p>
      <button class="px-0 underline" @click="copy(link)">Kopiera länk</button>
      <form v-if="!staff" class="space-y-3" @submit.prevent="run('emailShare')">
        <label class="block"
          >Mejla kampanjlänken till
          <input
            v-model.trim="recipient"
            type="email"
            required
            maxlength="254"
            class="mt-1 w-full"
          />
        </label>
        <input
          v-model="website"
          class="hidden"
          name="website"
          tabindex="-1"
          autocomplete="off"
          aria-hidden="true"
        />
        <TurnstileChallenge
          action="price_picker"
          v-if="site"
          ref="shareChallenge"
          :site="site"
          @change="shareChallenge = $event"
        />
        <button
          class="secondary w-full px-3"
          :disabled="
            disabled || busy || !recipient || (!!site && !shareChallenge)
          "
        >
          Skicka kampanjlänk
        </button>
      </form>
    </div>
    <button
      v-if="payload.ids.length"
      class="px-0 underline"
      :disabled="disabled"
      @click="$emit('copy')"
    >
      Kopiera sammanställning
    </button>
    <p
      v-if="feedback"
      :role="failure ? 'alert' : 'status'"
      :class="failure ? 'text-red-300' : 'text-emerald-200'"
    >
      {{ feedback }}
    </p>
    <PricePickerSupport :staff="staff">
      <details v-if="!staff" @toggle="ask = $event.target.open">
        <summary class="cursor-pointer py-1 font-semibold">
          {{
            payload.ids.length
              ? "Skicka urval för rådgivning"
              : "Be om rådgivning"
          }}
        </summary>
        <PricePickerAdvice
          :active="ask"
          :site="site"
          :request="request"
          :disabled="busy || disabled"
          :payload="payload"
          :total="quote?.total"
          @reload="$emit('reload')"
        />
      </details>
    </PricePickerSupport>
  </div>
</template>
<script>
import { dateAt, epoch } from "#shared/price-picker/schedule.js";
export default {
  props: {
    request: Function,
    staff: Boolean,
    partner: Boolean,
    portal: Boolean,
    step: Number,
    until: String,
    offer: Object,
    contact: Object,
    site: String,
    disabled: Boolean,
    canProceed: Boolean,
    payload: Object,
    quote: Object,
  },
  emits: ["internal", "copy", "print", "proposal", "reload", "save"],
  data() {
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "Europe/Stockholm",
    });
    return {
      today,
      latest: dateAt(epoch(today) + 365),
      busy: false,
      feedback: "",
      failure: false,
      link: "",
      ask: false,
      recipient: "",
      shareChallenge: "",
      website: "",
      script: "",
    };
  },
  computed: {
    context() {
      return JSON.stringify([
        this.payload,
        this.quote?.total,
        this.until,
        this.contact?.company,
        this.contact?.name,
        this.offer?.token,
        this.offer?.revision,
      ]);
    },
  },
  watch: {
    context() {
      this.shareChallenge = "";
      this.link = "";
      this.feedback = "";
    },
  },
  methods: {
    showProposal() {
      if (this.offer) return this.preview();
      if (this.staff) return this.run("previewOffer");
      this.$emit("proposal");
    },
    preview() {
      this.$emit("print", {
        title: "Offert",
        text: this.offer.document,
        offer: this.offer,
      });
    },
    async copy(text) {
      try {
        await navigator.clipboard.writeText(text);
        this.feedback = "Länken har kopierats.";
        this.failure = false;
      } catch {
        this.feedback = "Markera och kopiera länken i fältet.";
        this.failure = true;
      }
    },
    async run(action) {
      if (this.busy || this.disabled) return;
      const context = this.context;
      this.busy = true;
      this.feedback = "";
      this.failure = false;
      try {
        const data = {
          ...this.payload,
          action,
          step: this.step,
          expectedTotal: this.quote?.total,
        };
        if (action === "emailShare")
          Object.assign(data, {
            email: this.recipient,
            challenge: this.shareChallenge,
            website: this.website,
          });
        if (action === "previewOffer")
          Object.assign(data, {
            company: this.contact?.company,
            name: this.contact?.name,
            until: this.until,
          });
        if (action === "production") data.script = this.script;
        const response = await this.request("campaign", data);
        if (context !== this.context) return;
        if (action === "previewOffer") {
          this.$emit("print", {
            title: "Preliminär offert",
            text: response.document,
            offer: response,
          });
          return;
        }
        if (response.url) this.link = response.url;
        if (action === "production") this.script = "";
        this.feedback = {
          share: "Kampanjlänken är klar.",
          emailShare: "Kampanjlänken har skickats.",
          partner: "Förfrågan har skickats till Power Pictures.",
          production: "Underlaget har skickats till produktion.",
        }[action];
      } catch (error) {
        if (error.status === 401) this.$emit("reload");
        this.failure = true;
        this.feedback =
          error.data?.message || "Kunde inte utföra åtgärden. Försök igen.";
      } finally {
        if (action === "emailShare") this.$refs.shareChallenge?.reset();
        this.busy = false;
      }
    },
  },
};
</script>
