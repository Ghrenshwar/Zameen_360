import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
export type Row = Record<string, any>;
export type Query = (sql: string, values?: unknown[]) => Promise<Row[]>;
export type Db = {
  q: Query;
  tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};
export async function database(memory = false): Promise<Db> {
  let db: Db;
  if (process.env.DATABASE_URL && !memory) {
    pg.types.setTypeParser(20, (v) =>
      Number.isSafeInteger(+v) ? Number(v) : v,
    );
    let connectionString = process.env.DATABASE_URL;
    if (process.env.VERCEL) {
      const url = new URL(connectionString);
      url.searchParams.set("sslmode", "verify-full");
      connectionString = url.href;
    }
    const pool = new pg.Pool({
      connectionString,
      max: process.env.VERCEL ? 4 : 12,
      connectionTimeoutMillis: 12000,
    });
    pool.on("error", (error) =>
      console.error("Idle PostgreSQL connection failed", error.name),
    );
    db = {
      q: async (s, v) => (await pool.query(s, v)).rows,
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query("BEGIN");
          const out = await fn(async (s, v) => (await c.query(s, v)).rows);
          await c.query("COMMIT");
          return out;
        } catch (e) {
          await c.query("ROLLBACK");
          throw e;
        } finally {
          c.release();
        }
      },
      close: () => pool.end(),
    };
  } else {
    if (
      process.env.NODE_ENV === "production" ||
      (process.env.VERCEL && !memory)
    )
      throw Error("DATABASE_URL required");
    const { PGlite } = await import("@electric-sql/pglite");
    const dir =
      process.env.PGLITE_PATH ||
      (process.env.LOCALAPPDATA
        ? join(process.env.LOCALAPPDATA, "Zameen360", "db")
        : ".local/db");
    if (!memory) mkdirSync(dir, { recursive: true, mode: 0o700 });
    const p = new PGlite(memory ? "memory://" : dir);
    db = {
      q: async (s, v) => (await p.query<Row>(s, v)).rows,
      tx: (fn) =>
        p.transaction((t) =>
          fn(async (s, v) => (await t.query<Row>(s, v)).rows),
        ),
      close: () => p.close(),
    };
  }
  await db.tx(async (q) => {
    await q("CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY)");
    await q("LOCK TABLE migrations IN EXCLUSIVE MODE");
    for (const name of ["001.sql"]) {
      if (
        !(await q("SELECT name FROM migrations WHERE name=$1", [name])).length
      ) {
        for (const s of readFileSync(
          new URL(name, import.meta.url),
          "utf8",
        ).split(";"))
          if (s.trim()) await q(s);
        await q("INSERT INTO migrations VALUES($1)", [name]);
      }
    }
  });
  return db;
}
