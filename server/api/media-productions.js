import { useDrizzle } from "~~/server/db/client.ts";
import { mediaproduktioner } from "~~/server/db/schema.ts";

export default defineEventHandler(async (event) => {
  const db = useDrizzle(event.context.cloudflare.env.DB);
  return db.select().from(mediaproduktioner).all();
});
