import {
  vertices,
  box,
  bookable,
  rectangle,
  type Shape,
} from "../shared/planning";
import type { Point } from "../shared/land";
import type { Data } from "./ui";

// Parallel projection of the actual polygons. Only the illustrative heights are synthetic.
export function Overview({
  land,
  items,
  angle,
  fills,
}: {
  land: Point[];
  items: Shape[];
  angle: number;
  fills: (s: Shape) => string;
}) {
  const b = box(land),
    cx = b.x + b.w / 2,
    cy = b.y + b.h / 2,
    a = ((angle + 32) * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a);
  function project([x, y]: Point, z = 0): Point {
    return [
      cx + ((x - cx) * cos - (y - cy) * sin) * 0.68,
      cy + ((x - cx) * sin + (y - cy) * cos) * 0.43 - z * 0.58,
    ];
  }
  const poly = (v: Point[], z = 0) => v.map((p) => project(p, z)).join(" ");
  const layer = (s: Shape) => project([s.x + s.w / 2, s.y + s.h / 2])[1];
  const lots = items
    .filter((s) => bookable(s) || s.kind === "Park")
    .sort((a, b) => layer(a) - layer(b));
  const colors: Data = {
    Shop: ["#f4d79c", "#b98a51", "#8f6438"],
    Plot: ["#fdfcf5", "#ded6be", "#aca58a"],
  };
  return (
    <g>
      <polygon
        points={poly(land)}
        stroke="#174c3c"
        strokeWidth={0.5}
        fill="#e2e8d6"
      />
      {items.map((s) => (
        <polygon
          key={s.id}
          data-unit={s.id}
          points={poly(vertices(s))}
          stroke="#74836f"
          strokeWidth={0.32}
          fill={fills(s)}
        />
      ))}
      {lots.map((s) => {
        const c: Point = [s.x + s.w / 2, s.y + s.h / 2],
          r = Math.min(s.w, s.h);
        if (s.kind === "Park")
          return (
            <g key={s.id} data-unit={s.id}>
              {[-1, 0, 1].map((i) => {
                const [x, y] = project([c[0] + i * r * 0.26, c[1]]);
                return (
                  <g key={i}>
                    <path
                      d={"M" + x + " " + y + " v-" + r * 0.12}
                      stroke="#836444"
                      strokeWidth={r * 0.025}
                    />
                    <ellipse
                      fill="#408458"
                      cx={x}
                      cy={y - r * 0.16}
                      rx={r * 0.075}
                      ry={r * 0.11}
                    />
                  </g>
                );
              })}
            </g>
          );
        const base = vertices({
          ...s,
          x: s.x + s.w * 0.2,
          y: s.y + s.h * 0.2,
          w: s.w * 0.6,
          h: s.h * 0.6,
        });
        const h = Math.min(s.kind === "Plot" ? 15 : 10, r * 0.5),
          palette = colors[s.kind];
        const walls = base
          .map((p, i) => {
            const q = base[(i + 1) % 4];
            return { p, q, i, y: project(p)[1] + project(q)[1] };
          })
          .sort((a, b) => a.y - b.y);
        return (
          <g key={s.id} data-unit={s.id}>
            {walls.map(({ i, p, q }) => (
              <polygon
                key={i}
                fill={palette[(i % 2) + 1]}
                points={[
                  project(p),
                  project(q),
                  project(q, h),
                  project(p, h),
                ].join(" ")}
              />
            ))}
            <polygon
              points={poly(base, h)}
              stroke="#737962"
              strokeWidth={0.25}
              fill={palette[0]}
            />
          </g>
        );
      })}
    </g>
  );
}
