import { useState } from "react";
import {
  useApp,
  useT,
  api,
  Action,
  Form,
  Field,
  Modal,
  useLoad,
  type Data,
} from "./ui";
import { categories, faces, purposes } from "../shared/land";
export function Report({ id }: { id: string }) {
  const { user, login, toast } = useApp();
  return (
    <Action
      run={async () => {
        if (!user) return login();
        const reason = prompt("What should our moderators review?");
        if (reason) {
          await api("/reports", { id, reason });
          toast("Report sent");
        }
      }}
    >
      Report
    </Action>
  );
}
export function Board({ kind }: { kind: string }) {
  const { user, login, toast } = useApp(),
    t = useT(),
    req = kind === "Requirement";
  const [create, set] = useState(false),
    [city, filter] = useState("");
  const { data, status, reload } = useLoad<Data[]>("/posts?kind=" + kind, []);
  const act = async (id: string, action: string, member?: string) => {
    if (!user) return login();
    await api("/posts/" + id, { action, member });
    reload();
  };
  return (
    <div className="stack">
      <div className="row spread">
        <h2>
          {req
            ? t("People Looking for Property", "संपत्ति तलाश रहे लोग")
            : t("Ask About a Location", "इलाके के बारे में पूछें")}
        </h2>
        <button
          className="primary"
          onClick={() => (user ? set(true) : login())}
        >
          {req
            ? t("Post requirement", "ज़रूरत लिखें")
            : t("Ask a question", "सवाल पूछें")}
        </button>
      </div>
      <div className="row">
        <label>
          <input
            placeholder="Search city or village"
            value={city}
            onChange={(e) => filter(e.target.value)}
          />
        </label>
        {city && (
          <Action
            run={async () => {
              if (!user) return login();
              await api("/searches", { city });
              toast("Following " + city);
            }}
          >
            Follow {city}
          </Action>
        )}
      </div>
      {status}
      {create && (
        <Modal title={kind} close={() => set(false)}>
          <Form
            submit={async ({ city, body, ...details }) => {
              await api("/posts", { kind, city, body, details });
              set(false);
              reload();
            }}
          >
            <Field label="City or village" name="city" required />
            {req && (
              <div className="fields">
                <Field label="Category" name="category" options={categories} />
                <Field
                  label="Purpose"
                  name="purpose"
                  options={["", ...purposes]}
                />
                <Field label="Facing" name="facing" options={["", ...faces]} />
                {[
                  "Area (Gaj)",
                  "Budget (₹)",
                  "Front (ft)",
                  "Depth (ft)",
                  "Road (ft)",
                ].map((k) => (
                  <Field key={k} label={k} name={k} type="number" min={0} />
                ))}
              </div>
            )}
            <Field
              name="body"
              label={req ? "Preferences" : "Question"}
              type="textarea"
              required
            />
            <small>Keep your contact information out of public text.</small>
            <button className="primary">Publish</button>
          </Form>
        </Modal>
      )}
      {!data.length && !status && <p>No posts yet.</p>}
      {data
        .filter(
          (v) => !v.parent && v.city.toLowerCase().includes(city.toLowerCase()),
        )
        .map((v) => (
          <article key={v.id} className="panel stack">
            <div className="row spread">
              <h3>
                {v.city} · {v.name}
              </h3>
              <Report id={v.id} />
            </div>
            <div>{v.body}</div>
            {req ? (
              <>
                <div className="row">
                  {Object.entries(v.details).map(([k, d]) =>
                    d ? (
                      <span className="chip" key={k}>
                        {k} · {String(d)}
                      </span>
                    ) : null,
                  )}
                </div>
                {v.mine ? (
                  v.requests?.map((r: Data) => (
                    <div key={r.id} className="row">
                      {r.name}
                      <Action
                        run={() =>
                          act(v.id, r.approved ? "revoke" : "approve", r.id)
                        }
                      >
                        {r.approved ? "Revoke access" : "Share my contact"}
                      </Action>
                    </div>
                  ))
                ) : v.approved ? (
                  <strong>{v.contact}</strong>
                ) : v.approved === false ? (
                  "Contact request pending"
                ) : (
                  <Action className="outline" run={() => act(v.id, "request")}>
                    Request contact
                  </Action>
                )}
              </>
            ) : (
              <>
                {data
                  .filter((r) => r.parent === v.id)
                  .map((r) => (
                    <div className="row" key={r.id}>
                      <strong>{r.name}</strong>
                      {r.body}
                      <Action run={() => act(r.id, "helpful")}>
                        Helpful ({r.helpful})
                      </Action>
                      <Report id={r.id} />
                    </div>
                  ))}
                <Form
                  submit={async ({ body }, f) => {
                    if (!user) return login();
                    await api("/posts", {
                      kind,
                      city: v.city,
                      body,
                      parent: v.id,
                    });
                    f.reset();
                    reload();
                  }}
                >
                  <Field name="body" label="Your reply" required />
                  <button className="outline">Reply</button>
                </Form>
              </>
            )}
          </article>
        ))}
    </div>
  );
}
export function Saved({ apply }: { apply: (d: Data) => void }) {
  const searches = useLoad<Data[]>("/searches", []),
    notices = useLoad<Data[]>("/notices", []);
  return (
    <div className="panel stack">
      <h2>Saved searches & locations</h2>
      {searches.status}
      {searches.data.map((s) => (
        <div key={s.id} className="row spread">
          <button onClick={() => apply(s.filters)}>
            {Object.entries(s.filters)
              .filter(([k]) => k !== "page")
              .map(([k, v]) => k + " · " + v)
              .join(", ") || "All properties"}
          </button>
          <Action
            run={async () => {
              await api("/searches/" + s.id, {}, "DELETE");
              searches.reload();
            }}
          >
            Remove
          </Action>
        </div>
      ))}
      <h2>Alerts</h2>
      {notices.status}
      {notices.data.map((n, i) => (
        <div key={i}>
          {new Date(n.created).toLocaleString()} · {n.body}
        </div>
      ))}
    </div>
  );
}
export function Admin() {
  const { data, status, reload } = useLoad<Data>("/admin", {});
  const resolve = async (id: string, hide: boolean) => {
    await api("/admin", { id, hide });
    reload();
  };
  return (
    <div className="panel stack">
      <h2>Moderation</h2>
      {status}
      <div>
        {Object.entries(data.counts || {})
          .map(([k, v]) => k + " " + v)
          .join(" · ")}
      </div>
      {data.reports?.map((r: Data) => (
        <div className="row" key={r.id}>
          {r.item} · {r.reason}
          <Action run={() => resolve(r.id, true)}>Hide item</Action>
          <Action run={() => resolve(r.id, false)}>Dismiss</Action>
        </div>
      ))}
    </div>
  );
}
