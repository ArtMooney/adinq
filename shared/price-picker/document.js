import {
  isPartner,
  dailyViews,
  rangeFor,
  shareRatio,
  shareText,
} from "#shared/price-picker/schedule.js";

export const portalGuide = "https://qcard.adinq.se/?i=1668500035";
function portalInstructions(s, stores, booking) {
  if (
    !s.materials?.some((m) => ["prod_portalen", "sb_portalen"].includes(m.id))
  )
    return;
  const tv = stores[0].mediaType === "butikstv";
  return [
    "Så fungerar Portalen",
    "Du får inloggningsuppgifter separat. Ladda upp stillbilder i JPG eller PNG och välj när de ska visas.",
    tv
      ? "Använd liggande bilder i 1920 × 1080 pixlar. En speakerinspelning ingår. Lämna manus för " +
        s.seconds +
        " sekunder och röstönskemål till din kontakt på ADinQ."
      : "Följ upplösningen för varje skärm. Kontakta ADinQ om uppgiften saknas.",
    tv &&
      booking &&
      "Ladda bara upp stillbilder i Portalen. Skicka eget ljud till ADinQ för anpassning av format och ljudnivå.",
    tv
      ? "Färdiga filmer med ljud kan lämnas separat och delar visningstiden med bilderna."
      : stores.some((x) => x.supportsMotion)
        ? "För skärmar med rörlig bild kan du lämna MP4 utan ljud separat."
        : "",
    "Användarguide · " + portalGuide,
  ]
    .filter(Boolean)
    .join("\n");
}

export function screenFormat(store) {
  if (!store.supportsMotion) return "Endast stillbild";
  if (store.motionFormat) return store.motionFormat;
  return store.spotLength ? "MP4, " + store.spotLength + " sek" : "MP4";
}

// Valda datum och delperioder står redan i schemaraden. Rikspaketets
// gemensamma datum skrivs en gång i stället för en gång per butik.
export function locationPeriod(store, selection) {
  const mode = selection.schedules?.[store.id]?.mode;
  if (selection.willysDays || mode === "dates" || mode === "periods") return;
  const { start, end } = rangeFor(store.mediaType, selection);
  return start + " – " + end;
}

export function campaignPeriodText({ label, start, end, dates }) {
  const period = label + " · " + start + " – " + end;
  return dates ? period + "\nValda dagar · " + dates.join(", ") : period;
}

function specifications(store, selection, legacy) {
  const tv = store.mediaType === "butikstv";
  const double =
    store.doubleSided ||
    (store.screens === 2 && store.mediaType?.startsWith("storbild_"));
  const count = store.screens || 1;
  const views = dailyViews(store, selection);
  const minimum = dailyViews(store, selection, "minViewsPerScreen");
  const seconds = tv ? store.maxSeconds : store.spotLength || store.maxSeconds;
  return [
    double
      ? "1 dubbelsidig skärm"
      : count + (count === 1 ? " skärm" : " skärmar"),
    store.screenSize,
    store.resolution ? store.resolution + " px" : null,
    seconds ? (tv ? "Max " : "") + seconds + " s" : null,
    tv && store.footfall
      ? "ca " + store.footfall.toLocaleString("sv-SE") + " besök/vecka"
      : null,
    store.broadcastHours,
    views ? views.toLocaleString("sv-SE") + " visningar/dag" : null,
    minimum
      ? "minst " + minimum.toLocaleString("sv-SE") + " per skärm och dag"
      : null,
    !tv && !(legacy && store.supportsMotion) ? screenFormat(store) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Older offers store plain text. New rows keep the columns separate for
// printing. Keep the text order stable for email and existing offer checks.
function placeLine(row) {
  if (typeof row === "string") return row;
  return [row.name, row.address, row.kind, row.spec, row.period]
    .filter(Boolean)
    .join(" · ");
}

function offerPrice(amount) {
  return amount.toLocaleString("sv-SE") + " kr";
}

function mediaRows({ stores, quote, selection }) {
  if (selection.customTotal != null) return [];
  const types = new Set(stores.map((s) => s.mediaType));
  return [
    types.has("butikstv") && [
      "Sändningstid Butiks-TV",
      offerPrice(quote.butikstv),
    ],
    types.has("storbild_led") && [
      "Sändningstid Storbild LED",
      offerPrice(quote.ledTotal ?? quote.storbild_led),
    ],
    types.has("golftv") && [
      "Sändningstid Inomhusskärm",
      offerPrice(quote.golftv),
    ],
    quote.signTotal > 0 && ["Storbild på offert", offerPrice(quote.signTotal)],
    quote.quoteCount > 0 && ["Storbild på offert", "Prissätts separat"],
  ]
    .filter(Boolean)
    .map(([label, amount]) => ({ label, amount, medium: true }));
}

function costLine(row) {
  return row.label + (row.medium ? " · " : " ") + row.amount;
}

export function offerMediaLines(summary) {
  return mediaRows(summary).map(costLine);
}

function offerComparison({ comparison, material }, includeAnnual = true) {
  if (comparison?.weekly == null && comparison?.monthly == null) return [];
  const units = ({ weekly, monthly, shortPeriod }) =>
    [
      weekly != null && offerPrice(weekly) + "/vecka",
      monthly != null &&
        offerPrice(monthly) + (shortPeriod ? " för perioden" : "/månad"),
    ]
      .filter(Boolean)
      .join(" + ");
  const { annual, weekly, monthly } = comparison;
  const scope =
    weekly != null && monthly != null
      ? " (sändningstid)"
      : material
        ? " (inkl. material)"
        : "";
  return [
    "Jämförelsepris · " + units(comparison) + scope,
    includeAnnual &&
      annual &&
      "Helår · " + units(annual) + " · " + offerPrice(annual.total) + "/år",
  ];
}

// De första offerterna saknade filmformat och visade endast platsdatum vid blandade perioder.
export function campaignLocations(summary) {
  return locationRows(summary).map(placeLine);
}

function locationRows({
  quote: q,
  selection: s,
  stores,
  detailed,
  booking,
  clipboard,
  includeLocationDates = true,
  includeSharePercent = true,
  legacy = false,
}) {
  const tv = stores[0].mediaType === "butikstv";
  // Med egna delperioder kan mediets första och sista dag ligga utanför
  // grundperioden. Då behöver även platser med ordinarie schema sina datum.
  const mixedPeriods =
    includeLocationDates &&
    Object.values(s.schedules ?? {}).some((cfg) => cfg.mode === "periods");
  const rows = new Map(q.items?.map((row) => [row.id, row]));
  return stores.map((store) => {
    const row = rows.get(store.id);
    const share =
      store.mediaType === "storbild_led"
        ? shareText(
            shareRatio(store, s),
            includeSharePercent ? store : undefined,
          )
        : s.signPercent?.[store.id]
          ? s.signPercent[store.id] + " % visningsandel"
          : null;
    const schedule = row?.schedule
      ? row.schedule + " · " + row.activeDays + " dagar"
      : null;
    return {
      name: store.name,
      address: detailed
        ? [store.address, store.city].filter(Boolean).join(", ")
        : store.city,
      kind:
        store.mediaType === "golftv"
          ? "Inomhusskärm"
          : store.mediaType?.startsWith("storbild_")
            ? "Storbild"
            : detailed && tv
              ? store.chain
              : null,
      spec: [
        detailed ? specifications(store, s, legacy) : store.resolution,
        (booking || clipboard) && !tv ? screenFormat(store) : null,
        row?.total === null ? "Enligt separat offert" : null,
        share,
      ]
        .filter(Boolean)
        .join(" · "),
      period: [
        (mixedPeriods || (detailed && !legacy) || clipboard) &&
          locationPeriod(store, s),
        schedule,
      ]
        .filter(Boolean)
        .join(" · "),
    };
  });
}

// Only include the information agreed for this campaign. No workbook rows,
// internal rates, occupancy data, customer notes or billing information.
export function campaignText(summary) {
  return sectionsText(campaignSections(summary));
}

function sectionsText({
  overview,
  places,
  materials,
  costs,
  total,
  rates,
  portal,
}) {
  // Ordningen och avgränsarna ingår i kontrollen av tidigare utfärdade länkar.
  return [
    ...overview,
    ...places.map(placeLine),
    ...materials,
    ...costs.map(costLine),
    costLine(total),
    ...rates,
    portal,
  ]
    .filter(Boolean)
    .join("\n");
}

// Samma kunduppgifter för utskrift, mejl och kontroll av sparade villkor.
function campaignSections(summary) {
  const {
    quote: q,
    periods = q.periods,
    selection: s,
    stores,
    detailed = false,
    booking,
    clipboard,
  } = summary;
  const signedLabel = s.offerLabel;
  // Behåll det befintliga jämförelseunderlaget för redan delade offerter.
  const price = detailed ? offerPrice : (amount) => amount + " kr";
  const { screens, monthly } = q.metrics;
  const tv = stores[0].mediaType === "butikstv";
  const materials = q.materialLines.map(
    ({ count, name }) => count + " × " + name,
  );
  const views = detailed && !tv ? q.metrics.views : 0;
  const placeCount =
    stores.length + (stores.length === 1 ? " plats" : " platser");
  const screenCount = screens + (screens === 1 ? " skärm" : " skärmar");
  const reach = monthly
    ? monthly.toLocaleString("sv-SE") + (tv ? " besök" : " passager")
    : "";
  const periodLines = periods.map(campaignPeriodText);
  const duration = tv ? s.seconds + " sekunder" : "";
  const plan = q.fixed
    ? `Fastpris · ${price(q.fixed.monthly)}/mån i ${q.fixed.months} månader`
    : "";
  const daily = views ? views.toLocaleString("sv-SE") : "";
  return {
    overview: [
      signedLabel,
      placeCount + " · " + screenCount,
      reach && "Uppskattad räckvidd " + reach + "/månad",
      daily && "Visningar per dag på valda skärmar · " + daily,
      ...periodLines,
      duration,
      q.tvShare?.label,
      plan,
      q.fixed ? "Kampanjvillkor · " + q.fixed.note : null,
    ].filter(Boolean),
    ...(detailed && {
      media: tv ? "Butiks-TV" : "Storbild",
      metrics: [
        [tv ? "Valda butiker" : "Valda platser", String(stores.length)],
        ["Antal skärmar", String(screens)],
        daily
          ? ["Visningar / dag", daily]
          : ["Räckvidd / månad", reach || "Ej angiven"],
        [
          "Kampanjperiod",
          periods
            .map(({ start, end }) =>
              start === end ? start : start + " – " + end,
            )
            .join("\n"),
        ],
      ],
      highlights: [
        signedLabel,
        duration,
        q.tvShare?.label,
        plan,
        daily && reach && "Räckvidd " + reach + "/månad",
      ].filter(Boolean),
      periodDetails:
        periods.length > 1 || periods.some((p) => p.dates || p.start === p.end)
          ? periodLines
          : [],
      condition: q.fixed?.note,
      regular:
        q.discount > 0 && s.customTotal == null ? price(q.regularTotal) : null,
    }),
    places: locationRows(summary),
    materials: [
      stores.some(isPartner)
        ? "ADinQ kontrollerar tillgänglighet på partnerplatser före bokning."
        : null,
      ...materials,
    ].filter(Boolean),
    costs: [
      ...(detailed ? mediaRows(summary) : []),
      !detailed &&
        s.customTotal == null &&
        q.quoteCount !== stores.length && {
          label: "Sändningstid",
          amount: price(q.media),
        },
      s.customTotal == null &&
        materials.length > 0 && {
          label: q.fixed ? "Ljudläggning inkl. kvalitetssäkring" : "Produktion",
          amount: price(q.material),
        },
      q.discount &&
        s.customTotal == null && {
          label: s.discountLabel || "Rabatt",
          amount: price(q.discount),
          discount: true,
        },
    ].filter(Boolean),
    total: {
      label: q.quoteCount
        ? "Delsumma exkl. moms och separat offert"
        : "Summa exkl. moms",
      amount:
        price(q.total) + (!materials.length ? " (material tillkommer)" : ""),
    },
    rates:
      (detailed || clipboard) && s.customTotal == null
        ? offerComparison(q, detailed)
        : [],
    portal: detailed || booking ? portalInstructions(s, stores, booking) : null,
  };
}

export function offerSections(
  summary,
  {
    ref,
    customer,
    seller,
    until,
    preliminary = false,
    receipt = false,
    issued,
    reference,
  },
) {
  return {
    heading: ref
      ? (preliminary ? "Preliminär offert " : "Offert ") + ref
      : "Prisförslag",
    // These are also returned by the public offer link. Only project
    // the same contact fields as the original customer-facing text.
    header: {
      ref,
      ...(receipt && reference ? { reference } : {}),
      issued:
        issued ??
        new Date().toLocaleDateString("sv-SE", {
          timeZone: "Europe/Stockholm",
        }),
      until,
      preliminary,
      customer: [
        customer.company,
        customer.name,
        receipt && customer.orgNr ? "Org.nr " + customer.orgNr : "",
        receipt && customer.payment
          ? "Betalningsintervall · " + customer.payment
          : "",
      ].filter(Boolean),
      seller: [seller.name, seller.phone, seller.email].filter(Boolean),
    },
    details: [
      receipt && reference ? "Ärendereferens " + reference : "",
      [customer.company, customer.name].filter(Boolean).join(" · "),
      receipt && customer.orgNr ? "Org.nr " + customer.orgNr : "",
      receipt && customer.payment
        ? "Betalningsintervall · " + customer.payment
        : "",
      until ? "Gäller till och med " + until : "",
      ["Säljare", seller.name, seller.email, seller.phone]
        .filter(Boolean)
        .join(" · "),
    ].filter(Boolean),
    campaign: campaignSections({
      ...summary,
      detailed: true,
      // En del importer har redan postort sist i gatuadressen.
      stores: summary.stores.map((store) =>
        store.city &&
        store.address
          ?.toLocaleLowerCase("sv-SE")
          .endsWith(" " + store.city.toLocaleLowerCase("sv-SE"))
          ? { ...store, city: "" }
          : store,
      ),
    }),
    notes: [
      !receipt && summary.quote.shortLead
        ? "Startdatumet behöver stämmas av med ADinQ."
        : "",
      receipt
        ? "Prisförslag för det inskickade ärendet. Underlaget ändrar inte ärendet."
        : "Detta är ett prisförslag. Ingen bokning har gjorts.",
    ].filter(Boolean),
  };
}
export function offerText(sheet) {
  return [
    "ADinQ · " + sheet.heading,
    ...sheet.details,
    sectionsText(sheet.campaign),
    ...sheet.notes,
  ].join("\n\n");
}
export function offerDocument(summary, options) {
  return offerText(offerSections(summary, options));
}

export function bookingText(text, contact, reference, binding) {
  return [
    reference
      ? "ADinQ · " +
        (binding ? "Beställning " : "Icke bindande förfrågan ") +
        reference
      : "ADinQ · Kampanjunderlag",
    [
      contact.company,
      contact.popularName,
      contact.orgNr && "Org.nr " + contact.orgNr,
    ]
      .filter(Boolean)
      .join(" · "),
    contact.reference && "Fakturareferens · " + contact.reference,
    contact.payment && "Betalningsintervall · " + contact.payment,
    text,
  ]
    .filter(Boolean)
    .join("\n");
}
