import { useDrizzle } from "~~/server/db/client";
import { cleanupPickerData } from "~~/server/utils/price-picker/cleanup";

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("cloudflare:scheduled", async ({ controller, env }) => {
    if (controller.cron === "0 2 * * *")
      await cleanupPickerData(useDrizzle(env.DB));
  });
});
