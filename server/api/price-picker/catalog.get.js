import { turnstileConfig } from "~~/server/utils/turnstile";
import {
  pickerRequest,
  pickerIdentity,
} from "~~/server/utils/price-picker/access";
import { pickerCatalogue } from "~~/server/utils/price-picker/catalog";

export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const identity = await pickerIdentity(event, db);
  return {
    ...(await pickerCatalogue(db, identity)),
    turnstileSite: turnstileConfig(event).site || "",
  };
});
