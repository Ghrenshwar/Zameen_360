import { Decimal } from "decimal.js";
import { z } from "zod";
export type Point = [number, number];
export const point = z.tuple([
  z.number().min(-1e6).max(1e6),
  z.number().min(-1e6).max(1e6),
]);
export const distance = (a: Point, b: Point) =>
  Math.hypot(b[0] - a[0], b[1] - a[1]);
export function metrics(p: Point[]) {
  let area = 0,
    perimeter = 0;
  p.forEach(([x, y], i) => {
    const b = p[(i + 1) % p.length];
    area += x * b[1] - y * b[0];
    perimeter += distance([x, y], b);
  });
  return { area: Math.abs(area / 2), perimeter };
}
export const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const onLine = (a: Point, b: Point, c: Point) =>
  Math.abs(cross(a, b, c)) < 1e-6 &&
  distance(a, c) + distance(c, b) <= distance(a, b) + 1e-6;
export const cuts = (a: Point, b: Point, c: Point, d: Point) =>
  cross(a, b, c) * cross(a, b, d) < -1e-7 &&
  cross(c, d, a) * cross(c, d, b) < -1e-7;
export function simple(p: Point[]) {
  return (
    p.length >= 3 &&
    metrics(p).area > 0.01 &&
    p.every((a, i) => {
      const b = p[(i + 1) % p.length];
      return (
        distance(a, b) > 0.01 &&
        p.every(
          (c, j) =>
            j === i ||
            j === (i + 1) % p.length ||
            (!onLine(a, b, c) && !cuts(a, b, c, p[(j + 1) % p.length])),
        )
      );
    })
  );
}
export function projectGPS(p: Point[]): Point[] {
  if (!p.length) return [];
  const [lat, lng] = p[0];
  return p.map(([a, b]) => [
    (b - lng) * 365221.4 * Math.cos((lat * Math.PI) / 180),
    (lat - a) * 365221.4,
  ]);
}
export const categories = [
  "Residential Plot",
  "Agricultural Land",
  "Commercial Plot",
  "Shop",
  "Industrial Land",
  "Farmhouse",
  "Independent House",
  "Other",
] as const;
export const units = [
  "Gaj",
  "Square Yard",
  "Square Feet",
  "Square Meter",
  "Acre",
  "Hectare",
  "Bigha",
  "Biswa",
] as const;
export const faces = [
  "North",
  "South",
  "East",
  "West",
  "North East",
  "North West",
  "South East",
  "South West",
];
export const uses = [
  "Agricultural",
  "Residential",
  "Commercial",
  "Industrial",
  "Mixed Use",
  "Unknown",
];
export const purposes = [
  "Farming",
  "Dairy",
  "Poultry",
  "Orchard",
  "Plantation",
  "House construction",
  "Residential plot",
  "Villa",
  "Residential colony",
  "Individual shop",
  "Shopping complex",
  "Showroom",
  "Office",
  "Warehouse",
  "Commercial building",
  "Factory",
  "Manufacturing",
  "Industrial warehouse",
  "Workshop",
  "Shop + Residential",
  "Other",
];
export function factor(unit: string, regional = 0) {
  const f: Record<string, number> = {
    Gaj: 9,
    "Square Yard": 9,
    "Square Feet": 1,
    "Square Meter": 1 / 0.09290304,
    Acre: 43560,
    Hectare: 10000 / 0.09290304,
    Bigha: regional,
    Biswa: regional,
  };
  return f[unit] || 0;
}
const text = z.string().trim().max(160).default("");
const num = z.coerce.number().min(0).max(1e9).default(0);
const bool = z.coerce.boolean().default(false);
export const listing = z.object({
  title: z.string().trim().min(3).max(130),
  category: z.enum(categories),
  city: z.string().trim().min(2).max(100),
  state: text,
  district: text,
  village: text,
  tehsil: text,
  locality: text,
  landmark: text,
  pincode: text,
  description: z.string().max(3500).default(""),
  mode: z.enum([
    "Manual",
    "Rectangle",
    "Triangle",
    "Trapezoid",
    "Polygon",
    "GPS",
  ]),
  unit: z.enum(units).default("Gaj"),
  regional: num,
  amount: num,
  front: num,
  back: num,
  depth: num,
  left: num,
  right: num,
  road: num,
  corner: bool,
  facilities: text,
  facing: text,
  points: z.array(point).max(300).default([]),
  pin: z
    .tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)])
    .optional(),
  approx: bool,
  use: text,
  purpose: text,
  conversion: text,
  permission: text,
  rate: z.coerce.number().positive().max(1e12),
  basis: z.enum(["Total", "Gaj", "Square Feet", "Square Yard"]),
  negotiable: bool,
  phone: z.string().regex(/^[6-9]\d{9}$/),
  whatsapp: z
    .string()
    .regex(/^[6-9]\d{9}$/)
    .or(z.literal(""))
    .default(""),
  visibility: z.enum(["Public", "Members", "Hidden"]),
});
export function measure(d: Record<string, any>) {
  const f = Number(d.front),
    depth = Number(d.depth),
    back = Number(d.back);
  if (d.mode === "Polygon" || d.mode === "GPS") {
    if (
      d.mode === "GPS" &&
      d.points.some(
        ([lat, lng]: Point) => Math.abs(lat) > 90 || Math.abs(lng) > 180,
      )
    )
      throw Error("Invalid map coordinates");
    const p = d.mode === "GPS" ? projectGPS(d.points) : d.points;
    if (!simple(p))
      throw Error(
        "Draw a simple closed boundary with at least three distinct points",
      );
    return metrics(p);
  }
  if (d.mode === "Manual")
    return {
      area: Number(d.amount) * factor(d.unit, Number(d.regional)),
      perimeter: 0,
    };
  if (d.mode === "Triangle") return { area: (f * depth) / 2, perimeter: 0 };
  if (d.mode === "Trapezoid")
    return { area: back > 0 ? ((f + back) * depth) / 2 : 0, perimeter: 0 };
  return { area: f * depth, perimeter: 2 * (f + depth) };
}
export function price(area: number, rate: number, basis: string) {
  const n = new Decimal(rate)
    .times(basis === "Total" ? 1 : new Decimal(area).div(factor(basis)))
    .times(100)
    .round()
    .toNumber();
  if (!Number.isSafeInteger(n) || n < 1)
    throw Error("Check price and measurements");
  return n;
}
export const whatsapp = (num: string) =>
  "https://wa.me/91" +
  num +
  "?text=" +
  encodeURIComponent(
    "Hello, I found your property listing on Zameen360. I am interested in this property. Please share more details.",
  );
