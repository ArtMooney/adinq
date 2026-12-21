import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import Database from "better-sqlite3";
import { readMigrationFiles } from "drizzle-orm/migrator";

const schemaQuery = `SELECT name, sql FROM sqlite_master
  WHERE name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'
    AND name != 'd1_migrations' AND sql IS NOT NULL`;

export function migrationFiles(folder) {
  const { entries } = JSON.parse(
    readFileSync(folder + "/meta/_journal.json", "utf8"),
  );
  const names = new Set(entries.map(({ tag }) => tag + ".sql"));
  if (!names.size || names.size !== entries.length)
    throw new Error(
      "The Drizzle journal is empty or contains duplicate files.",
    );
  for (const file of readdirSync(folder)) {
    if (file.endsWith(".sql") && !names.has(file))
      throw new Error(`${file} is missing from the Drizzle journal.`);
  }
  // Use the exact same file hashes and statement boundaries as Drizzle.
  return readMigrationFiles({ migrationsFolder: folder }).map((file, i) => {
    const { idx, tag, when } = entries[i];
    if (
      idx !== i ||
      !Number.isSafeInteger(when) ||
      (i && when <= entries[i - 1].when)
    )
      throw new Error(`Invalid migration order at ${tag}.`);
    return { ...file, tag };
  });
}

// The original local email index was created without identifier quotes.
function schemaMap(rows) {
  return new Map(
    rows.map(({ name, sql }) => [name, sql.replace(/`(\w+)`/g, "$1").trim()]),
  );
}

export async function pendingMigrations(query, files) {
  const actual = schemaMap(await query(schemaQuery));
  // Older database imports can contain duplicate copies of the same record.
  const history = actual.delete("__drizzle_migrations")
    ? await query(
        "SELECT DISTINCT created_at, hash FROM __drizzle_migrations ORDER BY created_at",
      )
    : [];

  const reference = new Database(":memory:");
  function replay(file) {
    try {
      for (const sql of file.sql) reference.prepare(sql).run();
    } catch (error) {
      throw new Error(`Cannot replay ${file.tag}. ${error.message}`);
    }
  }
  try {
    for (const [i, row] of history.entries()) {
      const file = files[i];
      if (file?.folderMillis !== row.created_at || file.hash !== row.hash)
        throw new Error(
          `Drizzle history differs at ${file?.tag ?? row.created_at}. Check migration order and checksums.`,
        );
      replay(file);
    }
    // A manually applied migration can leave a valid but out-of-date history.
    const expected = schemaMap(reference.prepare(schemaQuery).all());
    const names = new Set([...expected.keys(), ...actual.keys()]);
    const drift = [...names].filter(
      (name) => expected.get(name) !== actual.get(name),
    );
    if (drift.length)
      throw new Error(
        `Database schema differs from recorded migrations for ${drift.join(", ")}. Reconcile the schema and history before migrating.`,
      );
    // Validate pending DDL before the D1 driver submits statements individually.
    const pending = files.slice(history.length);
    pending.forEach(replay);
    return pending;
  } finally {
    reference.close();
  }
}

async function inspect(target, credentials, files) {
  if (target === "local") {
    const db = new Database(credentials.url, {
      readonly: true,
      fileMustExist: true,
    });
    try {
      return await pendingMigrations((sql) => db.prepare(sql).all(), files);
    } finally {
      db.close();
    }
  }

  const { accountId, databaseId, token } = credentials;
  if (!accountId || !databaseId || !token)
    throw new Error(
      `Missing Cloudflare D1 credentials for ${target}. Check .env.example.`,
    );
  if (
    target === "dev" &&
    databaseId.toLowerCase() ===
      process.env.NUXT_CLOUDFLARE_DATABASE_ID?.toLowerCase()
  )
    throw new Error("Dev and production must use separate D1 database IDs.");
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;
  return pendingMigrations(async (sql) => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql }),
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    const data = await response.json();
    if (!response.ok || !data.success || !data.result?.[0]?.success)
      throw new Error(
        data.errors?.[0]?.message ||
          `D1 query failed (HTTP ${response.status}).`,
      );
    return data.result[0].results;
  }, files);
}

async function main([target, action, ...extra]) {
  if (
    !["production", "local", "dev"].includes(target) ||
    !["check", "apply"].includes(action) ||
    extra.length
  )
    throw new Error(
      "Use npm run db:check or db:migrate with the desired database suffix.",
    );
  process.env.USE_LOCAL_DB = String(target === "local");
  process.env.USE_DEV_DB = String(target === "dev");
  const { default: config } = await import("../drizzle.config.ts");
  const files = migrationFiles(config.out);
  const check = () => inspect(target, config.dbCredentials, files);
  const pending = await check();
  if (pending.length) {
    console.log(
      `Pending on ${target}: ${pending.map((file) => file.tag).join(", ")}`,
    );
    if (action === "check") {
      process.exitCode = 1;
      return;
    }
    execFileSync("drizzle-kit", ["migrate"], { stdio: "inherit" });
    console.log();
    if ((await check()).length)
      throw new Error("Drizzle finished with unapplied migrations.");
  }
  console.log(
    `Verified ${files.length} migrations on ${target} through ${files.at(-1)?.tag}.`,
  );
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
