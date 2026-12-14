import { PGlite } from "@electric-sql/pglite";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("restore a local checkpoint into a clean database", async () => {
  const source = new PGlite();
  await source.exec(readFileSync("server/001.sql", "utf8"));
  await source.query(
    "INSERT INTO users(name,pass) VALUES('Restore test','disabled')",
  );
  const snapshot = await source.dumpDataDir();
  await source.close();
  const restored = new PGlite({ loadDataDir: snapshot });
  try {
    const result = await restored.query("SELECT name FROM users");
    assert.equal(result.rows.length, 1);
    assert.deepEqual(result.rows[0], { name: "Restore test" });
  } finally {
    await restored.close();
  }
});
