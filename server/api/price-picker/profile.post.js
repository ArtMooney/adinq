import { sealSession, unsealSession, updateSession } from "h3";
import {
  pickerRequest,
  pickerIdentity,
} from "~~/server/utils/price-picker/access";
import {
  pickerConfig,
  safeField,
} from "~~/server/utils/price-picker/communication";
import { pickerHash } from "~~/server/utils/price-picker/hash";
import { requirePickerSecret } from "~~/server/utils/price-picker/sealed";

// Separate, opt-in profile. Never reuse a previous order's approval or notes.
export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const identity = await pickerIdentity(event, db);
  const body = await readBody(event);
  const secret = requirePickerSecret(pickerConfig(event));
  const config = {
    name: "adinq-picker-profile",
    cookie: false,
    sessionHeader: false,
    maxAge: 30 * 86400,
    password: await pickerHash(
      JSON.stringify(["profile-v1", identity.role, identity.email, secret]),
    ),
  };
  if (body?.action === "restore" && typeof body.token === "string") {
    const saved = await unsealSession(event, config, body.token).catch(
      () => null,
    );
    if (!saved?.data?.profile) throw createError({ statusCode: 400 });
    return saved.data.profile;
  }
  if (body?.action !== "save" || !body.profile)
    throw createError({ statusCode: 400 });
  const profile = {};
  for (const field of [
    "name",
    "company",
    "popularName",
    "orgNr",
    "phone",
    "email",
    "invoiceEmail",
    "reference",
  ])
    profile[field] = safeField(body.profile[field] ?? "", 254);
  await updateSession(event, config, { profile });
  return {
    token: await sealSession(event, config),
    expires: Date.now() + config.maxAge * 1000,
  };
});
