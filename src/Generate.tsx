import { useState } from "react";
import {
  defaults,
  generate,
  disclaimer,
  type Shape,
  type Rules,
} from "../shared/planning";
import { Modal, Field, fmt, type Data } from "./ui";
export default function Generate({
  p,
  close,
  choose,
}: {
  p: Data;
  close: () => void;
  choose: (items: Shape[]) => void;
}) {
  const [r, set] = useState<Rules>(defaults),
    [plans, show] = useState<ReturnType<typeof generate>>([]),
    [error, fail] = useState("");
  function update(r: Rules) {
    set(r);
    show([]);
    fail("");
  }
  const labels = {
    count: "Quantity",
    w: "Width (ft)",
    h: "Depth (ft)",
    front: "Min front (ft)",
    price: "₹ per unit",
  };
  return (
    <Modal wide title="Generate layouts" close={close}>
      <div className="stack">
        <small>{disclaimer}</small>
        {r.rows.map((v, i) => (
          <div key={i} className="panel stack">
            <div className="row spread">
              <h3>
                {v.kind} · {fmt((v.w * v.h) / 9)} Gaj each
              </h3>
              <button
                onClick={() =>
                  update({ ...r, rows: r.rows.filter((row) => row !== v) })
                }
              >
                Remove
              </button>
            </div>
            <div className="fields">
              {Object.entries(labels).map(([k, l]) => (
                <Field
                  key={k}
                  name={k}
                  label={l}
                  type="number"
                  min={0}
                  value={(v as Data)[k]}
                  onChange={(e: any) =>
                    update({
                      ...r,
                      rows: r.rows.map((a) =>
                        a === v ? { ...v, [k]: +e.target.value } : a,
                      ),
                    })
                  }
                />
              ))}
              <Field
                name="facing"
                label="Facing"
                options={["Any", "North", "South"]}
                value={v.facing}
                onChange={(e: any) =>
                  update({
                    ...r,
                    rows: r.rows.map((a) =>
                      a === v ? { ...v, facing: e.target.value } : a,
                    ),
                  })
                }
              />
            </div>
          </div>
        ))}
        <div className="row">
          {defaults.rows.map((row) => (
            <button
              className="outline"
              key={row.kind}
              onClick={() => update({ ...r, rows: [...r.rows, { ...row }] })}
            >
              + Add {row.kind.toLowerCase()} size
            </button>
          ))}
        </div>
        <Field
          name="fill"
          label="Treat quantities as minimums and fill remaining rows"
          type="checkbox"
          checked={!!r.fill}
          onChange={(e: any) => update({ ...r, fill: e.target.checked })}
        />
        <h3>Roads & shared spaces</h3>
        <div className="fields">
          {Object.entries({
            main: "Main road (ft)",
            internal: "Connector (ft)",
            secondary: "Side roads (ft)",
            setback: "Edge setback (ft)",
            parks: "Parks",
            parkWidth: "Park width (ft)",
            parkDepth: "Park depth (ft)",
            common: "Utilities (sq ft)",
          }).map(([k, v]) => (
            <Field
              key={k}
              name={k}
              label={v}
              type="number"
              min={0}
              value={(r as Data)[k]}
              onChange={(e: any) => update({ ...r, [k]: +e.target.value })}
            />
          ))}
        </div>
        <button
          className="primary"
          onClick={() => {
            try {
              show(
                generate(
                  p.boundary,
                  r,
                  p.identities.map((a: Data) => a.label),
                ),
              );
              fail("");
            } catch (e) {
              fail((e as Error).message);
            }
          }}
        >
          Compare layouts
        </button>
        {error && <div className="error">{error}</div>}
        {plans.length > 0 && (
          <>
            <small>
              {r.fill
                ? "Each plan includes the minimum quantities. Extra rows use the indicated priority."
                : "All options fit the requested inventory. For fixed counts and dimensions the saleable area is constant."}{" "}
              Choosing an option replaces the unsaved draft.
            </small>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Option",
                      "Counts",
                      "Plots ft²",
                      "Shops ft²",
                      "Roads ft²",
                      "Parks ft²",
                      "Saleable",
                      "",
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {plans.map((a) => (
                    <tr key={a.name}>
                      <td>{a.name}</td>
                      <td>
                        {a.items.filter((s) => s.kind === "Plot").length} plots
                        · {a.items.filter((s) => s.kind === "Shop").length}{" "}
                        shops
                      </td>
                      {[
                        a.stats.plots,
                        a.stats.shops,
                        a.stats.roads,
                        a.stats.parks,
                      ].map((n, i) => (
                        <td key={i}>{fmt(n)}</td>
                      ))}
                      <td>{fmt(a.stats.utilization)}%</td>
                      <td>
                        <button onClick={() => choose(a.items)}>
                          Use layout
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
