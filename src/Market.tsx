import { useEffect, useState } from "react";
import {
  Search,
  Mic,
  SlidersHorizontal,
  Heart,
  Plus,
  LandPlot,
  LayoutGrid,
  List,
  Map as MapIcon,
  Phone,
  Share2,
} from "lucide-react";
import {
  categories,
  units,
  purposes,
  faces,
  whatsapp,
  type Point,
} from "../shared/land";
import { parseSearch } from "../shared/search";
import {
  api,
  useLoad,
  useT,
  useApp,
  Field,
  Form,
  Modal,
  Action,
  fmt,
  money,
  type Data,
} from "./ui";
import Geo from "./Geo";
import { Listing, locations, cap, modes } from "./Listing";
import { Board, Saved, Admin, Report } from "./Community";
const sorts = [
  "Newest",
  "Oldest",
  "Lowest price",
  "Highest price",
  "Lowest per Gaj",
  "Largest",
  "Nearest",
];
const clean = (d: Data) =>
  Object.fromEntries(Object.entries(d).filter(([, v]) => v !== ""));
function Filters({
  filters,
  apply,
  close,
}: {
  filters: Data;
  apply: (f: Data) => void;
  close: () => void;
}) {
  const [points, set] = useState<Point[]>(
    filters.lat ? [[+filters.lat, +filters.lng]] : [],
  );
  const input = (
    k: string,
    label: string,
    options?: readonly string[],
    type = "text",
  ) => (
    <Field
      key={k}
      label={label}
      name={k}
      options={options}
      type={type}
      min={0}
      step="any"
      defaultValue={filters[k]}
    />
  );
  return (
    <Modal wide title="Filters" close={close}>
      <Form
        submit={async (d) => {
          const pin = points[0];
          apply(clean({ ...d, ...(pin && { lat: pin[0], lng: pin[1] }) }));
          close();
        }}
      >
        <div className="fields">
          {input("q", "Search")}
          {input("category", "Property type", ["", ...categories])}
          {input("purpose", "Intended use", ["", ...purposes])}
          {input("mode", "Measurement / shape", ["", ...modes])}
          {input("facing", "Facing", ["", ...faces])}
          {["city", ...locations, "facilities"].map((k) => input(k, cap(k)))}
        </div>
        <div className="fields">
          {input("unit", "Area unit", units)}
          {Object.entries({
            regional: "Sq ft per local unit",
            minArea: "Min area",
            maxArea: "Max area",
            minPrice: "Min ₹",
            maxPrice: "Max ₹",
            maxRate: "Max ₹ / Gaj",
            maxFoot: "Max ₹ / sq ft",
            front: "Min front (ft)",
            depth: "Min depth (ft)",
            road: "Min road (ft)",
            radius: "Radius (km)",
          }).map(([k, v]) => input(k, v, undefined, "number"))}
        </div>
        <details>
          <summary>Choose radius centre</summary>
          <Geo points={points} change={set} />
        </details>
        <div className="fields">
          {Object.entries({
            corner: "Corner",
            negotiable: "Negotiable",
            verified: "Verified identity",
            direct: "Direct owner",
            documents: "Verified documents",
            location: "Verified location",
            recent: "Past 7 days",
          }).map(([k, v]) => (
            <Field
              key={k}
              label={v}
              name={k}
              type="checkbox"
              defaultChecked={!!filters[k]}
            />
          ))}
        </div>
        <button className="primary">Apply filters</button>
      </Form>
    </Modal>
  );
}
function Media({ m }: { m: Data }) {
  const src = "/api/media/" + m.id;
  return m.private ? (
    <a href={src}>Download private document</a>
  ) : m.mime.startsWith("video") ? (
    <video controls src={src} />
  ) : (
    <img alt="Property" src={src} loading="lazy" />
  );
}
const specs = (p: Data) => ({
  Location: p.city,
  Price: money(p.price / 100),
  "₹ per Gaj": money((p.price * 0.09) / p.area),
  Area: fmt(p.area / 9) + " Gaj",
  "Square feet": fmt(p.area),
  Front: p.details.front || "—",
  Depth: p.details.depth || "—",
  Facing: p.details.facing || "—",
  "Road (ft)": p.details.road || "—",
  "Recorded use": p.details.use || "Unknown",
  "Intended use": p.details.purpose || "—",
  Identity: p.identity_verified ? "Verified" : "Unverified",
  Documents: p.doc_verified ? "Verified" : "Unverified",
});
function Detail({
  p,
  close,
  reload,
}: {
  p: Data;
  close: () => void;
  reload: () => void;
}) {
  const { user, login, toast } = useApp(),
    d = p.details,
    c = p.contact;
  const track = (kind: string) =>
    api("/event", { id: p.id, kind }).catch((e) => toast(e.message));
  useEffect(() => {
    track("view");
  }, [p.id]);
  const copy = async (s: string) => {
    await navigator.clipboard.writeText(s);
    toast("Copied");
  };
  return (
    <Modal wide title={p.title} close={close}>
      <div className="stack">
        {p.media.length > 0 && (
          <div className="gallery">
            {p.media.map((m: Data) => (
              <Media m={m} key={m.id} />
            ))}
          </div>
        )}
        <div className="row spread">
          <strong>
            {p.category} · {d.negotiable ? "Negotiable" : "Fixed"} asking price
          </strong>
          <Action
            run={() =>
              copy(location.origin + location.pathname + "#market/" + p.id)
            }
          >
            <Share2 size={16} />
            Copy link
          </Action>
        </div>
        <div>
          {[
            d.locality,
            d.village,
            d.tehsil,
            d.district,
            d.state,
            d.pincode,
            d.landmark,
          ]
            .filter(Boolean)
            .join(", ")}
        </div>
        {d.description}
        <div className="fields">
          {Object.entries(specs(p)).map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <h3>{v}</h3>
            </div>
          ))}
        </div>
        <small>
          {d.mode === "Manual" ? "Seller-entered" : "Approximate"} area ·{" "}
          {d.perimeter > 0 && fmt(d.perimeter) + " ft perimeter · "}Permission{" "}
          {d.permission || "unknown"} · Conversion {d.conversion || "unknown"}.
          Seller declarations require independent checks.
        </small>
        {p.latitude != null && (
          <>
            <Geo
              items={[p]}
              points={
                d.approx
                  ? []
                  : d.points?.length && d.mode === "GPS"
                    ? d.points
                    : [[p.latitude, p.longitude]]
              }
              polygon
            />
            <a
              target="_blank"
              rel="noreferrer"
              href={
                "https://www.google.com/maps/dir/?api=1&destination=" +
                p.latitude +
                "," +
                p.longitude
              }
            >
              Directions · {d.approx ? "Approximate" : "Exact"} ·{" "}
              {p.location_verified ? "Verified" : "Seller marked"}
            </a>
          </>
        )}
        <h3>
          {p.name} · {p.agent === "true" ? "Agent" : "Owner"} ·{" "}
          {p.phone_verified ? "Account phone verified" : "Phone unverified"}
        </h3>
        {c ? (
          <div className="row">
            <a
              className="primary"
              href={"tel:+91" + c.phone}
              onClick={() => track("call")}
            >
              <Phone size={16} /> {c.phone}
            </a>
            <Action run={() => copy(c.phone)}>Copy phone</Action>
            {c.whatsapp && (
              <>
                <a
                  className="outline"
                  href={whatsapp(c.whatsapp)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track("whatsapp")}
                >
                  WhatsApp
                </a>
                <Action run={() => copy(c.whatsapp)}>Copy WhatsApp</Action>
              </>
            )}
          </div>
        ) : !user ? (
          <button onClick={login}>Sign in to check contact access</button>
        ) : (
          "Seller contact is private"
        )}
        {p.mine ? (
          <>
            <small>
              Views {p.stats?.view || 0} · Favorites {p.favorites} · WhatsApp{" "}
              {p.stats?.whatsapp || 0} · Calls {p.stats?.call || 0}
            </small>
            <Action
              run={async () => {
                if (confirm("Remove this property from the marketplace?")) {
                  await api("/properties/" + p.id, {}, "DELETE");
                  close();
                  reload();
                }
              }}
            >
              Remove listing
            </Action>
          </>
        ) : (
          <Report id={p.id} />
        )}
      </div>
    </Modal>
  );
}
export default function Market({ route }: { route: string }) {
  const { user, login, lang, toast, go } = useApp(),
    t = useT();
  const [tab, setTab] = useState("browse"),
    [mode, setMode] = useState(""),
    [view, display] = useState(0),
    [filters, filter] = useState<Data>({}),
    [text, set] = useState(""),
    [page, move] = useState(0),
    [compare, add] = useState<Data[]>([]);
  const id = route.split("/")[1];
  const { data, status, reload } = useLoad<Data[]>(
    "/properties?" +
      new URLSearchParams(
        id ? { id } : { ...filters, scope: tab, page: String(page) },
      ),
    [],
  );
  const apply = (f: Data) => {
    move(0);
    filter(f);
    set(f.q || "");
  };
  const open = (p: Data) => go("market/" + p.id);
  const select = (k: string) => {
    if (!user && ["mine", "saved", "history", "alerts"].includes(k))
      return login();
    setTab(k);
    apply({});
  };
  const tabs = {
    browse: t("Explore", "खोजें"),
    saved: t("Saved", "पसंदीदा"),
    history: t("Recently viewed", "हाल में देखी गई"),
    mine: t("My listings", "मेरी संपत्तियाँ"),
    Requirement: t("Buyer needs", "खरीदारों की ज़रूरतें"),
    Question: t("Community", "समुदाय"),
    alerts: t("Alerts", "सूचनाएँ"),
    ...(user?.admin && { admin: "Admin" }),
  };
  const Voice =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  function speak() {
    const s = new Voice();
    s.lang = lang === "hi" ? "hi-IN" : "en-IN";
    s.onresult = (e: any) => set(e.results[0][0].transcript);
    s.onerror = () => toast("Voice search unavailable");
    s.start();
  }
  return (
    <main className="page stack">
      <div className="row spread">
        <h1>{t("Property Marketplace", "प्रॉपर्टी मार्केटप्लेस")}</h1>
        <button
          className="primary"
          onClick={() => (user ? setMode("add") : login())}
        >
          <Plus size={18} />
          {t("List property", "संपत्ति जोड़ें")}
        </button>
      </div>
      <div className="tabs">
        {Object.entries(tabs).map(([k, v]) => (
          <button
            className={tab === k ? "active" : ""}
            key={k}
            onClick={() => select(k)}
          >
            {v}
          </button>
        ))}
      </div>
      {tab === "admin" ? (
        <Admin />
      ) : tab === "alerts" ? (
        <Saved
          apply={(f) => {
            select("browse");
            apply(f);
          }}
        />
      ) : ["Question", "Requirement"].includes(tab) ? (
        <Board key={tab} kind={tab} />
      ) : (
        <>
          <div className="panel stack">
            <form
              className="search"
              onSubmit={(e) => {
                e.preventDefault();
                apply({
                  ...filters,
                  ...parseSearch(text),
                  q: parseSearch(text).q || "",
                });
              }}
            >
              <Search size={20} />
              <input
                type="search"
                value={text}
                onChange={(e) => set(e.target.value)}
                placeholder={t(
                  "Try “150 Gaj residential plot under 10 lakh”",
                  "जैसे “मेरठ में 150 गज का प्लॉट 10 लाख तक”",
                )}
              />
              {Voice && (
                <button type="button" aria-label="Voice search" onClick={speak}>
                  <Mic size={20} />
                </button>
              )}
              <button
                type="button"
                className="outline"
                onClick={() => setMode("filters")}
              >
                <SlidersHorizontal size={17} />
                {t("Filters", "फ़िल्टर")}
              </button>
              <button className="primary">{t("Search", "खोजें")}</button>
            </form>
            <div className="row">
              {Object.entries(clean(filters)).map(([k, v]) => (
                <button
                  className="chip"
                  key={k}
                  onClick={() => {
                    const f = { ...filters };
                    delete f[k];
                    apply(f);
                  }}
                >
                  {k} · {String(v)} ×
                </button>
              ))}
              {!!Object.keys(filters).length && (
                <button onClick={() => apply({})}>Clear all</button>
              )}
              <Action
                run={async () => {
                  if (!user) return login();
                  await api("/searches", clean(filters));
                  toast("Search saved");
                }}
              >
                {t("Save search", "खोज सहेजें")}
              </Action>
            </div>
          </div>
          <div className="row spread">
            <div className="row">
              {[LayoutGrid, List, MapIcon].map((Icon, i) => (
                <button
                  key={i}
                  aria-label={["Grid", "List", "Map"][i]}
                  className={view === i ? "primary" : "outline"}
                  onClick={() => display(i)}
                >
                  <Icon size={17} />
                </button>
              ))}
            </div>
            {compare.length > 0 && (
              <button onClick={() => setMode("compare")}>
                Compare ({compare.length}/4)
              </button>
            )}
            <label>
              <select
                aria-label="Sort"
                value={filters.sort || sorts[0]}
                onChange={(e) => apply({ ...filters, sort: e.target.value })}
              >
                {sorts.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          {status}
          {!status && !data.length && (
            <div className="panel empty">
              <LandPlot size={42} />
              <h2>{t("No properties found", "कोई संपत्ति नहीं मिली")}</h2>
              <p>
                {t(
                  "Change your filters or publish a property here.",
                  "फ़िल्टर बदलें या संपत्ति प्रकाशित करें।",
                )}
              </p>
            </div>
          )}
          {!status && view === 2 && <Geo items={data} select={open} />}
          {view !== 2 && (
            <div className={view === 0 ? "cards" : "stack"}>
              {data.map((p) => (
                <article
                  key={p.id}
                  className={"panel listing " + (view ? "horizontal" : "")}
                >
                  <div className="cover">
                    {p.media.filter((m: Data) => !m.private).length ? (
                      <Media m={p.media.find((m: Data) => !m.private)} />
                    ) : (
                      <LandPlot size={44} />
                    )}
                  </div>
                  <div className="stack">
                    <div className="row spread">
                      <span className="chip">{p.category}</span>
                      <Action
                        aria-label="Favorite"
                        run={async () => {
                          if (!user) return login();
                          await api("/event", {
                            id: p.id,
                            kind: p.saved ? "remove" : "favorite",
                          });
                          reload();
                        }}
                      >
                        <Heart
                          size={19}
                          fill={p.saved ? "currentColor" : "none"}
                        />
                      </Action>
                    </div>
                    <button className="left" onClick={() => open(p)}>
                      <h2>{p.title}</h2>
                    </button>
                    <div>
                      {p.city} · {fmt(p.area / 9)} Gaj · {money(p.price / 100)}
                    </div>
                    <div className="row spread">
                      <button onClick={() => open(p)}>
                        {t("View details", "विवरण देखें")} →
                      </button>
                      <Field
                        name="compare"
                        label="Compare"
                        type="checkbox"
                        checked={compare.some((r) => r.id === p.id)}
                        onChange={(e: any) =>
                          e.target.checked
                            ? compare.length < 4
                              ? add([...compare, p])
                              : toast("Compare up to four")
                            : add(compare.filter((r) => r.id !== p.id))
                        }
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          <div className="row">
            {page > 0 && (
              <button onClick={() => move(page - 1)}>Previous</button>
            )}
            {data.length === 24 && (
              <button onClick={() => move(page + 1)}>Next</button>
            )}
          </div>
        </>
      )}
      {mode === "filters" && (
        <Filters filters={filters} apply={apply} close={() => setMode("")} />
      )}
      {mode === "add" && (
        <Listing
          close={() => setMode("")}
          done={() => {
            setMode("");
            select("mine");
            reload();
          }}
        />
      )}
      {mode === "compare" && (
        <Modal wide title="Compare properties" close={() => setMode("")}>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th />{" "}
                  {compare.map((p) => (
                    <th key={p.id}>{p.title}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.keys(specs(compare[0])).map((k) => (
                  <tr key={k}>
                    <th>{k}</th>
                    {compare.map((p) => (
                      <td key={p.id}>{(specs(p) as Data)[k]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            onClick={() => {
              add([]);
              setMode("");
            }}
          >
            Clear comparison
          </button>
        </Modal>
      )}
      {id && !status && data[0]?.id === id && (
        <Detail p={data[0]} close={() => go("market")} reload={reload} />
      )}
      {id && !status && !data.length && (
        <button onClick={() => go("market")}>Back to marketplace</button>
      )}
    </main>
  );
}
