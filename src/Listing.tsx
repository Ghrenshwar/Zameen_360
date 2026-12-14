import { useState } from "react";
import {
  categories,
  faces,
  uses,
  units,
  purposes,
  measure,
  price,
  type Point,
} from "../shared/land";
import {
  useApp,
  useT,
  api,
  Field,
  Form,
  Modal,
  money,
  fmt,
  type Data,
} from "./ui";
import Geo from "./Geo";
export const modes = [
  "Manual",
  "Rectangle",
  "Triangle",
  "Trapezoid",
  "Polygon",
  "GPS",
];
export const locations = [
  "state",
  "district",
  "tehsil",
  "village",
  "locality",
  "landmark",
];
export const cap = (k: string) => k[0].toUpperCase() + k.slice(1);
export function Listing({
  close,
  done,
}: {
  close: () => void;
  done: () => void;
}) {
  const { user, toast } = useApp(),
    t = useT();
  const [step, next] = useState(0),
    [p, set] = useState<Point[]>([]),
    [pin, mark] = useState<Point[]>([]),
    [d, update] = useState<Data>({
      mode: "Manual",
      unit: "Gaj",
      basis: "Total",
      category: categories[0],
    });
  const edit = (k: string, v: string) => update((old) => ({ ...old, [k]: v }));
  const input = (name: string, label: string, opts: Data = {}) => (
    <Field
      key={name}
      name={name}
      label={label}
      value={d[name] ?? ""}
      onChange={(e: any) => edit(name, e.target.value)}
      {...opts}
    />
  );
  const num = (k: string, l: string, required = false) =>
    input(k, l, {
      type: "number",
      min: required ? 0.01 : 0,
      step: "any",
      required,
    });
  const mode = d.mode,
    poly = ["Polygon", "GPS"].includes(mode);
  let area = 0,
    perimeter = 0,
    total = 0;
  try {
    ({ area, perimeter } = measure({ ...d, points: p }));
    total = price(area, d.rate, d.basis) / 100;
  } catch {}
  const titles = [
    t("Property details", "संपत्ति विवरण"),
    t("Area & pricing", "क्षेत्रफल और कीमत"),
    t("Media & contact", "फ़ोटो और संपर्क"),
  ];
  return (
    <Modal wide title={t("List property", "संपत्ति जोड़ें")} close={close}>
      <Form
        submit={async (data, form) => {
          if (step === 1 && (!area || !total))
            throw Error("Check the boundary, area and price");
          if (step < 2) {
            next(step + 1);
            form.closest("dialog")?.scrollTo(0, 0);
            return;
          }
          if (!area || !total)
            throw Error("Check the boundary, area and price");
          const fd = new FormData(form),
            out = new FormData();
          let bytes = 0;
          for (const key of ["photos", "document"])
            for (const f of fd.getAll(key))
              if (f instanceof File && f.size) {
                bytes += f.size;
                out.append(key, f);
              }
          if (import.meta.env.VITE_HOSTED_ON_VERCEL && bytes > 4000000)
            throw Error(
              t(
                "Please keep all uploads together under 4 MB.",
                "सभी अपलोड का कुल आकार 4 एमबी से कम रखें।",
              ),
            );
          out.append(
            "data",
            JSON.stringify({
              ...data,
              corner: !!data.corner,
              negotiable: !!data.negotiable,
              approx: !!data.approx,
              points: poly ? p : [],
              pin: mode === "GPS" ? p[0] : pin[0],
            }),
          );
          await api("/properties", out);
          toast(t("Property published", "संपत्ति प्रकाशित"));
          done();
        }}
      >
        <small>
          {step + 1} / 3 · {titles[step]}
        </small>
        <fieldset hidden={step !== 0} disabled={false} className="stack">
          <div className="fields">
            <Field
              name="title"
              label={t("Listing title", "शीर्षक")}
              required
              minLength={3}
            />
            <Field
              name="category"
              label={t("Category", "श्रेणी")}
              options={categories}
            />
            <Field
              name="city"
              label={t("City", "शहर")}
              required
              minLength={2}
            />
          </div>
          <div className="fields">
            {[...locations, "pincode"].map((k, i) => (
              <Field
                key={k}
                name={k}
                label={t(
                  cap(k),
                  [
                    "राज्य",
                    "ज़िला",
                    "तहसील",
                    "गाँव",
                    "इलाका",
                    "नज़दीकी जगह",
                    "पिन कोड",
                  ][i],
                )}
              />
            ))}
          </div>
          <Field
            type="textarea"
            name="description"
            label={t("Description", "विवरण")}
          />
          <div className="fields">
            <Field
              name="use"
              label="Recorded land use"
              options={["Unknown", ...uses.slice(0, -1)]}
            />
            <Field
              name="purpose"
              label="Intended use"
              options={["", ...purposes]}
            />
            <Field
              name="conversion"
              label="Conversion"
              options={["Unknown", "Pending", "Converted", "Not converted"]}
            />
            <Field
              name="permission"
              label="Permission"
              options={["Unknown", "Applied", "Seller claims approval", "None"]}
            />
          </div>
          <small>
            Seller declarations are unverified. Intended use does not establish
            permission.
          </small>
        </fieldset>
        <fieldset hidden={step !== 1} className="stack">
          <div className="fields">
            {input("mode", t("Measurement", "माप"), {
              options: modes,
              onChange: (e: any) => {
                edit("mode", e.target.value);
                set([]);
              },
            })}
            {mode === "Manual" && (
              <>
                {num("amount", "Seller-entered area", step === 1)}
                {input("unit", "Unit", { options: units })}
                {["Bigha", "Biswa"].includes(d.unit) &&
                  num("regional", "Sq ft per local unit", step === 1)}
              </>
            )}
            {num(
              "front",
              mode === "Triangle" ? "Base (ft)" : "Front (ft)",
              step === 1 && !poly && mode !== "Manual",
            )}
            {num(
              "depth",
              ["Triangle", "Trapezoid"].includes(mode)
                ? "Perpendicular height (ft)"
                : "Depth (ft)",
              step === 1 && !poly && mode !== "Manual",
            )}
            {num("back", "Back (ft)", mode === "Trapezoid" && step === 1)}
            {num("left", "Left (ft)")}
            {num("right", "Right (ft)")}
          </div>
          {mode === "Polygon" && (
            <Field
              label="Boundary coordinates in feet, one x,y pair per line"
              name="coords"
              type="textarea"
              placeholder={"0,0\n60,0\n60,30\n0,30"}
              onChange={(e: any) =>
                set(
                  e.target.value
                    .trim()
                    .split("\n")
                    .map((s: string) => s.split(",").map(Number)),
                )
              }
            />
          )}
          {mode === "GPS" ? (
            <Geo polygon points={p} change={set} />
          ) : (
            <details>
              <summary>Mark property on map</summary>
              <Geo points={pin} change={mark} />
            </details>
          )}
          <Field
            name="approx"
            type="checkbox"
            label="Show approximate location only"
            defaultChecked
          />
          <div className="fields">
            <Field name="facing" label="Facing" options={["", ...faces]} />
            {num("road", "Road width (ft)")}
            <Field name="facilities" label="Nearby facilities" />
            <Field name="corner" type="checkbox" label="Corner plot" />
          </div>
          <div className="fields">
            {num("rate", "Price (₹)", step === 1)}
            {input("basis", "Price basis", {
              options: ["Total", "Gaj", "Square Feet", "Square Yard"],
            })}
            <Field name="negotiable" type="checkbox" label="Negotiable" />
          </div>
          <strong>
            {fmt(area || 0)} sq ft · {fmt(area / 9 || 0)} Gaj{" "}
            {perimeter > 0 && " · " + fmt(perimeter) + " ft perimeter"} ·{" "}
            {money(total || 0)}
          </strong>
        </fieldset>
        <fieldset hidden={step !== 2} className="stack">
          <Field
            type="file"
            name="photos"
            multiple
            accept="image/png,image/jpeg,image/webp,video/mp4"
            label={
              import.meta.env.VITE_HOSTED_ON_VERCEL
                ? "Photos & MP4 • 6 files, 4 MB total including document"
                : "Photos & MP4 • first cover, 6 files up to 8 MB each"
            }
          />
          <Field
            type="file"
            name="document"
            accept="image/png,image/jpeg,application/pdf"
            label="Private supporting document"
          />
          <div className="fields">
            <Field
              name="phone"
              label="10-digit mobile"
              pattern="[6-9][0-9]{9}"
              defaultValue={user?.phone || ""}
              required={step === 2}
            />
            <Field
              name="whatsapp"
              label="WhatsApp"
              pattern="[6-9][0-9]{9}"
              defaultValue={user?.profile.whatsapp || ""}
            />
            <Field
              name="visibility"
              label="Show contact to"
              options={["Hidden", "Members", "Public"]}
            />
          </div>
          <p>
            {fmt(area / 9)} Gaj · {money(total)} ·{" "}
            {mode === "Manual" ? "Seller-entered" : "Approximate"} · Unverified
          </p>
        </fieldset>
        <div className="row spread">
          {step > 0 && (
            <button type="button" onClick={() => next(step - 1)}>
              {t("Back", "पीछे")}
            </button>
          )}
          <button className="primary">
            {step === 2
              ? t("Publish property", "प्रकाशित करें")
              : t("Continue", "आगे")}
          </button>
        </div>
      </Form>
    </Modal>
  );
}
