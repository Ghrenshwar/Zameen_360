import { useEffect, useState, useRef, type PointerEvent } from "react";
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Undo2,
  Redo2,
  Hand,
  MousePointer2,
  Ruler,
  Copy,
  Trash2,
  Save,
  WandSparkles,
  RotateCw,
  Box as Cube,
  Lock,
  Unlock,
} from "lucide-react";
import { metrics, distance, type Point } from "../shared/land";
import {
  access,
  bookable,
  box,
  disclaimer,
  kinds,
  layout,
  make,
  numberFor,
  validate,
  type Shape,
} from "../shared/planning";
import {
  api,
  useApp,
  useT,
  fmt,
  money,
  Action,
  Field,
  Form,
  Modal,
  type Data,
} from "./ui";
import { active, Legend, managers } from "./team";
import { localize } from "./hindi";
import { Overview } from "./Overview";
import Generate from "./Generate";
import { exportMap } from "./reports";
type Props = {
  p: Data;
  selected: string;
  select: (id: string) => void;
  refresh: () => void;
  online: boolean;
};
const baseColors = {
  Plot: "#fffdf7",
  Shop: "#f6dcac",
  Road: "#c1c8c5",
  Park: "#a6d8a6",
  Common: "#c4dceb",
  Label: "transparent",
  Note: "#fff1ad",
};
function contrast(c: string) {
  return parseInt(c.slice(1, 3), 16) * 299 +
    parseInt(c.slice(3, 5), 16) * 587 +
    parseInt(c.slice(5, 7), 16) * 114 >
    147000
    ? "#152e25"
    : "#ffffff";
}
function Hold({ expires }: { expires: string }) {
  const [now, tick] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.ceil((Date.parse(expires) - now) / 1000));
  return (
    <b>
      {s
        ? Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0")
        : "Awaiting release"}
    </b>
  );
}
function Booking({ p, s, b, refresh, online }: Props & { s: Shape; b?: Data }) {
  const { user, toast, lang } = useApp(),
    t = useT(),
    own = b?.actor === user?.id,
    manager = managers(p);
  const [notes, note] = useState(""),
    [minutes, set] = useState(10),
    [partner, assign] = useState("");
  const key = useRef({ signature: "", value: "" });
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const actions: string[] = [];
  if (p.role !== "Viewer") {
    if (!b) actions.push("Reserve", "Hold", ...(manager ? ["Block"] : []));
    else {
      if (b.status === "Hold" && own) actions.push("Reserve");
      if (own && ["Pending", "Hold", "Reserved"].includes(b.status))
        actions.push("Cancel");
      if (manager) {
        if (b.status === "Pending") actions.push("Approve", "Reject");
        if (b.status === "Reserved") actions.push("Confirm");
        if (b.status === "Confirmed") actions.push("Sell");
        if (b.status !== "Sold") actions.push("Release");
        if (["Reserved", "Confirmed", "Pending"].includes(b.status))
          actions.push("Reassign");
      }
    }
  }
  async function book(action: string) {
    if (
      ["Sell", "Release", "Reject", "Cancel", "Block"].includes(action) &&
      !confirm(action + " " + s.label + "?")
    )
      return;
    const body = {
      action,
      item: s.id,
      revision: p.revision,
      minutes,
      notes,
      booking: b?.id,
      partner: partner || undefined,
    };
    const signature = JSON.stringify(body);
    if (key.current.signature !== signature)
      key.current = { signature, value: crypto.randomUUID() };
    wait(true);
    fail("");
    try {
      const r = await api(
        "/projects/" + p.id + "/book",
        body,
        "POST",
        key.current.value,
      );
      key.current.signature = "";
      toast(s.label + " · " + r.status);
      refresh();
    } catch (e) {
      fail((e as Error).message);
      refresh();
    } finally {
      wait(false);
    }
  }
  const hi: Data = {
    Reserve: "आरक्षित करें",
    Hold: "होल्ड",
    Confirm: "पुष्टि करें",
    Release: "मुक्त करें",
    Cancel: "रद्द करें",
    Sell: "बिक गया",
    Block: "रोकें",
    Reassign: "पार्टनर बदलें",
    Approve: "स्वीकार",
    Reject: "अस्वीकार",
  };
  return (
    <div className="stack">
      {b && (
        <>
          <strong>
            {b.partner} · {localize(b.status, lang)}
          </strong>
          {b.expires && <Hold expires={b.expires} />}
          <small>
            {b.notes} · {new Date(b.created).toLocaleString()}
          </small>
        </>
      )}
      {!b && actions.length > 0 && (
        <>
          <Field
            label="Notes"
            name="notes"
            value={notes}
            onChange={(e: any) => note(e.target.value)}
          />
          <Field
            name="minutes"
            type="number"
            min={1}
            max={1440}
            label="Hold duration (minutes)"
            value={minutes}
            onChange={(e: any) => set(+e.target.value)}
          />
        </>
      )}
      {actions.includes("Reassign") && (
        <label>
          Reassign to
          <select value={partner} onChange={(e) => assign(e.target.value)}>
            <option value="">Choose partner</option>
            {p.members
              .filter(
                (m: Data) =>
                  m.active && m.role !== "Viewer" && m.actor !== b?.actor,
              )
              .map((m: Data) => (
                <option key={m.actor} value={m.actor}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <div className="row">
        {actions.map((a, i) => (
          <button
            key={a}
            disabled={busy || !online || (a === "Reassign" && !partner)}
            className={i ? "outline" : "primary"}
            onClick={() => book(a)}
          >
            {t(a === "Sell" ? "Mark sold" : a, hi[a])}
          </button>
        ))}
      </div>
      {!online && (
        <small>
          Waiting for a connection. Reservations require server confirmation.
        </small>
      )}
      {busy && <small>Waiting for confirmation…</small>}
      {error && <p className="error">{error}</p>}
      <small>
        Internal allocation only. A reservation or sale marker does not transfer
        ownership.
      </small>
      {manager && (
        <details>
          <summary>Unit history</summary>
          {p.records
            .filter((r: Data) => r.item === s.id)
            .map((r: Data) => (
              <p key={r.id}>
                {r.partner} · {r.status} · {money(r.price / 100)}
              </p>
            ))}
        </details>
      )}
    </div>
  );
}
export default function Editor(props: Props) {
  const { p, selected, select, refresh } = props,
    { toast, lang } = useApp(),
    t = useT();
  const svg = useRef<SVGSVGElement>(null),
    bounds = box(p.boundary),
    pad = Math.max(bounds.w, bounds.h) * 0.04;
  const initial = {
    x: bounds.x - pad,
    y: bounds.y - pad,
    w: bounds.w + 2 * pad,
    h: bounds.h + 2 * pad,
  };
  const viewString = (v: typeof initial) => [v.x, v.y, v.w, v.h].join(" ");
  const [view, move] = useState(initial),
    [tool, choose] = useState("Select"),
    [modal, show] = useState(""),
    [snap, grid] = useState(1),
    [angle, rotate] = useState(0),
    [three, model] = useState(false);
  const [marks, mark] = useState<Point[]>([]),
    [draft, set] = useState<Shape[] | null>(() =>
      JSON.parse(sessionStorage.getItem("trace-" + p.id) || "null"),
    ),
    [revision, base] = useState(p.revision);
  const [undo, back] = useState<Shape[][]>([]),
    [redo, forward] = useState<Shape[][]>([]);
  const [drag, shift] = useState<{ id: string; dx: number; dy: number } | null>(
      null,
    ),
    [extra, multi] = useState<string[]>([]);
  const touches = useRef(new Map<number, Point>()),
    start = useRef<{
      point: Point;
      view: typeof initial;
      id: string;
      span: number;
    } | null>(null);
  const all: Shape[] = draft || p.layout,
    editing = managers(p) && !p.locked,
    dirty = draft !== null;
  const bookings = new Map<string, Data>(
    p.records.filter(active).map((b: Data) => [b.item, b]),
  );
  const unit = all.find((s) => s.id === selected),
    booking = bookings.get(selected);
  const members = new Map<string, Data>(
    p.members.map((m: Data) => [m.actor, m]),
  );
  const used = [
    ...p.identities.map((v: Data) => v.label),
    ...all.map((s) => s.label),
  ];
  const cluster = all.filter(
    (s) =>
      s.id === selected ||
      extra.includes(s.id) ||
      (unit?.group && s.group === unit.group),
  );
  const canChange =
    editing && !!unit && cluster.every((s) => !s.locked && !bookings.has(s.id));
  const related = (s: Shape) => cluster.includes(s);
  useEffect(() => {
    if (!dirty) base(p.revision);
  }, [dirty, p.revision]);
  useEffect(() => {
    if (!dirty) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [dirty]);
  function change(next: Shape[]) {
    try {
      if (!editing) throw Error("Layout is read-only");
      const items = layout.parse(next);
      validate(p.boundary, items);
      for (const s of all)
        if (
          bookings.has(s.id) &&
          !items.some(
            (v) =>
              v.id === s.id &&
              Object.keys(v).every((k) => (s as Data)[k] === (v as Data)[k]),
          )
        )
          throw Error("Booked unit " + s.label + " must stay unchanged");
      if (!dirty) base(p.revision);
      back([...undo.slice(-29), all]);
      forward([]);
      set(items);
      return true;
    } catch (e) {
      toast((e as Error).message);
      return false;
    }
  }
  function patch(s: Shape, v: Partial<Shape>) {
    return change(all.map((a) => (a.id === s.id ? { ...a, ...v } : a)));
  }
  function transform(fn: (s: Shape) => Shape) {
    if (canChange) change(all.map((s) => (related(s) ? fn(s) : s)));
  }
  function clear() {
    set(null);
    back([]);
    forward([]);
    multi([]);
    sessionStorage.removeItem("trace-" + p.id);
  }
  function zoom(f: number) {
    move((v) =>
      v.w * f < initial.w / 50 || v.w * f > initial.w * 3
        ? v
        : {
            x: v.x + (v.w * (1 - f)) / 2,
            y: v.y + (v.h * (1 - f)) / 2,
            w: v.w * f,
            h: v.h * f,
          },
    );
  }
  function coords(e: PointerEvent<SVGSVGElement>): Point {
    const v = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    return [v.x, v.y];
  }
  const snapped = (n: number) => (snap ? Math.round(n / snap) * snap : n);
  function down(e: PointerEvent<SVGSVGElement>) {
    const el = e.currentTarget,
      id =
        (e.target as Element)
          .closest("[data-unit]")
          ?.getAttribute("data-unit") || "";
    el.setPointerCapture(e.pointerId);
    const points = touches.current;
    points.set(e.pointerId, [e.clientX, e.clientY]);
    if (points.size > 1) {
      const [a, b] = points.values();
      start.current = { id: "", point: coords(e), view, span: distance(a, b) };
      shift(null);
      return;
    }
    const point = coords(e);
    if (three) {
      if (id) select(id);
      return;
    }
    if (tool === "Measure") {
      mark([...marks, point]);
      return;
    }
    if (kinds.includes(tool as Shape["kind"])) {
      const size = Math.max(1, Math.round(Math.min(bounds.w, bounds.h) * 0.08));
      const kind = tool as Shape["kind"],
        s = make(
          kind,
          numberFor(kind, used),
          snapped(point[0]),
          snapped(point[1]),
          size,
          kind === "Road" || kind === "Note" || kind === "Label"
            ? size / 3
            : size,
        );
      if (change([...all, s])) {
        select(s.id);
        multi([]);
        choose("Select");
      }
      return;
    }
    if (tool === "Select") {
      if (id && selected && e.shiftKey) {
        multi(
          extra.includes(id) ? extra.filter((v) => v !== id) : [...extra, id],
        );
        return;
      }
      if (id !== selected) {
        select(id);
        multi([]);
      }
    }
    start.current = {
      point,
      view,
      id: tool === "Select" && id && id === selected && canChange ? id : "",
      span: 0,
    };
  }
  function motion(e: PointerEvent<SVGSVGElement>) {
    const a = start.current,
      t = touches.current;
    if (!a || !t.has(e.pointerId)) return;
    t.set(e.pointerId, [e.clientX, e.clientY]);
    if (t.size === 2) {
      const [u, v] = t.values(),
        span = distance(u, v);
      if (span > 4 && a.span > 4) zoom(a.span / span);
      a.span = span;
      return;
    }
    if (a.span) return;
    const pt = coords(e);
    if (a.id && unit) {
      const dx = snapped(pt[0] - a.point[0]),
        dy = snapped(pt[1] - a.point[1]);
      shift({ id: a.id, dx, dy });
    } else if (tool === "Pan" || !selected)
      move({
        ...view,
        x: view.x + a.point[0] - pt[0],
        y: view.y + a.point[1] - pt[1],
      });
  }
  function end(e: PointerEvent<SVGSVGElement>) {
    touches.current.delete(e.pointerId);
    if (drag && (drag.dx || drag.dy))
      transform((s) => ({ ...s, x: s.x + drag.dx, y: s.y + drag.dy }));
    shift(null);
    start.current = null;
  }
  const toolbar = (
    label: string,
    Icon: any,
    fn: () => void,
    disabled = false,
    on = false,
  ) => (
    <button
      aria-label={label}
      title={label}
      disabled={disabled}
      className={on ? "chosen" : ""}
      onClick={fn}
    >
      <Icon size={18} />
    </button>
  );
  const unitScale = view.w / initial.w;
  const fillFor = (s: Shape) => {
    const b = bookings.get(s.id);
    return b
      ? b.status === "Hold"
        ? "#f6d04f"
        : b.status === "Blocked"
          ? "#949e9c"
          : members.get(b.actor)?.colour || b.colour
      : baseColors[s.kind];
  };
  const gaps = all.filter((s) => bookable(s) && !access(s, all));
  return (
    <div className="stack">
      <div className="row spread">
        <div className="row">
          <label>
            <input
              type="search"
              list="units"
              placeholder={t("Find a plot or shop", "प्लॉट या दुकान खोजें")}
              onChange={(e) => {
                const s = all.find(
                  (s) => s.label.toLowerCase() === e.target.value.toLowerCase(),
                );
                if (s) {
                  select(s.id);
                  multi([]);
                  move({
                    ...initial,
                    x: s.x + s.w / 2 - initial.w / 4,
                    y: s.y + s.h / 2 - initial.h / 4,
                    w: initial.w / 2,
                    h: initial.h / 2,
                  });
                }
              }}
            />
            <datalist id="units">
              {all.map((s) => (
                <option key={s.id}>{s.label}</option>
              ))}
            </datalist>
          </label>
          {editing && (
            <button
              className="outline"
              disabled={bookings.size > 0}
              onClick={() => show("generate")}
            >
              <WandSparkles size={17} />
              {t("Generate layout", "लेआउट बनाएँ")}
            </button>
          )}
        </div>
        <div className="row">
          {dirty && (
            <>
              <button
                onClick={() => {
                  if (confirm("Discard unsaved changes?")) clear();
                }}
              >
                Discard draft
              </button>
              <Action
                className="primary"
                disabled={revision !== p.revision || !editing}
                run={async () => {
                  await api("/projects/" + p.id + "/layout", {
                    revision,
                    items: all,
                    note: "Saved " + all.length + " objects",
                  });
                  clear();
                  refresh();
                  toast("Layout saved");
                }}
              >
                <Save size={16} />
                {t("Save layout", "लेआउट सहेजें")}
              </Action>
            </>
          )}
          <Action
            className="outline"
            run={() => exportMap(svg.current!, p, viewString(initial))}
          >
            PNG
          </Action>
          <Action
            className="outline"
            run={() => exportMap(svg.current!, p, viewString(initial), true)}
          >
            Print / PDF
          </Action>
        </div>
      </div>
      {dirty && revision !== p.revision && (
        <div className="error">
          A newer revision exists. Export your draft and discard it to reload.
        </div>
      )}
      <div className="workbench">
        <div className="canvas-panel">
          <div className="tools">
            {toolbar(
              "Select",
              MousePointer2,
              () => choose("Select"),
              false,
              tool === "Select",
            )}
            {toolbar("Pan", Hand, () => choose("Pan"), false, tool === "Pan")}
            {!three &&
              toolbar(
                "Measure",
                Ruler,
                () => {
                  choose("Measure");
                  mark([]);
                },
                false,
                tool === "Measure",
              )}
            {toolbar("Zoom in", ZoomIn, () => zoom(0.8))}
            {toolbar("Zoom out", ZoomOut, () => zoom(1.25))}
            {toolbar("Fit map", Maximize2, () => move(initial))}
            {toolbar(
              "3D overview",
              Cube,
              () => {
                model(!three);
                choose("Select");
                move(initial);
              },
              false,
              three,
            )}
            {three &&
              toolbar("Rotate camera", RotateCw, () => rotate(angle + 30))}
            {editing && !three && (
              <>
                {toolbar(
                  "Undo",
                  Undo2,
                  () => {
                    set(undo.at(-1)!);
                    back(undo.slice(0, -1));
                    forward([...redo, all]);
                  },
                  !undo.length,
                )}
                {toolbar(
                  "Redo",
                  Redo2,
                  () => {
                    set(redo.at(-1)!);
                    forward(redo.slice(0, -1));
                    back([...undo, all]);
                  },
                  !redo.length,
                )}
                <select
                  value={kinds.includes(tool as any) ? tool : ""}
                  aria-label="Add object"
                  onChange={(e) => choose(e.target.value || "Select")}
                >
                  <option value="">+ Add object</option>
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <select
                  aria-label="Snap grid"
                  value={snap}
                  onChange={(e) => grid(+e.target.value)}
                >
                  {[0, 1, 5, 10].map((v) => (
                    <option value={v} key={v}>
                      {v ? "Snap " + v + " ft" : "No snap"}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
          {tool === "Measure" && (
            <div className="row small">
              Tap vertices ·{" "}
              {fmt(
                marks
                  .slice(1)
                  .reduce((a, b, i) => a + distance(b, marks[i]), 0),
              )}{" "}
              ft · {fmt(metrics(marks).area)} ft²{" "}
              <button onClick={() => mark([])}>Clear</button>
            </div>
          )}
          {kinds.includes(tool as any) && (
            <small>Tap a free location to place a {tool.toLowerCase()}.</small>
          )}
          <div
            className="board"
            onWheel={(e) => {
              if (e.ctrlKey) zoom(e.deltaY > 0 ? 1.1 : 0.9);
            }}
          >
            <svg
              ref={svg}
              className="map"
              role="img"
              aria-label="Interactive colony map"
              viewBox={viewString(view)}
              onPointerDown={down}
              onPointerMove={motion}
              onPointerUp={end}
              onPointerCancel={(e) => {
                touches.current.clear();
                start.current = null;
                shift(null);
              }}
            >
              {three ? (
                <Overview
                  items={all}
                  land={p.boundary}
                  angle={angle}
                  fills={fillFor}
                />
              ) : (
                <g>
                  <polygon
                    points={p.boundary.join(" ")}
                    stroke="#174c3c"
                    strokeWidth={pad * 0.1}
                    fill="#e8ecdb"
                  />
                  {all.map((s) => {
                    const b = bookings.get(s.id),
                      m = b && members.get(b.actor),
                      selectedNow = related(s);
                    const fill = fillFor(s);
                    const ink =
                      fill === "transparent" ? "#253b34" : contrast(fill);
                    const size = Math.min(
                        s.w / Math.max(3, s.label.length * 0.58),
                        s.h * 0.24,
                        Math.max(pad * 0.54 * unitScale, pad * 0.42),
                      ),
                      cx = s.w / 2,
                      cy = s.h / 2;
                    const moving = drag && selectedNow;
                    const label = b
                      ? b.status === "Blocked"
                        ? "Locked"
                        : m?.initials +
                          " " +
                          (
                            {
                              Confirmed: "✓",
                              Sold: "Sold",
                              Pending: "?",
                              Hold: "◷",
                              Reserved: "•",
                            } as Data
                          )[b.status]
                      : s.kind === "Road"
                        ? fmt(Math.min(s.w, s.h)) + " ft"
                        : s.kind === "Park"
                          ? "Park"
                          : bookable(s)
                            ? fmt((s.w * s.h) / 9) + " Gaj"
                            : "";
                    return (
                      <g
                        data-unit={s.id}
                        key={s.id}
                        transform={
                          "translate(" +
                          (s.x + (moving ? drag.dx : 0)) +
                          " " +
                          (s.y + (moving ? drag.dy : 0)) +
                          ") rotate(" +
                          s.angle +
                          " " +
                          cx +
                          " " +
                          cy +
                          ")"
                        }
                        style={{ cursor: "pointer" }}
                      >
                        <title>
                          {s.label} · {s.kind} · {fmt(s.w)} × {fmt(s.h)} ft{" "}
                          {b?.partner} {b?.status}
                        </title>

                        <rect
                          width={s.w}
                          height={s.h}
                          fill={fill}
                          stroke={selectedNow ? "#dc932d" : "#637a6b"}
                          strokeWidth={selectedNow ? pad * 0.12 : pad * 0.024}
                        />
                        {b?.status === "Sold" && (
                          <rect width={s.w} height={s.h} fill="#0004" />
                        )}

                        <text
                          x={cx}
                          y={cy - (label ? size * 0.2 : -size * 0.3)}
                          textAnchor="middle"
                          fontFamily="sans-serif"
                          fontWeight="bold"
                          fontSize={size}
                          fill={ink}
                        >
                          {s.label}
                        </text>
                        {label && (
                          <text
                            x={cx}
                            y={cy + size * 0.9}
                            textAnchor="middle"
                            fontFamily="sans-serif"
                            fontSize={size * (b?.status?.length ? 0.8 : 0.65)}
                            fill={ink}
                          >
                            {label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  {!all.length && (
                    <text
                      x={bounds.x + bounds.w / 2}
                      y={bounds.y + bounds.h / 2}
                      textAnchor="middle"
                      fill="#426353"
                      fontSize={pad * 0.7}
                    >
                      Site boundary · {fmt(metrics(p.boundary).area)} ft²
                    </text>
                  )}
                </g>
              )}
              {tool === "Measure" && (
                <polyline
                  data-overlay="true"
                  points={marks.join(" ")}
                  fill="#db952329"
                  stroke="#c8862a"
                  strokeWidth={pad * 0.09}
                />
              )}
            </svg>
          </div>
          <div className="map-foot">
            <span>
              {three ? "Illustrative building heights" : "↑ North"} ·{" "}
              {fmt(100 / unitScale)}%
            </span>
            <span>
              {all.filter(bookable).length} units · {bookings.size} allocated
            </span>
          </div>
        </div>
        <aside className="panel stack">
          {!unit ? (
            <>
              <h3>{t("Site details", "भूमि विवरण")}</h3>
              <strong>{fmt(metrics(p.boundary).area / 9)} Gaj</strong>
              <small>
                {fmt(metrics(p.boundary).area)} ft² ·{" "}
                {fmt(metrics(p.boundary).perimeter)} ft perimeter
              </small>
              <p>
                {all.length
                  ? "Select a unit for details and booking actions."
                  : "Generate a layout or add objects on the site."}
              </p>
              {editing && (
                <small>
                  Drag a selected object to move it. Shift-click to select
                  several. Save changes before booking.
                </small>
              )}
            </>
          ) : (
            <>
              <div className="row spread">
                <h2>{unit.label}</h2>
                <button
                  onClick={() => {
                    select("");
                    multi([]);
                  }}
                >
                  {t("Close", "बंद करें")}
                </button>
              </div>
              <span className="chip">
                {localize(unit.kind, lang)}{" "}
                {bookable(unit) &&
                  "· " + localize(booking?.status || "Available", lang)}
              </span>
              <div>
                <h3>{fmt((unit.w * unit.h) / 9)} Gaj</h3>
                {fmt(unit.w)} × {fmt(unit.h)} ft · {fmt(unit.w * unit.h)} ft²
              </div>
              {bookable(unit) && (
                <>
                  <small>
                    {unit.facing || "Facing unspecified"} ·{" "}
                    {access(unit, all) ? "Road access" : "No road access"}
                  </small>
                  {p.role !== "Viewer" && (
                    <strong>
                      {unit.price ? money(unit.price / 100) : "Price unset"}
                    </strong>
                  )}
                  {!dirty ? (
                    <Booking
                      key={unit.id + (booking?.status || "")}
                      {...props}
                      s={unit}
                      b={booking}
                    />
                  ) : (
                    <small>Save the draft to enable reservations.</small>
                  )}
                </>
              )}
              {editing && !booking && !three && (
                <>
                  <div className="row">
                    {toolbar(
                      "Lock or unlock",
                      unit.locked ? Unlock : Lock,
                      () => patch(unit, { locked: !unit.locked }),
                    )}
                    {toolbar(
                      "Duplicate",
                      Copy,
                      () => {
                        const next = {
                          ...unit,
                          label: numberFor(unit.kind, used),
                          id: crypto.randomUUID(),
                          x: unit.x + unit.w,
                        };
                        if (change([...all, next])) select(next.id);
                      },
                      !canChange,
                    )}
                    {toolbar(
                      "Delete",
                      Trash2,
                      () => {
                        if (change(all.filter((s) => !related(s)))) {
                          select("");
                          multi([]);
                        }
                      },
                      !canChange,
                    )}
                    {toolbar(
                      "Rotate 90°",
                      RotateCw,
                      () => patch(unit, { angle: (unit.angle + 90) % 360 }),
                      !canChange,
                    )}
                  </div>
                  {cluster.length > 1 && canChange && (
                    <div className="row">
                      <button
                        onClick={() => {
                          const group = unit.group ? "" : crypto.randomUUID();
                          transform((s) => ({ ...s, group }));
                        }}
                      >
                        {unit.group ? "Ungroup" : "Group"}
                      </button>
                      <button
                        onClick={() => transform((s) => ({ ...s, y: unit.y }))}
                      >
                        Align tops
                      </button>
                      <button
                        onClick={() => {
                          const a = [...cluster].sort((a, b) => a.x - b.x);
                          transform((s) => ({
                            ...s,
                            x:
                              a[0].x +
                              (a.indexOf(s) * (a.at(-1)!.x - a[0].x)) /
                                (a.length - 1),
                          }));
                        }}
                      >
                        Distribute
                      </button>
                    </div>
                  )}
                  {canChange && (
                    <details>
                      <summary>Edit dimensions</summary>
                      <Form
                        key={JSON.stringify(unit)}
                        submit={async (d) => {
                          patch(unit, {
                            label: d.label || unit.label,
                            x: +d.x,
                            y: +d.y,
                            w: +d.w,
                            h: +d.h,
                            angle: +d.angle,
                            price: Math.round(+d.price * 100),
                            facing: d.facing,
                          });
                        }}
                      >
                        {!p.identities.some(
                          (v: Data) => v.item === unit.id,
                        ) && (
                          <Field
                            name="label"
                            label="Label / number"
                            required
                            defaultValue={unit.label}
                          />
                        )}
                        <div className="fields">
                          {Object.entries({
                            x: "X (ft)",
                            y: "Y (ft)",
                            w: "Front (ft)",
                            h: "Depth (ft)",
                            angle: "Angle °",
                            price: "Price ₹",
                          }).map(([k, v]) => (
                            <Field
                              key={k}
                              name={k}
                              label={v}
                              type="number"
                              required
                              step="any"
                              defaultValue={
                                k === "price"
                                  ? unit.price / 100
                                  : (unit as Data)[k]
                              }
                            />
                          ))}
                        </div>
                        <Field
                          name="facing"
                          label="Facing"
                          defaultValue={unit.facing}
                        />
                        <button className="outline">Apply changes</button>
                      </Form>
                    </details>
                  )}
                </>
              )}
            </>
          )}
        </aside>
      </div>
      <Legend p={p} />
      {gaps.length > 0 && (
        <div className="error">
          No adjoining road ·{" "}
          {gaps
            .slice(0, 12)
            .map((s) => s.label)
            .join(", ")}
        </div>
      )}
      <small>{disclaimer}</small>
      {modal === "generate" && (
        <Generate
          p={p}
          close={() => show("")}
          choose={(v) => {
            if (change(v)) {
              show("");
              select("");
              multi([]);
              move(initial);
            }
          }}
        />
      )}
    </div>
  );
}
