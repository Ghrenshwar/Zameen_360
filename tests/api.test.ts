import { testDatabase } from "./database";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { database, type Db } from "../server/db";
import { application } from "../server/api";
let db: Db;
let client: ReturnType<typeof make>;
function make(db: Db) {
  return request.agent(application(db)).set("X-Zameen", "1");
}
before(async () => {
  db = await testDatabase();
  client = make(db);
});
after(async () => {
  await db.close();
});
const credentials = {
  name: "Test Owner",
  login: "user@example.org",
  password: "long-password",
};
test("account, session revocation and CSRF", async () => {
  await client.post("/auth").expect(404);
  await client.post("/api/auth/register").send(credentials).expect(200);
  assert.equal((await client.get("/api/me")).body.email, credentials.login);
  await client
    .post("/api/logout")
    .set("Origin", "https://invalid.example")
    .expect(403);
  await client.post("/api/logout").expect(200);
  assert.equal((await client.get("/api/me")).body, null);
  await client.post("/api/auth/login").send(credentials).expect(200);
});
const home = {
  title: "Family plot",
  city: "Muzaffarnagar",
  category: "Residential Plot",
  mode: "Manual",
  amount: 200,
  unit: "Gaj",
  rate: 5000,
  basis: "Gaj",
  phone: "9876543210",
  visibility: "Hidden",
  pin: [29.512345, 77.71234],
  approx: true,
};
let listingId: string;
test("listing authorization, upload and server price", async () => {
  await make(db).post("/api/properties").send(home).expect(401);
  await client
    .post("/api/properties")
    .field("data", JSON.stringify(home))
    .attach("photos", Buffer.from("not a photo"), "file.jpg")
    .expect(400);
  const r = await client.post("/api/properties").send(home).expect(200);
  assert.equal(r.body.price, 100000000);
  listingId = r.body.id;
});

test("filters, privacy, matching alerts and consent", async () => {
  const guest = make(db);
  const rows = (
    await guest
      .get(
        "/api/properties?q=muza&maxPrice=1000000&minArea=200&lat=29.51&lng=77.71&radius=3",
      )
      .expect(200)
  ).body;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].latitude, 29.51);
  assert.equal(rows[0].contact, null);
  assert.equal(
    (await guest.get("/api/properties?maxPrice=30000")).body.length,
    0,
  );
  const buyer = (
    await guest
      .post("/api/auth/register")
      .send({ ...credentials, login: "buyer@example.org" })
      .expect(200)
  ).body;
  await guest.post("/api/searches").send({ city: home.city }).expect(200);
  await client.post("/api/properties").send(home).expect(200);
  assert.equal((await guest.get("/api/notices")).body.length, 1);
  const { id } = (
    await client
      .post("/api/posts")
      .send({ kind: "Requirement", city: "Meerut", body: "Wanted" })
      .expect(200)
  ).body;
  await guest
    .post("/api/posts/" + id)
    .send({ action: "request" })
    .expect(200);
  const read = async () =>
    (await guest.get("/api/posts?kind=Requirement")).body[0].contact;
  assert.equal(await read(), null);
  await guest
    .post("/api/posts/" + id)
    .send({ action: "approve", member: buyer.id })
    .expect(403);
  await client
    .post("/api/posts/" + id)
    .send({ action: "approve", member: buyer.id })
    .expect(200);
  assert.equal(await read(), credentials.login);
});

test("document privacy, alert validation, duplicate flags and report moderation", async () => {
  const guest = make(db);
  await client.post("/api/searches").send({ radius: 7 }).expect(400);
  const result = (
    await client
      .post("/api/properties")
      .field("data", JSON.stringify(home))
      .attach("photos", "public/property.webp")
      .attach("document", "public/colony.webp")
      .expect(200)
  ).body;
  const url = "/api/properties?id=" + result.id;
  const owned = (await client.get(url).expect(200)).body[0],
    doc = owned.media.find((m: any) => m.private);
  assert.equal(owned.media.length, 2);
  assert.equal((await guest.get(url).expect(200)).body[0].media.length, 1);
  await guest.get("/api/media/" + doc.id).expect(404);
  await client.get("/api/media/" + doc.id).expect(200);
  await guest.get("/api/admin").expect(403);
  const [flag] = await db.q("SELECT id FROM reports WHERE item=$1", [
    result.id,
  ]);
  assert.ok(flag.id);
  await db.q("UPDATE users SET admin=true WHERE email=$1", [credentials.login]);
  await client.post("/api/admin").send({ id: flag.id, hide: true }).expect(200);
  assert.equal((await guest.get(url)).body.length, 0);
  assert.equal(
    (await db.q("SELECT * FROM audit WHERE item=$1", [result.id])).length,
    1,
  );
});
