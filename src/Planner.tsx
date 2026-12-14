import { useEffect, useState } from "react";
import { Plus, MapPin, Users, LandPlot, ChevronLeft } from "lucide-react";
import { metrics } from "../shared/land";
import { api, useLoad, useApp, useT, Action, fmt, type Data } from "./ui";
import { Survey } from "./Survey";
import { Register, Stats, Team, Versions, managers } from "./team";
import Editor from "./Editor";
import "./planner.css";
export default function Planner({ route }: { route: string }) {
  const { go } = useApp(),
    t = useT(),
    [base, id] = route.split("/");
  const list = useLoad<Data[]>("/projects", []),
    [create, set] = useState(false);
  if (base === "join")
    return (
      <main className="page">
        <div className="panel gate stack">
          <h2>Project invitation</h2>
          <p>Accept to share your profile name with this private group.</p>
          <Action
            className="primary"
            run={async () => {
              const { project } = await api("/join", { token: id });
              location.replace("#planner/" + project);
              list.reload();
            }}
          >
            Accept invitation
          </Action>
        </div>
      </main>
    );
  if (id)
    return (
      <Project
        key={id}
        id={id}
        back={() => {
          go("planner");
          list.reload();
        }}
      />
    );
  return (
    <main className="page stack">
      <div className="row spread">
        <div>
          <small>{t("Colony Planner", "कॉलोनी प्लानर")}</small>
          <h1>{t("My Colony Projects", "मेरी कॉलोनी परियोजनाएँ")}</h1>
        </div>
        <button className="primary" onClick={() => set(true)}>
          <Plus size={18} />
          {t("Create new colony", "नई कॉलोनी बनाएँ")}
        </button>
      </div>
      {list.status}
      {!list.status && !list.data.length && (
        <div className="panel gate stack">
          <img src="/colony.webp" alt="" />
          <h2>
            {t("Plan your first colony", "अपनी पहली कॉलोनी की योजना बनाएँ")}
          </h2>
          <p>
            {t(
              "Draw a boundary, generate layouts and invite partners to reserve units on your shared map.",
              "सीमा बनाएं, लेआउट तैयार करें और पार्टनर को आमंत्रित करें।",
            )}
          </p>
          <button className="outline" onClick={() => set(true)}>
            {t("Start a project", "प्रोजेक्ट बनाएँ")}
          </button>
        </div>
      )}
      <div className="cards">
        {list.data.map((p) => (
          <article key={p.id} className="panel stack">
            <div className="row spread">
              <span className="chip">
                {p.locked ? "Published" : "Draft"} · v{p.revision}
              </span>
              <div className="row">
                <Users size={16} />
                {p.partners}
              </div>
            </div>
            <h2>{p.name}</h2>
            <div className="row">
              <MapPin size={17} />
              {p.city} · {fmt(metrics(p.boundary).area)} sq ft
            </div>
            <div className="row">
              <LandPlot size={18} />
              {p.plots} plots · {p.shops} shops
            </div>
            <small>
              {+p.plots + +p.shops - p.allocated} available · {p.reserved} held
              / reserved · {p.confirmed} confirmed · {p.sold} sold
            </small>
            <button className="primary" onClick={() => go("planner/" + p.id)}>
              Open project →
            </button>
          </article>
        ))}
      </div>
      {create && <Survey close={() => set(false)} />}
    </main>
  );
}
function Project({ id, back }: { id: string; back: () => void }) {
  const {
      data: p,
      reload,
      status,
    } = useLoad<Data | null>("/projects/" + id, null),
    [tab, set] = useState("Map"),
    [selected, select] = useState(""),
    [online, live] = useState(false),
    { toast } = useApp(),
    t = useT();
  useEffect(() => {
    const s = new EventSource("/api/projects/" + id + "/events");
    s.onmessage = () => {
      live(true);
      reload();
    };
    s.onerror = () => live(false);
    s.addEventListener("revoked", () => {
      s.close();
      toast("Project access ended");
      back();
    });
    return () => s.close();
  }, [id]);
  if (!p)
    return (
      <main className="page stack">
        <button onClick={back}>Back to projects</button>
        {status}
      </main>
    );
  const tabs = [
    "Map",
    "Inventory",
    "Partners",
    "Analytics",
    ...(p.role !== "Viewer" ? ["Activity"] : []),
    ...(managers(p) ? ["Versions"] : []),
  ];
  return (
    <main className="page project stack">
      <div className="row spread">
        <div className="row">
          <button onClick={back} className="outline">
            <ChevronLeft size={16} />
            {t("Projects", "परियोजनाएँ")}
          </button>
          <h2>{p.name}</h2>
          <span className="chip">
            {p.role} · {p.locked ? "Published" : "Draft"} v{p.revision}
          </span>
        </div>
        <small>
          {online
            ? t("● Live", "● लाइव")
            : t("Reconnecting…", "कनेक्ट हो रहा है…")}
        </small>
      </div>
      <div className="tabs">
        {tabs.map((k, i) => (
          <button
            key={k}
            className={k === tab ? "active" : ""}
            onClick={() => set(k)}
          >
            {t(
              k,
              ["नक्शा", "इन्वेंटरी", "पार्टनर", "विश्लेषण", "गतिविधि", "संस्करण"][i],
            )}
          </button>
        ))}
      </div>
      <div hidden={tab !== "Map"}>
        <Editor
          p={p}
          refresh={reload}
          selected={selected}
          select={select}
          online={online}
        />
      </div>
      {tab === "Inventory" && (
        <Register
          p={p}
          select={(id) => {
            select(id);
            set("Map");
          }}
        />
      )}
      {tab === "Partners" && <Team p={p} refresh={reload} />}
      {tab === "Analytics" && <Stats p={p} />}
      {tab === "Activity" && (
        <div className="panel stack">
          <h2>Activity history</h2>
          {p.history.map((a: Data) => (
            <div key={a.id}>
              {a.name} · {a.message} · {new Date(a.created).toLocaleString()}
            </div>
          ))}
        </div>
      )}
      {tab === "Versions" && managers(p) && <Versions p={p} refresh={reload} />}
    </main>
  );
}
