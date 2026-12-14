import { testDatabase } from "./database";
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { application } from "../server/api";
import { database, type Db } from "../server/db";
import { sweep } from "../server/bookings";
import { generate, defaults, rectangle, bookable } from "../shared/planning";
let db: Db;
const agent = () => request.agent(application(db)).set("X-Zameen", "1");
let owner: ReturnType<typeof agent>,
  partner: typeof owner,
  viewer: typeof owner,
  path: string;
const boundary = rectangle(360, 360),
  items = generate(boundary, defaults)[0].items;
const item = items.find(bookable)!.id;
const credentials = { name: "A Gupta", password: "very-long-password" };
before(async () => {
  db = await testDatabase();
  owner = agent();
  partner = agent();
  viewer = agent();
  for (const [i, a] of [owner, partner, viewer].entries())
    await a
      .post("/api/auth/register")
      .send({ ...credentials, login: "test" + i + "@example.org" })
      .expect(200);
});
after(async () => {
  await db.close();
});
test("private project, layout, optimistic lock, restore", async () => {
  const p = (
    await owner
      .post("/api/projects")
      .send({ name: "Private land", city: "Delhi", boundary })
      .expect(200)
  ).body;
  path = "/api/projects/" + p.id;
  await partner.get(path).expect(403);
  await partner
    .post(path + "/layout")
    .send({ items, revision: 1 })
    .expect(403);
  await owner
    .post(path + "/layout")
    .send({ items, revision: 1 })
    .expect(200);
  await owner
    .post(path + "/layout")
    .send({ items, revision: 1 })
    .expect(409);
  await owner
    .post(path + "/layout")
    .send({ revision: 2, restore: 1 })
    .expect(200);
  await owner
    .post(path + "/layout")
    .send({ revision: 3, restore: 2 })
    .expect(200);
  assert.equal(
    (await owner.get("/api/projects").expect(200)).body[0].plots,
    20,
  );
});
const book = (
  a: typeof owner,
  data: Record<string, unknown>,
  key = crypto.randomUUID(),
) =>
  a
    .post(path + "/book")
    .set("Idempotency-Key", key)
    .send({ item, revision: 4, ...data });
test("invitation redemption, colour identity and viewer restrictions", async () => {
  for (const [role, who] of [
    ["Partner", partner],
    ["Viewer", viewer],
  ] as const) {
    const i = (
      await owner
        .post(path + "/team")
        .send({ action: "invite", role })
        .expect(200)
    ).body;
    await who.post("/api/join").send(i).expect(200);
    await owner.post("/api/join").send(i).expect(400);
  }
  const p = (await partner.get(path).expect(200)).body;
  assert.equal(new Set(p.members.map((m: any) => m.colour)).size, 3);
  assert.equal(new Set(p.members.map((m: any) => m.initials)).size, 3);
  await book(viewer, { action: "Reserve" }).expect(403);
  await partner
    .post(path + "/team")
    .send({ action: "invite", role: "Owner" })
    .expect(403);
  await partner
    .post(path + "/layout")
    .send({ revision: 4, items: [] })
    .expect(403);
});
test("concurrent reservation, idempotent replay, history and booked plot protection", async () => {
  const keys = [crypto.randomUUID(), crypto.randomUUID()] as const;
  const clients = [owner, partner];
  const r = await Promise.all(
    clients.map((a, i) => book(a, { action: "Reserve" }, keys[i])),
  );
  assert.deepEqual(r.map((v) => v.status).sort(), [200, 409]);
  const winner = r.findIndex((v) => v.status === 200),
    id = r[winner].body.id;
  const retry = await book(
    clients[winner],
    { action: "Reserve" },
    keys[winner],
  ).expect(200);
  assert.equal(id, retry.body.id);
  assert.equal((await db.q("SELECT * FROM bookings")).length, 1);
  await owner
    .post(path + "/layout")
    .send({ revision: 4, restore: 1 })
    .expect(409);
  await book(clients[winner], { action: "Cancel", booking: id }).expect(200);
  assert.equal(
    (await db.q("SELECT * FROM activity WHERE booking=$1", [id])).length,
    2,
  );
});
test("expiry, approval and confirmed sale", async () => {
  const hold = await book(partner, { action: "Hold" }).expect(200);
  await db.q(
    "UPDATE bookings SET expires=now()-interval '1 second' WHERE id=$1",
    [hold.body.id],
  );
  await sweep(db);
  await owner
    .post(path + "/team")
    .send({ action: "approval", approval: true })
    .expect(200);
  const p = await book(partner, { action: "Reserve" }).expect(200);
  assert.equal(p.body.status, "Pending");
  await book(partner, { booking: p.body.id, action: "Approve" }).expect(403);
  for (const action of ["Approve", "Confirm", "Sell"])
    await book(owner, { action, booking: p.body.id }).expect(200);
  await book(partner, { booking: p.body.id, action: "Cancel" }).expect(409);
  assert.equal(
    (await db.q("SELECT * FROM bookings WHERE status='Sold'")).length,
    1,
  );
});
