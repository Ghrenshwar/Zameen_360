import { z } from "zod";
import { factor } from "../shared/land.js";
import { check } from "./auth.js";
import type { Query, Row } from "./db.js";
const str = z.string().max(150).optional();
const num = z.coerce.number().min(0).max(1e13).optional();
export const schema = z.object({
  id: z.uuid().optional(),
  category: str,
  q: str,
  city: str,
  state: str,
  district: str,
  village: str,
  locality: str,
  landmark: str,
  tehsil: str,
  purpose: str,
  mode: str,
  facing: str,
  facilities: str,
  minArea: num,
  maxArea: num,
  unit: str,
  regional: num,
  minPrice: num,
  maxPrice: num,
  maxRate: num,
  maxFoot: num,
  front: num,
  depth: num,
  road: num,
  corner: str,
  negotiable: str,
  verified: str,
  direct: str,
  documents: str,
  location: str,
  recent: str,
  scope: str,
  sort: str,
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radius: num,
  page: z.coerce.number().int().min(0).max(5000).default(0),
});
export async function search(q: Query, raw: unknown, actor?: string) {
  const d = schema.parse(raw);
  const args: unknown[] = [actor ?? null];
  function bind(v: unknown) {
    return "$" + args.push(v);
  }
  const conditions = ["p.visible"];
  const approx = "(p.details->>'approx')::boolean";
  const coord = (k: string) =>
    "CASE WHEN " +
    approx +
    " THEN round(p." +
    k +
    "::numeric,2)::float8 ELSE p." +
    k +
    " END";
  const lat = coord("latitude"),
    lng = coord("longitude");
  const distance =
    d.lat !== undefined && d.lng !== undefined
      ? "6371*acos(least(1,greatest(-1,sin(radians(" +
        lat +
        "))*sin(radians(" +
        bind(d.lat) +
        "::float8))+cos(radians(" +
        lat +
        "))*cos(radians(" +
        bind(d.lat) +
        "::float8))*cos(radians(" +
        lng +
        "-" +
        bind(d.lng) +
        "::float8)))))"
      : "NULL::float8";
  if (d.id) conditions.push("p.id=" + bind(d.id));
  if (d.category) conditions.push("p.category=" + bind(d.category));
  if (d.city) conditions.push("p.city ILIKE " + bind("%" + d.city + "%"));
  if (d.q)
    conditions.push(
      "concat_ws(' ',p.title,p.city,p.category,p.details->>'description',p.details->>'locality',p.details->>'state',p.details->>'village',p.details->>'landmark',p.details->>'district') ILIKE " +
        bind("%" + d.q + "%"),
    );
  for (const k of [
    "state",
    "district",
    "village",
    "tehsil",
    "locality",
    "landmark",
    "facilities",
  ] as const)
    if (d[k])
      conditions.push(
        "p.details->>'" + k + "' ILIKE " + bind("%" + d[k] + "%"),
      );
  for (const k of ["purpose", "mode", "facing"] as const)
    if (d[k]) conditions.push("p.details->>'" + k + "'=" + bind(d[k]));
  for (const k of ["front", "depth", "road"] as const)
    if (d[k])
      conditions.push("(p.details->>'" + k + "')::numeric>=" + bind(d[k]));
  const unit = factor(d.unit || "Gaj", d.regional);
  check(
    unit > 0 || (!d.minArea && !d.maxArea),
    "Enter the regional square feet conversion",
    400,
  );
  if (d.minArea) conditions.push("p.area>=" + bind(d.minArea * unit));
  if (d.maxArea) conditions.push("p.area<=" + bind(d.maxArea * unit));
  if (d.minPrice)
    conditions.push("p.price>=" + bind(Math.round(d.minPrice * 100)));
  if (d.maxPrice)
    conditions.push("p.price<=" + bind(Math.round(d.maxPrice * 100)));
  if (d.maxRate) conditions.push("p.price*9/p.area<=" + bind(d.maxRate * 100));
  if (d.maxFoot) conditions.push("p.price/p.area<=" + bind(d.maxFoot * 100));
  if (d.radius) {
    check(
      d.lat !== undefined && d.lng !== undefined,
      "Choose a map centre first",
      400,
    );
    conditions.push(
      "p.latitude IS NOT NULL AND " + distance + "<=" + bind(d.radius),
    );
  }
  const flags = {
    corner: "(p.details->>'corner')::boolean",
    negotiable: "(p.details->>'negotiable')::boolean",
    verified: "u.identity_verified",
    direct: "coalesce(u.profile->>'agent','false')='false'",
    documents: "p.doc_verified",
    location: "p.location_verified",
    recent: "p.created>now()-interval '7 days'",
  };
  for (const [k, v] of Object.entries(flags))
    if (d[k as keyof typeof flags]) conditions.push(v);
  if (d.scope === "saved") conditions.push("f.actor IS NOT NULL");
  if (d.scope === "mine") conditions.push("p.seller=$1");
  if (d.scope === "history")
    conditions.push(
      "EXISTS(SELECT 1 FROM events e WHERE e.actor=$1 AND e.property=p.id AND e.kind='view')",
    );
  const sort: Record<string, string> = {
    Oldest: "p.created",
    "Lowest price": "p.price",
    "Highest price": "p.price DESC",
    "Lowest per Gaj": "p.price/p.area",
    Largest: "p.area DESC",
    Nearest: "km",
  };
  const order = Object.hasOwn(sort, d.sort || "")
    ? sort[d.sort!]
    : "p.created DESC";
  return q(
    `SELECT p.id,p.title,p.category,p.city,p.area::float8,p.price::float8,p.created,p.doc_verified,p.location_verified,
 CASE WHEN ${approx} THEN p.details-'points' ELSE p.details END details,
 ${lat} latitude,${lng} longitude, CASE WHEN p.latitude IS NULL THEN NULL ELSE ${distance} END km,
 u.name,u.phone_verified,u.identity_verified,u.profile->>'agent' agent,p.seller=$1 mine,f.actor IS NOT NULL saved,
 CASE WHEN p.seller=$1 OR p.contact->>'visibility'='Public' OR ($1 IS NOT NULL AND p.contact->>'visibility'='Members') THEN p.contact END contact,
 (SELECT coalesce(json_agg(json_build_object('id',m.id,'mime',m.mime,'private',m.private)),'[]') FROM media m WHERE m.property=p.id AND (NOT m.private OR m.owner_id=$1)) media,
 CASE WHEN p.seller=$1 THEN (SELECT json_object_agg(kind,n) FROM (SELECT kind,count(*) n FROM events WHERE property=p.id GROUP BY kind) ev) END stats,
 (SELECT count(*) FROM favorites fav WHERE fav.property=p.id) favorites
 FROM properties p JOIN users u ON p.seller=u.id LEFT JOIN favorites f ON f.property=p.id AND f.actor=$1
 WHERE ${conditions.join(" AND ")} ORDER BY ${order},p.id LIMIT 24 OFFSET ${d.page * 24}`,
    args,
  );
}
