import { EventEmitter } from "node:events";
import type { Router } from "express";
import { z } from "zod";
import {
  boundary,
  layout,
  validate,
  bookable,
  type Shape,
} from "../shared/planning.js";
import { uid, check, Failure, digest, secret } from "./auth.js";
import type { Db, Query, Row } from "./db.js";
import { bookings, sweep } from "./bookings.js";
export const live = "status NOT IN ('Cancelled','Released','Rejected')";
export const sync = new EventEmitter();
sync.setMaxListeners(0);
export async function member(
  q: Query,
  project: string,
  actor: string,
  lock = false,
) {
  const [p] = await q(
    "SELECT p.*,m.role FROM projects p JOIN members m ON m.project=p.id AND m.actor=$2 AND m.active WHERE p.id=$1" +
      (lock ? " FOR UPDATE OF p" : ""),
    [project, actor],
  );
  check(p, "Project unavailable", 403);
  return p;
}
export async function log(
  q: Query,
  project: string,
  actor: string,
  message: string,
  booking?: Row,
) {
  await q(
    "INSERT INTO activity(project,actor,message,booking,snapshot) VALUES($1,$2,$3,$4,$5)",
    [project, actor, message, booking?.id, booking && JSON.stringify(booking)],
  );
}
export async function people(q: Query, id: string) {
  return q(
    "SELECT m.actor,m.initials,m.colour,m.role,m.active,u.name FROM members m JOIN users u ON u.id=m.actor WHERE project=$1 ORDER BY u.created",
    [id],
  );
}
export async function register(q: Query, id: string) {
  return q("SELECT * FROM bookings WHERE project=$1 ORDER BY created DESC", [
    id,
  ]);
}
const palette = [
  "#18765b",
  "#3865c3",
  "#d78132",
  "#8c4fbb",
  "#c34051",
  "#087f8b",
  "#954929",
  "#4c5a33",
];
const role = z.enum(["Administrator", "Partner", "Viewer"]);
async function join(q: Query, id: string, actor: string, role: string) {
  const list = await people(q, id);
  const prior = list.find((r) => r.actor === actor);
  check(!prior?.active, "Already a member", 409);
  if (prior) {
    await q(
      "UPDATE members SET active=true,role=$1 WHERE project=$2 AND actor=$3",
      [role, id, actor],
    );
    return;
  }
  const [{ name }] = await q("SELECT name FROM users WHERE id=$1", [actor]);
  const taken = new Set(list.map((r) => r.initials));
  const initial = Array.from<string>(name)[0].toUpperCase();
  let initials = initial,
    n = 1;
  while (taken.has(initials))
    initials =
      n++ === 1
        ? initial + (name.split(" ")[1]?.[0] || name[1] || "2").toUpperCase()
        : initial + n;
  let colour = palette.find((c) => !list.some((r) => r.colour === c));
  while (!colour || list.some((r) => r.colour === colour))
    colour = "#" + secret().slice(0, 6);
  await q(
    "INSERT INTO members(project,actor,role,colour,initials) VALUES($1,$2,$3,$4,$5)",
    [id, actor, role, colour, initials],
  );
}
export const manager = (p: Row) => ["Owner", "Administrator"].includes(p.role);
export function projects(api: Router, db: Db) {
  const { q, tx } = db;
  // A function may be frozen between requests. Reconcile before reading inventory.
  if (process.env.VERCEL) {
    api.use("/projects", async (_req, res, next) => {
      uid(res);
      await sweep(db);
      next();
    });
  }
  api.get("/projects", async (_, res) => {
    const rows = await q(
      `SELECT p.id,p.name,p.city,p.boundary,p.revision,p.locked,m.role,
 (SELECT count(*) FROM members WHERE project=p.id AND active) partners,
 (SELECT count(*) FROM jsonb_array_elements(p.layout) v WHERE v->>'kind'='Plot') plots,
 (SELECT count(*) FROM jsonb_array_elements(p.layout) v WHERE v->>'kind'='Shop') shops,
 (SELECT count(*) FROM bookings WHERE project=p.id AND ${live}) allocated,
 (SELECT count(*) FROM bookings WHERE project=p.id AND status IN ('Reserved','Pending','Hold')) reserved,
 (SELECT count(*) FROM bookings WHERE project=p.id AND status='Confirmed') confirmed,
 (SELECT count(*) FROM bookings WHERE project=p.id AND status='Sold') sold
 FROM projects p JOIN members m ON m.project=p.id WHERE actor=$1 AND active ORDER BY p.created DESC`,
      [uid(res)],
    );
    res.json(rows);
  });
  api.post("/projects", async (req, res) => {
    const actor = uid(res);
    const d = z
      .object({
        name: z.string().trim().min(2).max(100),
        city: z.string().min(2).max(200),
        boundary,
        details: z
          .record(z.string().max(40), z.string().max(25000))
          .default({}),
        approval: z.boolean().default(false),
      })
      .parse(req.body);
    const p = await tx(async (sql) => {
      const [row] = await sql(
        "INSERT INTO projects(owner_id,name,city,boundary,details,layout,approval) VALUES($1,$2,$3,$4,$5,'[]',$6) RETURNING id",
        [
          actor,
          d.name,
          d.city,
          JSON.stringify(d.boundary),
          JSON.stringify(d.details),
          d.approval,
        ],
      );
      await join(sql, row.id, actor, "Owner");
      await sql(
        "INSERT INTO revisions(project,revision,actor,layout,note) VALUES($1,1,$2,'[]','Created project')",
        [row.id, actor],
      );
      await log(sql, row.id, actor, "Created project");
      return row;
    });
    res.json(p);
  });
  api.post("/join", async (req, res) => {
    const actor = uid(res);
    const project = await tx(async (sql) => {
      const [i] = await sql(
        "DELETE FROM invitations WHERE token=$1 AND expires>now() RETURNING *",
        [digest(z.string().length(64).parse(req.body.token))],
      );
      check(i, "Invalid or expired invitation", 400);
      await sql("SELECT id FROM projects WHERE id=$1 FOR UPDATE", [i.project]);
      await join(sql, i.project, actor, i.role);
      await log(sql, i.project, actor, "Joined as " + i.role);
      return i.project;
    });
    sync.emit(project);
    res.json({ project });
  });
  api.get("/projects/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      actor = uid(res);
    const p = await member(q, id, actor);
    const members = await people(q, id);
    const versions = await q(
      "SELECT r.revision,r.note,r.published,r.created,u.name FROM revisions r JOIN users u ON u.id=r.actor WHERE project=$1 ORDER BY revision DESC",
      [id],
    );
    const history = await q(
      "SELECT a.id,a.message,a.booking,a.created,u.name FROM activity a JOIN users u ON u.id=a.actor WHERE project=$1 ORDER BY id DESC LIMIT 200",
      [id],
    );
    const reserved = await register(q, id);
    const identities = await q(
      "SELECT item,label FROM inventory WHERE project=$1",
      [id],
    );
    if (!manager(p)) delete p.details;
    if (p.role === "Viewer")
      p.layout = p.layout.map((s: Shape) => ({ ...s, price: 0 }));
    const records = manager(p)
      ? reserved
      : reserved
          .filter(
            (b) =>
              !["Cancelled", "Released", "Rejected"].includes(b.status) ||
              b.actor === actor,
          )
          .map((b) => ({
            ...b,
            price: p.role !== "Viewer" && b.actor === actor ? b.price : null,
            notes: p.role !== "Viewer" && b.actor === actor ? b.notes : "",
          }));
    res.json({
      ...p,
      members,
      versions,
      history: p.role === "Viewer" ? [] : history,
      records,
      identities,
    });
  });
  api.get("/projects/:id/events", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      actor = uid(res);
    await member(q, id, actor);
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private,no-store",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    });
    res.write("retry: 2500\n\n");
    let last = "";
    const update = async () => {
      try {
        if (process.env.VERCEL) await sweep(db);
        const [v] = await q(
          "SELECT (SELECT max(id) FROM activity WHERE project=m.project) seq FROM members m JOIN sessions s ON s.actor=m.actor JOIN users u ON u.id=m.actor WHERE m.project=$1 AND m.actor=$2 AND m.active AND s.token=$3 AND s.expires>now() AND NOT u.deleted",
          [id, actor, digest(req.cookies.sid || "")],
        );
        if (!v) {
          res.write("event: revoked\ndata: revoked\n\n");
          res.end();
          return;
        }
        if (last !== String(v.seq)) {
          last = String(v.seq);
          res.write("data: " + last + "\n\n");
        } else res.write(": keepalive\n\n");
      } catch {
        res.end();
      }
    };
    const timer = setInterval(update, 5000);
    // EventSource reconnects automatically before the function lifetime ends.
    const reconnect = process.env.VERCEL
      ? setTimeout(() => res.end(), 270000)
      : undefined;
    sync.on(id, update);
    res.on("close", () => {
      clearInterval(timer);
      clearTimeout(reconnect);
      sync.off(id, update);
    });
    await update();
  });
  api.post("/projects/:id/team", async (req, res) => {
    const actor = uid(res),
      id = z.uuid().parse(req.params.id);
    const result = await tx(async (sql) => {
      const p = await member(sql, id, actor, true);
      check(p.role === "Owner");
      const a = req.body;
      if (a.action === "invite") {
        const token = secret();
        await sql(
          "INSERT INTO invitations VALUES($1,$2,$3,now()+interval '48 hours')",
          [digest(token), id, role.parse(a.role)],
        );
        await log(sql, id, actor, "Created invitation for " + a.role);
        return { token };
      }
      if (a.action === "approval")
        await sql("UPDATE projects SET approval=$1 WHERE id=$2", [
          z.boolean().parse(a.approval),
          id,
        ]);
      else {
        const target = z.uuid().parse(a.actor);
        if (a.action === "colour")
          await sql(
            "UPDATE members SET colour=$1 WHERE project=$2 AND actor=$3",
            [
              z
                .string()
                .regex(/^#[0-9a-f]{6}$/i)
                .parse(a.colour)
                .toLowerCase(),
              id,
              target,
            ],
          );
        else {
          check(target !== actor);
          if (a.action === "remove") {
            check(
              !(
                await sql(
                  "SELECT 1 FROM bookings WHERE project=$1 AND actor=$2 AND " +
                    live,
                  [id, target],
                )
              ).length,
              "Reassign active bookings first",
              409,
            );
            await sql(
              "UPDATE members SET active=false WHERE project=$1 AND actor=$2",
              [id, target],
            );
          } else
            await sql(
              "UPDATE members SET role=$1 WHERE project=$2 AND actor=$3",
              [role.parse(a.role), id, target],
            );
        }
      }
      await log(
        sql,
        id,
        actor,
        "Changed team settings · " + String(a.action).slice(0, 30),
      );
      return { ok: true };
    });
    sync.emit(id);
    res.json(result);
  });
  api.get("/projects/:id/layout/:version", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    check(manager(await member(q, id, uid(res))));
    const [r] = await q(
      "SELECT layout FROM revisions WHERE project=$1 AND revision=$2",
      [id, z.coerce.number().int().parse(req.params.version)],
    );
    check(r, "Unknown version", 404);
    res.json(r.layout);
  });
  api.post("/projects/:id/layout", async (req, res) => {
    const actor = uid(res),
      id = z.uuid().parse(req.params.id);
    const d = z
      .object({
        revision: z.number().int(),
        items: layout.optional(),
        note: z.string().max(200).default("Updated layout"),
        publish: z.boolean().optional(),
        restore: z.number().int().optional(),
      })
      .parse(req.body);
    await tx(async (sql) => {
      const p = await member(sql, id, actor, true);
      check(manager(p));
      check(
        p.revision === d.revision,
        "Layout changed. Reload before editing.",
        409,
      );
      if (d.publish !== undefined) {
        check(p.role === "Owner");
        await sql("UPDATE projects SET locked=$1 WHERE id=$2", [d.publish, id]);
        if (d.publish)
          await sql(
            "UPDATE revisions SET published=true WHERE project=$1 AND revision=$2",
            [id, p.revision],
          );
        await log(
          sql,
          id,
          actor,
          d.publish ? "Published and locked" : "Reopened layout",
        );
        return;
      }
      check(!p.locked, "Unlock the layout first", 409);
      const items: Shape[] = d.restore
        ? (
            await sql(
              "SELECT layout FROM revisions WHERE project=$1 AND revision=$2",
              [id, d.restore],
            )
          )[0]?.layout
        : d.items;
      check(items, "Layout required", 400);
      try {
        validate(p.boundary, items);
      } catch (e) {
        throw new Failure((e as Error).message);
      }
      const allocations = await sql(
        "SELECT item FROM bookings WHERE project=$1 AND " + live,
        [id],
      );
      const prev: Shape[] = p.layout;
      const changes = allocations.filter(
        (a) =>
          !items.some(
            (s) =>
              s.id === a.item &&
              JSON.stringify(shapeCanonical(s)) ===
                JSON.stringify(
                  shapeCanonical(prev.find((v) => v.id === a.item)!),
                ),
          ),
      );
      check(
        !changes.length,
        "Release or resolve booked units before changing them: " +
          changes
            .map((a) => prev.find((s) => s.id === a.item)?.label)
            .join(", "),
        409,
      );
      const known = await sql(
        "SELECT item,label FROM inventory WHERE project=$1",
        [id],
      );
      const fresh = [];
      for (const s of items) {
        const old = known.find((v) => v.item === s.id);
        if (old)
          check(
            old.label === s.label &&
              (d.restore ||
                prev.some((v) => v.id === s.id && v.kind === s.kind)),
            "Historical IDs and numbers are immutable",
            409,
          );
        else fresh.push({ item: s.id, label: s.label });
      }
      if (fresh.length)
        await sql(
          "INSERT INTO inventory SELECT $1::uuid,item,label FROM jsonb_to_recordset($2::jsonb) AS t(item uuid,label text)",
          [id, JSON.stringify(fresh)],
        );
      const note = d.restore ? "Restored v" + d.restore : d.note;
      await sql(
        "UPDATE projects SET layout=$1,revision=revision+1 WHERE id=$2",
        [JSON.stringify(items), id],
      );
      await sql(
        "INSERT INTO revisions(project,revision,actor,layout,note) VALUES($1,$2,$3,$4,$5)",
        [id, p.revision + 1, actor, JSON.stringify(items), note],
      );
      await log(sql, id, actor, note);
    });
    sync.emit(id);
    res.json({ ok: true });
  });
  bookings(api, db);
}
function shapeCanonical(s: Shape) {
  return Object.entries(s).sort(([a], [b]) => a.localeCompare(b));
}
