import { sealSession, unsealSession, updateSession } from "h3";
import {
  pickerIdentity,
  pickerRequest,
} from "~~/server/utils/price-picker/access";
import { pickerHash } from "~~/server/utils/price-picker/hash";
import { validatePickerSelection } from "~~/server/utils/price-picker/quote";

// Keep only campaign inputs. Contact details, consent and calculated prices
// never belong in the draft. Staff overrides are bound to that account and role.
function campaign({ flow, ids, selection }, step, staff) {
  const fields = ["start", "end", "months", "weeks", "seconds", "willysDays"];
  if (staff)
    fields.push(
      "campaignId",
      "discountPct",
      "discountKr",
      "excludeCommission",
      "tierMonths",
      "tierWeeks",
      "halfSov",
      "customTotal",
      "customMaterial",
      "unitPrices",
    );
  const choice = Object.fromEntries(
    fields
      .filter((key) => selection[key] != null)
      .map((key) => [key, selection[key]]),
  );
  choice.materials = (selection.materials || []).map(({ id, count }) => ({
    id,
    count,
  }));
  return {
    flow,
    ids,
    selection: choice,
    step: [1, 2, 3].includes(step) ? step : 0,
  };
}

export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const identity = await pickerIdentity(event, db);
  const body = await readBody(event);
  const secret =
    event.context.cloudflare.env.NUXT_CMS_SESSION_PASSWORD ??
    useRuntimeConfig(event).cmsSessionPassword;
  if (!secret || secret.length < 32) throw createError({ statusCode: 503 });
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
    await validatePickerSelection(db, identity, draft);
    return draft;
  }
  if (body?.action !== "save") throw createError({ statusCode: 400 });
  await validatePickerSelection(db, identity, body);
  const draft = campaign(body, body.step, identity.role !== "customer");
  await updateSession(event, config, { campaign: draft });
  return {
    token: await sealSession(event, config),
    expires: Date.now() + config.maxAge * 1000,
  };
});
