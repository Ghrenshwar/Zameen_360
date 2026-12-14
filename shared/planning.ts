import { z } from "zod";
import {
  cross,
  cuts,
  distance,
  metrics,
  onLine,
  point,
  simple,
  type Point,
} from "./land.js";
export const disclaimer =
  "Preliminary digital planning layout – Subject to survey, engineering review and statutory approvals.";
export const kinds = [
  "Plot",
  "Shop",
  "Road",
  "Park",
  "Common",
  "Label",
  "Note",
] as const;
const positive = z.number().min(0.1).max(1000000);
export const shape = z.object({
  id: z.uuid(),
  kind: z.enum(kinds),
  label: z.string().trim().min(1).max(48),
  x: z.number().min(-1e6).max(1e6),
  y: z.number().min(-1e6).max(1e6),
  w: positive,
  h: positive,
  angle: z.number().min(-360).max(360).default(0),
  price: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  facing: z.string().max(32).default(""),
  locked: z.boolean().default(false),
  group: z.string().max(50).default(""),
});
export type Shape = z.infer<typeof shape>;
export const boundary = z
  .array(point)
  .min(3)
  .max(300)
  .refine(simple, "Invalid land boundary");
export const layout = z.array(shape).max(1500);
export const bookable = (s: Shape) => s.kind === "Plot" || s.kind === "Shop";
export const rectangle = (w: number, h: number, x = 0, y = 0): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
export function box(p: Point[]) {
  const xs = p.map((p) => p[0]),
    ys = p.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export function vertices(s: Shape): Point[] {
  const a = (s.angle * Math.PI) / 180,
    c = Math.cos(a),
    t = Math.sin(a);
  return rectangle(s.w, s.h, -s.w / 2, -s.h / 2).map(([x, y]) => [
    s.x + s.w / 2 + x * c - y * t,
    s.y + s.h / 2 + x * t + y * c,
  ]);
}
function inside(p: Point[], v: Point, strict = false) {
  let yes = false;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    if (onLine(a, b, v)) return !strict;
    if (
      a[1] > v[1] !== b[1] > v[1] &&
      v[0] < ((b[0] - a[0]) * (v[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      yes = !yes;
  }
  return yes;
}
export function contains(p: Point[], r: Point[]) {
  return (
    r.every((a, i) => {
      const b = r[(i + 1) % r.length];
      return (
        inside(p, a) &&
        inside(p, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) &&
        p.every((c, j) => !cuts(a, b, c, p[(j + 1) % p.length]))
      );
    }) && !p.some((v) => inside(r, v, true))
  );
}
const annotation = (s: Shape) => s.kind === "Label" || s.kind === "Note";
function overlap(a: Point[], b: Point[]) {
  for (const p of [a, b])
    for (let i = 0; i < 2; i++) {
      const project = (v: Point) => cross(p[i], p[i + 1], v);
      const u = a.map(project),
        v = b.map(project);
      if (
        Math.max(...u) <= Math.min(...v) + 1e-5 ||
        Math.max(...v) <= Math.min(...u) + 1e-5
      )
        return false;
    }
  return true;
}
export function validate(p: Point[], objects: Shape[]) {
  if (!simple(p)) throw Error("Draw a valid land boundary");
  const ids = new Set(),
    labels = new Set();
  const polys = objects.map(vertices),
    boxes = polys.map(box);
  objects.forEach((s, i) => {
    if (ids.has(s.id) || labels.has(s.label.toLowerCase()))
      throw Error("Duplicate identity or number " + s.label);
    ids.add(s.id);
    labels.add(s.label.toLowerCase());
    if (!contains(p, polys[i]))
      throw Error(s.label + " extends beyond the boundary");
    if (annotation(s)) return;
    for (let j = 0; j < i; j++) {
      const a = boxes[i],
        b = boxes[j];
      if (
        annotation(objects[j]) ||
        a.x + a.w <= b.x ||
        a.y + a.h <= b.y ||
        b.x + b.w <= a.x ||
        b.y + b.h <= a.y
      )
        continue;
      if (overlap(polys[i], polys[j]))
        throw Error(s.label + " overlaps " + objects[j].label);
    }
  });
}
export function access(s: Shape, all: Shape[]) {
  const p = vertices(s);
  return all.some(
    (r) =>
      r.kind === "Road" &&
      vertices(r).some((a, i, q) => {
        const b = q[(i + 1) % 4];
        return p.some((c, j) => {
          const d = p[(j + 1) % 4];
          if (
            Math.abs(cross(a, b, c)) > 1e-5 ||
            Math.abs(cross(a, b, d)) > 1e-5
          )
            return false;
          const k = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? 0 : 1;
          return (
            Math.min(Math.max(a[k], b[k]), Math.max(c[k], d[k])) -
              Math.max(Math.min(a[k], b[k]), Math.min(c[k], d[k])) >
            0.01
          );
        });
      }),
  );
}
export function summary(p: Point[], items: Shape[]) {
  const total = metrics(p).area;
  const area = (k: string) =>
    items.reduce((n, s) => n + (s.kind === k ? s.w * s.h : 0), 0);
  const plots = area("Plot"),
    shops = area("Shop"),
    saleable = plots + shops;
  return {
    total,
    plots,
    shops,
    roads: area("Road"),
    parks: area("Park"),
    common: area("Common"),
    saleable,
    other: total - saleable,
    utilization: (100 * saleable) / total,
  };
}
export function make(
  kind: Shape["kind"],
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
): Shape {
  return shape.parse({ id: crypto.randomUUID(), kind, label, x, y, w, h });
}
export function numberFor(
  kind: Shape["kind"],
  used: string[],
  prefix = kind === "Plot" ? "P" : kind === "Shop" ? "S" : kind,
) {
  const names = new Set(used.map((k) => k.toLowerCase()));
  for (let i = 1; ; i++) {
    const n = prefix + "-" + String(i).padStart(3, "0");
    if (!names.has(n.toLowerCase())) return n;
  }
}
export const rulesSchema = z.object({
  rows: z
    .array(
      z.object({
        kind: z.enum(["Plot", "Shop"]),
        count: z.number().int().min(1).max(800),
        w: positive,
        h: positive,
        front: z.number().min(0),
        facing: z.enum(["Any", "North", "South"]),
        price: z.number().nonnegative().max(1e12),
      }),
    )
    .min(1)
    .max(20),
  fill: z.boolean().optional(),
  main: positive,
  internal: positive,
  secondary: positive,
  setback: z.number().nonnegative(),
  parks: z.number().int().min(0).max(30),
  parkWidth: positive,
  parkDepth: positive,
  common: z.number().nonnegative(),
});
export type Rules = z.infer<typeof rulesSchema>;
export const defaults: Rules = {
  rows: [
    {
      kind: "Plot",
      count: 20,
      w: 30,
      h: 45,
      front: 20,
      facing: "Any",
      price: 0,
    },
    {
      kind: "Shop",
      count: 8,
      w: 12,
      h: 30,
      front: 10,
      facing: "Any",
      price: 0,
    },
  ],
  main: 40,
  internal: 25,
  secondary: 20,
  setback: 5,
  parks: 1,
  parkWidth: 75,
  parkDepth: 50,
  common: 1000,
};
function envelope(p: Point[]) {
  const bounds = box(p);
  if (contains(p, rectangle(bounds.w, bounds.h, bounds.x, bounds.y)))
    return bounds;
  const n = 32,
    w = bounds.w / n,
    h = bounds.h / n,
    heights = Array(n).fill(0);
  let best = { x: 0, y: 0, w: 0, h: 0 };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = bounds.x + i * w,
        y = bounds.y + j * h;
      heights[i] = contains(p, rectangle(w, h, x, y)) ? heights[i] + 1 : 0;
      let rise = heights[i];
      for (let k = i; k >= 0 && rise; k--) {
        rise = Math.min(rise, heights[k]);
        if ((i - k + 1) * w * rise * h > best.w * best.h)
          best = {
            x: bounds.x + k * w,
            y: y + h - rise * h,
            w: (i - k + 1) * w,
            h: rise * h,
          };
      }
    }
  }
  return best;
}
export function generate(p: Point[], input: Rules, used: string[] = []) {
  const r = rulesSchema.parse(input);
  if (!simple(p)) throw Error("Invalid land boundary");
  if (r.rows.some((s) => s.w < s.front))
    throw Error("Frontage is wider than a requested unit. Increase the width.");
  if (r.rows.reduce((n, s) => n + s.count, 0) > 1200)
    throw Error("Limit each plan to 1,200 units.");
  const b = envelope(p),
    g = r.setback,
    left = b.x + g,
    top = b.y + g,
    width = b.w - g * 2,
    height = b.h - g * 2,
    span = width - r.internal;
  const plans: {
    name: string;
    items: Shape[];
    stats: ReturnType<typeof summary>;
  }[] = [];
  const seen = new Set<string>();
  for (const [i, name] of [
    "Residential first",
    "Commercial first",
    "Balanced",
    "Open space",
    "Custom order",
  ].entries()) {
    const out: Shape[] = [],
      taken = [...used];
    const add = (
      k: Shape["kind"],
      x: number,
      y: number,
      w: number,
      h: number,
    ) => {
      const label = numberFor(k, taken);
      taken.push(label);
      const s = make(k, label, x, y, w, h);
      out.push(s);
      return s;
    };
    if (span <= 0 || height <= 0) break;
    const green = r.parks + (i === 3 ? 1 : 0),
      parkH = green || r.common ? r.parkDepth : 0;
    if (
      green * r.parkWidth + r.common / r.parkDepth > span ||
      r.main + parkH >= height
    )
      continue;
    const mirror = i === 2 || i === 4,
      origin = left + (mirror ? 0 : r.internal);
    add("Road", mirror ? left + span : left, top, r.internal, height);
    const rows = [...r.rows];
    if (i <= 1)
      rows.sort((a, b) =>
        a.kind === b.kind
          ? b.w * b.h - a.w * a.h
          : (a.kind === "Plot" ? -1 : 1) * (i === 0 ? 1 : -1),
      );
    if (i === 2) rows.sort((a, b) => a.w - b.w);
    let y = top,
      ok = true,
      first = true;
    for (const group of rows) {
      let count = group.count;
      const capacity = Math.floor(span / group.w);
      if (!capacity) {
        ok = false;
        break;
      }
      while (count > 0) {
        const lane = first ? r.main : r.secondary;
        const south = group.facing === "South";
        const num = Math.min(count, capacity);
        if (y + lane + group.h > top + height - parkH + 1e-6) {
          ok = false;
          break;
        }
        add("Road", origin, y + (south ? group.h : 0), span, lane);
        for (let j = 0; j < num; j++) {
          const unit = add(
            group.kind,
            origin + (mirror ? span - (j + 1) * group.w : j * group.w),
            y + (south ? 0 : lane),
            group.w,
            group.h,
          );
          unit.facing = south ? "South" : "North";
          unit.price = Math.round(group.price * 100);
        }
        count -= num;
        y += group.h + lane;
        first = false;
      }
      if (!ok) break;
    }
    if (!ok) continue;
    // Optional surplus uses the remaining connected frontage. Preserve requested minima.
    if (r.fill && i !== 3) {
      const candidates = rows.filter((s) => s.w <= span);
      let limit = 1200 - r.rows.reduce((n, s) => n + s.count, 0);
      while (limit > 0 && out.length < 1460) {
        const feasible = candidates.filter(
          (v) => y + r.secondary + v.h <= top + height - parkH + 1e-6,
        );
        if (!feasible.length) break;
        const score = (v: (typeof rows)[number]) => {
          const coverage =
            (v.w * v.h * Math.min(limit, Math.floor(span / v.w))) /
            (v.h + r.secondary);
          return (
            coverage *
            ((i === 0 && v.kind === "Plot") || (i === 1 && v.kind === "Shop")
              ? 4
              : 1)
          );
        };
        const best = feasible.sort((a, b) => score(b) - score(a))[0];
        const n = Math.min(limit, Math.floor(span / best.w)),
          south = best.facing === "South";
        add("Road", origin, y + (south ? best.h : 0), span, r.secondary);
        for (let j = 0; j < n; j++) {
          const unit = add(
            best.kind,
            origin + (mirror ? span - (j + 1) * best.w : j * best.w),
            y + (south ? 0 : r.secondary),
            best.w,
            best.h,
          );
          unit.price = Math.round(best.price * 100);
          unit.facing = south ? "South" : "North";
        }
        limit -= n;
        y += best.h + r.secondary;
      }
    }
    for (let j = 0; j < green; j++)
      add(
        "Park",
        origin + j * r.parkWidth,
        top + height - parkH,
        r.parkWidth,
        parkH,
      );
    if (r.common)
      add(
        "Common",
        origin + green * r.parkWidth,
        top + height - parkH,
        r.common / parkH,
        parkH,
      );
    if (i === 4)
      for (const s of out) {
        s.y = 2 * top + height - s.y - s.h;
        if (s.facing) s.facing = s.facing === "North" ? "South" : "North";
      }
    if (i === 4 && r.rows.some((s) => s.facing !== "Any")) continue;
    const signature = JSON.stringify(
      out.map((s) => [s.kind, s.x, s.y, s.w, s.h]),
    );
    if (seen.has(signature)) continue;
    try {
      validate(p, out);
    } catch {
      continue;
    }
    seen.add(signature);
    if (out.length > 1500) continue;
    plans.push({ name, items: out, stats: summary(p, out) });
  }
  if (!plans.length)
    throw Error(
      "No fit in the usable rectangle. Reduce counts, setbacks, park area or road widths, or adjust the boundary.",
    );
  return plans;
}
