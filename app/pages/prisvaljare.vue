<script setup>
import IconArrow from "~icons/heroicons/arrow-right";
import IconBack from "~icons/heroicons/arrow-left";
useNoIndexSeo("Prisväljaren – ADinQ");
definePageMeta({ keepalive: false });

// Sidans omslag och navigering ligger utanför prisväljarens mall.
useHead({
  bodyAttrs: {
    class: [
      "not-print:has-[#prisvaljare[data-light]]:bg-[#f6f7f9]",
      "print:bg-white print:[&_#navbar]:hidden print:[&_div:has(>#prisvaljare)]:bg-white",
    ],
  },
});
</script>

<template>
  <main
    id="prisvaljare"
    :data-light="light || undefined"
    class="mx-auto w-full max-w-7xl px-4 py-10 sm:px-8 sm:py-16 print:[&~div]:hidden"
    :class="
      light && [
        'not-print:bg-[#f6f7f9] not-print:text-[#16181d] not-print:scheme-light',
        'not-print:[&_:is(h1,h2,h3,h4,label,summary,strong,a)]:text-[#242933]',
        'not-print:[&_:is(.text-neutral-300,.text-neutral-400)]:text-[#242933]',
        'not-print:[&_:is(.text-red-300,.text-red-400,.text-amber-100,.text-amber-200,.text-amber-300)]:text-[#96233b]',
        'not-print:[&_.text-emerald-200]:text-[#046344]',
        'not-print:[&_:is(.bg-neutral-800,.bg-neutral-900,dialog,input,textarea,select)]:bg-white',
        'not-print:[&_:is(.bg-neutral-800,.bg-neutral-900,dialog,input,textarea,select)]:text-[#16181d]',
        'not-print:[&_:is(input,textarea,select,details,aside,.border,.border-y,.border-t,.border-b)]:border-[#b9c1cb]',
        'not-print:[&_button.transparent]:text-[#222733]',
        'not-print:[&_button:where(.secondary,.white)]:bg-[#222733] not-print:[&_button:where(.secondary,.white)]:text-white',
        'not-print:[&_button]:aria-pressed:bg-[#942536] not-print:[&_button]:aria-pressed:text-white',
      ]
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
      <p
        v-if="editingReference && !documentView && !receipt && !offerReceipt"
        role="status"
        class="mb-4 rounded border border-amber-400/40 p-3 text-sm text-amber-200 print:hidden"
      >
        Du redigerar en kopia. Ärendet {{ editingReference }} finns kvar
        oförändrat. Om du skickar igen skapas ett nytt ärende.
      </p>
      <div
        class="mb-4 flex flex-wrap items-center justify-end gap-x-5 gap-y-1 print:hidden"
      >
        <template v-if="!documentView">
          <PricePickerHelp
            :request="request"
            :site="catalog.turnstileSite"
            :preview="!!preview"
            @reload="loadCatalog"
          />
          <button
            type="button"
            class="px-0 text-xs underline"
            @click="showTerms"
          >
            Allmänna villkor
          </button>
        </template>
        <button class="px-0 text-xs underline" @click="toggleTheme">
          {{ light ? "Mörkt läge" : "Ljust läge" }}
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
      <div v-show="!documentView">
        <p
          v-if="linkError"
          class="mb-6 rounded border border-amber-400/40 p-4 text-amber-200"
          role="alert"
        >
          {{ linkError }}
        </p>
        <section
          v-if="sharedOffer"
          class="mx-auto max-w-3xl space-y-6 print:text-black"
        >
          <h1 class="h2">
            {{
              offerReceipt
                ? binding
                  ? "Beställning enligt offert"
                  : "Förfrågan enligt offert"
                : "Offert från ADinQ"
            }}
          </h1>
          <template v-if="offerReceipt">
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
            <h2 class="h4">Ursprunglig offert</h2>
          </template>
          <p class="break-words whitespace-pre-line">
            {{ sharedOffer.document }}
          </p>
          <PricePickerWeekGrid :rows="sharedOffer.schedule" />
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
              <button class="secondary px-3" @click="editCopy">
                Tillbaka och ändra kontaktuppgifter i en kopia
              </button>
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
              <h1 class="mb-5 text-4xl sm:text-5xl">Var vill du synas?</h1>
              <p class="mx-auto max-w-xl text-neutral-300">
                Välj platser, period och material för att beräkna priset.
              </p>
            </header>
            <div v-if="choices.length" class="grid gap-6 md:grid-cols-2">
              <button
                v-for="choice in choices"
                :key="choice.flow"
                class="group relative flex flex-col overflow-hidden rounded border border-white/25 bg-neutral-800 p-0 text-left hover:border-white/70 focus-visible:outline-2"
                @click="switchMedium(choice.flow)"
              >
                <div class="relative w-full overflow-hidden">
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
                    class="absolute bottom-4 left-5 rounded bg-neutral-950/85 px-3 py-1.5 text-xs font-medium text-white"
                    >{{ catalog[choice.flow].length }} {{ choice.unit }}</span
                  >
                </div>
                <div class="flex grow flex-col items-start p-6 sm:p-8">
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
            class="mx-auto max-w-2xl space-y-6 py-16 text-center"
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
              ref="summary"
              class="text-left"
              completed
              :money="money"
              v-bind="receipt.summary"
            >
              <div class="space-y-1 border-t border-white/20 pt-4 break-words">
                <h3 class="font-body mb-2 text-base font-semibold">
                  Beställare och fakturering
                </h3>
                <p>
                  {{ receipt.contact.company }} · {{ receipt.contact.orgNr }}
                </p>
                <p v-if="receipt.contact.popularName">
                  {{ receipt.contact.popularName }}
                </p>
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
                  {{ catalog.identity.email }} {{ sellerPhone }}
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
              <button class="secondary" @click="$refs.summary.print()">
                Skriv ut eller spara som PDF
              </button>
              <button class="secondary px-3" @click="copySummary">
                Kopiera sammanställning</button
              ><span role="status">{{ copyFeedback }}</span>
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
          </div>
          <div
            v-else
            :key="campaignVersion"
            ref="wizard"
            class="scroll-mt-5 pb-24 lg:pb-0 print:pb-0"
          >
            <section
              v-if="staff"
              class="mb-5 flex flex-wrap items-center justify-between gap-4 rounded border border-white/20 p-4 text-sm print:hidden"
            >
              <p v-if="preview" class="max-w-md">
                <strong>Kundvy</strong> · Du testar en kopia av offerten.
                Ingenting sparas eller skickas.
              </p>
              <div v-else class="flex flex-wrap items-center gap-4">
                <p class="break-all">
                  <strong>{{ catalog.identity.name }}</strong><br />{{
                    catalog.identity.email
                  }}
                </p>
                <label class="mb-0"
                  >Säljarens telefon (valfritt)
                  <input
                    v-model.trim="sellerPhone"
                    type="tel"
                    autocomplete="off"
                    maxlength="30"
                    class="mt-1 block w-full py-2"
                    :aria-invalid="phoneInvalid"
                    @blur="sellerPhone = formatSwedishPhone(sellerPhone)"
                  />
                  <span
                    v-if="phoneInvalid"
                    class="mt-1 block text-xs text-red-300"
                    >Kontrollera telefonnumret.</span
                  >
                </label>
              </div>
              <div class="flex flex-wrap gap-3">
                <button
                  class="secondary px-3"
                  :disabled="sending"
                  @click="togglePreview"
                >
                  {{
                    preview
                      ? "Tillbaka till säljläge"
                      : "Förhandsgranska som kund"
                  }}
                </button>
                <button
                  v-if="!preview"
                  class="white px-3"
                  :disabled="sending"
                  @click="newOffer"
                >
                  Ny kundoffert
                </button>
              </div>
            </section>
            <div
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
              class="mb-8 grid grid-cols-4 border-b border-white/15 print:hidden"
              aria-label="Kampanjsteg"
            >
              <button
                v-for="(label, i) in steps"
                :key="label"
                :aria-current="step === i ? 'step' : undefined"
                :disabled="i > step || sending"
                :class="
                  step === i
                    ? 'border-red-500'
                    : 'border-transparent disabled:text-neutral-400'
                "
                class="flex flex-col items-center gap-2 rounded-none border-b-2 px-0 py-4 text-xs transition-none sm:flex-row sm:text-sm"
                @click="go(i)"
              >
                <span
                  class="flex size-7 items-center justify-center rounded-full"
                  :class="step === i ? 'bg-white text-black' : 'bg-neutral-800'"
                  >{{ i + 1 }}</span>{{ label }}
              </button>
            </nav>

            <div
              class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10 print:block"
            >
              <section class="min-w-0 space-y-5 print:hidden">
                <h1 class="h3 mb-5">{{ headings[step] }}</h1>
                <div
                  v-if="willys && step <= 1"
                  class="flex flex-wrap items-center justify-between gap-3 rounded border border-white/25 p-4 text-sm"
                >
                  <strong
                    >Rikspaket · Alla Willys · {{ ids.length }} butiker</strong
                  >
                  <button
                    type="button"
                    class="secondary px-3"
                    @click="selectStores(ids, false)"
                  >
                    Byt till styckpris per butik
                  </button>
                  <p v-if="willysHasGaps" class="text-xs text-amber-200">
                    Vid byte till styckpris räknas alla dagar från
                    {{ pickedDates[0] }} till {{ pickedDates.at(-1) }}, även
                    dagarna mellan dina val.
                  </p>
                </div>
                <template v-if="step === 0">
                  <div
                    v-if="packages.length || (tv && catalog.willys)"
                    class="space-y-2"
                  >
                    <h2 class="font-body mb-0 text-sm font-semibold">
                      Snabbpaket
                    </h2>
                    <div class="flex flex-wrap gap-2">
                      <button
                        v-if="tv && catalog.willys"
                        :class="willys ? 'white' : 'secondary'"
                        class="px-3 py-2 text-sm"
                        :aria-pressed="willys"
                        @click="toggleWillys"
                      >
                        {{
                          willys
                            ? "Avmarkera alla Willys"
                            : "Välj rikspaket · Alla Willys"
                        }}
                      </button>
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
                    <p class="text-xs text-neutral-300">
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
                    v-if="editingStaff && occupancy && tv && stores.length"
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
                    !willys &&
                    scheduleStores.length
                  "
                  :options="options"
                  :selection="payload.selection"
                  :stores="scheduleStores"
                />
                <template v-if="step === 2">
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
                      class="mt-2 block w-fit text-white underline underline-offset-4"
                      href="/media-produktion#media-gallery"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Se exempelfilmer för {{ tv ? "Butiks-TV" : "storbild" }} ↗
                    </a>
                  </p>
                  <div
                    v-if="tv"
                    class="space-y-3 rounded border border-white/20 p-4 text-sm"
                  >
                    <details>
                      <summary class="cursor-pointer font-medium">
                        Flera filmer i samma kampanj
                      </summary>
                      <p class="mt-2">
                        Filmerna kan dela på visningstiden under samma period,
                        eller så kan vi byta film under kampanjen. Beskriv hur
                        du vill göra i meddelandet i sista steget.
                      </p>
                    </details>
                    <details>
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
                    <details>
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
                      class="flex items-start gap-2 border-t border-white/15 pt-3"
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
                    v-if="hasPortal"
                    :hide-films="!preview"
                    :tv="tv"
                    :seconds="period.seconds"
                    :stores="stores"
                  />
                  <div
                    v-for="option in availableMaterials"
                    :key="option.id"
                    class="grid grid-cols-[1fr_auto] items-center gap-4 rounded border p-4"
                    :class="
                      materialCount(option.id)
                        ? 'border-white/60 bg-neutral-800'
                        : 'border-white/20'
                    "
                  >
                    <div>
                      <h2
                        class="font-body mb-1 text-base leading-6 font-semibold"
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
                        Ange hela antalet, högst {{ option.maxCount }}. Välj
                        sedan hur många som behöver ljudläggning.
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
                          >Med eget ljud ·
                        </template>
                        <span
                          v-if="
                            showMaterialPrices && !(preview && option.internal)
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
                    <label v-else class="text-xs">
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
                        class="mt-2 block w-17 px-2 py-2 text-base"
                        @input="changeCount(option, $event.target)"
                    /></label>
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
                  :disabled="!canProceed || sending || phoneInvalid"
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
                <PricePickerStaff
                  v-if="editingStaff && stores.length && step < 3"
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
              </section>

              <PricePickerSummary
                ref="summary"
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
                <button
                  v-if="step === 3 && canProceed"
                  class="w-full px-0 py-1 text-neutral-300 underline print:hidden"
                  @click="$refs.summary.print()"
                >
                  Skriv ut eller spara som PDF
                </button>
                <PricePickerActions
                  v-if="stores.length || !staff || preview?.payload.ids.length"
                  v-show="!preview"
                  :disabled="
                    !!preview ||
                    phoneInvalid ||
                    sending ||
                    (!!stores.length && (!quote || loading || !!priceError))
                  "
                  :request="request"
                  :staff="staff"
                  :seller-phone="sellerPhone"
                  v-model:until="offerUntil"
                  :step="preview?.campaign.step ?? step"
                  :site="catalog.turnstileSite"
                  :partner="
                    editingStaff &&
                    catalog.canContactPartner &&
                    tv &&
                    stores.some((s) => s.partner)
                  "
                  :portal="hasPortal"
                  :quote="preview?.quote || quote"
                  :payload="preview?.payload || payload"
                  :contact="preview?.campaign.contactForm || contactForm"
                  :can-proceed="canProceed"
                  @print="!preview && showDocument($event)"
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
              </PricePickerSummary>
              <PricePickerTermsAppendix v-if="step === 3 && canProceed" />
            </div>
            <PricePickerMobileBar
              :summary="summaryProps"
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
                  !canProceed ||
                  !!preview ||
                  sending ||
                  phoneInvalid ||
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
        v-if="!documentView && !sharedOffer && !preview"
        :identity="catalog.identity"
        :request="request"
        class="mt-10 print:hidden"
        @change="changeSession"
      />
    </template>
  </main>
</template>

<script>
import {
  companyFields,
  formatSwedishPhone,
  validPhone,
} from "#shared/price-picker/contact.js";
import { termsText } from "#shared/price-picker/terms.js";
import {
  bookingText,
  campaignText,
  offerDocument,
} from "#shared/price-picker/document.js";
import {
  materialForSelection,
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
  moveCampaignStart,
  readyFilmCounts,
  removeSchedules,
  scheduleGrids,
  startField,
} from "~/utils/pricePicker.js";
import { quickPackages } from "~/utils/pricePickerLocations.js";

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
function defaultUntil() {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Stockholm",
  });
  return dateAt(epoch(today) + 14);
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
      apiConfig: useRuntimeConfig().public,
      catalog: null,
      preview: null,
      sellerPhone: "",
      matchDuration: true,
      campaignVersion: 0,
      unavailable: false,
      flow: "",
      step: 0,
      materialVisited: false,
      offerUntil: defaultUntil(),
      ids: [],
      willys: false,
      period: initialPeriod(),
      counts: {},
      options: initialOptions(),
      light: false,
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
    phoneInvalid() {
      return (
        this.editingStaff && !!this.sellerPhone && !validPhone(this.sellerPhone)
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
        .map(({ fromPrice, timeUnit, maxLoopAds, sellableSlots, ...s }) => ({
          ...s,
          maxSeconds: this.tv
            ? Math.max(
                s.publicMaxSeconds,
                this.preview.campaign.ids.includes(s.id)
                  ? this.preview.campaign.period.seconds
                  : 0,
              )
            : s.maxSeconds,
        }));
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
    packages() {
      return quickPackages(
        this.visibleStores,
        this.flow,
        this.editingStaff,
      ).map((group) => ({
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
          selection.schedules = JSON.parse(JSON.stringify(selection.schedules));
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
    canProceed() {
      if (this.step === 0) return this.stores.length > 0;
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
        this.contactForm.accepted = false;
        this.contactForm.authorized = false;
        this.contactForm.terms = false;
        this.refreshQuote();
      },
    },
    occupancyQuery: "refreshOccupancy",
    "period.seconds": "syncMaterials",
  },
  mounted() {
    try {
      this.light = localStorage.getItem("adinq.prisvaljare.theme") === "light";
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
    formatSwedishPhone,
    togglePreview() {
      if (!this.staff || this.sending) return;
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
      if (!this.editingStaff || this.sending) return;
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
      if (this.preview || this.sending) return;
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
    toggleTheme() {
      this.light = !this.light;
      try {
        localStorage.setItem(
          "adinq.prisvaljare.theme",
          this.light ? "light" : "dark",
        );
      } catch {}
    },
    printOffer() {
      window.print();
    },
    showTerms() {
      this.showDocument({
        title: "ADinQ:s allmänna villkor",
        text: termsText,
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
      const { commissionNet, regularNet, materialDiscount } = q.breakdown;
      const adjustment =
        q.total - commissionNet - regularNet - q.material + materialDiscount;
      const discount = (amount, base) =>
        this.money(amount) +
        (base
          ? " (" +
            ((amount * 100) / base).toLocaleString("sv-SE", {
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
            ? shareText(shareRatio(s, this.payload.selection))
            : "",
          row.schedule,
          row.activeDays ? row.activeDays + " dagar" : "",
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
              discount(row.volumeDiscount, row.total + row.volumeDiscount)
            : "",
          row.total != null
            ? (this.options.campaignId ? "Kampanjrabatt " : "Säljrabatt ") +
              discount(row.salesDiscount, row.total)
            : "",
          row.total != null
            ? "Netto " + this.money(row.net)
            : "Enligt separat offert",
        ]
          .filter(Boolean)
          .join(" · ");
      });
      const media = q.butikstv + q.golftv + q.storbild_led;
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
          ...q.periods.map((p) => p.label + " · " + p.start + " – " + p.end),
          ...lines,
          ...this.payload.selection.materials.map(
            (m) =>
              m.count +
              " × " +
              q.materialOptions.find((o) => o.id === m.id)?.name,
          ),
          "Sändningstid efter mängdrabatt " + this.money(media),
          this.catalog.campaigns.find((c) => c.id === this.options.campaignId)
            ?.name || this.options.discountLabel,
          (this.options.campaignId ? "Kampanjrabatt " : "Säljrabatt ") +
            this.money(q.mediaDiscount),
          "Provisionsgrundande sändning netto " + this.money(commissionNet),
          "Övrig sändning netto " + this.money(regularNet),
          materialDiscount
            ? "Materialrabatt " + this.money(materialDiscount)
            : "",
          "Material netto " + this.money(q.material - materialDiscount),
          adjustment
            ? "Justering till fast totalpris " + this.money(adjustment)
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
      const { summary, contact, reference } = this.receipt;
      this.showDocument({
        title: "Offert",
        text: offerDocument(summary, {
          ref: reference,
          customer: contact,
          seller: { ...this.catalog.identity, phone: this.sellerPhone },
          until: this.offerUntil,
          receipt: true,
        }),
        offer: { schedule: scheduleRows(summary.stores, summary.selection) },
        returnLabel: this.binding
          ? "Visa beställningsunderlag"
          : "Visa bokningsförfrågan",
      });
    },
    editCopy() {
      const current = this.receipt || this.offerReceipt;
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
      if (this.offerReceipt) {
        this.sharedContact = form;
        this.offerReceipt = null;
      } else {
        this.contactForm = form;
        this.receipt = null;
        this.step = 3;
        this.refreshQuote();
      }
      window.scrollTo(0, 0);
    },
    async copySummary() {
      try {
        const receipt = this.receipt || this.offerReceipt;
        const text = this.offerReceipt
          ? "Ursprunglig offert\n" + this.sharedOffer.document
          : campaignText(
              this.receipt?.summary || {
                quote: this.quote,
                selection: this.payload.selection,
                stores: this.stores,
              },
            );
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
      const first = this.quote.periods.map((p) => p.start).sort()[0];
      const delta = epoch(start) - epoch(first);
      const shift = (d) => dateAt(epoch(d) + delta);
      const p = this.period;
      if (p.indoorStart) p.indoorStart = shift(p.indoorStart);
      if (p.byDate && p.ledEnd) p.ledEnd = shift(p.ledEnd);
      if (this.willys && p.pick) {
        const offset = p.pick === "weeks" ? Math.ceil(delta / 7) * 7 : delta;
        const key = p.pick === "weeks" ? "weekDates" : "dates";
        p[key] = p[key].map((d) => dateAt(epoch(d) + offset));
        p.calendarStart = p[key][0];
      } else moveCampaignStart(p, shift(p.start), this.willys);
      for (const cfg of Object.values(this.options.schedules)) {
        if (cfg.mode === "dates") cfg.dates = cfg.dates.map(shift);
        if (cfg.mode === "periods")
          cfg.periods = cfg.periods.map((r) => ({
            start: shift(r.start),
            end: shift(r.end),
          }));
      }
    },
    async openLink() {
      if (!this.catalog) return;
      const hash = window.location.hash;
      const params = new URLSearchParams(hash.slice(1));
      const token = params.get("offert") || params.get("kampanj");
      if (!token) {
        if (this.sharedOffer) this.choose(this.catalog.defaultFlow);
        return;
      }
      const catalog = this.catalog;
      this.choose(catalog.defaultFlow);
      try {
        const offer = params.has("offert");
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
          expectedTotal: current.total,
          contact,
          binding: this.binding,
          challenge: contact.challenge,
        });
        if (current === this.sharedOffer) {
          this.offerReceipt = { ...response, contact: { ...contact } };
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
      const { userName, userPass } = this.apiConfig;
      if (
        this.staff &&
        this.sellerPhone &&
        !body?.offerToken &&
        (path === "booking" ||
          (path === "campaign" &&
            ["offer", "previewOffer", "partner", "production"].includes(
              body.action,
            )))
      )
        body = { ...body, sellerPhone: this.sellerPhone };
      return $fetch("/api/price-picker/" + path, {
        method: body ? "POST" : "GET",
        body,
        retry: 0,
        headers: { Authorization: "Basic " + btoa(userName + ":" + userPass) },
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
      this.sellerPhone = "";
      this.choose("");
      try {
        this.catalog = await this.request("catalog");
        if (this.staff) {
          this.sellerPhone = formatSwedishPhone(this.catalog.identity.phone);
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
      if (!this.willys) {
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
      }
      this.selectStores(
        this.willys
          ? []
          : this.catalog.butikstv
              .filter((s) => s.chain === "Willys")
              .map((s) => s.id),
        !this.willys,
      );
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
        this.contactForm.accepted = false;
        this.contactForm.authorized = false;
        this.contactForm.terms = false;
      }
      this.step = index;
      this.$refs.wizard.scrollIntoView({ block: "start" });
    },
    async send(contact) {
      if (this.preview || this.sending || this.phoneInvalid || !this.canProceed)
        return;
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
          contact: submitted,
          binding: this.binding,
          challenge: submitted.challenge,
          expectedTotal: this.quote.total,
        });
        if (catalog !== this.catalog) return;
        if (this.$refs.draft?.matches) this.$refs.draft.remove();
        this.receipt = { ...response, summary, contact: submitted };
        window.scrollTo(0, 0);
      } catch (error) {
        if (error.status === 401 && this.staff) return this.loadCatalog();
        if (error.status === 409) this.refreshQuote();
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
