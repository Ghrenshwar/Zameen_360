import pg from "pg";
import { database } from "../server/db";
export async function testDatabase() {
  const connectionString = process.env.TEST_POSTGRES;
  if (!connectionString) return database(true);
  const name = "test_" + crypto.randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + name);
  const uri = new URL(connectionString);
  uri.searchParams.set("options", "-c search_path=" + name);
  process.env.DATABASE_URL = uri.href;
  const db = await database();
  return {
    ...db,
    close: async () => {
      await db.close();
      await admin.query("DROP SCHEMA " + name + " CASCADE");
      await admin.end();
    },
  };
}
