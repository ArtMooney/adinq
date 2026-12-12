import { pickerQuote } from "~~/server/utils/price-picker/quote";
import { sendBooking } from "~~/server/utils/price-picker/booking";

export default defineEventHandler(async (event) => {
  const { db, identity, stores, selection, quote, body } =
    await pickerQuote(event);
  const contact = body.contact;
  if (!selection.materials?.length || selection.start < quote.earliest) {
    throw createError({
      statusCode: 400,
      message: "Kontrollera material, startdatum och betalningsintervall.",
    });
  }
  if (quote.total !== body.expectedTotal || quote.quoteCount) {
    throw createError({
      statusCode: 409,
      message: "Priset behöver uppdateras. Kontrollera din kalkyl.",
    });
  }
  const config = useRuntimeConfig(event);
  return sendBooking({
    db,
    identity,
    stores,
    selection,
    quote,
    periods: quote.periods,
    contact,
    ip:
      event.context.cloudflare?.request?.headers?.get("cf-connecting-ip") ||
      "local",
    config: {
      ...config,
      cmsSessionPassword:
        event.context.cloudflare.env.NUXT_CMS_SESSION_PASSWORD ??
        config.cmsSessionPassword,
    },
  });
});
