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
    tv ? store.chain : null,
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

function locationFacts(store, selection, detailed, legacy) {
  return [
    store.name,
    detailed
      ? [store.address, store.city].filter(Boolean).join(", ")
      : store.city,
    store.mediaType === "golftv"
      ? "Inomhusskärm"
      : store.mediaType?.startsWith("storbild_")
        ? "Storbild"
        : null,
    detailed ? specifications(store, selection, legacy) : store.resolution,
  ]
    .filter(Boolean)
    .join(" · ");
}

function offerPrice(amount) {
  return amount.toLocaleString("sv-SE") + " kr";
}

export function offerMediaLines({ stores, quote, selection }) {
  if (selection.customTotal != null) return [];
  const types = new Set(stores.map((s) => s.mediaType));
  const signs = new Set(
    stores.filter((s) => s.mediaType === "storbild_offert").map((s) => s.id),
  );
  // Prissatta offertskyltar ingår i totalsumman för storbild.
  const signTotal =
    quote.items?.reduce(
      (sum, row) => sum + (signs.has(row.id) ? (row.total ?? 0) : 0),
      0,
    ) ?? 0;
  return [
    types.has("butikstv") &&
      "Sändningstid Butiks-TV · " + offerPrice(quote.butikstv),
    types.has("storbild_led") &&
      "Sändningstid Storbild LED · " +
        offerPrice(quote.storbild_led - signTotal),
    types.has("golftv") &&
      "Sändningstid Inomhusskärm · " + offerPrice(quote.golftv),
    signTotal > 0 && "Storbild på offert · " + offerPrice(signTotal),
    quote.quoteCount > 0 && "Storbild på offert · Prissätts separat",
  ].filter(Boolean);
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
export function campaignLocations({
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
    return [
      locationFacts(store, s, detailed, legacy),
      (booking || clipboard) && !tv ? screenFormat(store) : null,
      row?.total === null ? "Enligt separat offert" : null,
      share,
      (mixedPeriods || (detailed && !legacy) || clipboard) &&
        locationPeriod(store, s),
      schedule,
    ]
      .filter(Boolean)
      .join(" · ");
  });
}

// Only include the information agreed for this campaign. No workbook rows,
// internal rates, occupancy data, customer notes or billing information.
export function campaignText(summary) {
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
  const screens = stores.reduce((sum, store) => {
    const double =
      store.mediaType?.startsWith("storbild_") && store.screens === 2;
    return sum + (double ? 1 : store.screens || 1);
  }, 0);
  const tv = stores[0].mediaType === "butikstv";
  const monthly = Math.round(
    4.33 * stores.reduce((sum, store) => sum + (store.footfall || 0), 0),
  );
  const materials = (s.materials ?? []).map(({ id, count }) => {
    const item = q.materialOptions.find((m) => m.id === id);
    return count + " × " + item.name;
  });
  const views =
    detailed && !tv
      ? stores.reduce((sum, store) => sum + dailyViews(store, s), 0)
      : 0;
  return [
    signedLabel,
    stores.length +
      (stores.length === 1 ? " plats" : " platser") +
      " · " +
      screens +
      (screens === 1 ? " skärm" : " skärmar"),
    monthly
      ? "Uppskattad räckvidd " +
        monthly.toLocaleString("sv-SE") +
        (tv ? " besök" : " passager") +
        "/månad"
      : null,
    views
      ? "Visningar per dag på valda skärmar · " + views.toLocaleString("sv-SE")
      : null,
    ...periods.map(campaignPeriodText),
    tv ? s.seconds + " sekunder" : null,
    ...campaignLocations(summary),
    stores.some(isPartner)
      ? "ADinQ kontrollerar tillgänglighet på partnerplatser före bokning."
      : null,
    ...materials,
    ...(detailed ? offerMediaLines(summary) : []),
    !detailed && s.customTotal == null && q.quoteCount !== stores.length
      ? "Sändningstid " + (q.butikstv + q.storbild_led + q.golftv) + " kr"
      : null,
    s.customTotal == null && materials.length
      ? "Produktion " + price(q.material)
      : null,
    q.discount && s.customTotal == null
      ? (s.discountLabel || "Rabatt") + " " + price(q.discount)
      : null,
    (q.quoteCount
      ? "Delsumma exkl. moms och separat offert "
      : "Summa exkl. moms ") +
      price(q.total) +
      (!materials.length ? " (material tillkommer)" : ""),
    ...((detailed || clipboard) && s.customTotal == null
      ? offerComparison(q, detailed)
      : []),
    detailed || booking ? portalInstructions(s, stores, booking) : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export function offerDocument(
  summary,
  { ref, customer, seller, until, preliminary = false, receipt = false },
) {
  return [
    "ADinQ · " + (preliminary ? "Preliminär offert " : "Offert ") + ref,
    [customer.company, customer.name].filter(Boolean).join(" · "),
    receipt && customer.orgNr ? "Org.nr " + customer.orgNr : "",
    receipt && customer.payment
      ? "Betalningsintervall · " + customer.payment
      : "",
    until ? "Gäller till och med " + until : "",
    ["Säljare", seller.name, seller.email, seller.phone]
      .filter(Boolean)
      .join(" · "),
    campaignText({ ...summary, detailed: true }),
    preliminary && summary.quote.shortLead
      ? "Startdatumet behöver stämmas av med ADinQ."
      : "",
    receipt
      ? "Prisförslag för det inskickade ärendet. Underlaget ändrar inte ärendet."
      : "Detta är ett prisförslag. Ingen bokning har gjorts.",
  ]
    .filter(Boolean)
    .join("\n\n");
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
