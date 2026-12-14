import "dotenv/config";
import express from "express";
import path from "node:path";
import { application } from "./api";
import { database } from "./db";
const built = process.argv.includes("--built");
if (
  process.env.NODE_ENV === "production" &&
  (!built || !process.env.APP_ORIGIN?.startsWith("https://"))
)
  throw Error("Use built assets and an HTTPS APP_ORIGIN");
const db = await database(process.env.TEST_DB === "memory");
import { sweep } from "./bookings";
await sweep(db);
const prune = () =>
  db
    .q("DELETE FROM sessions WHERE expires<=now()")
    .then(() => db.q("DELETE FROM challenges WHERE expires<=now()"))
    .then(() => db.q("DELETE FROM invitations WHERE expires<=now()"));
await prune();
setInterval(
  () => prune().catch(() => console.error("Expiry cleanup failed")),
  3600000,
).unref();
setInterval(
  () => sweep(db).catch(() => console.error("Hold sweep failed")),
  3000,
).unref();
const app = application(db, built);
if (built) {
  app.use(express.static("dist"));
  app.get("/{*path}", (_, res) =>
    res.sendFile(path.resolve("dist/index.html")),
  );
} else {
  const { createServer } = await import("vite");
  app.use(
    (await createServer({ server: { middlewareMode: true } })).middlewares,
  );
}
const port = Number(process.env.PORT || 5173);
const server = app.listen(port, process.env.HOST || "127.0.0.1", () =>
  console.log("Zameen360 http://127.0.0.1:" + port),
);
for (const s of ["SIGINT", "SIGTERM"])
  process.once(s, () => {
    server.close();
    db.close().then(() => process.exit(0));
  });
