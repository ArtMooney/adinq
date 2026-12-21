import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { migrationFiles, pendingMigrations } from "../scripts/migrate.js";

const migrationsFolder = fileURLToPath(
  new URL("../migrations", import.meta.url),
);

function setup(t) {
  const db = new Database(":memory:");
  t.after(() => db.close());
  const files = migrationFiles(migrationsFolder);
  const apply = () => migrate(drizzle(db), { migrationsFolder });
  const pending = () =>
    pendingMigrations((sql) => db.prepare(sql).all(), files);
  return { db, apply, files, pending };
}

test("Drizzles snapshots följer journalen utan luckor", () => {
  let previous = "00000000-0000-0000-0000-000000000000";
  for (const { tag } of migrationFiles(migrationsFolder)) {
    const snapshot = JSON.parse(
      readFileSync(
        join(migrationsFolder, "meta", tag.slice(0, 4) + "_snapshot.json"),
        "utf8",
      ),
    );
    assert.equal(snapshot.prevId, previous, tag);
    assert.notEqual(snapshot.id, previous, tag);
    previous = snapshot.id;
  }
});

test("Drizzle kan bygga en tom databas och köra hela historiken igen utan ändringar", async (t) => {
  const { db, apply, files, pending } = setup(t);
  assert.deepEqual(await pending(), files);
  apply();
  assert.deepEqual(await pending(), []);
  const changes = () => db.prepare("SELECT total_changes()").pluck().get();
  const before = changes();
  apply();
  assert.equal(changes(), before);
  assert.deepEqual(await pending(), []);
});

test("En äldre identisk dubblett tolereras men luckor och ändrade kontrollsummor stoppas", async (t) => {
  const { db, apply, files, pending } = setup(t);
  apply();
  db.exec(`INSERT INTO __drizzle_migrations (hash, created_at)
    SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at LIMIT 1`);
  assert.deepEqual(await pending(), []);
  db.exec("BEGIN");
  db.prepare("DELETE FROM __drizzle_migrations WHERE created_at = ?").run(
    files[6].folderMillis,
  );
  await assert.rejects(pending(), /history differs at 0006_price_picker/);
  db.exec("ROLLBACK");
  db.prepare(
    "UPDATE __drizzle_migrations SET hash='changed' WHERE created_at=?",
  ).run(files[0].folderMillis);
  await assert.rejects(pending(), /history differs at 0000/);
});

test("Manuellt körda SQL-filer får inte spelas upp på nytt när Drizzle ligger efter", async (t) => {
  const { db, apply, files, pending } = setup(t);
  apply();
  db.prepare("DELETE FROM __drizzle_migrations WHERE created_at > ?").run(
    files[5].folderMillis,
  );
  await assert.rejects(pending(), /schema differs.*price_picker_staff/);
  assert.equal(
    db.prepare("SELECT count(*) FROM __drizzle_migrations").pluck().get(),
    6,
  );
});

test("Kontrollen ser ett saknat index och en gammal trigger även med komplett historik", async (t) => {
  const { db, apply, pending } = setup(t);
  apply();
  db.exec(`DROP INDEX price_picker_offers_expires_at;
    DROP TRIGGER price_picker_staff_changed;
    CREATE TRIGGER price_picker_staff_changed AFTER UPDATE OF email, role ON price_picker_staff
    BEGIN DELETE FROM price_picker_sessions WHERE email=OLD.email; END;`);
  await assert.rejects(pending(), (error) => {
    assert.match(error.message, /price_picker_offers_expires_at/);
    assert.match(error.message, /price_picker_staff_changed/);
    return true;
  });
});

test("En väntande migration provkörs utan att ändra måldatabasen", async (t) => {
  const { db, apply, files, pending } = setup(t);
  apply();
  const next = {
    tag: "next",
    sql: ["CREATE TABLE example (id INTEGER PRIMARY KEY);"],
  };
  files.push(next);
  assert.deepEqual(await pending(), [next]);
  next.sql.push("ALTER TABLE example ADD id TEXT;");
  await assert.rejects(pending(), /Cannot replay next.*duplicate column/i);
  assert.equal(
    db
      .prepare("SELECT count(*) FROM sqlite_master WHERE name='example'")
      .pluck()
      .get(),
    0,
  );
});

test("Journalen måste ha rätt ordning och en SQL-fil per migration", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "adinq-migrations-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(join(folder, "meta"));
  const entries = [{ idx: 0, tag: "0000_first", when: 1 }];
  const journal = () =>
    writeFileSync(
      join(folder, "meta/_journal.json"),
      JSON.stringify({ entries }),
    );
  journal();
  assert.throws(() => migrationFiles(folder), /0000_first.sql/);
  writeFileSync(
    join(folder, "0000_first.sql"),
    "CREATE TABLE example (id INTEGER);",
  );
  writeFileSync(
    join(folder, "0001_second.sql"),
    "ALTER TABLE example ADD title TEXT;",
  );
  assert.throws(() => migrationFiles(folder), /0001_second.sql/);
  entries.push({ idx: 1, tag: "0001_second", when: 1 });
  journal();
  assert.throws(() => migrationFiles(folder), /order at 0001_second/);
  entries[1].when = 2;
  journal();
  assert.equal(migrationFiles(folder).length, 2);
});
