import { useState } from "react";
import { Action, Form, Field, api, useApp, money, fmt, type Data } from "./ui";
import { summary, bookable, type Shape } from "../shared/planning";
import { exportRegister } from "./reports";
export const active = (b: Data) =>
  !["Cancelled", "Rejected", "Released"].includes(b.status);
export const managers = (p: Data) =>
  ["Administrator", "Owner"].includes(p.role);
export function Legend({ p }: { p: Data }) {
  return (
    <div className="row small">
      {p.members
        .filter((m: Data) => m.active)
        .map((m: Data) => (
          <div className="row" key={m.actor}>
            <b className="dot" style={{ background: m.colour }} />
            {m.initials} · {m.name}
          </div>
        ))}
    </div>
  );
}
export function Team({ p, refresh }: { p: Data; refresh: () => void }) {
  const owner = p.role === "Owner",
    [link, set] = useState(""),
    { toast } = useApp();
  const team = async (d: Data) => {
    const result = await api("/projects/" + p.id + "/team", d);
    refresh();
    return result;
  };
  const roles = ["Partner", "Administrator", "Viewer"];
  return (
    <div className="stack panel">
      <h2>Project partners</h2>
      {p.members
        .filter((m: Data) => m.active)
        .map((m: Data) => (
          <div key={m.actor} className="row spread">
            <div className="row">
              <b className="dot" style={{ background: m.colour }} />
              <strong>
                {m.initials} · {m.name}
              </strong>
              <span className="chip">{m.role}</span>
            </div>
            {owner && (
              <div className="row">
                <Form
                  submit={(d) =>
                    team({ ...d, action: "colour", actor: m.actor })
                  }
                  className="inline"
                >
                  <input
                    aria-label="Partner colour"
                    name="colour"
                    type="color"
                    defaultValue={m.colour}
                  />
                  <button>Set colour</button>
                </Form>
                {m.role !== "Owner" && (
                  <>
                    <Form
                      className="inline"
                      submit={(d) =>
                        team({ ...d, action: "role", actor: m.actor })
                      }
                    >
                      <select name="role" defaultValue={m.role}>
                        {roles.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                      <button>Set role</button>
                    </Form>
                    <Action
                      run={async () => {
                        if (confirm("Remove this partner?"))
                          await team({ action: "remove", actor: m.actor });
                      }}
                    >
                      Remove
                    </Action>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      {owner && (
        <>
          <hr />
          <Action
            className="outline"
            run={() => team({ action: "approval", approval: !p.approval })}
          >
            {p.approval
              ? "Allow automatic reservations"
              : "Require approval for reservations"}
          </Action>
          <h3>Invite a partner</h3>
          <Form
            submit={async (d) => {
              const r = await team({ ...d, action: "invite" });
              set(location.origin + location.pathname + "#join/" + r.token);
            }}
          >
            <Field name="role" label="Project role" options={roles} />
            <button className="primary">Create single-use link</button>
          </Form>
          {link && (
            <>
              <small>
                Expires after 48 hours. Share only with your intended partner.
              </small>
              <input readOnly value={link} onFocus={(e) => e.target.select()} />
              <div className="row">
                <Action
                  run={async () => {
                    await navigator.clipboard.writeText(link);
                    toast("Invitation copied");
                  }}
                >
                  Copy link
                </Action>
                <a
                  href={
                    "mailto:?subject=Zameen360&body=" + encodeURIComponent(link)
                  }
                >
                  Email
                </a>
                <a
                  href={"https://wa.me/?text=" + encodeURIComponent(link)}
                  target="_blank"
                  rel="noreferrer"
                >
                  WhatsApp
                </a>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
export function Register({
  p,
  select,
}: {
  p: Data;
  select: (id: string) => void;
}) {
  const [actor, set] = useState(""),
    [status, filter] = useState(""),
    [kind, type] = useState("");
  const all: Shape[] = p.layout.filter(bookable),
    records: Data[] = p.records;
  const inventory = all
    .map((s) => ({ s, b: records.find((b) => b.item === s.id && active(b)) }))
    .filter(
      ({ s, b }) =>
        (!actor || actor === b?.actor) &&
        (!status || status === (b?.status || "Available")) &&
        (!kind || s.kind === kind),
    );
  return (
    <div className="stack panel">
      <div className="row spread">
        <h2>Inventory & bookings</h2>
        <button className="outline" onClick={() => exportRegister(p)}>
          Export Excel
        </button>
      </div>
      <div className="fields">
        <label>
          Partner
          <select value={actor} onChange={(e) => set(e.target.value)}>
            <option value="">All</option>
            {p.members.map((m: Data) => (
              <option key={m.actor} value={m.actor}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Type"
          options={["", "Plot", "Shop"]}
          name="kind"
          onChange={(e: any) => type(e.target.value)}
        />
        <Field
          label="Status"
          options={[
            "",
            "Available",
            "Hold",
            "Pending",
            "Reserved",
            "Confirmed",
            "Sold",
            "Blocked",
          ]}
          name="status"
          onChange={(e: any) => filter(e.target.value)}
        />
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Unit",
                "Type",
                "Gaj",
                "Status",
                "Partner",
                "Date",
                ...(managers(p) ? ["Price"] : []),
              ].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {inventory.map(({ s, b }) => (
              <tr key={s.id}>
                <td>
                  <button onClick={() => select(s.id)}>{s.label}</button>
                </td>
                <td>{s.kind}</td>
                <td>{fmt((s.w * s.h) / 9)}</td>
                <td>{b?.status || "Available"}</td>
                <td>{b?.partner}</td>
                <td>{b && new Date(b.created).toLocaleString()}</td>
                {managers(p) && <td>{money((b?.price ?? s.price) / 100)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>Internal allocations do not establish ownership or payment.</small>
      <h3>Booking history</h3>
      {records
        .filter(
          (b) =>
            (!actor || actor === b.actor) &&
            (!status || status === b.status) &&
            (!kind || all.find((s) => s.id === b.item)?.kind === kind),
        )
        .map((b) => (
          <details key={b.id}>
            <summary>
              {b.label} · {b.status} · {b.partner}
            </summary>
            {b.id} · {new Date(b.created).toLocaleString()} · {b.notes}
          </details>
        ))}
    </div>
  );
}
export function Stats({ p }: { p: Data }) {
  const totals = summary(p.boundary, p.layout),
    b: Data[] = p.records.filter(active),
    available = p.layout.filter(bookable).length - b.length;
  return (
    <div className="panel stack">
      <h2>Project overview</h2>
      <div className="fields">
        {Object.entries(totals).map(([k, v]) => (
          <div className="stat" key={k}>
            <small>{k === "other" ? "Non-saleable" : k}</small>
            <h3>
              {fmt(v)} {k === "utilization" ? "%" : "ft²"}
            </h3>
          </div>
        ))}
      </div>
      <h3>Inventory</h3>
      {[
        "Available",
        "Hold",
        "Pending",
        "Reserved",
        "Confirmed",
        "Sold",
        "Blocked",
      ].map((k) => {
        const rows = b.filter((r) => r.status === k),
          n = k === "Available" ? available : rows.length;
        return (
          <div key={k} className="row">
            <span>
              {k} · {n}
            </span>
            <progress max={Math.max(1, b.length + available)} value={n} />
            {managers(p) &&
              k !== "Available" &&
              money(rows.reduce((n, v) => n + Number(v.price), 0) / 100)}
          </div>
        );
      })}
      <small>
        Snapshot prices are internal allocations, separate from revenue and
        conveyance.
      </small>
      <h3>Partner allocations</h3>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Partner",
                "Reserved plots",
                "Reserved shops",
                "Reserved ft²",
                "Confirmed",
                "Sold",
              ].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {p.members.map((m: Data) => {
              const list = b.filter((v) => v.actor === m.actor),
                reserved = list.filter((v) => v.status === "Reserved");
              return (
                <tr key={m.actor}>
                  <td>{m.name}</td>
                  {["Plot", "Shop"].map((k) => (
                    <td key={k}>
                      {
                        reserved.filter(
                          (v) =>
                            p.layout.find((s: Shape) => s.id === v.item)
                              ?.kind === k,
                        ).length
                      }
                    </td>
                  ))}
                  <td>
                    {fmt(reserved.reduce((n, r) => n + Number(r.area), 0))}
                  </td>
                  <td>{list.filter((v) => v.status === "Confirmed").length}</td>
                  <td>{list.filter((v) => v.status === "Sold").length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export function Versions({ p, refresh }: { p: Data; refresh: () => void }) {
  const [compare, set] = useState<Shape[] | null>(null);
  const endpoint = "/projects/" + p.id + "/layout";
  const update = async (d: Data) => {
    await api(endpoint, { ...d, revision: p.revision });
    refresh();
  };
  return (
    <div className="panel stack">
      <div className="row spread">
        <h2>Layout history</h2>
        {p.role === "Owner" && (
          <Action
            className="outline"
            run={() => update({ publish: !p.locked })}
          >
            {p.locked ? "Unlock" : "Publish & lock"}
          </Action>
        )}
      </div>
      {compare && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Area</th>
                <th>Current</th>
                <th>Selected</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(summary(p.boundary, compare)).map(([k, v]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{fmt((summary(p.boundary, p.layout) as Data)[k])}</td>
                  <td>{fmt(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {p.versions.map((v: Data) => (
        <div className="row spread" key={v.revision}>
          <span>
            v{v.revision} · {v.name} · {v.note} ·{" "}
            {new Date(v.created).toLocaleString()}{" "}
            {v.published ? "· Published" : ""}
          </span>
          <div className="row">
            <Action
              run={async () => set(await api(endpoint + "/" + v.revision))}
            >
              Compare
            </Action>
            {!p.locked && v.revision !== p.revision && (
              <Action
                run={async () => {
                  if (
                    confirm(
                      "Save version " +
                        v.revision +
                        " as a new revision? Booked units must remain unchanged.",
                    )
                  )
                    await update({ restore: v.revision });
                }}
              >
                Restore
              </Action>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
