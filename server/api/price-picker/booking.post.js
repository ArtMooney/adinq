import { verifyTurnstile } from "~~/server/utils/turnstile";
import {
  pickerRequest,
  pickerIdentity,
} from "~~/server/utils/price-picker/access";
import { validatePickerSelection } from "~~/server/utils/price-picker/quote";
import { openOffer } from "~~/server/utils/price-picker/offers";
import {
  sendBooking,
  sendBookingCopy,
} from "~~/server/utils/price-picker/booking";
import { validLeadTime } from "~~/server/utils/price-picker/periods";
import {
  clientIp,
  pickerConfig,
} from "~~/server/utils/price-picker/communication";

export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const config = pickerConfig(event);
  const body = await readBody(event);
  if (body?.action === "copy")
    return sendBookingCopy(event, db, config, body.token);
  const request = body?.offerToken
    ? await openOffer(event, db, config, body.offerToken)
    : await validatePickerSelection(db, await pickerIdentity(event, db), body);
  if (
    request.offerHash &&
    (request.offerClaimed ||
      request.offerRevision !== (body.offerRevision ?? 1))
  )
    throw createError({
      statusCode: 409,
      message: "Offerten har ändrats eller redan använts. Öppna den igen.",
    });
  const { selection, quote } = request;
  if (!selection.materials?.length || !validLeadTime(quote))
    throw createError({
      statusCode: 400,
      message: "Kontrollera material, startdatum och betalningsintervall.",
    });
  if (quote.total !== body.expectedTotal)
    throw createError({
      statusCode: 409,
      message: "Priset behöver uppdateras. Kontrollera din kalkyl.",
    });
  if ((body.binding ?? false) !== request.binding)
    throw createError({
      statusCode: 409,
      message: "Villkoren har ändrats. Ladda om sidan.",
    });
  await verifyTurnstile(event, body.challenge, "price_picker");
  return sendBooking({
    ...request,
    event,
    periods: quote.periods,
    contact: body.contact,
    ip: clientIp(event),
    config,
  });
});
