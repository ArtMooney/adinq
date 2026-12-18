import { pickerConfig } from "~~/server/utils/price-picker/communication";
import {
  pickerRequest,
  pickerIdentity,
} from "~~/server/utils/price-picker/access";
import { pickerCatalogue } from "~~/server/utils/price-picker/catalog";

export default defineEventHandler(async (event) => {
  const db = await pickerRequest(event);
  const identity = await pickerIdentity(event, db);
  const config = pickerConfig(event);
  return {
    ...(await pickerCatalogue(db, identity)),
    turnstileSite: config.pickerTurnstileSite || "",
  };
});
