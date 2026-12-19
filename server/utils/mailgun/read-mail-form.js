import { checkLogin } from "../check-login.js";
import { verifyTurnstile } from "../turnstile.js";
import { validAddress } from "./email-settings.js";

export async function readMailForm(event, action) {
  const config = useRuntimeConfig(event);
  if (
    !(await checkLogin(getHeaders(event), config.userName, config.userPass))
  ) {
    throw createError({ statusCode: 401, statusMessage: "Login failed" });
  }

  const form = await readFormData(event);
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
