<script setup>
import IconArrow from "~icons/heroicons/arrow-right";
import IconBack from "~icons/heroicons/arrow-left";
import IconTv from "~icons/heroicons/tv";
import IconScreen from "~icons/heroicons/computer-desktop";
useNoIndexSeo("Prisväljaren – ADinQ");
definePageMeta({ keepalive: false });

// Sidans omslag och navigering ligger utanför prisväljarens mall.
useHead({
  meta: [{ name: "referrer", content: "no-referrer" }],
  bodyAttrs: {
    class:
      "print:bg-white print:[&_#navbar]:hidden print:[&_div:has(>#prisvaljare)]:bg-white",
  },
});
</script>

<template>
  <main
    id="prisvaljare"
    class="mx-auto w-full print:max-w-none print:p-0 print:font-[Arial,sans-serif] print:text-[10pt] print:leading-[1.36] print:wrap-anywhere print:text-slate-900 print:[page:picker] print:[&~div]:hidden"
    :class="
      office
        ? [
            'picker-office max-w-[1600px] px-3 pb-6 sm:px-5',
            { 'office-dark': officeDark },
          ]
        : 'max-w-7xl px-4 py-10 sm:px-8 sm:py-16'
    "
  >
    <div v-if="!catalog" class="py-24 text-center" role="status">
      <h1 class="h2">Prisväljaren</h1>
      <p v-if="unavailable">
        Vi kan inte hämta prislistan just nu.
        <NuxtLink to="/kontakta-oss" class="underline">Kontakta oss</NuxtLink>
        för ett prisförslag.
      </p>
      <p v-else>Hämtar platser …</p>
    </div>
    <template v-else>
      <div
        v-if="
          documentView
            ? !documentView.offer?.sheet
            : !sharedOffer?.sheet && !printCampaign
        "
        class="mb-[14pt] hidden items-center justify-between border-b-[2pt] border-[#ca0029] pb-[8pt] text-right text-[9pt] print:flex"
      >
        <img
          src="~/assets/images/adinq-office.webp"
          class="h-auto w-[26mm]"
          width="100"
          height="31"
          alt="ADinQ"
        />
        <div>
          ADinQ AB · Org.nr 556774-2183 · Säte Borås<br />
          Butiks-TV och Storbild · www.adinq.se
        </div>
      </div>
      <p
        v-if="editingReference && !documentView && !receipt && !offerReceipt"
        role="status"
        class="mb-4 rounded border border-amber-400/40 p-3 text-sm text-amber-200 print:hidden"
      >
        Du redigerar en kopia. Ärendet {{ editingReference }} finns kvar
        oförändrat. Om du skickar igen skapas ett nytt ärende.
      </p>
      <PricePickerOffice
        v-if="office && !documentView"
        :identity="catalog.identity"
        :request="request"
        :money="money"
        :flow="flow"
        :choices="choices"
        :dark="officeDark"
        :receipt="!!receipt"
        :busy="sending || savingOffer"
        :has-changes="!!ids.length || !!offerTitle || !!contactForm.company"
        :can-save="canSaveOffer"
        :active="activeOffer"
        :changed="offerChanged"
        v-model:title="offerTitle"
        :company="contactForm.company"
        v-model:until="offerUntil"
        :error="offerError"
        :message="offerMessage"
        :campaigns="campaigns"
        :campaign-id="options.campaignId"
        @campaign="selectCampaign"
        @theme="toggleTheme"
        @session="changeSession"
        @new="newOffer"
        @preview="togglePreview"
        @switch="switchMedium"
        @save="saveOffer"
        @show="showSavedOffer"
        @detach="detachOffer"
        @load="loadOffer"
        @remove="activeOffer?.token === $event && detachOffer()"
      >
        <PricePickerHelp
          :request="request"
          :site="catalog.turnstileSite"
          :preview="!!preview"
          @reload="loadCatalog"
        />
        <button type="button" class="px-0 text-xs underline" @click="showTerms">
          Allmänna villkor
        </button>
        <template #controls>
          <p v-if="fixedCampaign" class="mt-2 text-emerald-200">
            En butik utan provision · {{ fixedCampaign.fixedMonths }} månader ·
            {{ fixedCampaign.filmSeconds }} sekunder. {{ fixedCampaign.note }}
          </p>
          <PricePickerStaff
            v-else-if="flow"
            :key="campaignVersion"
            :catalog="catalog"
            :options="options"
            :request="request"
            :stores="stores"
            :flow="flow"
            :quote="quote"
            :has-months="hasMonths"
            :has-led="hasLed"
            :selection="payload.selection"
            :willys="willys"
            :money="money"
            @reset="resetPrices"
          />
        </template>
      </PricePickerOffice>
      <div
        v-else-if="!documentView"
        class="mb-4 flex flex-wrap items-center justify-end gap-x-5 gap-y-1 print:hidden"
      >
        <PricePickerHelp
          :request="request"
          :site="catalog.turnstileSite"
          :preview="!!preview"
          @reload="loadCatalog"
        />
        <button type="button" class="px-0 text-xs underline" @click="showTerms">
          Allmänna villkor
        </button>
      </div>
      <PricePickerDocument
        v-if="documentView"
        v-bind="documentView"
        @close="closeDocument"
      >
        <PricePickerOfferMail
          v-if="documentView.offer?.token"
          :offer="documentView.offer"
          :contact="contactForm"
          :request="request"
          @reload="loadCatalog"
        />
      </PricePickerDocument>
      <div v-if="printCampaign" class="hidden print:block">
        <PricePickerOfferSheet v-bind="printCampaign" />
        <PricePickerTermsAppendix :accepted="!!receipt && binding" />
      </div>
      <div v-show="!documentView" :class="{ 'print:hidden': printCampaign }">
        <p
          v-if="linkError"
          class="mb-6 rounded border border-amber-400/40 p-4 text-amber-200"
          role="alert"
        >
          {{ linkError }}
        </p>
        <section
          v-if="sharedOffer"
          class="mx-auto max-w-3xl space-y-6 print:max-w-none print:text-inherit"
        >
          <h1 class="h2" :class="{ 'print:hidden': sharedOffer.sheet }">
            {{
              offerReceipt
                ? binding
                  ? "Beställning enligt offert"
                  : "Förfrågan enligt offert"
                : "Offert från ADinQ"
            }}
          </h1>
          <div
            v-if="offerReceipt"
            class="space-y-3"
            :class="{ 'print:hidden': sharedOffer.sheet }"
          >
            <p role="status">
              {{
                binding
                  ? "Tack! Vi har tagit emot beställningen."
                  : "Tack! Din förfrågan är inte bindande."
              }}
              Referensnummer {{ offerReceipt.reference }}.
              <span class="print:hidden">{{
                offerReceipt.confirmed
                  ? "Vi har skickat ett kvitto."
                  : "Kunde inte skicka kvitto. Spara referensnumret."
              }}</span>
            </p>
            <p>
              {{ offerReceipt.contact.company }} ·
              {{ offerReceipt.contact.orgNr }} ·
              {{ offerReceipt.contact.payment }}
            </p>
            <p v-if="offerReceipt.contact.reference">
              Fakturareferens · {{ offerReceipt.contact.reference }}
            </p>
          </div>
          <PricePickerOfferSheet
            v-if="sharedOffer.sheet"
            :sheet="sharedOffer.sheet"
            :schedule="sharedOffer.schedule"
            :pending="sharedOffer.pending"
            :used="sharedOffer.used"
            :confirmation="offerReceipt"
          />
          <p
            v-else
            class="break-words whitespace-pre-line print:mb-[5pt] print:text-[9.5pt] print:leading-[1.35]"
          >
            {{ sharedOffer.document }}
          </p>
          <PricePickerWeekGrid
            v-if="!sharedOffer.sheet"
            :rows="sharedOffer.schedule"
          />
          <PricePickerTermsAppendix :accepted="!!offerReceipt && binding" />
          <button class="secondary px-3 print:hidden" @click="printOffer">
            Skriv ut eller spara som PDF
          </button>
          <div class="space-y-5 print:hidden">
            <PricePickerBookingCopy
              v-if="offerReceipt"
              :request="request"
              :token="offerReceipt.copyToken"
            />
            <div v-if="offerReceipt" class="flex flex-wrap gap-3">
              <button class="secondary px-3" @click="copySummary">
                Kopiera bokningsunderlag
              </button>
              <span role="status">{{ copyFeedback }}</span>
            </div>
            <template v-if="!offerReceipt && sharedOffer.canRequest">
              <h2 class="h4">
                {{
                  binding
                    ? "Beställ enligt offert"
                    : "Skicka förfrågan enligt offert"
                }}
              </h2>
              <p v-if="sharedOffer.shortLead" class="text-amber-200">
                Kort ledtid för produktion. Du kan gå vidare, men vi behöver
                bekräfta att materialet hinner bli klart.
              </p>
              <PricePickerContact
                :form="sharedContact"
                active
                :request="request"
                :profile-key="catalog.draftKey"
                :site="catalog.turnstileSite"
                :binding="binding"
                :payments="sharedOffer.payments"
                :disabled="sending"
                :busy="sending"
                :error="sendError"
                @print="showDocument"
                @submit="requestOffer"
              />
            </template>
            <p
              v-else-if="!offerReceipt && sharedOffer.pending"
              v-show="!sharedOffer.sheet"
            >
              Inskicket är ännu inte bekräftat. Ladda om sidan om en stund eller
              kontakta ADinQ.
            </p>
            <p
              v-else-if="!offerReceipt && sharedOffer.used"
              v-show="!sharedOffer.sheet"
            >
              En förfrågan eller beställning har redan skickats för den här
              offerten.
            </p>
            <p v-else-if="!offerReceipt && sharedOffer.provisional">
              Det här är ett preliminärt prisförslag. Kontakta din säljare för
              att välja material och få en komplett offert.
            </p>
            <p v-else-if="!offerReceipt">
              Startdatumet är för nära för att boka. Kontakta din säljare för en
              ny period.
            </p>
            <button class="px-0 underline" @click="leaveOffer">
              Starta en ny kampanj
            </button>
          </div>
        </section>
        <template v-else>
          <PricePickerDraft
            v-if="!receipt"
            v-show="!preview"
            ref="draft"
            :draft-key="catalog.draftKey"
            :request="request"
            :payload="draftPayload"
            :step="preview?.campaign.step ?? step"
            :disabled="
              !!preview || !quote || loading || !!priceError || sending
            "
            @restore="restoreDraft"
          />
          <div v-if="!flow" class="mx-auto max-w-5xl py-6 sm:py-10">
            <header class="mb-10 text-center">
              <p
                class="mb-4 text-sm font-medium tracking-widest text-red-400 uppercase"
              >
                Prisväljaren
              </p>
              <h1
                class="office:mb-3 office:text-[clamp(1.6rem,3vw,2.1rem)] mb-5 text-4xl sm:text-5xl"
              >
                {{
                  office ? "Välj medium för kampanjen" : "Var vill du synas?"
                }}
              </h1>
              <p v-if="office" class="mx-auto max-w-xl text-neutral-300">
                Skapa en ny offert eller öppna en sparad offert i säljpanelen.
              </p>
              <p v-else class="mx-auto max-w-xl text-neutral-300">
                Välj platser, period och material för att beräkna priset.
              </p>
            </header>
            <div v-if="choices.length" class="grid gap-6 md:grid-cols-2">
              <button
                v-for="choice in choices"
                :key="choice.flow"
                class="group office:border-(--line) office:picker-panel office:transition-[border-color,box-shadow] office:duration-200 office:hover:border-(--action) office:hover:shadow-[0_6px_24px_#0f172a0d] relative flex flex-col overflow-hidden rounded border border-white/25 bg-neutral-800 p-0 text-left hover:border-white/70 focus-visible:outline-2"
                @click="switchMedium(choice.flow)"
              >
                <div v-if="!office" class="relative w-full overflow-hidden">
                  <NuxtImg
                    :src="catalog.startImages[choice.flow] || choice.image"
                    alt=""
                    class="aspect-2/1 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    sizes="500px md:520px"
                    width="1000"
                    height="500"
                    format="webp"
                  />
                  <span
                    class="office:text-(--ink) absolute bottom-4 left-5 rounded bg-neutral-950/85 px-3 py-1.5 text-xs font-medium text-white"
                    >{{ catalog[choice.flow].length }} {{ choice.unit }}</span
                  >
                </div>
                <div class="flex grow flex-col items-start p-6 sm:p-8">
                  <span
                    v-if="office"
                    class="mb-5 flex w-full items-center justify-between gap-2 text-xs font-medium text-neutral-300"
                  >
                    <span class="rounded-xl bg-red-400/10 p-3 text-red-400"
                      ><IconTv
                        v-if="choice.flow === 'butikstv'"
                        class="size-7" /><IconScreen v-else class="size-7"
                    /></span>
                    {{ catalog[choice.flow].length }} {{ choice.unit }}
                  </span>
                  <span class="h3 mb-2 font-semibold">{{ choice.title }}</span>
                  <span
                    class="mb-7 text-base leading-relaxed text-neutral-300"
                    >{{ choice.description }}</span
                  >
                  <span class="mt-auto flex items-center gap-3 font-medium"
                    >{{ choice.cta
                    }}<IconArrow
                      class="size-5 text-red-400 transition-transform group-hover:translate-x-1"
                  /></span>
                </div>
              </button>
            </div>
            <p v-else class="text-center">
              Prisväljaren är stängd för tillfället.
              <NuxtLink to="/kontakta-oss" class="underline"
                >Kontakta oss</NuxtLink
              >
            </p>
          </div>

          <div
            v-else-if="receipt"
            class="mx-auto max-w-2xl space-y-6 py-16 text-center print:max-w-none print:space-y-[6pt] print:py-0"
          >
            <h1 class="h2 print:text-black">
              {{
                binding
                  ? "Tack för din beställning!"
                  : "Tack för din förfrågan!"
              }}
            </h1>
            <p
              v-if="receipt.copied === false"
              class="text-amber-200 print:hidden"
              role="alert"
            >
              Förfrågan är mottagen men säljarkopian kunde inte skickas.
            </p>
            <p role="status" class="print:text-black">
              {{
                binding
                  ? "Vi har tagit emot beställningen."
                  : "Förfrågan är inte bindande. Vi återkommer om din kampanj."
              }}
              Ditt referensnummer är <strong>{{ receipt.reference }}</strong>.
            </p>
            <p class="print:hidden">
              {{
                receipt.confirmed
                  ? "Vi har skickat ett kvitto till din e-postadress."
                  : "Vi tog emot din förfrågan men kunde inte skicka kvittot. Spara referensnumret."
              }}
            </p>
            <PricePickerSummary
              class="text-left"
              completed
              :money="money"
              v-bind="receipt.summary"
            >
              <div
                class="office:border-(--line) space-y-1 border-t border-white/20 pt-4 break-words"
              >
                <h3 class="font-body mb-2 text-base font-semibold">
                  Beställare och fakturering
                </h3>
                <p>
                  {{ receipt.contact.company }} · {{ receipt.contact.orgNr }}
                </p>
                <p v-if="receipt.contact.popularName">
                  {{ receipt.contact.popularName }}
                </p>
                <p v-if="receipt.offerRef">Offert {{ receipt.offerRef }}</p>
                <p>{{ receipt.contact.name }} · {{ receipt.contact.phone }}</p>
                <p>{{ receipt.contact.email }}</p>
                <p>Fakturaadress · {{ receipt.contact.invoiceEmail }}</p>
                <p>Betalningsintervall · {{ receipt.contact.payment }}</p>
                <p v-if="receipt.contact.reference">
                  Fakturareferens · {{ receipt.contact.reference }}
                </p>
                <p v-if="receipt.contact.notes" class="whitespace-pre-line">
                  {{ receipt.contact.notes }}
                </p>
                <p v-if="staff">
                  Kontakt på ADinQ · {{ catalog.identity.name }} ·
                  {{ catalog.identity.email }} {{ catalog.identity.phone }}
                </p>
              </div>
              <PricePickerPortalInfo
                v-if="hasPortal"
                :tv="tv"
                :seconds="period.seconds"
                :stores="stores"
              />
            </PricePickerSummary>
            <PricePickerTermsAppendix :accepted="binding" />
            <PricePickerBookingCopy
              :request="request"
              :token="receipt.copyToken"
            />
            <div class="flex flex-wrap justify-center gap-3 print:hidden">
              <button class="secondary px-3" @click="editCopy">
                Tillbaka och ändra i en kopia
              </button>
              <button v-if="staff" class="secondary px-3" @click="receiptOffer">
                Visa som offert
              </button>
              <button class="secondary" @click="printOffer">
                Skriv ut eller spara som PDF
              </button>
              <button class="secondary px-3" @click="copySummary">
                Kopiera sammanställning
              </button>
              <button
                v-if="choices.length > 1"
                class="secondary px-3"
                @click="switchMedium(tv ? 'storbild' : 'butikstv')"
              >
                Boka även {{ tv ? "Storbild" : "Butiks-TV" }}
              </button>
              <button class="white" @click="choose(catalog.defaultFlow)">
                Ny kampanj
              </button>
            </div>
            <p role="status" class="min-h-5 text-sm print:hidden">
              {{ copyFeedback }}
            </p>
          </div>
          <div
            v-else
            :key="campaignVersion"
            ref="wizard"
            class="office:scroll-mt-2 office:sm:scroll-mt-20 scroll-mt-5 pb-24 lg:pb-0 print:pb-0"
          >
            <section
              v-if="preview"
              class="office:border-(--line) mb-5 flex flex-wrap items-center justify-between gap-4 rounded border border-white/20 p-4 text-sm print:hidden"
            >
              <p>
                <strong>Kundvy</strong> · Du testar en kopia. Ingenting sparas
                eller skickas.
              </p>
              <button class="secondary px-3" @click="togglePreview">
                Tillbaka till säljläge
              </button>
            </section>
            <div
              v-if="!office"
              class="mb-5 flex flex-wrap items-center justify-between gap-4 print:hidden"
            >
              <button
                v-if="choices.length > 1 && !preview"
                class="flex items-center gap-2 p-0 text-neutral-300 hover:text-white"
                :disabled="sending"
                @click="switchMedium('')"
              >
                <IconBack class="size-4" />Byt medium
              </button>
              <span class="text-sm text-neutral-300"
                >Prisväljaren / {{ tv ? "Butiks-TV" : "Storbild" }}</span
              >
            </div>
            <nav
              class="office:border-(--line) office:picker-panel office:relative office:mb-4 office:px-1 office:py-2 office:sm:px-4 office:sm:py-2.5 mb-8 grid grid-cols-4 border-b border-white/15 print:hidden"
              aria-label="Kampanjsteg"
            >
              <button
                v-for="(label, i) in steps"
                :key="label"
                :aria-current="step === i ? 'step' : undefined"
                :disabled="
                  (i > step && !(office && i === step + 1 && canProceed)) ||
                  sending ||
                  savingOffer
                "
                :class="
                  step === i
                    ? 'border-red-500'
                    : 'border-transparent disabled:text-neutral-400'
                "
                class="group office:justify-center office:border-0 office:p-0.5 office:text-[0.6875rem] office:font-semibold office:sm:text-[0.78rem] office:aria-[current=step]:text-(--selected-ink) flex flex-col items-center gap-2 rounded-none border-b-2 px-0 py-4 text-xs transition-none sm:flex-row sm:text-sm"
                @click="go(i)"
              >
                <span
                  class="office:rounded-lg office:border office:border-(--line) office:bg-(--tint) office:text-(--muted) office:group-aria-[current=step]:border-(--action) office:group-aria-[current=step]:bg-(--action) office:group-aria-[current=step]:text-white flex size-7 items-center justify-center rounded-full"
                  :class="step === i ? 'bg-white text-black' : 'bg-neutral-800'"
                  >{{ i + 1 }}</span>{{ label }}
              </button>
            </nav>

            <div
              class="office:gap-5 office:lg:grid-cols-[minmax(0,1fr)_23.125rem] grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10 print:block"
            >
              <section
                class="office:picker-panel office:space-y-3 office:p-3 office:sm:p-4.5 min-w-0 space-y-5 print:hidden"
              >
                <h1
                  class="h3 office:border-b office:border-(--line) office:pb-3 mb-5"
                  :class="{
                    'office:lg:mr-4 office:lg:mb-0 office:lg:inline-block office:lg:border-0':
                      step === 0 && packages.length,
                  }"
                >
                  {{
                    office && tv && step === 0
                      ? "Välj butiksnätverk"
                      : headings[step]
                  }}
                </h1>
                <PricePickerWillysPackage
                  v-if="
                    (step === 0 && willysChoice?.ids.length) ||
                    (willys && step === 1)
                  "
                  :count="willys ? ids.length : willysChoice.ids.length"
                  :price="
                    showMaterialPrices
                      ? money(catalog.willysFromPrice)
                      : undefined
                  "
                  :active="willys"
                  :can-select="step === 0"
                  :replaces="!!ids.length"
                  :customer-selection="editingStaff && !!options.publicWillys"
                  @toggle="toggleWillys"
                  @individual="selectStores(ids, false)"
                >
                  <p
                    v-if="willys && willysHasGaps"
                    class="basis-full text-xs text-amber-200"
                  >
                    Vid byte till styckpris räknas alla dagar från
                    {{ pickedDates[0] }} till {{ pickedDates.at(-1) }}, även
                    dagarna mellan dina val.
                  </p>
                </PricePickerWillysPackage>
                <template v-if="step === 0">
                  <div
                    v-if="packages.length"
                    class="office:lg:inline-flex office:lg:align-middle space-y-2"
                  >
                    <h2
                      v-if="!office"
                      class="font-body mb-0 text-sm font-semibold"
                    >
                      Snabbpaket
                    </h2>
                    <div class="flex flex-wrap gap-2">
                      <button
                        v-for="group in packages"
                        :key="group.name"
                        :aria-pressed="group.active"
                        :class="group.active ? 'white' : 'secondary'"
                        class="px-3 py-2 text-sm"
                        @click="
                          selectStores(group.active ? [] : group.ids, false)
                        "
                      >
                        {{ group.name }} · {{ group.ids.length }}
                      </button>
                    </div>
                    <p v-if="!office" class="text-xs text-neutral-300">
                      Ett snabbpaket ersätter ditt urval. Välj samma paket igen
                      för att avmarkera.
                    </p>
                  </div>
                  <PricePickerLocations
                    :key="flow"
                    :stores="visibleStores"
                    :half-sov="!!options.halfSov"
                    :shares="payload.selection.shares"
                    :flow="flow"
                    :occupancy="editingStaff ? occupancy : null"
                    :model-value="ids"
                    @update:model-value="selectStores($event, false)"
                  />
                  <PricePickerOccupancyTips
                    v-if="
                      editingStaff &&
                      catalog.identity.role === 'admin' &&
                      occupancy &&
                      tv &&
                      stores.length
                    "
                    :willys="willys"
                    :stores="catalog.butikstv"
                    :selected="stores"
                    :rows="occupancy.rows"
                    @add="selectStores([...ids, $event], false)"
                  />
                </template>
                <PricePickerPeriod
                  v-if="step === 1"
                  :period="period"
                  :options="options"
                  :fixed="!!fixedCampaign"
                  :share="loading || priceError ? null : quote?.tvShare"
                  :tv="tv"
                  :has-months="hasMonths"
                  :has-weeks="hasWeeks"
                  :willys="willys"
                  :role="editingStaff ? catalog.identity.role : 'customer'"
                  :willys-prices="
                    showMaterialPrices
                      ? loading || priceError
                        ? {}
                        : quote?.willysPrices
                      : null
                  "
                  :money="money"
                  :half-sov="!!options.halfSov"
                  :shares="payload.selection.shares"
                  :stores="stores"
                  :max-seconds="maxSeconds"
                  :loop="editingStaff ? catalog.tvLoopSeconds : 0"
                />
                <PricePickerSchedule
                  v-if="
                    step === 1 &&
                    editingStaff &&
                    !fixedCampaign &&
                    !willys &&
                    scheduleStores.length
                  "
                  :options="options"
                  :selection="payload.selection"
                  :stores="scheduleStores"
                />
                <div
                  v-if="invalidPortal && step >= 1"
                  role="alert"
                  class="space-y-2 rounded border border-amber-400/40 p-3 text-sm text-amber-200"
                >
                  <p>
                    Portalen kräver 5, 8, 10 eller 15 sekunder. Välj en
                    filmlängd som fungerar med dina butiker.
                  </p>
                  <div class="flex flex-wrap gap-2">
                    <button
                      class="secondary px-3"
                      v-for="n in portalLengths"
                      :key="n"
                      @click="setPortalLength(n)"
                    >
                      {{ n }} s
                    </button>
                    <button
                      class="px-1 underline"
                      @click="delete counts.prod_portalen"
                    >
                      Ta bort Portalen
                    </button>
                  </div>
                </div>
                <div
                  v-if="step === 2 && fixedCampaign"
                  class="office:border-(--line) space-y-2 rounded border border-white/20 p-4"
                >
                  <h2 class="h5">Ljudläggning ingår</h2>
                  <p>{{ fixedCampaign.note }}</p>
                  <p>
                    <span v-if="quote?.fixed && !loading && !priceError">
                      Värde {{ money(quote.material) }}.
                    </span>
                    Välj bort kampanjen för att ändra material.
                  </p>
                </div>
                <template v-else-if="step === 2">
                  <PricePickerScreenSpecs v-if="!tv" :stores="stores" />
                  <p
                    v-if="stillOnly.length"
                    role="status"
                    class="rounded border border-amber-400/40 p-3 text-sm text-amber-200"
                  >
                    {{ stillOnly.join(", ") }} visar bara stillbild. Lägg till
                    stillbildsproduktion eller välj färdigt material för de
                    skärmarna.
                  </p>
                  <p
                    v-if="restrictedRegions.length"
                    role="status"
                    class="rounded border border-amber-400/40 p-3 text-sm text-amber-200"
                  >
                    Produktion med besök behöver stämmas av för
                    {{ restrictedRegions.join(", ") }}. Alternativet är dolt för
                    kunder i dessa regioner.
                  </p>
                  <p class="text-sm text-neutral-300">
                    Välj kvalitetssäkring för färdigt material eller låt oss
                    producera din reklam. Ange antal för varje val.
                    <a
                      class="office:text-(--ink) mt-2 block w-fit text-white underline underline-offset-4"
                      href="/media-produktion#media-gallery"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Se exempelfilmer för {{ tv ? "Butiks-TV" : "storbild" }} ↗
                    </a>
                  </p>
                  <div
                    v-if="tv"
                    class="office:border-(--line) space-y-3 rounded border border-white/20 p-4 text-sm"
                  >
                    <details v-if="!editingStaff">
                      <summary class="cursor-pointer font-medium">
                        Flera filmer i samma kampanj
                      </summary>
                      <p class="mt-2">
                        Filmerna kan dela på visningstiden under samma period,
                        eller så kan vi byta film under kampanjen. Beskriv hur
                        du vill göra i meddelandet i sista steget.
                      </p>
                    </details>
                    <details v-if="!editingStaff">
                      <summary class="cursor-pointer font-medium">
                        Krav på ljud och innehåll
                      </summary>
                      <p class="mt-2">
                        Alla filmer för Butiks-TV ska ha ljud. Använd
                        royaltyfritt ljud med rättigheter för offentlig visning
                        i butik. Reklamen ska följa marknadsföringslagen och får
                        inte konkurrera med butiken eller marknadsplatsen.
                      </p>
                    </details>
                    <details v-if="!editingStaff">
                      <summary class="cursor-pointer font-medium">
                        Färdig film eller nyproduktion?
                      </summary>
                      <p class="mt-2">
                        Du kan kombinera färdiga filmer med nyproduktion. Skicka
                        färdig film som MP4 i 1920 × 1080 pixlar minst tre
                        arbetsdagar före start. Vi reglerar alltid ljudnivån och
                        granskar format, längd och läsbarhet. Du kan lägga till
                        inspelad speaker och royaltyfri musik.
                      </p>
                      <p class="mt-2">
                        Vid nyproduktion kan vi använda dina egna bilder och
                        filmklipp eller vår bildbank. På vissa orter kan vi
                        också filma på plats.
                      </p>
                    </details>
                    <label
                      v-if="editingStaff"
                      class="office:border-(--line) flex items-start gap-2 border-t border-white/15 pt-3"
                    >
                      <input
                        type="checkbox"
                        v-model="matchDuration"
                        :disabled="!matchDuration && tooManyToMatch"
                        @change="syncMaterials"
                      />
                      Matcha produktion utan besök med filmlängden
                    </label>
                    <p
                      v-if="editingStaff && !matchDuration"
                      class="text-xs text-neutral-300"
                    >
                      {{
                        tooManyToMatch
                          ? "Minska antalet filmer utan besök till högst tio för att aktivera matchning."
                          : "Du kan kombinera olika filmlängder."
                      }}
                    </p>
                  </div>
                  <PricePickerPortalInfo
                    v-if="hasPortal && !invalidPortal"
                    :hide-films="!preview"
                    :tv="tv"
                    :seconds="period.seconds"
                    :stores="stores"
                  />
                  <div
                    :class="
                      office
                        ? 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-3'
                        : 'contents space-y-5'
                    "
                  >
                    <div
                      v-for="option in availableMaterials"
                      :data-selected="!!materialCount(option.id)"
                      :key="option.id"
                      class="office:items-start office:gap-2 office:rounded-xl office:p-3.5 office:has-[video]:col-span-full office:data-[selected=true]:bg-(--selection) office:data-[selected=true]:border-(--action) grid grid-cols-[1fr_auto] items-center gap-4 rounded border p-4"
                      :class="
                        materialCount(option.id)
                          ? 'office:border-(--line) border-white/60 bg-neutral-800'
                          : 'office:border-(--line) border-white/20'
                      "
                    >
                      <div class="office:min-w-0">
                        <h2
                          class="font-body office:text-[0.875rem] mb-1 text-base leading-6 font-semibold"
                        >
                          {{
                            option.id === "btv_ready"
                              ? "Färdiga filmer och bilder"
                              : option.name
                          }}
                        </h2>
                        <p
                          v-if="
                            option.id !== 'btv_ready' &&
                            option.subtitle &&
                            !(preview && option.internal)
                          "
                          class="text-sm text-neutral-300"
                        >
                          {{ option.subtitle }}
                        </p>
                        <p
                          v-if="option.id === 'btv_ready'"
                          class="mt-1 text-xs text-neutral-300"
                        >
                          Skicka färdig MP4 (1920 × 1080 px) med ljud.
                          Kvalitetssäkring ingår. Ange hela antalet, högst
                          {{ option.maxCount }}. Välj sedan hur många som
                          behöver ljudläggning.
                        </p>
                        <p
                          v-if="option.id === 'btv_ready_audio'"
                          class="mt-1 text-xs text-neutral-300"
                        >
                          Kvalitetssäkring ingår. Du betalar bara det här priset
                          för varje film eller bild som vi ljudlägger.
                        </p>
                        <p class="my-2 text-sm">
                          <template v-if="option.id === 'btv_ready'"
                            >Kvalitetssäkring med eget ljud ·
                          </template>
                          <span
                            v-if="
                              showMaterialPrices &&
                              !(preview && option.internal)
                            "
                            >{{ money(option.price) }} ·
                          </span>
                          {{ option.days }} arbetsdagar
                        </p>
                        <PricePickerPortalFilms
                          v-if="option.id === 'prod_portalen' && !preview"
                          :option="option"
                          :price="
                            showMaterialPrices
                              ? money(option.price)
                              : 'Ingår i offert'
                          "
                          :count="counts[option.id] || 0"
                          @select="
                            counts[option.id] = (counts[option.id] || 0) + 1
                          "
                        />
                        <details
                          v-if="
                            option.description && !(preview && option.internal)
                          "
                          class="text-sm text-neutral-300"
                        >
                          <summary class="cursor-pointer">Läs mer</summary>
                          <p class="mt-2 whitespace-pre-line">
                            {{ option.description }}
                          </p>
                        </details>
                      </div>
                      <span v-if="preview && option.internal" class="text-sm"
                        >{{ counts[option.id] }} st</span
                      >
                      <label v-else class="office:text-right text-xs">
                        <span v-if="option.id === 'btv_ready'">Totalt</span>
                        <span v-else-if="option.id === 'btv_ready_audio'"
                          >Varav med ljud</span
                        >
                        <span v-else>Antal</span>
                        <input
                          type="number"
                          min="0"
                          :max="materialLimit(option)"
                          :value="materialCount(option.id)"
                          :disabled="materialLimit(option) === 0"
                          :aria-label="materialLabel(option)"
                          class="office:ml-auto mt-2 block w-17 px-2 py-2 text-base"
                          @input="changeCount(option, $event.target)"
                      /></label>
                    </div>
                  </div>
                  <p
                    v-if="!payload.selection.materials.length"
                    class="text-sm text-neutral-300"
                  >
                    Välj minst en artikel för att gå vidare.
                  </p>
                </template>
                <PricePickerPortalInfo
                  v-if="step === 3 && hasPortal"
                  :tv="tv"
                  :seconds="period.seconds"
                  :stores="stores"
                />
                <div
                  v-if="step === 3 && office && offerChanged"
                  class="rounded-xl border border-amber-400/50 p-4 text-sm"
                >
                  <p>
                    Du har ändrat {{ activeOffer.ref }}. Uppdatera offerten
                    eller släpp den för att skicka ett fristående ärende.
                  </p>
                  <div class="mt-2 flex flex-wrap gap-2">
                    <button
                      class="secondary px-3"
                      :disabled="!canSaveOffer || sending || savingOffer"
                      @click="saveOffer(true)"
                    >
                      Uppdatera {{ activeOffer.ref }}
                    </button>
                    <button
                      class="px-2 underline"
                      :disabled="sending || savingOffer"
                      @click="detachOffer"
                    >
                      Fortsätt utan offert
                    </button>
                  </div>
                </div>
                <PricePickerContact
                  v-show="step === 3"
                  :key="preview ? 'preview' : 'edit'"
                  :form="contactForm"
                  id="picker-contact"
                  ref="contact"
                  :request="request"
                  :active="step === 3"
                  :preview="!!preview"
                  :site="preview ? '' : catalog.turnstileSite"
                  :binding="binding"
                  :profile-key="catalog.draftKey"
                  @print="showDocument"
                  :payments="quote?.payments || []"
                  :disabled="submissionDisabled"
                  :busy="sending"
                  :error="sendError"
                  @submit="send"
                />
                <template v-if="editingStaff">
                  <p
                    v-if="occupancyError"
                    role="alert"
                    class="text-sm text-amber-200"
                  >
                    {{ occupancyError }}
                    <button
                      class="px-2 py-0 underline"
                      @click="refreshOccupancy"
                    >
                      Försök igen
                    </button>
                  </p>
                  <p
                    v-else-if="!occupancy && occupancyQuery"
                    role="status"
                    class="text-sm text-neutral-300"
                  >
                    Hämtar beläggning …
                  </p>
                  <PricePickerOccupancyPanel
                    v-if="occupancy && stores.length"
                    :stores="stores"
                    :occupancy="occupancy"
                    :expanded="step === 1"
                    @refresh="refreshOccupancy"
                  />
                </template>
              </section>

              <PricePickerSummary
                class="office:picker-panel office:p-3 office:sm:p-4.5 office:lg:top-20 office:lg:max-h-[calc(100dvh-6rem)] lg:max-h-[calc(100dvh-2.5rem)] lg:[scrollbar-width:thin] lg:overflow-auto print:max-h-none print:overflow-visible"
                v-bind="summaryProps"
                @extend="extendPeriod"
                @move="shiftStart"
              >
                <PricePickerPortalInfo
                  v-if="step === 3 && hasPortal"
                  class="hidden print:block"
                  :tv="tv"
                  :seconds="period.seconds"
                  :stores="stores"
                />
                <div class="flex flex-wrap gap-2 print:hidden">
                  <button
                    v-if="step"
                    class="transparent px-3"
                    :disabled="sending"
                    @click="go(step - 1)"
                  >
                    Tillbaka
                  </button>
                  <button
                    v-if="step < 3"
                    class="white ml-auto flex items-center gap-2 px-4"
                    :disabled="!canProceed"
                    @click="go(step + 1)"
                  >
                    Fortsätt<IconArrow class="size-4" />
                  </button>
                </div>
                <div
                  ref="summaryActions"
                  tabindex="-1"
                  class="space-y-3 print:hidden"
                >
                  <button
                    v-if="step === 3 && canProceed && !offerChanged"
                    class="w-full px-0 py-1 text-neutral-300 underline print:hidden"
                    @click="printOffer"
                  >
                    Skriv ut eller spara som PDF
                  </button>
                  <PricePickerActions
                    :key="campaignVersion"
                    v-show="!preview"
                    :disabled="
                      !!preview ||
                      sending ||
                      savingOffer ||
                      (!!stores.length && (!quote || loading || !!priceError))
                    "
                    :request="request"
                    :staff="staff"
                    :until="offerUntil"
                    :offer="offerChanged ? null : activeOffer"
                    @save="saveOffer(!!activeOffer, true)"
                    :step="preview?.campaign.step ?? step"
                    :site="catalog.turnstileSite"
                    :partner="
                      editingStaff &&
                      catalog.canContactPartner &&
                      tv &&
                      stores.some((s) => s.partner)
                    "
                    :portal="!!stores.length && hasPortal && !invalidPortal"
                    :quote="preview?.quote || quote"
                    :payload="preview?.payload || payload"
                    :contact="preview?.campaign.contactForm || contactForm"
                    :can-proceed="canProceed"
                    @print="!preview && showDocument($event)"
                    @proposal="showPriceProposal"
                    @internal="internal"
                    @copy="copySummary"
                    @reload="loadCatalog"
                  />
                  <span
                    v-if="copyFeedback"
                    class="text-xs print:hidden"
                    role="status"
                    >{{ copyFeedback }}</span
                  >
                </div>
              </PricePickerSummary>
              <PricePickerTermsAppendix v-if="step === 3 && canProceed" />
            </div>
            <PricePickerMobileBar
              :summary="summaryProps"
              @actions="focusSummaryActions"
              @extend="extendPeriod"
              @move="shiftStart"
            >
              <button
                v-if="step < 3"
                class="white flex shrink-0 items-center gap-2 px-4"
                :disabled="!canProceed"
                @click="go(step + 1)"
              >
                Fortsätt<IconArrow class="size-4" />
              </button>
              <button
                v-else
                type="submit"
                form="picker-contact"
                class="white max-w-[48%] shrink-0 px-3"
                :disabled="
                  submissionDisabled ||
                  (!!catalog.turnstileSite && !contactForm.challenge)
                "
              >
                {{
                  sending
                    ? "Skickar …"
                    : binding
                      ? "Beställ bindande"
                      : "Skicka förfrågan"
                }}
              </button>
            </PricePickerMobileBar>
          </div>
        </template>
      </div>
      <PricePickerLogin
        v-if="!documentView && !sharedOffer && !staff"
        :identity="catalog.identity"
        :request="request"
        class="mt-10 print:hidden"
        @change="changeSession"
      />
      <p
        class="mt-[8pt] hidden break-inside-avoid border-t border-slate-300 pt-[6pt] text-[8pt] print:block"
      >
        ADinQ AB behandlar kontaktuppgifter för bokning, avtal och fakturering.
        Läs mer om GDPR i punkt 10 i de allmänna villkoren.
      </p>
    </template>
  </main>
</template>

<script>
import { companyFields } from "#shared/price-picker/contact.js";
import { termsText } from "#shared/price-picker/terms.js";
import {
  bookingText,
  campaignPeriodText,
  campaignText,
  offerSections,
  offerText,
} from "#shared/price-picker/document.js";
import {
  materialForSelection,
  portalSeconds,
  visitRestricted,
} from "#shared/price-picker/materials.js";
import {
  dateAt,
  epoch,
  shareText,
  shareRatio,
  scheduleRows,
} from "#shared/price-picker/schedule.js";
import {
  campaignEnd,
  campaignSchedules,
  readyFilmCounts,
  removeSchedules,
  scheduleGrids,
  shiftCampaignStart,
  startField,
} from "~/utils/pricePicker.js";
import { quickPackages, willysPackage } from "~/utils/pricePickerLocations.js";

const currency = new Intl.NumberFormat("sv-SE", {
  style: "currency",
  currency: "SEK",
  maximumFractionDigits: 0,
});
function initialOptions() {
  return {
    unitPrices: {},
    tiers: {},
    shares: {},
    signTotals: {},
    signPercent: {},
    schedules: {},
  };
}
function todayInSweden() {
  return new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
}
function defaultUntil() {
  return dateAt(epoch(todayInSweden()) + 14);
}
function initialPeriod() {
  return {
    start: new Date(Date.now() + 14 * 86400000).toLocaleDateString("sv-SE", {
      timeZone: "Europe/Stockholm",
    }),
    end: "",
    indoorStart: "",
    byDate: false,
    ledEnd: "",
    dates: [],
    weekDates: [],
    pick: "",
    willysCustomSeconds: 12,
    seconds: 10,
    weeks: 12,
    months: 12,
    days: 1,
  };
}
function filledValues(obj) {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== "" && v != null),
  );
}
export default {
  data() {
    return {
      catalog: null,
      preview: null,
      matchDuration: true,
      campaignVersion: 0,
      unavailable: false,
      flow: "",
      step: 0,
      materialVisited: false,
      offerUntil: defaultUntil(),
      officeDark: false,
      activeOffer: null,
      offerTitle: "",
      offerMessage: "",
      offerError: "",
      savingOffer: false,
      ids: [],
      willys: false,
      period: initialPeriod(),
      counts: {},
      options: initialOptions(),
      documentView: null,
      scroll: 0,
      copyFeedback: "",
      sharedOffer: null,
      offerReceipt: null,
      editingReference: "",
      sharedContact: {},
      linkError: "",
      contactForm: {},
      quote: null,
      loading: false,
      priceError: "",
      timer: null,
      sessionTimer: null,
      occupancy: null,
      occupancyTimer: null,
      occupancyError: "",
      sending: false,
      sendError: "",
      receipt: null,
      steps: ["Platser", "Period", "Material", "Kontakt"],
      headings: [
        "Välj platser",
        "Välj period och format",
        "Reklammaterial och produktion",
        "Kontakt och fakturering",
      ],
    };
  },
  computed: {
    choices() {
      return [
        {
          flow: "butikstv",
          title: "Butiks-TV",
          image: "grocery-shopping.jpg",
          unit: "butiker",
          description:
            "Nå kunderna i matbutiken med reklamfilm och ljud. Välj enskilda butiker eller ett rikspaket.",
          cta: "Välj butiker",
        },
        {
          flow: "storbild",
          title: "Storbild",
          image: "led-screen-gislaved-hq.jpg",
          unit: "platser",
          description:
            "Syns på stora LED-skyltar utomhus eller skärmar inomhus. Välj plats och annonsformat.",
          cta: "Välj skärmar",
        },
      ].filter((c) => this.catalog[c.flow].length);
    },
    tv() {
      return this.flow === "butikstv";
    },
    staff() {
      return ["sales", "admin"].includes(this.catalog?.identity.role);
    },
    editingStaff() {
      return this.staff && !this.preview;
    },
    office() {
      return this.editingStaff && !this.sharedOffer;
    },
    campaigns() {
      return (this.catalog?.campaigns || []).filter(
        (c) =>
          (c.flow === "all" || c.flow === this.flow) &&
          (!this.willys || c.type !== "fixed_monthly"),
      );
    },
    fixedCampaign() {
      return this.catalog?.campaigns?.find(
        (c) => c.id === this.options.campaignId && c.type === "fixed_monthly",
      );
    },
    invalidPortal() {
      return (
        this.tv &&
        this.hasPortal &&
        !portalSeconds.includes(this.period.seconds)
      );
    },
    portalLengths() {
      return portalSeconds.filter((n) => n <= this.maxSeconds);
    },
    offerContext() {
      return JSON.stringify([
        this.payload,
        this.offerUntil,
        this.contactForm.company || "",
        this.contactForm.name || "",
        this.contactForm.orgNr || "",
        this.contactForm.email || "",
        this.offerTitle,
      ]);
    },
    offerChanged() {
      const offer = this.activeOffer;
      return (
        !!offer &&
        (offer.stale ||
          offer.context !== this.offerContext ||
          offer.total !== this.quote?.total)
      );
    },
    canSaveOffer() {
      return (
        this.editingStaff &&
        !!this.stores.length &&
        !!this.quote &&
        !this.loading &&
        !this.priceError &&
        !!this.offerUntil
      );
    },
    binding() {
      return (
        !!this.catalog?.binding &&
        !this.sharedOffer?.separate &&
        !this.quote?.quoteCount &&
        !this.receipt?.summary.quote.quoteCount
      );
    },
    visibleStores() {
      const all = this.catalog?.[this.flow] || [];
      if (!this.preview) return all;
      return all
        .filter((s) => !s.internal || this.preview.campaign.ids.includes(s.id))
        .map(
          ({
            fromPrice,
            timeUnit,
            maxLoopAds,
            sellableSlots,
            internal,
            hasCommission,
            ...s
          }) => ({
            ...s,
            maxSeconds: this.tv
              ? Math.max(
                  s.publicMaxSeconds,
                  this.preview.campaign.ids.includes(s.id)
                    ? this.preview.campaign.period.seconds
                    : 0,
                )
              : s.maxSeconds,
          }),
        );
    },
    showMaterialPrices() {
      return (
        !this.preview ||
        (this.options.customTotal == null &&
          this.options.customMaterial == null)
      );
    },
    scheduleStores() {
      return this.stores.filter((s) => s.mediaType !== "storbild_offert");
    },
    willysChoice() {
      if (!this.tv || !this.catalog?.willys) return null;
      return willysPackage(this.catalog.butikstv, this.preview?.campaign);
    },
    packages() {
      return quickPackages(this.visibleStores, this.flow).map((group) => ({
        ...group,
        active:
          !this.willys &&
          this.ids.length === group.ids.length &&
          group.ids.every((id) => this.ids.includes(id)),
      }));
    },
    occupancyQuery() {
      if (!this.editingStaff || !this.flow || this.receipt) return null;
      const { start, seconds, days, weeks, months, end } = this.period;
      if (!start) return null;
      const selection = { start };
      if (this.tv) {
        selection.seconds = seconds;
        if (this.willys) selection.willysDays = days;
        else if (months) selection.months = months;
        else if (end) selection.end = end;
        else return null;
      } else {
        selection.weeks = weeks;
        selection.halfSov = !!this.options.halfSov;
      }
      const chosen = this.payload.selection;
      for (const field of [
        "schedules",
        "shares",
        "tvSov",
        "ledEnd",
        "willysDates",
        "willysWeeks",
        "willysDays",
        "start",
      ])
        if (chosen[field] != null) selection[field] = chosen[field];
      if (this.willys && this.period.pick && !this.pickedDates.length)
        return null;
      if (selection.ledEnd) delete selection.weeks;
      // Location picks, filters, discounts and materials reuse the same stats.
      return JSON.stringify({ flow: this.flow, selection });
    },
    stores() {
      return this.visibleStores.filter((s) => this.ids.includes(s.id));
    },
    hasMonths() {
      return this.tv
        ? !this.willys
        : this.stores.some((s) => s.mediaType === "golftv");
    },
    hasWeeks() {
      return this.stores.some((s) => s.mediaType.startsWith("storbild_"));
    },
    hasLed() {
      return this.stores.some((s) => s.mediaType === "storbild_led");
    },
    stillOnly() {
      return this.counts.sb_film &&
        !this.counts.sb_stillbild &&
        !this.counts.sb_ready
        ? this.stores.filter((s) => !s.supportsMotion).map((s) => s.name)
        : [];
    },
    restrictedRegions() {
      return this.editingStaff && this.tv
        ? [...new Set(this.stores.filter(visitRestricted).map((s) => s.region))]
        : [];
    },
    hasPortal() {
      return (
        this.staff && !!this.counts[this.tv ? "prod_portalen" : "sb_portalen"]
      );
    },
    maxSeconds() {
      return Math.min(
        this.willys ? 15 : 20,
        ...this.stores.map((s) => s.maxSeconds),
      );
    },
    pickedDates() {
      return this.period.pick === "weeks"
        ? this.period.weekDates
        : this.period.dates;
    },
    willysHasGaps() {
      if (!this.period.pick) return false;
      const dates = this.pickedDates;
      return (
        dates.length > 1 && campaignEnd(dates[0], dates.length) !== dates.at(-1)
      );
    },
    payload() {
      const { end, seconds, months, weeks, days } = this.period;
      const start =
        this.period[startField(this.period, this.tv, this.hasWeeks)];
      const selection = {
        start,
        materials: Object.entries(this.counts)
          .filter(([, count]) => count)
          .map(([id, count]) => ({ id, count })),
      };
      if (this.tv) selection.seconds = seconds;
      if (this.willys) {
        if (this.period.pick) {
          selection.willysDates = [...this.pickedDates];
          selection.willysWeeks = this.period.pick === "weeks";
          selection.start = this.pickedDates[0] || start;
          selection.willysDays = this.pickedDates.length;
        } else selection.willysDays = days;
      }
      if (this.hasWeeks) {
        if (this.period.byDate) selection.ledEnd = this.period.ledEnd ?? "";
        else selection.weeks = weeks;
        if (this.hasMonths && this.period.indoorStart !== "")
          selection.indoorStart = this.period.indoorStart ?? "";
      }
      if (this.hasMonths) {
        if (months) selection.months = months;
        else selection.end = end ?? "";
      }
      if (this.staff) {
        Object.assign(selection, filledValues(this.options));
        for (const field of Object.keys(initialOptions())) {
          const values = filledValues(this.options[field]);
          if (Object.keys(values).length) selection[field] = values;
          else delete selection[field];
        }
        if (selection.campaignId) delete selection.discountLabel;
        // A nested date edit must invalidate any in-flight quote and saved draft.
        if (selection.schedules)
          selection.schedules = campaignSchedules(this.stores, selection);
      }
      return {
        flow: this.flow,
        ids: this.ids,
        selection,
        staffView: this.staff,
      };
    },
    draftPayload() {
      const current = this.preview?.campaign;
      const p = current?.period || this.period;
      // Bara utkastet minns inaktiva kalenderval. De ingår aldrig i ordern.
      const willysCalendar =
        (current?.willys ?? this.willys)
          ? {
              start: p.calendarStart,
              rangeStart: p.pick ? p.start : undefined,
              days: p.pick ? p.days : undefined,
              customSeconds: p.willysCustomSeconds,
              calendarDays: p.calendarDays,
              dates: p.pick === "dates" ? undefined : p.dates,
              weekDates: p.pick === "weeks" ? undefined : p.weekDates,
            }
          : undefined;
      return {
        ...(this.preview?.payload || this.payload),
        willysCalendar,
        payment: (current?.contactForm || this.contactForm).payment,
        until: this.staff ? this.offerUntil : undefined,
      };
    },
    // The local print view can include the buyer's own billing details.
    // These are never added to the document stored behind a customer link.
    printCampaign() {
      if (this.documentView || this.sharedOffer) return null;
      if (!this.receipt) {
        if (
          this.step !== 3 ||
          !this.canProceed ||
          this.loading ||
          this.offerChanged
        )
          return null;
        if (this.activeOffer?.sheet)
          return {
            sheet: this.activeOffer.sheet,
            schedule: this.activeOffer.schedule,
          };
      }
      const summary = this.receipt?.summary || this.summaryProps;
      const sheet = offerSections(summary, {
        ref: this.receipt?.offerRef,
        customer: this.receipt?.contact || this.contactForm,
        seller: this.editingStaff ? this.catalog.identity : {},
        issued: this.receipt?.date,
        receipt: !!this.receipt,
      });
      return {
        sheet,
        schedule: scheduleRows(summary.stores, summary.selection),
        confirmation: this.receipt,
      };
    },
    summaryProps() {
      return {
        quote: this.quote,
        selection: this.payload.selection,
        tv: this.tv,
        stores: this.stores,
        loading: this.loading,
        error: this.priceError,
        money: this.money,
        editable: this.step < 3,
        preview: !!this.preview,
        staff: this.editingStaff,
        until: this.editingStaff ? this.offerUntil : undefined,
      };
    },
    tooManyToMatch() {
      const { prod_5_7 = 0, prod_10 = 0, prod_15_20 = 0 } = this.counts;
      return prod_5_7 + prod_10 + prod_15_20 > 10;
    },
    availableMaterials() {
      return (this.quote?.materialOptions || []).filter((o) => {
        if (o.requires && !this.counts[o.requires]) return false;
        if (this.preview) {
          if (this.counts[o.id]) return true;
          if (o.internal) return false;
        }
        return (
          materialForSelection(
            o.id,
            this.stores,
            this.period.seconds,
            this.editingStaff,
            this.matchDuration,
          ) === o.id
        );
      });
    },
    submissionDisabled() {
      return (
        !this.canProceed || !!this.preview || this.sending || this.offerChanged
      );
    },
    canProceed() {
      if (this.savingOffer || (this.step > 0 && this.invalidPortal))
        return false;
      if (this.step === 0)
        return (
          this.stores.length > 0 &&
          !(this.fixedCampaign && (this.loading || this.priceError))
        );
      if (!this.quote || this.loading || this.priceError) return false;
      if (this.step === 1) return true;
      return (
        this.payload.selection.materials.length > 0 &&
        this.quote.periods.every((p) => p.start >= this.quote.minimumStart)
      );
    },
  },
  watch: {
    payload: {
      handler() {
        this.clearConsent();
        this.refreshQuote();
      },
    },
    occupancyQuery: "refreshOccupancy",
    "period.seconds": "syncMaterials",
    offerContext() {
      this.offerError = "";
      this.offerMessage = "";
    },
  },
  mounted() {
    try {
      this.officeDark = localStorage.getItem("adinq.picker.theme") === "dark";
    } catch {}
    window.addEventListener("hashchange", this.openLink);
    if ("BroadcastChannel" in window) {
      this.channel = new BroadcastChannel("adinq-picker");
      this.channel.onmessage = this.loadCatalog;
    }
    this.loadCatalog();
    window.addEventListener("pageshow", this.onPageShow);
  },
  beforeUnmount() {
    clearTimeout(this.timer);
    clearTimeout(this.sessionTimer);
    clearTimeout(this.occupancyTimer);
    this.channel?.close();
    window.removeEventListener("hashchange", this.openLink);
    window.removeEventListener("pageshow", this.onPageShow);
  },
  methods: {
    toggleTheme() {
      this.officeDark = !this.officeDark;
      try {
        localStorage.setItem(
          "adinq.picker.theme",
          this.officeDark ? "dark" : "light",
        );
      } catch {}
    },
    setPortalLength(n) {
      this.period.seconds = n;
      if (this.willys && [5, 8].includes(n))
        this.period.willysCustomSeconds = n;
    },
    selectCampaign(id) {
      const campaign = this.catalog.campaigns.find((c) => c.id === id);
      if (campaign?.type === "fixed_monthly") {
        if (
          this.willys ||
          this.stores.length > 1 ||
          this.stores[0]?.hasCommission
        ) {
          this.offerError =
            "Fastpriset gäller för en enda butik utan provision. Ändra urvalet först.";
          return;
        }
        if (
          (this.payload.selection.materials.length ||
            Object.keys(this.options.schedules).length ||
            this.options.customTotal != null ||
            this.options.customMaterial != null ||
            this.options.tvSov ||
            this.options.discountPct ||
            this.options.discountKr ||
            this.options.tierMonths ||
            Object.keys(this.options.tiers).length ||
            Object.keys(this.options.unitPrices).length) &&
          !window.confirm(
            "Ersätt period, filmlängd, material, egna scheman och prisval med fastprisets villkor?",
          )
        )
          return;
        this.period.months = campaign.fixedMonths;
        this.period.end = "";
        this.period.seconds = campaign.filmSeconds;
        this.counts = { btv_ready_audio: 1 };
        this.options = initialOptions();
        this.materialVisited = true;
      }
      this.offerError = "";
      this.options.campaignId = id;
      delete this.options.discountPct;
      delete this.options.discountKr;
    },
    detachOffer() {
      this.activeOffer = null;
      this.sendError = "";
      this.offerTitle = this.offerMessage = this.offerError = "";
    },
    loadOffer(data) {
      if (!this.editingStaff) return;
      this.restoreDraft(data);
      Object.assign(this.contactForm, data.contact);
      this.offerTitle = data.autoTitle ? "" : data.title;
      if (data.own && !data.orderRef) {
        this.activeOffer = { ...data, context: this.offerContext };
      } else {
        this.offerTitle = data.autoTitle
          ? ""
          : data.title.slice(0, 150) + " – kopia";
      }
      this.$nextTick(() => {
        this.offerMessage = this.activeOffer
          ? data.stale
            ? "Pris eller villkor har ändrats. Kontrollera kalkylen innan du uppdaterar offerten."
            : "Offerten har öppnats."
          : "Du arbetar med en kopia. Originalet ligger kvar.";
      });
    },
    showSavedOffer() {
      if (this.activeOffer && !this.offerChanged)
        this.showDocument({
          title: "Offert",
          text: this.activeOffer.document,
          offer: this.activeOffer,
        });
    },
    async saveOffer(update, show = false) {
      if (
        !this.canSaveOffer ||
        this.savingOffer ||
        this.sending ||
        (update && !this.activeOffer)
      )
        return;
      if (
        update &&
        !window.confirm(
          "Uppdatera " +
            this.activeOffer.ref +
            "? Alla som har kundlänken kommer att se de nya uppgifterna.",
        )
      )
        return;
      this.savingOffer = true;
      this.offerError = this.offerMessage = "";
      const context = this.offerContext;
      const version = this.campaignVersion;
      try {
        const offer = await this.request("campaign", {
          ...this.payload,
          action: update ? "updateOffer" : "saveOffer",
          token: update ? this.activeOffer.token : undefined,
          revision: update ? this.activeOffer.revision : undefined,
          expectedTotal: this.quote.total,
          step: this.step,
          until: this.offerUntil,
          title: this.offerTitle,
          company: this.contactForm.company,
          name: this.contactForm.name,
          email: this.contactForm.email,
          orgNr: this.contactForm.orgNr,
        });
        if (this.campaignVersion !== version) return;
        if (context !== this.offerContext) {
          // Behåll senare ändringar i formuläret men jämför dem med den sparade versionen.
          this.activeOffer = { ...offer, context };
          this.offerMessage =
            "Offerten finns i Sparade offerter. Senare ändringar ingår inte.";
          return;
        }
        this.offerTitle = offer.autoTitle ? "" : offer.title;
        this.activeOffer = { ...offer, context: this.offerContext };
        await this.$nextTick();
        this.offerMessage = offer.provisional
          ? "Preliminär offert sparad. Välj material och uppdatera för att aktivera bokning."
          : "Offerten har sparats.";
        this.sendError = "";
        if (show) this.showSavedOffer();
      } catch (error) {
        if (version !== this.campaignVersion) return;
        if ([401, 403].includes(error.status)) return this.loadCatalog();
        this.offerError = error.data?.message || "Offerten kunde inte sparas.";
      } finally {
        this.savingOffer = false;
      }
    },
    togglePreview() {
      if (!this.staff || this.sending || this.savingOffer) return;
      if (this.preview) {
        Object.assign(this, this.preview.campaign);
        this.quote = this.preview.quote;
        this.preview = null;
      } else {
        const {
          ids,
          willys,
          period,
          counts,
          options,
          matchDuration,
          step,
          materialVisited,
          contactForm,
        } = this;
        const campaign = {
          ids,
          willys,
          period,
          counts,
          options,
          matchDuration,
          step,
          materialVisited,
          contactForm,
        };
        this.preview = { campaign, quote: this.quote, payload: this.payload };
        // Isolate every editable object, including nested per-location schedules.
        Object.assign(this, JSON.parse(JSON.stringify(campaign)));
        this.contactForm = {
          payment: "",
          accepted: false,
          website: "",
        };
      }
      this.$refs.wizard.scrollIntoView({ block: "start" });
    },
    newOffer() {
      if (!this.editingStaff || this.sending || this.savingOffer) return;
      const currentDraft = this.$refs.draft?.matches;
      if (
        (this.ids.length ||
          Object.keys(companyFields(this.contactForm)).length) &&
        !window.confirm(
          "Börja på en ny kundoffert? Nuvarande val, priser och kunduppgifter rensas från formuläret." +
            (currentDraft
              ? " Det aktuella kampanjutkastet tas också bort."
              : ""),
        )
      )
        return;
      if (currentDraft) this.$refs.draft.remove();
      this.choose(this.flow);
      if (!this.tv) Object.assign(this.period, { weeks: 4, months: 6 });
    },
    switchMedium(next) {
      if (this.preview || this.sending || this.savingOffer) return;
      if (
        this.ids.length &&
        !this.receipt &&
        !window.confirm(
          "Byta medium? Platser, period, material och prisval rensas. Företagsuppgifterna följer med.",
        )
      )
        return;
      const fields = companyFields(this.contactForm);
      this.choose(next);
      Object.assign(this.contactForm, fields);
    },
    printOffer() {
      window.print();
    },
    focusSummaryActions() {
      this.$refs.summaryActions.focus({ preventScroll: true });
      this.$refs.summaryActions.scrollIntoView({ block: "center" });
    },
    showPriceProposal() {
      if (this.staff || !this.quote || this.loading || this.priceError) return;
      const sheet = offerSections(this.summaryProps, {
        customer: {},
        seller: {},
      });
      this.showDocument({
        title: "Prisförslag",
        text: offerText(sheet),
        offer: {
          sheet,
          schedule: scheduleRows(this.stores, this.payload.selection),
        },
        returnLabel: "Tillbaka till prisväljaren",
      });
    },
    showTerms() {
      this.showDocument({
        title: "ADinQ:s allmänna villkor",
        text: termsText,
        terms: true,
        returnLabel: "Tillbaka till prisväljaren",
      });
    },
    showDocument(doc) {
      this.scroll = window.scrollY;
      this.documentView = doc;
      this.$nextTick(() => window.scrollTo(0, 0));
    },
    closeDocument() {
      this.documentView = null;
      this.$nextTick(() => window.scrollTo(0, this.scroll));
    },
    internal() {
      if (!this.staff || !this.quote?.items) return;
      const q = this.quote;
      const rows = new Map(q.items.map((row) => [row.id, row]));
      const {
        commissionNet,
        regularNet,
        materialDiscount,
        materialNet,
        totalAdjustment,
      } = q.breakdown;
      const discount = (amount, percent) =>
        this.money(amount) +
        (percent != null
          ? " (" +
            percent.toLocaleString("sv-SE", {
              maximumFractionDigits: 1,
            }) +
            " %)"
          : "");
      const lines = this.stores.map((s) => {
        const row = rows.get(s.id);
        return [
          s.name + " (" + s.id + ")",
          row.hasCommission ? "Provision" : "Utan provision",
          row.tier
            ? "Prisbas " +
              row.tier +
              (s.mediaType.startsWith("storbild_") ? " v" : " mån")
            : "",
          row.tierWarning ? "Ändrad prisbas vid provision" : "",
          s.mediaType === "storbild_led"
            ? shareText(shareRatio(s, this.payload.selection), s)
            : "",
          row.schedule,
          row.activeDays
            ? row.activeDays + (row.activeDays === 1 ? " dag" : " dagar")
            : "",
          row.basePrice != null ? "Grundpris " + this.money(row.basePrice) : "",
          row.unitPrice != null
            ? "Enhetspris " + this.money(row.unitPrice)
            : "",
          this.options.unitPrices?.[s.id] != null ||
          this.options.signTotals?.[s.id] != null
            ? "Specialpris"
            : "",
          row.total != null
            ? "Mängdrabatt " +
              discount(row.volumeDiscount, row.volumeDiscountPct)
            : "",
          row.total != null
            ? (this.options.campaignId ? "Kampanjrabatt " : "Säljrabatt ") +
              discount(row.salesDiscount, row.salesDiscountPct)
            : "",
          row.total != null
            ? "Netto " + this.money(row.net)
            : "Enligt separat offert",
        ]
          .filter(Boolean)
          .join(" · ");
      });
      this.showDocument({
        title: "Intern säljarkalkyl",
        schedules: scheduleGrids(this.scheduleStores, this.payload.selection),
        text: [
          this.catalog.identity.name,
          this.offerUntil
            ? "Offert giltig till och med " + this.offerUntil
            : null,
          this.contactForm.payment
            ? "Betalningsintervall · " + this.contactForm.payment
            : null,
          [
            this.contactForm?.company,
            this.contactForm?.popularName,
            this.contactForm?.orgNr,
          ]
            .filter(Boolean)
            .join(" · "),
          [
            this.contactForm?.name,
            this.contactForm?.email,
            this.contactForm?.phone,
          ]
            .filter(Boolean)
            .join(" · "),
          this.tv ? "Filmlängd " + this.period.seconds + " s" : null,
          q.tvShare?.label,
          q.fixed?.note,
          ...q.periods.map(campaignPeriodText),
          ...lines,
          ...q.materialLines.map((m) => m.count + " × " + m.name),
          "Sändningstid efter mängdrabatt " + this.money(q.media),
          this.catalog.campaigns.find((c) => c.id === this.options.campaignId)
            ?.name || this.options.discountLabel,
          (this.options.campaignId ? "Kampanjrabatt " : "Säljrabatt ") +
            this.money(q.mediaDiscount),
          "Provisionsgrundande sändning netto " + this.money(commissionNet),
          "Övrig sändning netto " + this.money(regularNet),
          materialDiscount
            ? "Materialrabatt " + this.money(materialDiscount)
            : "",
          "Material netto " + this.money(materialNet),
          totalAdjustment
            ? "Justering till fast totalpris " + this.money(totalAdjustment)
            : "",
          (q.quoteCount ? "Delsumma exkl. moms " : "Totalt exkl. moms ") +
            this.money(q.total),
        ]
          .filter(Boolean)
          .join("\n\n"),
      });
    },
    receiptOffer() {
      if (!this.receipt || !this.staff) return;
      const { summary, contact, reference, offerRef, date } = this.receipt;
      const sheet = offerSections(summary, {
        ref: offerRef,
        reference,
        issued: date,
        customer: contact,
        seller: this.catalog.identity,
        until: this.offerUntil,
        receipt: true,
      });
      this.showDocument({
        title: "Offert",
        text: offerText(sheet),
        offer: {
          sheet,
          schedule: scheduleRows(summary.stores, summary.selection),
        },
        returnLabel: this.binding
          ? "Visa beställningsunderlag"
          : "Visa bokningsförfrågan",
      });
    },
    editCopy() {
      const current = this.receipt;
      if (!current || this.sending) return;
      this.editingReference = current.reference;
      const form = {
        ...companyFields(current.contact),
        payment: current.contact.payment,
        notes: current.contact.notes,
        accepted: false,
        authorized: false,
        terms: false,
        website: "",
        challenge: "",
      };
      this.copyFeedback = "";
      this.sendError = "";
      this.contactForm = form;
      this.receipt = null;
      this.step = 3;
      this.refreshQuote();
      window.scrollTo(0, 0);
    },
    async copySummary() {
      try {
        const receipt = this.receipt || this.offerReceipt;
        const text = this.offerReceipt
          ? "Ursprunglig offert\n" + this.sharedOffer.document
          : campaignText({
              ...(this.receipt?.summary || {
                quote: this.quote,
                selection: this.payload.selection,
                stores: this.stores,
              }),
              clipboard: true,
            });
        await navigator.clipboard.writeText(
          bookingText(
            text,
            receipt?.contact || this.contactForm,
            receipt?.reference,
            this.binding,
          ),
        );
        this.copyFeedback = "Sammanställningen har kopierats.";
      } catch {
        this.copyFeedback =
          "Kunde inte kopiera. Markera texten i sammanställningen.";
      }
    },
    shiftStart(start) {
      shiftCampaignStart(
        this.period,
        start,
        this.stores,
        this.options.schedules,
        this.willys,
      );
    },
    async openLink() {
      if (!this.catalog) return;
      const target = new URL(window.location.href);
      if (target.searchParams.has("o")) {
        target.hash = "o=" + encodeURIComponent(target.searchParams.get("o"));
        target.searchParams.delete("o");
        history.replaceState(history.state, "", target);
      }
      const hash = window.location.hash;
      const params = new URLSearchParams(hash.slice(1));
      const token =
        params.get("o") || params.get("offert") || params.get("kampanj");
      if (!token) {
        if (this.sharedOffer) this.choose(this.catalog.defaultFlow);
        return;
      }
      const catalog = this.catalog;
      this.choose(catalog.defaultFlow);
      try {
        const offer = params.has("o") || params.has("offert");
        const data = await this.request("campaign", {
          action: offer ? "openOffer" : "openShare",
          token,
        });
        if (this.catalog !== catalog || window.location.hash !== hash) return;
        if (offer) this.sharedOffer = { ...data, token };
        else {
          this.restoreDraft(data);
          history.replaceState(
            history.state,
            "",
            location.pathname + location.search,
          );
        }
      } catch (e) {
        this.linkError = e.data?.message || "Länken kunde inte öppnas.";
      }
    },
    leaveOffer() {
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
      this.choose(this.catalog.defaultFlow);
    },
    async requestOffer(contact) {
      if (this.sending || !this.sharedOffer) return;
      this.sending = true;
      this.sendError = "";
      const current = this.sharedOffer;
      try {
        const response = await this.request("booking", {
          offerToken: current.token,
          offerRevision: current.revision,
          expectedTotal: current.total,
          contact,
          binding: this.binding,
          challenge: contact.challenge,
        });
        if (current === this.sharedOffer) {
          this.offerReceipt = {
            ...response,
            contact: { ...contact },
            binding: this.binding,
            date: todayInSweden(),
          };
          window.scrollTo(0, 0);
        }
      } catch (e) {
        this.sendError = e.data?.message || "Kunde inte skicka förfrågan.";
      } finally {
        this.sending = false;
      }
    },
    extendPeriod(days) {
      if (this.willys) {
        if (this.period.pick) {
          const start = this.pickedDates[0];
          if (
            !start ||
            !window.confirm(
              "Ersätt dina valda datum med " +
                days +
                " sammanhängande dagar från " +
                start +
                "?",
            )
          )
            return;
          Object.assign(this.period, { start, pick: "" });
        }
        this.period.days = days;
      } else {
        if (this.hasMonths) this.period.months = 12;
        if (this.hasWeeks) {
          this.period.weeks = 52;
          this.period.byDate = false;
        }
      }
    },
    refreshOccupancy() {
      clearTimeout(this.occupancyTimer);
      this.occupancy = null;
      this.occupancyError = "";
      const query = this.occupancyQuery;
      if (!query) return;
      const catalog = this.catalog;
      const current = () =>
        this.catalog === catalog &&
        this.occupancyQuery === query &&
        this.occupancyTimer === timer;
      const timer = setTimeout(async () => {
        try {
          const stats = await this.request("occupancy", JSON.parse(query));
          if (current()) this.occupancy = stats;
        } catch (error) {
          if (!current()) return;
          if ([401, 403].includes(error.status)) return this.loadCatalog();
          this.occupancyError =
            error.status === 400
              ? "Kontrollera kampanjens period och format för att se beläggningen."
              : "Beläggningen kunde inte hämtas.";
        }
      }, 200);
      this.occupancyTimer = timer;
    },
    money: (value) => currency.format(value),
    request(path, body) {
      return $fetch("/api/price-picker/" + path, {
        method: body ? "POST" : "GET",
        body,
        retry: 0,
      });
    },
    onPageShow(event) {
      if (event.persisted) this.loadCatalog();
    },
    changeSession() {
      this.channel?.postMessage("refresh");
      this.loadCatalog();
    },
    async loadCatalog() {
      clearTimeout(this.sessionTimer);
      this.unavailable = false;
      this.catalog = null;
      this.choose("");
      try {
        this.catalog = await this.request("catalog");
        if (this.staff) {
          this.sessionTimer = setTimeout(
            this.loadCatalog,
            this.catalog.identity.sessionRemaining,
          );
        }
        this.choose(this.catalog.defaultFlow);
        await this.openLink();
      } catch {
        this.unavailable = true;
      }
    },
    choose(flow) {
      this.campaignVersion++;
      this.detachOffer();
      this.preview = null;
      this.matchDuration = true;
      this.quote = null;
      this.flow = flow;
      this.documentView = null;
      this.sharedOffer = null;
      this.offerReceipt = null;
      this.sharedContact = {};
      this.editingReference = "";
      this.linkError = "";
      this.copyFeedback = "";
      this.contactForm = { payment: "", accepted: false, website: "" };
      this.step = 0;
      this.offerUntil = defaultUntil();
      this.materialVisited = false;
      this.period = initialPeriod();
      this.receipt = null;
      this.sendError = "";
      this.ids = [];
      this.willys = false;
      this.counts = {};
      this.options = initialOptions();
      if (import.meta.client) window.scrollTo(0, 0);
    },
    restoreDraft({
      flow,
      ids,
      selection,
      step,
      payment,
      until,
      willysCalendar,
    }) {
      const {
        start,
        end,
        seconds,
        weeks,
        months,
        willysDays,
        willysDates,
        willysWeeks,
        indoorStart,
        ledEnd,
        materials,
        ...options
      } = selection;
      this.choose(flow);
      this.materialVisited = step >= 2 || !!materials.length;
      if (payment) this.contactForm.payment = payment;
      if (this.staff && until !== undefined) this.offerUntil = until;
      this.period = {
        start: willysCalendar?.rangeStart ?? start,
        calendarStart:
          willysCalendar?.start ?? (willysDates ? start : undefined),
        end: end || "",
        indoorStart: indoorStart || "",
        byDate: !!ledEnd,
        ledEnd: ledEnd || "",
        pick: willysDates ? (willysWeeks ? "weeks" : "dates") : "",
        dates:
          !willysWeeks && willysDates
            ? willysDates
            : willysCalendar?.dates || [],
        weekDates: willysWeeks ? willysDates : willysCalendar?.weekDates || [],
        willysCustomSeconds:
          willysCalendar?.customSeconds ??
          (willysDays && ![7.5, 10, 15].includes(seconds) ? seconds : 12),
        calendarDays: willysCalendar?.calendarDays ?? 366,
        seconds: seconds ?? 10,
        weeks: weeks ?? 12,
        months: end ? 0 : (months ?? 12),
        days: willysCalendar?.days ?? willysDays ?? 1,
      };
      if (this.staff)
        this.options = {
          ...initialOptions(),
          ...options,
        };
      this.counts = Object.fromEntries(
        materials.map(({ id, count }) => [id, count]),
      );
      if (this.staff && this.tv)
        this.matchDuration = !materials.some(
          ({ id }) =>
            materialForSelection(id, [], this.period.seconds, true, true) !==
            id,
        );
      this.selectStores(ids, !!willysDays);
      this.step = step;
    },
    selectStores(ids, willys) {
      if (this.willys && !willys) {
        this.period.months = 0;
        if (this.period.pick && this.pickedDates.length) {
          this.period.start = this.pickedDates[0];
          this.period.end = this.pickedDates.at(-1);
        } else
          this.period.end = campaignEnd(this.period.start, this.period.days);
        this.period.pick = "";
        this.period.dates = [];
        this.period.weekDates = [];
      }
      this.ids = ids;
      this.willys = willys;
      if (!willys) delete this.options.publicWillys;
      else {
        delete this.options.tvSov;
        if (this.fixedCampaign) delete this.options.campaignId;
      }
      if (this.tv)
        this.period.seconds = Math.min(
          this.maxSeconds,
          this.period.seconds || 10,
        );
      this.syncMaterials();
      const removed = (id) => willys || !ids.includes(id);
      removeSchedules(
        this.options.schedules,
        Object.keys(this.options.schedules).filter(removed),
      );
      for (const field of Object.keys(initialOptions())) {
        if (field === "schedules") continue;
        for (const id of Object.keys(this.options[field]))
          if (removed(id)) delete this.options[field][id];
      }
      if (!this.hasMonths) delete this.options.tierMonths;
      if (!this.hasLed) {
        delete this.options.tierWeeks;
        delete this.options.halfSov;
      }
    },
    syncMaterials() {
      if (!this.stores.length) return;
      for (const [id, count] of Object.entries(this.counts)) {
        const next = materialForSelection(
          id,
          this.stores,
          this.period.seconds,
          this.staff,
          this.matchDuration,
        );
        if (next === id) continue;
        delete this.counts[id];
        if (next && count) this.counts[next] = (this.counts[next] || 0) + count;
      }
    },
    resetPrices() {
      // Admin återställer specialpriser utan att ta bort kampanj eller säljarens rabatt.
      const options = { ...this.options, unitPrices: {}, signTotals: {} };
      for (const key of [
        "customTotal",
        "customMaterial",
        "offerLabel",
        "excludeCommission",
      ])
        delete options[key];
      if (this.catalog.identity.role !== "admin")
        for (const key of [
          "campaignId",
          "discountPct",
          "discountKr",
          "discountLabel",
        ])
          delete options[key];
      this.options = options;
    },
    toggleWillys() {
      if (this.willys) return this.selectStores([], false);
      const { ids, publicOnly } = this.willysChoice;
      if (publicOnly) this.options.publicWillys = true;
      if ([5, 20].includes(this.period.seconds)) this.period.seconds = 10;
      Object.assign(this.period, {
        days: 1,
        willysCustomSeconds: [7.5, 10, 15].includes(this.period.seconds)
          ? 12
          : Math.min(this.period.seconds || 12, 15),
        pick: "",
        dates: [],
        weekDates: [],
        calendarStart: undefined,
        calendarDays: 366,
      });
      this.selectStores(ids, true);
    },
    materialLabel({ id, name }) {
      if (id === "btv_ready") return "Totalt antal färdiga filmer och bilder";
      if (id === "btv_ready_audio") return "Varav med ljudläggning";
      return "Antal " + name;
    },
    materialCount(id) {
      if (id === "btv_ready")
        return (
          (this.counts.btv_ready || 0) + (this.counts.btv_ready_audio || 0)
        );
      return this.counts[id] || 0;
    },
    materialLimit({ id, maxCount }) {
      return id === "btv_ready_audio"
        ? this.materialCount("btv_ready")
        : maxCount;
    },
    changeCount(option, input) {
      const count = input.valueAsNumber;
      const value = Number.isInteger(count)
        ? Math.max(0, Math.min(this.materialLimit(option), count))
        : 0;
      if (input.value) input.value = value;
      if (option.id === "btv_ready" || option.id === "btv_ready_audio") {
        const total =
          option.id === "btv_ready" ? value : this.materialCount("btv_ready");
        const audio =
          option.id === "btv_ready_audio"
            ? value
            : this.counts.btv_ready_audio || 0;
        Object.assign(this.counts, readyFilmCounts(total, audio));
        return;
      }
      this.counts[option.id] = value;
      if (!this.counts[option.id])
        for (const item of this.quote.materialOptions)
          if (item.requires === option.id) delete this.counts[item.id];
    },
    refreshQuote() {
      clearTimeout(this.timer);
      const payload = this.payload;
      this.priceError = "";
      this.sendError = "";
      this.copyFeedback = "";
      this.loading = !!payload.ids.length && payload.selection.end !== "";
      if (this.willys && this.period.pick && !this.pickedDates.length) {
        this.loading = false;
        this.quote = null;
        this.priceError =
          this.period.pick === "weeks"
            ? "Välj minst en hel vecka för rikspaketet."
            : "Välj minst en dag för rikspaketet.";
        return;
      }
      if (!this.loading) {
        this.quote = null;
        if (payload.ids.length)
          this.priceError = "Ange ett slutdatum för kampanjen.";
        return;
      }
      this.timer = setTimeout(async () => {
        try {
          const next = await this.request(
            "quote",
            this.willys
              ? {
                  ...payload,
                  willysCustomSeconds: this.period.willysCustomSeconds,
                }
              : payload,
          );
          if (this.payload === payload) this.quote = next;
        } catch (error) {
          if (this.payload === payload && error.status === 401 && this.staff) {
            this.loadCatalog();
          } else if (this.payload === payload)
            this.priceError =
              error.status === 400
                ? error.data.message
                : "Kunde inte beräkna priset. Försök igen.";
        } finally {
          if (this.payload === payload) this.loading = false;
        }
      }, 180);
    },
    clearConsent() {
      this.contactForm.accepted = false;
      this.contactForm.authorized = false;
      this.contactForm.terms = false;
    },
    go(index) {
      if (index === 2 && this.step === 1 && !this.materialVisited) {
        this.materialVisited = true;
        const id = this.tv ? "btv_ready" : "sb_ready";
        if (
          !this.payload.selection.materials.length &&
          this.quote?.materialOptions.some((o) => o.id === id)
        )
          this.counts[id] = 1;
      }
      if (index !== 3) {
        this.contactForm.challenge = "";
        this.clearConsent();
      }
      this.step = index;
      this.$refs.wizard.scrollIntoView({ block: "start" });
    },
    async send(contact) {
      if (this.preview || this.sending || !this.canProceed) return;
      if (this.offerChanged) {
        this.sendError =
          "Uppdatera eller släpp den aktiva offerten i säljpanelen först.";
        return;
      }
      this.sending = true;
      this.sendError = "";
      try {
        const summary = {
          quote: this.quote,
          selection: this.payload.selection,
          stores: this.stores,
          tv: this.tv,
        };
        const catalog = this.catalog;
        const submitted = { ...contact };
        const response = await this.request("booking", {
          ...this.payload,
          offerToken: this.activeOffer?.token,
          offerRevision: this.activeOffer?.revision,
          contact: submitted,
          binding: this.binding,
          challenge: submitted.challenge,
          expectedTotal: this.quote.total,
        });
        if (catalog !== this.catalog) return;
        if (this.$refs.draft?.matches) this.$refs.draft.remove();
        this.receipt = {
          ...response,
          summary,
          binding: this.binding,
          date: todayInSweden(),
          contact: submitted,
          offerRef: this.activeOffer?.ref,
        };
        this.detachOffer();
        window.scrollTo(0, 0);
      } catch (error) {
        if (error.status === 401 && this.staff) return this.loadCatalog();
        if (error.status === 409) {
          this.clearConsent();
          this.refreshQuote();
        }
        this.sendError = [400, 409, 429, 502, 503].includes(error.status)
          ? error.data.message
          : "Förfrågan kunde inte skickas. Försök igen om en stund.";
      } finally {
        this.sending = false;
      }
    },
  },
};
</script>
