import { useDrizzle } from "~~/server/db/client.ts";
import { asc } from "drizzle-orm";
import { prisexempel } from "~~/server/db/schema.ts";

export default defineEventHandler(async (event) => {
  const db = useDrizzle(event.context.cloudflare.env.DB);
  return db
    .select()
    .from(prisexempel)
    .orderBy(asc(prisexempel.sortOrder))
    .all();
});
