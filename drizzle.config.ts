import { defineConfig } from "drizzle-kit";
import fs from "fs";
import path from "path";

const useLocal = process.env.USE_LOCAL_DB === "true";
const useDev = process.env.USE_DEV_DB === "true";

function getLocalDbPath() {
  const wranglerDir = "./.wrangler/state/v3/d1/miniflare-D1DatabaseObject";
  const files = fs.existsSync(wranglerDir)
    ? fs
        .readdirSync(wranglerDir)
        .filter(
          (file) => file !== "metadata.sqlite" && file.endsWith(".sqlite"),
        )
    : [];
  if (!files.length)
    throw new Error(
      'Initialize local D1 with npx wrangler d1 execute adinq --local --command="SELECT 1"',
    );
  if (files.length > 1)
    throw new Error(
      `Multiple local D1 databases in ${wranglerDir}. Cannot identify adinq safely.`,
    );
  return path.join(wranglerDir, files[0]);
}

export default defineConfig({
  schema: "./server/db/schema.ts",
  out: "./migrations",
  dialect: "sqlite",

  ...(useLocal
    ? {
        dbCredentials: {
          url: getLocalDbPath(),
        },
      }
    : {
        driver: "d1-http",
        dbCredentials: {
          accountId: process.env.NUXT_CLOUDFLARE_ACCOUNT_ID,
          databaseId: useDev
            ? process.env.NUXT_CLOUDFLARE_DATABASE_ID_DEV
            : process.env.NUXT_CLOUDFLARE_DATABASE_ID,
          token: process.env.NUXT_CLOUDFLARE_D1_TOKEN,
        },
      }),
});
