import { market } from "./market.js";
import { projects } from "./projects.js";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { ZodError } from "zod";
import { auth, Failure } from "./auth.js";
import type { Db } from "./db.js";
export function application(db: Db, built = true) {
  const app = express(),
    api = express.Router();
  app.disable("x-powered-by");
  const hops = Number(
    process.env.TRUST_PROXY_HOPS || (process.env.VERCEL ? 1 : 0),
  );
  if (Number.isInteger(hops) && hops > 0) app.set("trust proxy", hops);
  if (process.env.NODE_ENV === "production")
    api.use((req, res, next) => {
      const before = performance.now();
      res.once("finish", () =>
        console.info(
          JSON.stringify({
            route: req.route?.path || "unknown",
            method: req.method,
            status: res.statusCode,
            ms: Math.round(performance.now() - before),
          }),
        ),
      );
      next();
    });
  app.use(
    helmet({
      strictTransportSecurity: process.env.NODE_ENV === "production",
      contentSecurityPolicy: built
        ? {
            directives: {
              "img-src": [
                "'self'",
                "data:",
                "blob:",
                "https://*.tile.openstreetmap.org",
                "https://api.mapbox.com",
              ],
              "worker-src": ["'self'", "blob:"],
              "media-src": ["'self'", "blob:"],
              "connect-src": ["'self'", "https://api.mapbox.com"],
              "upgrade-insecure-requests":
                process.env.NODE_ENV === "production" ? [] : null,
            },
          }
        : false,
    }),
  );
  app.use("/api", api);
  api.use(
    rateLimit({ windowMs: 60000, limit: 300 }),
    express.json({ limit: "2mb" }),
    cookieParser(),
  );
  api.use((req, res, next) => {
    res.set("Cache-Control", "private,no-store");
    if (
      !["GET", "HEAD"].includes(req.method) &&
      (req.get("X-Zameen") !== "1" ||
        (req.get("origin") &&
          req.get("origin") !==
            (process.env.APP_ORIGIN ||
              (process.env.VERCEL ? "https" : req.protocol) +
                "://" +
                req.get("host"))))
    )
      return next(new Failure("Invalid origin", 403));
    next();
  });
  api.get("/health", async (_, res) => {
    await db.q("SELECT 1");
    res.json({ ok: true });
  });
  auth(api, db);
  market(api, db);
  projects(api, db);
  api.use((_, res) => res.status(404).json({ error: "Unknown endpoint" }));
  api.use(((err, req, res, next) => {
    if (err instanceof ZodError)
      return res.status(400).json({
        error: err.issues[0].path.join(".") + " " + err.issues[0].message,
      });
    if (err instanceof Failure)
      return res.status(err.code).json({ error: err.message });
    if (err.code === "23505")
      return res.status(409).json({ error: "This record already exists" });
    if (err.status === 400 || err.status === 413 || err.name === "MulterError")
      return res.status(400).json({ error: "Invalid or oversized request" });
    console.error(
      JSON.stringify({
        method: req.method,
        route: req.route?.path,
        code: err.code || err.name,
        ...(process.env.NODE_ENV !== "production" && {
          message: err.message,
          stack: err.stack,
        }),
      }),
    );
    res.status(500).json({ error: "The operation failed. Please retry." });
  }) as express.ErrorRequestHandler);
  return app;
}
