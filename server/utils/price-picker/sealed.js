import { sealSession, unsealSession, updateSession, createError } from "h3";
import { pickerHash } from "./hash.js";

export function requirePickerSecret({ pickerSecret }) {
  if (typeof pickerSecret !== "string" || pickerSecret.trim().length < 32)
    throw createError({ statusCode: 503 });
  return pickerSecret;
}

async function sealOptions(config, type) {
  const secret = requirePickerSecret(config);
  return {
    name: "adinq-picker-" + type,
    cookie: false,
    sessionHeader: false,
    maxAge: {
      offer: 367 * 86400,
      offerIndex: 367 * 86400,
      share: 30 * 86400,
      copy: 600,
    }[type],
    password: await pickerHash(JSON.stringify([type, "v1", secret])),
  };
}
export async function sealPickerData(event, config, type, data) {
  const options = await sealOptions(config, type);
  await updateSession(event, options, data);
  return sealSession(event, options);
}
export async function unsealPickerData(event, config, type, token) {
  if (typeof token !== "string" || token.length > 262144) invalidPickerLink();
  const saved = await unsealSession(
    event,
    await sealOptions(config, type),
    token,
  ).catch(() => null);
  if (
    !saved?.data ||
    !(type === "copy"
      ? saved.data.reference
      : type === "offerIndex"
        ? saved.data.token
        : saved.data.campaign)
  )
    invalidPickerLink();
  return saved.data;
}
export function invalidPickerLink() {
  throw createError({
    statusCode: 410,
    message: "Länken är ogiltig eller har gått ut. Be om ett nytt underlag.",
  });
}
