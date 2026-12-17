<template>
  <form
    class="grid gap-4 text-sm sm:grid-cols-2"
    @submit.prevent="
      !preview &&
      !disabled &&
      (!site || form.challenge) &&
      !orgIssue &&
      $emit('submit', {
        ...form,
        termsVersion: binding ? termsVersion : undefined,
      })
    "
  >
    <div v-if="saved && !preview" class="col-span-full flex flex-wrap gap-4">
      <button type="button" class="secondary px-3" @click="restore">
        Fyll i sparade företagsuppgifter
      </button>
      <button type="button" class="px-0 underline" @click="forget">
        Radera sparade uppgifter
      </button>
    </div>
    <label v-for="field in fields" :key="field.key" class="min-w-0">
      {{ field.label }}
      <input
        v-model.trim="form[field.key]"
        class="mt-2 w-full"
        :autocomplete="field.autocomplete || 'off'"
        :type="field.type || 'text'"
        :required="!['reference', 'popularName'].includes(field.key)"
        @blur="blurField(field.key)"
        :aria-invalid="field.key === 'orgNr' && orgIssue ? 'true' : undefined"
        :inputmode="field.key === 'orgNr' ? 'numeric' : undefined"
        :maxlength="field.max || 254"
      />
      <span
        v-if="field.key === 'orgNr' && form.orgNr"
        aria-live="polite"
        class="mt-1 block text-xs"
        :class="
          orgIssue
            ? 'text-red-300'
            : orgDigits
              ? 'text-emerald-200'
              : 'text-neutral-300'
        "
      >
        {{
          orgDigits
            ? "Kontrollsiffran stämmer."
            : orgIssue
              ? "Kontrollera organisationsnumret och dess kontrollsiffra."
              : "Ange 10 siffror."
        }}
      </span>
    </label>
    <div v-if="!preview" class="col-span-full">
      <button type="button" class="px-0 py-2 underline" @click="save">
        Spara företagsuppgifterna för nästa gång
      </button>
      <p class="text-xs text-neutral-300">
        Sparas krypterat i 30 dagar på den här enheten. Använd bara på en privat
        enhet.
      </p>
      <p v-if="message" role="status">{{ message }}</p>
    </div>
    <label
      >Betalningsintervall
      <select
        v-model="form.payment"
        @change="chosenPayment = form.payment"
        class="mt-2 bg-neutral-900"
        required
      >
        <option v-for="value in payments" :key="value">{{ value }}</option>
      </select>
    </label>
    <label class="col-span-full"
      >Meddelande (valfritt)
      <textarea
        v-model.trim="form.notes"
        class="mt-2 w-full"
        maxlength="2000"
      />
    </label>
    <input
      v-model="form.website"
      type="text"
      name="website"
      class="hidden"
      autocomplete="off"
      tabindex="-1"
      aria-hidden="true"
    />
    <p v-if="!binding" class="col-span-full text-xs text-neutral-300">
      Villkoren gäller vid avtal. Du kan läsa och spara dem här innan du skickar
      din förfrågan.
    </p>
    <PricePickerTerms @print="$emit('print', $event)" />
    <template v-if="binding">
      <label class="col-span-full flex items-start gap-3"
        ><input v-model="form.authorized" type="checkbox" required />Jag har
        behörighet att ingå avtal för företaget.</label
      >
      <label class="col-span-full flex items-start gap-3"
        ><input v-model="form.terms" type="checkbox" required />Jag godkänner
        ADinQ:s allmänna villkor, inklusive betalningsvillkor 20 dagar netto,
        materialkrav och driftstörningsklausuler. Sedvanlig kreditprövning sker
        före definitiv kampanjstart.</label
      >
    </template>
    <label class="col-span-full flex items-start gap-3">
      <input
        type="checkbox"
        v-model="form.accepted"
        required
        class="shrink-0"
      />
      {{
        binding
          ? "Jag bekräftar att jag ingår ett bindande avtal när jag skickar beställningen."
          : "Jag har granskat uppgifterna och vill att ADinQ kontaktar mig om kampanjen. Förfrågan är inte bindande."
      }}
    </label>
    <PricePickerChallenge
      v-if="active && site"
      ref="challenge"
      :site="site"
      @change="form.challenge = $event"
    />
    <p v-if="error" role="alert" class="col-span-full text-red-300">
      {{ error }}
    </p>
    <button
      class="white col-span-full sm:justify-self-start"
      :disabled="
        preview || disabled || !!orgIssue || (!!site && !form.challenge)
      "
    >
      {{
        busy
          ? "Skickar …"
          : binding
            ? "Bekräfta bindande beställning"
            : "Skicka bokningsförfrågan"
      }}
    </button>
  </form>
</template>
<script>
import {
  organizationNumber,
  companyFields,
} from "#shared/price-picker/contact.js";
import { termsVersion } from "#shared/price-picker/terms.js";
export default {
  props: {
    form: {
      type: Object,
      default: () => ({ payment: "", accepted: false, website: "" }),
    },
    request: Function,
    profileKey: String,
    preview: Boolean,
    active: Boolean,
    binding: Boolean,
    site: String,
    payments: Array,
    disabled: Boolean,
    busy: Boolean,
    error: String,
  },
  emits: ["submit", "print"],
  data: (vm) => ({
    chosenPayment: vm.form.payment,
    termsVersion,
    message: "",
    saved: false,
    orgTouched: false,

    fields: [
      {
        key: "company",
        label: "Företagsnamn",
        max: 150,
        autocomplete: "organization",
      },
      { key: "popularName", label: "Marknadsnamn (valfritt)", max: 150 },
      { key: "orgNr", label: "Organisationsnummer", max: 13 },
      { key: "name", label: "Kontaktperson", max: 100, autocomplete: "name" },
      {
        key: "phone",
        label: "Telefonnummer",
        type: "tel",
        max: 30,
        autocomplete: "tel",
      },
      {
        key: "email",
        label: "E-postadress",
        type: "email",
        autocomplete: "email",
      },
      { key: "invoiceEmail", label: "Fakturaadress (e-post)", type: "email" },
      { key: "reference", label: "Fakturareferens (valfritt)", max: 100 },
    ],
  }),
  computed: {
    orgDigits() {
      return organizationNumber(this.form.orgNr);
    },
    orgIssue() {
      return (
        !!this.form.orgNr &&
        !this.orgDigits &&
        (this.orgTouched || this.form.orgNr.replace(/\D/g, "").length >= 10)
      );
    },
    key() {
      return "adinq.prisvaljare.profile." + (this.profileKey || "customer");
    },
  },
  mounted() {
    if (this.preview) return;
    try {
      const saved = JSON.parse(localStorage.getItem(this.key));
      this.saved = !!saved && saved.expires > Date.now();
      if (saved && !this.saved) this.forget();
    } catch {}
  },
  methods: {
    blurField(key) {
      if (key === "phone") this.formatPhone();
      if (key === "orgNr") {
        this.orgTouched = true;
        if (this.orgDigits)
          this.form.orgNr =
            this.orgDigits.slice(0, 6) + "-" + this.orgDigits.slice(6);
      }
    },
    formatPhone() {
      const phone = this.form.phone || "";
      if (!/^[+\d ()-]+$/.test(phone)) return;
      const n = phone.replace(/[ ()-]/g, "").replace(/^(\+46|0046)/, "0");
      if (/^07\d{8}$/.test(n))
        this.form.phone = n.replace(
          /^(\d{3})(\d{3})(\d{2})(\d{2})$/,
          "$1-$2 $3 $4",
        );
      else if (/^0\d{7,9}$/.test(n))
        this.form.phone = n.replace(
          /^(08|0\d\d)(\d+)(\d{2})(\d{2})$/,
          "$1-$2 $3 $4",
        );
    },
    async save() {
      try {
        const profile = companyFields(this.form);
        const data = await this.request("profile", { action: "save", profile });
        localStorage.setItem(this.key, JSON.stringify(data));
        this.saved = true;
        this.message = "Uppgifterna har sparats.";
      } catch {
        this.message = "Kunde inte spara uppgifterna.";
      }
    },
    async restore() {
      try {
        const { token } = JSON.parse(localStorage.getItem(this.key));
        const data = await this.request("profile", {
          action: "restore",
          token,
        });
        Object.assign(this.form, data, {
          accepted: false,
          authorized: false,
          terms: false,
        });
        this.message = "Kontrollera de ifyllda uppgifterna.";
      } catch {
        this.message = "Kunde inte återställa uppgifterna.";
      }
    },
    forget() {
      try {
        localStorage.removeItem(this.key);
        this.saved = false;
        this.message = "Sparade uppgifter har raderats.";
      } catch {
        this.message = "Kunde inte radera uppgifterna.";
      }
    },
  },
  watch: {
    busy(value) {
      if (!value) this.$refs.challenge?.reset();
    },
    payments: {
      immediate: true,
      handler(values) {
        if (!values?.length) return;
        this.form.payment = values.includes(this.chosenPayment)
          ? this.chosenPayment
          : values.includes("Månadsvis")
            ? "Månadsvis"
            : values[0];
      },
    },
  },
};
</script>
