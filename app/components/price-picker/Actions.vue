<template>
  <div class="space-y-4 border-t border-white/20 pt-4 text-sm print:hidden">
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
    <template v-if="staff">
      <button
        class="secondary w-full px-3"
        :disabled="disabled"
        @click="$emit('internal')"
      >
        Visa intern säljarkalkyl
      </button>
      <details :open="step === 3">
        <summary class="cursor-pointer font-semibold">Offert till kund</summary>
        <div class="mt-3 space-y-3">
          <p v-if="step === 3" class="text-xs text-neutral-300">
            Ange kundens företag, namn och e-post i kontaktformuläret. Offerten
            är ett prisförslag och skickas separat.
          </p>
          <p v-else class="text-xs text-neutral-300">
            Du kan skriva ut ett prisförslag redan nu. I kontaktsteget kan du
            skapa en delningslänk och skicka offerten till kunden.
          </p>
          <PricePickerDateField
            :model-value="until"
            @update:model-value="$emit('update:until', $event)"
            :min="today"
            :max="latest"
            label="Giltig till och med"
          />
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="secondary px-3"
              v-for="days in [14, 30]"
              :key="days"
              @click="setUntil(days)"
            >
              +{{ days }} dagar
            </button>
            <button type="button" class="px-1 underline" @click="setUntil(0)">
              Rensa
            </button>
          </div>
          <p v-if="step === 3 && !until" class="text-xs text-amber-200">
            Välj ett giltighetsdatum för att skapa en delningsbar offert.
          </p>
          <button
            v-if="step < 3"
            class="secondary w-full px-3"
            :disabled="
              busy ||
              disabled ||
              until === null ||
              (until && (until < today || until > latest))
            "
            @click="run('previewOffer')"
          >
            Visa preliminär offert eller spara PDF
          </button>
          <button
            v-else-if="!offer"
            class="secondary w-full px-3"
            :disabled="
              busy ||
              disabled ||
              !canProceed ||
              !until ||
              until < today ||
              until > latest
            "
            @click="run('offer')"
          >
            Skapa offertunderlag
          </button>
          <template v-else>
            <button class="secondary w-full px-3" @click="preview">
              Visa offert eller spara PDF
            </button>
            <button
              class="px-0 underline"
              @click="
                offer = null;
                link = '';
                feedback = '';
              "
            >
              Redigera underlag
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
    <template v-else>
      <button
        v-if="payload.ids.length"
        class="secondary w-full px-3"
        :disabled="busy || disabled"
        @click="run('share')"
      >
        Dela kampanjlänk
      </button>
      <details
        @toggle="
          ask = $event.target.open;
          challenge = '';
        "
      >
        <summary class="cursor-pointer font-semibold">
          Vill du ha hjälp med ditt urval?
        </summary>
        <a class="mt-3 block underline" href="tel:0337222400"
          >Ring oss på 033-722 24 00</a
        >
        <form class="mt-3 space-y-3" @submit.prevent="run('advice')">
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
          <PricePickerChallenge
            v-if="ask && site"
            ref="challenge"
            :site="site"
            @change="challenge = $event"
          />
          <button
            class="secondary w-full px-3"
            :disabled="disabled || busy || (!!site && !challenge)"
          >
            {{
              payload.ids.length
                ? "Skicka urval för rådgivning"
                : "Be om rådgivning"
            }}
          </button>
        </form>
      </details>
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
        <PricePickerChallenge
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
  </div>
</template>
<script>
import { dateAt, epoch } from "#shared/price-picker/schedule.js";
export default {
  props: {
    request: Function,
    staff: Boolean,
    sellerPhone: String,
    partner: Boolean,
    portal: Boolean,
    step: Number,
    until: String,
    contact: Object,
    site: String,
    disabled: Boolean,
    canProceed: Boolean,
    payload: Object,
    quote: Object,
  },
  emits: ["internal", "copy", "print", "reload", "update:until"],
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
      offer: null,
      ask: false,
      name: "",
      email: "",
      recipient: "",
      question: "",
      shareChallenge: "",
      website: "",
      challenge: "",
      script: "",
    };
  },
  computed: {
    context() {
      return JSON.stringify([
        this.payload,
        this.quote?.total,
        this.sellerPhone,
        this.until,
        this.contact?.company,
        this.contact?.name,
      ]);
    },
  },
  watch: {
    context() {
      this.offer = null;
      this.shareChallenge = "";
      this.link = "";
      this.feedback = "";
    },
  },
  methods: {
    setUntil(days) {
      this.$emit("update:until", days ? dateAt(epoch(this.today) + days) : "");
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
        if (action === "advice")
          Object.assign(data, {
            name: this.name,
            question: this.question,
            email: this.email,
            challenge: this.challenge,
            website: this.website,
          });
        if (action === "offer" || action === "previewOffer")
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
        if (action === "offer") {
          this.offer = response;
          this.preview();
        }
        if (action === "production") this.script = "";
        this.feedback = {
          share: "Kampanjlänken är klar.",
          offer: "Underlaget är klart. Du kan nu skicka offerten.",
          emailShare: "Kampanjlänken har skickats.",
          advice: "Ditt urval har skickats till ADinQ.",
          partner: "Förfrågan har skickats till Power Pictures.",
          production: "Underlaget har skickats till produktion.",
        }[action];
      } catch (error) {
        if (error.status === 401) this.$emit("reload");
        this.failure = true;
        this.feedback =
          error.data?.message || "Kunde inte utföra åtgärden. Försök igen.";
      } finally {
        if (action === "advice") this.$refs.challenge?.reset();
        if (action === "emailShare") this.$refs.shareChallenge?.reset();
        this.busy = false;
      }
    },
  },
};
</script>
