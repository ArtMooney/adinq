<template>
  <form
    class="grid gap-4 text-sm sm:grid-cols-2"
    @submit.prevent="$emit('submit', form)"
  >
    <label v-for="field in fields" :key="field.key" class="min-w-0">
      {{ field.label }}
      <input
        v-model.trim="form[field.key]"
        class="mt-2 w-full"
        :autocomplete="field.autocomplete || 'off'"
        :type="field.type || 'text'"
        :required="field.key !== 'reference'"
        :maxlength="field.max || 254"
      />
    </label>
    <label
      >Betalningsintervall
      <select v-model="form.payment" class="mt-2 bg-neutral-900" required>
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
    <label class="col-span-full flex items-start gap-3">
      <input
        type="checkbox"
        v-model="form.accepted"
        required
        class="shrink-0"
      />
      Jag har granskat uppgifterna och vill att ADinQ kontaktar mig om
      kampanjen. Förfrågan är inte bindande.
    </label>
    <p v-if="error" role="alert" class="col-span-full text-red-300">
      {{ error }}
    </p>
    <button
      class="white col-span-full sm:justify-self-start"
      :disabled="disabled"
    >
      {{ busy ? "Skickar …" : "Skicka bokningsförfrågan" }}
    </button>
  </form>
</template>
<script>
export default {
  props: { payments: Array, disabled: Boolean, busy: Boolean, error: String },
  emits: ["submit"],
  data: () => ({
    form: { payment: "Förskott", accepted: false, website: "" },
    fields: [
      {
        key: "company",
        label: "Företagsnamn",
        max: 150,
        autocomplete: "organization",
      },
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
  watch: {
    payments(values) {
      if (!values.includes(this.form.payment)) this.form.payment = "Förskott";
    },
  },
};
</script>
