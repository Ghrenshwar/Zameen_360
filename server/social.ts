import type { Router } from "express";
import { z } from "zod";
import type { Db } from "./db.js";
import { uid, check } from "./auth.js";
import { schema, search } from "./search.js";
export function social(api: Router, { q, tx }: Db) {
  api.get("/searches", async (_, res) =>
    res.json(
      await q("SELECT * FROM searches WHERE actor=$1 ORDER BY created DESC", [
        uid(res),
      ]),
    ),
  );
  api.post("/searches", async (req, res) => {
    await search(q, req.body, uid(res));
    await q("INSERT INTO searches(actor,filters) VALUES($1,$2)", [
      uid(res),
      JSON.stringify(schema.parse(req.body)),
    ]);
    res.json({ ok: true });
  });
  api.delete("/searches/:id", async (req, res) => {
    await q("DELETE FROM searches WHERE actor=$1 AND id=$2", [
      uid(res),
      z.uuid().parse(req.params.id),
    ]);
    res.json({ ok: true });
  });
  api.get("/notices", async (_, res) =>
    res.json(
      await q(
        "SELECT body,created FROM notices WHERE actor=$1 ORDER BY id DESC LIMIT 60",
        [uid(res)],
      ),
    ),
  );
  api.post("/event", async (req, res) => {
    const { id, kind } = z
      .object({
        id: z.uuid(),
        kind: z.enum([
          "favorite",
          "remove",
          "view",
          "call",
          "whatsapp",
          "enquiry",
        ]),
      })
      .parse(req.body);
    const actor = res.locals.user?.id;
    if (kind === "favorite")
      await q("INSERT INTO favorites VALUES($1,$2) ON CONFLICT DO NOTHING", [
        uid(res),
        id,
      ]);
    else if (kind === "remove")
      await q("DELETE FROM favorites WHERE actor=$1 AND property=$2", [
        uid(res),
        id,
      ]);
    else
      await q("INSERT INTO events(actor,property,kind) VALUES($1,$2,$3)", [
        actor,
        id,
        kind,
      ]);
    res.json({ ok: true });
  });
  api.get("/posts", async (req, res) => {
    const kind = z.enum(["Question", "Requirement"]).parse(req.query.kind);
    res.json(
      await q(
        `SELECT p.id,p.body,p.details,p.city,p.created,p.parent,u.name,p.actor=$1 mine,
 (SELECT count(*) FROM votes WHERE post=p.id) helpful,
 (SELECT approved FROM grants WHERE post=p.id AND actor=$1) approved,
 CASE WHEN EXISTS(SELECT 1 FROM grants WHERE post=p.id AND actor=$1 AND approved) THEN coalesce(u.phone,nullif(u.profile->>'whatsapp',''),u.email) END contact,
 CASE WHEN p.actor=$1 THEN (SELECT json_agg(json_build_object('id',g.actor,'name',a.name,'approved',g.approved)) FROM grants g JOIN users a ON a.id=g.actor WHERE g.post=p.id) END requests
 FROM posts p JOIN users u ON u.id=p.actor WHERE p.kind=$2 AND NOT u.deleted ORDER BY p.created DESC LIMIT 300`,
        [res.locals.user?.id, kind],
      ),
    );
  });
  api.post("/posts", async (req, res) => {
    const p = z
      .object({
        kind: z.enum(["Question", "Requirement"]),
        city: z.string().min(2).max(80),
        body: z.string().min(2).max(1600),
        details: z.record(z.string().max(30), z.string().max(120)).default({}),
        parent: z.uuid().optional(),
      })
      .parse(req.body);
    const actor = uid(res);
    const [row] = await q(
      "INSERT INTO posts(actor,kind,city,body,details,parent) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
      [actor, p.kind, p.city, p.body, JSON.stringify(p.details), p.parent],
    );
    if (p.parent)
      await q(
        "INSERT INTO notices(actor,body) SELECT actor,'New reply in '||city FROM posts WHERE id=$1",
        [p.parent],
      );
    else
      await q(
        "INSERT INTO notices(actor,body) SELECT DISTINCT actor,$1 FROM searches WHERE lower(filters->>'city')=lower($2)",
        [p.kind + " in " + p.city, p.city],
      );
    res.json(row);
  });
  api.post("/posts/:id", async (req, res) => {
    const actor = uid(res),
      id = z.uuid().parse(req.params.id);
    const { action, member } = z
      .object({
        action: z.enum(["helpful", "request", "approve", "revoke"]),
        member: z.uuid().optional(),
      })
      .parse(req.body);
    if (action === "helpful")
      await q("INSERT INTO votes VALUES($1,$2) ON CONFLICT DO NOTHING", [
        actor,
        id,
      ]);
    else if (action === "request")
      await tx(async (sql) => {
        await sql(
          "INSERT INTO grants(actor,post) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [actor, id],
        );
        await sql(
          "INSERT INTO notices(actor,body) SELECT actor,'Contact request for '||city FROM posts WHERE id=$1",
          [id],
        );
      });
    else
      check(
        (
          await q(
            "UPDATE grants SET approved=$1 WHERE post=$2 AND actor=$3 AND EXISTS(SELECT 1 FROM posts WHERE id=$2 AND actor=$4) RETURNING post",
            [action === "approve", id, member, actor],
          )
        ).length,
      );
    res.json({ ok: true });
  });
  api.post("/reports", async (req, res) => {
    await q("INSERT INTO reports(actor,item,reason) VALUES($1,$2,$3)", [
      uid(res),
      z.uuid().parse(req.body.id),
      z.string().min(3).max(600).parse(req.body.reason),
    ]);
    res.json({ ok: true });
  });
  api.get("/admin", async (_, res) => {
    check(res.locals.user?.admin);
    res.json({
      counts: (
        await q(
          "SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM properties) properties,(SELECT count(*) FROM projects) projects",
        )
      )[0],
      reports: await q("SELECT * FROM reports WHERE NOT closed"),
    });
  });
  api.post("/admin", async (req, res) => {
    check(res.locals.user?.admin);
    await tx(async (sql) => {
      const [r] = await sql(
        "UPDATE reports SET closed=true WHERE id=$1 AND NOT closed RETURNING item",
        [z.uuid().parse(req.body.id)],
      );
      check(r, "Already resolved", 409);
      if (req.body.hide === true) {
        await sql("UPDATE properties SET visible=false WHERE id=$1", [r.item]);
        await sql(
          "UPDATE posts SET body='[removed]',details='{}' WHERE id=$1",
          [r.item],
        );
      }
      await sql("INSERT INTO audit(actor,action,item) VALUES($1,$2,$3)", [
        uid(res),
        req.body.hide ? "Hide" : "Dismiss",
        r.item,
      ]);
    });
    res.json({ ok: true });
  });
}
