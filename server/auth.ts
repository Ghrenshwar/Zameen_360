import { createHash, randomBytes, randomInt } from "node:crypto";
import { hash, verify, Algorithm } from "@node-rs/argon2";
import type { Request, Response, Router } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import nodemailer from "nodemailer";
import type { Db, Query, Row } from "./db";
export class Failure extends Error {
  constructor(
    message: string,
    public code = 400,
  ) {
    super(message);
  }
}
export function check(
  ok: unknown,
  msg = "Access denied",
  code = 403,
): asserts ok {
  if (!ok) throw new Failure(msg, code);
}
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const secret = () => randomBytes(32).toString("hex");
export const uid = (r: Response): string => {
  check(r.locals.user, "Please sign in", 401);
  return r.locals.user.id;
};
const secure = process.env.NODE_ENV === "production";
const pass = (p: string) =>
  hash(p, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 3,
    parallelism: 1,
  });
const fields =
  "id,name,email,phone,profile,phone_verified,identity_verified,admin";
const phone = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Use a 10-digit Indian mobile number");
const identifier = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.union([z.email(), phone]));
const password = z.string().min(10).max(128);
const profile = z.object({
  whatsapp: phone.or(z.literal("")).optional(),
  state: z.string().max(100),
  district: z.string().max(100),
  city: z.string().max(100),
  agent: z.boolean().optional(),
});
export function auth(api: Router, { q, tx }: Db) {
  api.use(async (req, res, next) => {
    if (req.cookies.sid)
      res.locals.user = (
        await q(
          "SELECT " +
            fields +
            " FROM users JOIN sessions ON actor=id WHERE token=$1 AND expires>now() AND NOT deleted",
          [digest(req.cookies.sid)],
        )
      )[0];
    next();
  });
  api.get("/me", (_, res) => res.json(res.locals.user || null));
  api.use("/auth", rateLimit({ windowMs: 600000, limit: 30 }));
  api.post(
    "/auth/code",
    rateLimit({ windowMs: 600000, limit: 5 }),
    async (req, res) => {
      const target = identifier.parse(req.body.login);
      const code = String(randomInt(100000, 1000000));
      const email = target.includes("@");
      check(
        email
          ? process.env.SMTP_URL
          : process.env.SMS_URL && process.env.SMS_SECRET,
        "Delivery is not configured on this server",
        503,
      );
      const inserted = await q(
        "INSERT INTO challenges VALUES($1,$2,now()+interval '10 minutes',0) ON CONFLICT(target) DO UPDATE SET proof=excluded.proof,expires=excluded.expires,tries=0 WHERE challenges.expires<now()+interval '9 minutes' RETURNING target",
        [target, digest(code + target)],
      );
      check(
        inserted.length,
        "Wait a minute before requesting another code",
        429,
      );
      if (email)
        await nodemailer
          .createTransport(process.env.SMTP_URL!)
          .sendMail({
            from: process.env.MAIL_FROM,
            to: target,
            subject: "Zameen360 verification",
            text:
              "Your one-time code is " + code + ". It expires in ten minutes.",
          });
      else
        check(
          (
            await fetch(process.env.SMS_URL!, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + process.env.SMS_SECRET,
              },
              body: JSON.stringify({ to: "+91" + target, code }),
              signal: AbortSignal.timeout(8000),
            })
          ).ok,
          "SMS delivery failed",
          502,
        );
      res.json({ ok: true });
    },
  );
  async function proof(target: string, code: string) {
    const [result] = await q(
      "UPDATE challenges SET tries=tries+1 WHERE target=$1 AND expires>now() AND tries<5 RETURNING proof",
      [target],
    );
    check(
      result?.proof === digest(code + target),
      "Invalid or expired code",
      400,
    );
    check(
      (
        await q(
          "DELETE FROM challenges WHERE target=$1 AND proof=$2 RETURNING target",
          [target, result.proof],
        )
      ).length,
      "Code used",
      400,
    );
  }
  api.post("/auth/:op", async (req, res) => {
    check(
      ["login", "register", "reset"].includes(req.params.op),
      "Unknown action",
      404,
    );
    const {
      login,
      name,
      password: p,
      code,
    } = z
      .object({
        login: identifier,
        name: z.string().trim().min(2).max(80).optional(),
        password,
        code: z.string().max(10).default(""),
      })
      .parse(req.body);
    const email = login.includes("@");
    const col = email ? "email" : "phone";
    let user: Row | undefined;
    if (req.params.op === "register") {
      check(name, "Enter your full name", 400);
      if (!email) await proof(login, code);
      [user] = await q(
        "INSERT INTO users(name," +
          col +
          ",pass,phone_verified) VALUES($1,$2,$3,$4) RETURNING " +
          fields,
        [name, login, await pass(p), !email],
      );
    } else if (req.params.op === "reset") {
      await proof(login, code);
      const passwordHash = await pass(p);
      user = await tx(async (sql) => {
        const [u] = await sql(
          "UPDATE users SET pass=$1 WHERE " +
            col +
            "=$2 AND NOT deleted RETURNING " +
            fields,
          [passwordHash, login],
        );
        check(u, "Account unavailable", 400);
        await sql("DELETE FROM sessions WHERE actor=$1", [u.id]);
        return u;
      });
    } else {
      [user] = await q(
        "SELECT " +
          fields +
          ",pass FROM users WHERE " +
          col +
          "=$1 AND NOT deleted",
        [login],
      );
      check(
        user && (await verify(user.pass, p)),
        "Incorrect login or password",
        401,
      );
      delete user.pass;
    }
    const token = secret();
    if (req.cookies.sid)
      await q("DELETE FROM sessions WHERE token=$1", [digest(req.cookies.sid)]);
    await q(
      "INSERT INTO sessions(token,actor,device,expires) VALUES($1,$2,$3,now()+interval '12 hours')",
      [
        digest(token),
        user.id,
        req.get("user-agent")?.slice(0, 180) || "Browser",
      ],
    );
    res
      .cookie("sid", token, {
        httpOnly: true,
        secure,
        sameSite: "lax",
        maxAge: 43200000,
      })
      .json(user);
  });
  api.post("/logout", async (req, res) => {
    await q("DELETE FROM sessions WHERE token=$1", [
      digest(req.cookies.sid || ""),
    ]);
    res.clearCookie("sid").json({ ok: true });
  });
  api.get("/sessions", async (req, res) =>
    res.json(
      await q(
        "SELECT created,device,token=$2 AS current FROM sessions WHERE actor=$1 AND expires>now()",
        [uid(res), digest(req.cookies.sid || "")],
      ),
    ),
  );
  api.post("/sessions", async (req, res) => {
    await q("DELETE FROM sessions WHERE actor=$1 AND token<>$2", [
      uid(res),
      digest(req.cookies.sid || ""),
    ]);
    res.json({ ok: true });
  });
  api.put("/me", async (req, res) => {
    const data = z
      .object({ name: z.string().trim().min(2).max(80), profile })
      .parse(req.body);
    res.json(
      (
        await q(
          "UPDATE users SET name=$1,profile=$2 WHERE id=$3 RETURNING " + fields,
          [data.name, JSON.stringify(data.profile), uid(res)],
        )
      )[0],
    );
  });
  api.delete("/me", async (req, res) => {
    const id = uid(res);
    check(
      await verify(
        (await q("SELECT pass FROM users WHERE id=$1", [id]))[0].pass,
        password.parse(req.body.password),
      ),
      "Incorrect password",
    );
    await tx(async (sql) => {
      check(
        !(await sql("SELECT 1 FROM projects WHERE owner_id=$1", [id])).length,
        "Project owners must transfer or close projects first",
        409,
      );
      await sql(
        "UPDATE users SET name='Deleted account',email=null,phone=null,profile='{}',pass='',deleted=true WHERE id=$1",
        [id],
      );
      await sql(
        "UPDATE properties SET visible=false,contact='{}' WHERE seller=$1",
        [id],
      );
      await sql("DELETE FROM media WHERE owner_id=$1", [id]);
      await sql("DELETE FROM sessions WHERE actor=$1", [id]);
      await sql(
        "UPDATE posts SET body='[removed]',details='{}' WHERE actor=$1",
        [id],
      );
    });
    res.clearCookie("sid").json({ ok: true });
  });
}
