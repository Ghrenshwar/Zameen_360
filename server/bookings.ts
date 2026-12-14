import { z } from "zod";
import type { Router } from "express";
import type { Db, Query, Row } from "./db.js";
import { check, uid, digest } from "./auth.js";
import { bookable, type Shape } from "../shared/planning.js";
import { sync, log, member, manager, live } from "./projects.js";
const conflict = "Sorry, this plot has just been reserved by another partner.";
const request = z.object({
  item: z.uuid(),
  action: z.enum([
    "Hold",
    "Reserve",
    "Cancel",
    "Confirm",
    "Approve",
    "Reject",
    "Sell",
    "Release",
    "Block",
    "Reassign",
  ]),
  minutes: z.number().int().min(1).max(1440).default(10),
  notes: z.string().max(500).default(""),
  partner: z.uuid().optional(),
  revision: z.number().int(),
  booking: z.uuid().optional(),
});
async function expire(sql: Query, id: string) {
  const old = await sql(
    "UPDATE bookings SET status='Released',expires=NULL WHERE project=$1 AND status='Hold' AND expires<=now() RETURNING *",
    [id],
  );
  for (const b of old)
    await log(sql, id, b.actor, b.label + " · Hold expired", b);
  return old.length;
}
export async function sweep(db: Db) {
  for (const { project } of await db.q(
    "SELECT DISTINCT project FROM bookings WHERE status='Hold' AND expires<=now()",
  )) {
    const count = await db.tx(async (sql) => {
      await sql("SELECT 1 FROM projects WHERE id=$1 FOR UPDATE", [project]);
      return expire(sql, project);
    });
    if (count) sync.emit(project);
  }
}
export function bookings(api: Router, { tx }: Db) {
  api.post("/projects/:id/book", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      actor = uid(res),
      key = z.uuid().parse(req.get("Idempotency-Key")),
      d = request.parse(req.body);
    const hash = digest(id + JSON.stringify(d));
    const response = await tx(async (sql) => {
      const p = await member(sql, id, actor, true),
        admin = manager(p);
      check(p.role !== "Viewer");
      const [existing] = await sql(
        "SELECT payload,result FROM requests WHERE actor=$1 AND nonce=$2",
        [actor, key],
      );
      if (existing) {
        check(existing.payload === hash, "Key used for another operation", 409);
        return existing.result;
      }
      check(
        d.revision === p.revision,
        "Inventory changed. Reload and try again.",
        409,
      );
      const item: Shape = p.layout.find((s: Shape) => s.id === d.item);
      check(item && bookable(item), "Invalid inventory", 400);
      await expire(sql, id);
      const [prior] = await sql(
        "SELECT * FROM bookings WHERE project=$1 AND item=$2 AND " +
          live +
          " FOR UPDATE",
        [id, item.id],
      );
      const a = d.action,
        reserve = p.approval && !admin ? "Pending" : "Reserved";
      let b: Row;
      if (!prior) {
        check(!d.booking, "Booking no longer active", 409);
        check(
          ["Hold", "Reserve", "Block"].includes(a),
          "No active reservation",
          409,
        );
        if (a === "Block") check(admin);
        const state =
          a === "Block" ? "Blocked" : a === "Reserve" ? reserve : "Hold";
        [b] = await sql(
          `INSERT INTO bookings(project,item,actor,label,partner,colour,area,price,status,notes,expires)
 SELECT $1,$2,$3,$4,u.name,m.colour,$5,$6,$7,$8,CASE WHEN $7='Hold' THEN now()+$9::int*interval '1 minute' END FROM members m JOIN users u ON u.id=m.actor WHERE m.project=$1 AND m.actor=$3 RETURNING *`,
          [
            id,
            item.id,
            actor,
            item.label,
            item.w * item.h,
            item.price,
            state,
            d.notes,
            d.minutes,
          ],
        );
      } else {
        check(d.booking === prior.id, conflict, 409);
        const own = prior.actor === actor;
        const states: Record<string, [string[], string]> = {
          Reserve: [["Hold"], reserve],
          Cancel: [["Reserved", "Pending", "Hold"], "Cancelled"],
          Release: [
            ["Reserved", "Hold", "Pending", "Confirmed", "Blocked"],
            "Released",
          ],
          Approve: [["Pending"], "Reserved"],
          Reject: [["Pending"], "Rejected"],
          Confirm: [["Reserved"], "Confirmed"],
          Sell: [["Confirmed"], "Sold"],
          Reassign: [["Reserved", "Confirmed", "Pending"], prior.status],
        };
        check(states[a] && states[a][0].includes(prior.status), conflict, 409);
        check(a === "Reserve" ? own : a === "Cancel" ? own || admin : admin);
        if (a === "Reassign") {
          check(d.partner, "Choose a partner", 400);
          [b] = await sql(
            "UPDATE bookings b SET actor=m.actor,partner=u.name,colour=m.colour FROM members m JOIN users u ON u.id=m.actor WHERE b.id=$1 AND m.project=b.project AND m.actor=$2 AND m.active AND m.role<>'Viewer' RETURNING b.*",
            [prior.id, d.partner],
          );
          check(b, "Partner unavailable", 400);
        } else
          [b] = await sql(
            "UPDATE bookings SET status=$1,expires=NULL WHERE id=$2 RETURNING *",
            [states[a][1], prior.id],
          );
      }
      await log(
        sql,
        id,
        actor,
        b.label +
          " · " +
          (a === "Reassign" ? "Reassigned to " + b.partner : b.status),
        b,
      );
      const result = { id: b.id, status: b.status };
      await sql("INSERT INTO requests VALUES($1,$2,$3,$4)", [
        actor,
        key,
        hash,
        JSON.stringify(result),
      ]);
      return result;
    });
    sync.emit(id);
    res.json(response);
  });
}
