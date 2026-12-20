import { requireSameOrigin } from "../require-same-origin.js";
import { verifyTurnstile } from "../turnstile.js";
import { validAddress } from "./email-settings.js";

export async function readMailForm(event, action) {
  if (event.method !== "POST") throw createError({ statusCode: 405 });
  requireSameOrigin(event);

  const form = await readFormData(event).catch(() => {
    throw createError({
      statusCode: 400,
      message: "Det gick inte att läsa formuläret.",
    });
  });
  const token = form.get("challenge");
  form.delete("challenge");
  form.delete("cf-turnstile-response");
  const fields = Object.fromEntries(form);
  if (
    !validAddress(fields.email) ||
    (action === "contact" && typeof fields.message !== "string")
  ) {
    throw createError({
      statusCode: 400,
      message: "Kontrollera formulärets uppgifter.",
    });
  }
  await verifyTurnstile(event, token, action);
  fields.clientip =
    event.context.cloudflare?.request?.headers?.get("cf-connecting-ip") || "";
  return fields;
}
