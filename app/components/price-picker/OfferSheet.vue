<template>
  <article
    class="rounded-xl bg-white p-4 text-left text-[13px] leading-snug wrap-anywhere text-slate-900 scheme-light sm:p-7 print:rounded-none print:p-0 print:text-[9pt] print:[print-color-adjust:exact]"
  >
    <header
      class="flex break-inside-avoid flex-wrap items-end justify-between gap-3 border-b-2 border-[#cd0029] pb-3"
    >
      <div>
        <img
          src="~/assets/images/adinq-office.webp"
          alt="ADinQ"
          width="116"
          height="36"
          class="mb-2 h-auto w-29"
        />
        <h2
          class="font-body m-0 text-xl leading-tight font-bold tracking-tight uppercase print:font-[Arial,sans-serif] print:text-[15pt]"
        >
          {{ title }}
        </h2>
        <p v-if="campaign.media" class="font-semibold text-slate-600">
          {{ campaign.media }}
        </p>
        <p class="mt-1 text-[11px] text-slate-600">
          ADinQ AB · Org.nr 556774-2183 · Säte Borås
        </p>
      </div>
      <div v-if="header" class="ml-auto space-y-1 text-right tabular-nums">
        <p v-if="confirmation || header.reference">
          <strong>Referens</strong>
          {{ confirmation?.reference || header.reference }}
        </p>
        <p v-if="header.ref"><strong>Offertnr</strong> {{ header.ref }}</p>
        <p><strong>Datum</strong> {{ confirmation?.date || header.issued }}</p>
        <p
          v-if="confirmation"
          class="inline-block rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 font-semibold text-emerald-900"
        >
          {{ confirmation.binding ? "Beställning mottagen" : "Ej bindande" }}
        </p>
        <p
          v-else-if="header.until"
          class="inline-block rounded-md border border-amber-300 bg-amber-50 px-2 py-1 font-semibold text-amber-900"
        >
          Gäller t.o.m. {{ header.until }}
        </p>
      </div>
    </header>

    <div
      v-if="header"
      class="mt-4 grid break-inside-avoid gap-3 sm:grid-cols-2 print:grid-cols-2"
    >
      <section
        v-for="[label, lines] in contacts"
        :key="label"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3"
      >
        <h3
          class="font-body mb-1 text-[10px] leading-tight font-bold tracking-wider text-slate-600 uppercase print:font-[Arial,sans-serif] print:text-[8pt]"
        >
          {{ label }}
        </h3>
        <p
          v-for="(line, index) in lines"
          :key="index"
          :class="index === 0 ? 'font-bold' : 'text-slate-600'"
        >
          {{ line }}
        </p>
        <p v-if="!lines.length" class="text-slate-600">
          Kunduppgifter kompletteras vid beställning.
        </p>
      </section>
    </div>
    <div v-else class="mt-4">
      <p v-for="line in sheet.details" :key="line">{{ line }}</p>
      <p
        v-for="line in campaign.overview"
        :key="line"
        class="whitespace-pre-line"
      >
        {{ line }}
      </p>
    </div>
    <dl
      v-if="campaign.metrics"
      class="mt-3 grid break-inside-avoid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1.25fr_1.6fr] print:grid-cols-[1fr_1fr_1.25fr_1.6fr]"
    >
      <div
        v-for="[label, value] in campaign.metrics"
        :key="label"
        class="rounded-lg border border-slate-200 bg-slate-50 p-2.5"
      >
        <dt
          class="text-[10px] font-bold tracking-wider text-slate-600 uppercase print:text-[7pt]"
        >
          {{ label }}
        </dt>
        <dd
          class="mt-1 font-bold whitespace-pre-line tabular-nums sm:text-[13px] print:text-[9pt]"
        >
          {{ value }}
        </dd>
      </div>
    </dl>
    <p
      v-if="campaign.highlights?.length"
      class="mt-2 font-semibold text-slate-700"
    >
      {{ campaign.highlights.join(" · ") }}
    </p>
    <p
      v-for="line in campaign.periodDetails"
      :key="line"
      class="mt-1 text-[11px] whitespace-pre-line text-slate-700"
    >
      {{ line }}
    </p>

    <h3
      class="font-body mt-5 mb-2 break-after-avoid text-xs leading-tight font-bold tracking-wide text-slate-600 uppercase print:font-[Arial,sans-serif] print:text-[8.5pt]"
    >
      Valda marknadsplatser ({{ campaign.places.length }})
    </h3>
    <table
      v-if="header"
      class="w-full table-fixed text-left text-xs max-sm:block sm:text-[11px] print:text-[8pt]"
    >
      <thead
        class="bg-slate-900 text-[10px] tracking-wide text-white uppercase max-sm:sr-only print:text-[7pt]"
      >
        <tr class="*:px-1.5 *:py-1.5">
          <th scope="col" class="w-[15%]">Kedja / typ</th>
          <th scope="col" class="w-[27%]">Plats och adress</th>
          <th scope="col" class="w-[33%]">Skärmar och format</th>
          <th scope="col">Visningsschema</th>
        </tr>
      </thead>
      <tbody class="max-sm:block">
        <tr
          v-for="(place, index) in campaign.places"
          :key="index"
          class="break-inside-avoid border-b border-slate-200 align-top text-slate-700 even:bg-slate-50 max-sm:grid max-sm:gap-1 max-sm:py-2 sm:*:px-1.5 sm:*:py-1.5 print:*:py-1.25"
        >
          <td class="font-bold text-red-700">
            {{ place.kind || campaign.media }}
          </td>
          <th scope="row" class="font-bold text-slate-900">
            {{ place.name }}
            <span class="block text-[10px] font-normal text-slate-600">{{
              place.address
            }}</span>
          </th>
          <td>{{ place.spec }}</td>
          <td>
            <span class="font-semibold sm:hidden">Visning </span>
            {{ place.period || "Enligt kampanjperiod" }}
          </td>
        </tr>
      </tbody>
    </table>
    <ul v-else class="divide-y divide-slate-200">
      <li
        v-for="(line, index) in campaign.places"
        :key="index"
        class="break-inside-avoid py-2"
      >
        {{ line }}
      </li>
    </ul>
    <PricePickerWeekGrid
      v-if="schedule?.length"
      :rows="schedule"
      class="mt-3 border-slate-200 [&_button]:bg-slate-100 [&_button]:text-slate-900 [&_button]:outline-slate-300 [&_button:disabled]:opacity-50 [&_tr]:border-slate-200"
    />

    <div class="mt-4 break-inside-avoid">
      <section class="rounded-xl border-2 border-slate-900 p-3.5">
        <h3
          class="font-body mb-2 text-xs leading-tight font-bold tracking-wide uppercase print:font-[Arial,sans-serif] print:text-[8.5pt]"
        >
          Prisspecifikation (exkl. moms)
        </h3>
        <dl class="space-y-1.5">
          <div
            v-for="(row, index) in campaign.costs"
            :key="index"
            class="flex justify-between gap-3"
            :class="
              row.discount ? 'font-semibold text-emerald-700' : 'text-slate-600'
            "
          >
            <dt>{{ row.label }}</dt>
            <dd class="text-right font-semibold tabular-nums">
              {{ row.discount ? "−" : "" }}{{ row.amount }}
            </dd>
          </div>
        </dl>
        <p
          v-for="line in campaign.materials"
          :key="line"
          class="mt-1 text-[11px] text-slate-600"
        >
          {{ line }}
        </p>
        <div
          class="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-1 border-t-2 border-slate-200 pt-2"
        >
          <strong class="text-[15px]">{{ campaign.total.label }}</strong>
          <div class="ml-auto text-right tabular-nums">
            <p
              v-if="campaign.regular"
              class="text-[11px] text-slate-500 line-through"
            >
              Ord. {{ campaign.regular }}
            </p>
            <strong class="text-xl text-[#cc0029]">{{
              campaign.total.amount
            }}</strong>
          </div>
        </div>
        <div
          v-if="campaign.rates.length"
          class="mt-2 border-t border-dashed border-slate-300 pt-2 text-[11px] text-slate-600"
        >
          <p v-for="rate in campaign.rates" :key="rate">{{ rate }}</p>
        </div>
      </section>
      <p
        v-if="campaign.condition"
        class="mt-3 break-inside-avoid rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900"
      >
        <strong>Kampanjvillkor</strong> · {{ campaign.condition }}
      </p>
      <p v-if="campaign.portal" class="mt-3 whitespace-pre-line">
        {{ campaign.portal }}
      </p>
      <p v-if="confirmation?.contact.notes" class="mt-3 whitespace-pre-line">
        {{ confirmation.contact.notes }}
      </p>
      <footer
        class="mt-4 flex break-inside-avoid flex-wrap justify-between gap-x-3 gap-y-1 border-t border-slate-300 pt-2 text-[10px] text-slate-600"
      >
        <p>ADinQ AB · Org.nr 556774-2183 · Borås · www.adinq.se</p>
        <p v-if="confirmation">
          {{
            confirmation.binding
              ? "Vi har tagit emot beställningen."
              : "Förfrågan är inte bindande. ADinQ återkommer."
          }}
        </p>
        <p v-else-if="pending">
          Inskicket är ännu inte bekräftat. Ladda om sidan om en stund eller
          kontakta ADinQ.
        </p>
        <p v-else-if="used">
          En förfrågan eller beställning har redan skickats för den här
          offerten.
        </p>
        <p v-else v-for="line in sheet.notes" :key="line">{{ line }}</p>
      </footer>
    </div>
  </article>
</template>
<script>
export default {
  props: {
    sheet: { type: Object, required: true },
    confirmation: Object,
    pending: Boolean,
    used: Boolean,
    schedule: Array,
  },
  computed: {
    header() {
      return this.sheet.header;
    },
    campaign() {
      return this.sheet.campaign;
    },
    title() {
      if (this.confirmation)
        return this.confirmation.binding
          ? "Beställningsbekräftelse"
          : "Bokningsförfrågan";
      if (!this.header) return this.sheet.heading;
      if (!this.header.ref) return "Prisförslag";
      return this.header.preliminary
        ? "Preliminär offert"
        : "Prisförslag / offert";
    },
    contacts() {
      const c = this.confirmation?.contact;
      // Billing data is only available to the customer in their local receipt.
      const customer = c
        ? [
            c.company,
            c.popularName,
            c.orgNr && "Org.nr " + c.orgNr,
            c.name,
            c.phone,
            c.email,
            c.invoiceEmail && "Fakturaadress · " + c.invoiceEmail,
            c.payment && "Betalningsintervall · " + c.payment,
            c.reference && "Fakturareferens · " + c.reference,
          ].filter(Boolean)
        : this.header.customer;
      return [
        ["Kunduppgifter", customer],
        [
          "Kontaktperson ADinQ AB",
          this.header.seller.length
            ? this.header.seller
            : ["ADinQ AB", "033-722 24 00", "www.adinq.se"],
        ],
      ];
    },
  },
};
</script>
