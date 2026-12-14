import { useState, useRef } from "react";
import { calibrate, detect } from "../shared/trace";
import { metrics, projectGPS, simple, type Point } from "../shared/land";
import { make, numberFor, rectangle, type Shape } from "../shared/planning";
import { Modal, Field, Form, api, useApp, useT, fmt } from "./ui";
import Geo from "./Geo";
async function render(file: File, canvas: HTMLCanvasElement) {
  if (file.size > 15e6) throw Error("Maximum 15 MB");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  if (file.type === "application/pdf") {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
    ).default;
    const task = pdf.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
    } as any);
    const doc = await task.promise;
    const page = await doc.getPage(1),
      base = page.getViewport({ scale: 1 }),
      viewport = page.getViewport({
        scale: 1500 / Math.max(base.width, base.height),
      });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    await task.destroy();
  } else {
    if (!["image/jpeg", "image/png"].includes(file.type))
      throw Error("Use PNG, JPEG or PDF");
    const image = await createImageBitmap(file),
      k = Math.min(1, 1500 / Math.max(image.width, image.height));
    canvas.width = image.width * k;
    canvas.height = image.height * k;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
  }
}
function Scan({
  accept,
}: {
  accept: (boundary: Point[], items: Shape[]) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [ready, set] = useState(false),
    [points, mark] = useState<Point[]>([]),
    [feet, scale] = useState(0),
    [error, fail] = useState(""),
    [found, show] = useState<ReturnType<typeof detect>>([]),
    [threshold, adjust] = useState(175);
  const analyze = () => {
    const c = canvas.current!;
    show(
      detect(
        c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data,
        c.width,
        c.height,
        threshold,
      ),
    );
  };
  function use() {
    try {
      const ratio = calibrate(points[0], points[1], feet),
        c = canvas.current!,
        items: Shape[] = [];
      for (const r of found)
        items.push(
          make(
            "Plot",
            numberFor(
              "Plot",
              items.map((s) => s.label),
            ),
            r.x * ratio,
            r.y * ratio,
            r.w * ratio,
            r.h * ratio,
          ),
        );
      accept(rectangle(c.width * ratio, c.height * ratio), items);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <div className="stack">
      <input
        type="file"
        accept="image/png,image/jpeg,application/pdf"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          set(false);
          mark([]);
          accept([], []);
          fail("");
          try {
            await render(file, canvas.current!);
            set(true);
            analyze();
          } catch (e) {
            fail((e as Error).message);
          }
        }}
      />
      <small>
        Use a cropped, straight-on survey drawing. Page one only. Mark two
        reference points on the image. The page edges define the initial
        rectangular site. Green cells are suggested plots. Click a cell after
        calibration to exclude it. Review every object before saving.
      </small>
      <div className="scan" hidden={!ready}>
        <canvas ref={canvas} />
        {ready && (
          <svg
            viewBox={
              "0 0 " + canvas.current!.width + " " + canvas.current!.height
            }
            onClick={(e) => {
              if (points.length >= 2) return;
              const r = e.currentTarget.getBoundingClientRect();
              mark([
                ...points,
                [
                  ((e.clientX - r.left) / r.width) * canvas.current!.width,
                  ((e.clientY - r.top) / r.height) * canvas.current!.height,
                ],
              ]);
            }}
          >
            {found.map((r, i) => (
              <rect
                key={i}
                {...r}
                fill="#19896455"
                stroke="#13764b"
                onClick={() => {
                  if (points.length === 2) {
                    show(found.filter((f) => f !== r));
                    accept([], []);
                  }
                }}
              />
            ))}
            {points.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={6} fill="#c24f21" />
            ))}
          </svg>
        )}
      </div>
      {ready && (
        <>
          <div className="fields">
            <Field
              name="distance"
              label="Known distance (ft)"
              type="number"
              min="0.1"
              step="any"
              onChange={(e: any) => {
                scale(+e.target.value);
                accept([], []);
              }}
            />
            <Field
              name="threshold"
              label="Line threshold"
              type="range"
              min="40"
              max="240"
              value={threshold}
              onChange={(e: any) => adjust(+e.target.value)}
            />
          </div>
          <div className="row">
            <button
              type="button"
              onClick={() => {
                mark([]);
                accept([], []);
              }}
            >
              Reset reference
            </button>
            <button
              type="button"
              onClick={() => {
                analyze();
                accept([], []);
              }}
            >
              Detect again
            </button>
            <button
              className="outline"
              type="button"
              disabled={points.length !== 2 || feet <= 0}
              onClick={use}
            >
              Use scale & {found.length} cells
            </button>
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
export function Survey({ close }: { close: () => void }) {
  const { go, user } = useApp(),
    t = useT();
  const [step, next] = useState(0),
    [method, choose] = useState("Rectangle"),
    [w, width] = useState(360),
    [h, height] = useState(360),
    [points, mark] = useState<Point[]>([]),
    [items, trace] = useState<Shape[]>([]);
  const land =
    method === "Rectangle"
      ? rectangle(w, h)
      : method === "Map"
        ? projectGPS(points)
        : points;
  const stats = metrics(land);
  const [raw, write] = useState("");
  return (
    <Modal wide title={t("Create new colony", "नई कॉलोनी बनाएँ")} close={close}>
      <Form
        submit={async ({ name, city, approval, ...details }, form) => {
          if (step === 1 && !simple(land))
            throw Error("Draw or calibrate a valid boundary");
          if (step < 2) {
            next(step + 1);
            form.closest("dialog")?.scrollTo(0, 0);
            return;
          }
          const data = await api("/projects", {
            name,
            city,
            approval: !!approval,
            boundary: land,
            details: {
              ...details,
              method,
              ...(method === "Map" && { gps: JSON.stringify(points) }),
            },
          });
          if (items.length)
            sessionStorage.setItem("trace-" + data.id, JSON.stringify(items));
          close();
          go("planner/" + data.id);
        }}
      >
        <small>
          {step + 1} / 3 ·{" "}
          {
            ["Project information", "Define land boundary", "Land information"][
              step
            ]
          }
        </small>
        <fieldset className="stack" hidden={step !== 0}>
          <div className="fields">
            <Field
              name="name"
              required
              minLength={2}
              label={t("Colony name", "कॉलोनी का नाम")}
            />
            <Field
              name="city"
              required
              minLength={2}
              label={t("City", "शहर")}
            />
            <Field name="state" label="State" />
            <Field name="district" label="District" />
          </div>
          <div className="fields">
            <Field name="village" label="Village" />
            <Field name="tehsil" label="Tehsil" />
            <Field name="landmark" label="Landmark" />
            <Field
              name="contact"
              label="Contact"
              defaultValue={user?.email || user?.phone}
            />
          </div>
          <Field name="description" type="textarea" label="Description" />
          <small>Owner · {user?.name}</small>
        </fieldset>
        <fieldset className="stack" hidden={step !== 1}>
          <div className="tabs">
            {["Rectangle", "Manual", "Map", "Scan"].map((m) => (
              <button
                type="button"
                className={method === m ? "active" : ""}
                key={m}
                onClick={() => {
                  choose(m);
                  mark([]);
                  write("");
                  trace([]);
                }}
              >
                {m}
              </button>
            ))}
          </div>
          {method === "Rectangle" ? (
            <div className="fields">
              <Field
                name="width"
                label="Width (ft)"
                type="number"
                min="1"
                value={w}
                onChange={(e: any) => width(+e.target.value)}
              />
              <Field
                name="height"
                label="Depth (ft)"
                type="number"
                min="1"
                value={h}
                onChange={(e: any) => height(+e.target.value)}
              />
            </div>
          ) : method === "Map" ? (
            <Geo polygon points={points} change={mark} />
          ) : method === "Scan" ? (
            <Scan
              accept={(p, s) => {
                mark(p);
                trace(s);
              }}
            />
          ) : (
            <>
              <svg
                className="drawing"
                viewBox="0 0 500 300"
                onClick={(e) => {
                  const svg = e.currentTarget,
                    v = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                      svg.getScreenCTM()!.inverse(),
                    );
                  const list: Point[] = [
                    ...points,
                    [Math.round(v.x), Math.round(v.y)],
                  ];
                  mark(list);
                  write(list.map((p) => p.join(",")).join("\n"));
                }}
              >
                <polygon
                  points={points.join(" ")}
                  fill="#50977744"
                  stroke="#174c3c"
                />
                {points.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r={3} fill="#ba8d44" />
                ))}
              </svg>
              <Field
                name="coords"
                label="Tap to draw or edit x,y coordinates in feet, one per line"
                type="textarea"
                value={raw}
                onChange={(e: any) => {
                  write(e.target.value);
                  mark(
                    e.target.value
                      .trim()
                      .split("\n")
                      .map((s: string) => s.split(",").map(Number))
                      .filter(
                        (v: number[]) =>
                          v.length === 2 && v.every(Number.isFinite),
                      ),
                  );
                }}
              />
            </>
          )}
          <strong>
            {fmt(stats.area)} sq ft · {fmt(stats.perimeter)} ft perimeter
          </strong>
          <small>
            Approximate dimensions. Verify against an independent survey.
          </small>
        </fieldset>
        <fieldset className="stack" hidden={step !== 2}>
          <strong>
            {fmt(stats.area)} sq ft · {fmt(stats.perimeter)} ft perimeter
          </strong>
          <div className="fields">
            <Field name="structures" label="Existing structures" />
            <Field name="road" label="Road access" />
            <Field name="use" label="Recorded land use" />
            <Field name="survey" label="Survey reference" />
          </div>
          <Field
            name="approval"
            label="Require owner or administrator approval for partner reservations"
            type="checkbox"
          />
        </fieldset>
        <div className="row spread">
          {step > 0 && (
            <button type="button" onClick={() => next(step - 1)}>
              Back
            </button>
          )}
          <button className="primary">
            {step === 2
              ? t("Create project", "प्रोजेक्ट बनाएँ")
              : t("Continue", "आगे")}
          </button>
        </div>
      </Form>
    </Modal>
  );
}
