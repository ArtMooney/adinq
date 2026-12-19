import { sealSession, unsealSession, updateSession } from "h3";
import {
  pickerIdentity,
  pickerRequest,
} from "~~/server/utils/price-picker/access";
import { pickerHash } from "~~/server/utils/price-picker/hash";
import { pickerConfig } from "~~/server/utils/price-picker/communication";
import { requirePickerSecret } from "~~/server/utils/price-picker/sealed";
import { validatePickerSelection } from "~~/server/utils/price-picker/quote";

import {
  campaign,
  draftCalendar,
  validUntil,
} from "~~/server/utils/price-picker/campaign";
export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const identity = await pickerIdentity(event, db);
  const body = await readBody(event);
  const secret = requirePickerSecret(pickerConfig(event));
  const config = {
    name: "adinq-picker-draft",
    cookie: false,
    sessionHeader: false,
    maxAge: 30 * 24 * 60 * 60,
    password: await pickerHash(
      JSON.stringify([
        "picker-draft-v1",
        identity.role,
        identity.email,
        secret,
      ]),
    ),
  };
  if (body?.action === "restore" && typeof body.token === "string") {
    const saved = await unsealSession(event, config, body.token).catch(
      () => null,
    );
    if (!saved?.data?.campaign)
      throw createError({
        statusCode: 400,
        message: "Utkastet är ogiltigt eller har gått ut.",
      });
    const draft = saved.data.campaign;
    const { quote } = await validatePickerSelection(db, identity, draft);
    if (!quote.payments.includes(draft.payment)) delete draft.payment;
    if (draft.until && !validUntil(draft.until)) draft.until = "";
    return draft;
  }
  if (body?.action !== "save") throw createError({ statusCode: 400 });
  const { quote } = await validatePickerSelection(db, identity, body);
  const staff = identity.role !== "customer";
  const draft = campaign(body, body.step, staff);
  if (body.willysCalendar && draft.selection.willysDays) {
    try {
      draft.willysCalendar = draftCalendar(
        body.willysCalendar,
        draft.selection,
      );
    } catch (error) {
      if (error instanceof RangeError)
        throw createError({ statusCode: 400, message: error.message });
      throw error;
    }
  }
  if (quote.payments.includes(body.payment)) draft.payment = body.payment;
  if (staff && body.until !== undefined)
    draft.until = validUntil(body.until) ? body.until : "";
  await updateSession(event, config, { campaign: draft });
  return {
    token: await sealSession(event, config),
    expires: Date.now() + config.maxAge * 1000,
  };
});
