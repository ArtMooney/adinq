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
  mailConfig,
  sellerContact,
  verifyChallenge,
} from "~~/server/utils/price-picker/communication";

export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const config = mailConfig(event);
  const body = await readBody(event);
  if (body?.action === "copy")
    return sendBookingCopy(event, db, config, body.token);
  const request = body?.offerToken
    ? await openOffer(event, db, config, body.offerToken)
    : await validatePickerSelection(
        db,
        sellerContact(await pickerIdentity(event, db), body.sellerPhone),
        body,
      );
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
  await verifyChallenge(event, body.challenge, config);
  return sendBooking({
    ...request,
    event,
    periods: quote.periods,
    contact: body.contact,
    ip: clientIp(event),
    config,
  });
});
