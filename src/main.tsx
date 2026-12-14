import { useState, useEffect, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ChevronDown,
  Globe2,
  Moon,
  Sun,
  Monitor,
  House,
  Map as MapIcon,
  Check,
  Sunrise,
  LoaderCircle,
  UserRound,
  ArrowLeftRight,
} from "lucide-react";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/inter/index.css";
import "@fontsource/noto-sans-devanagari/devanagari-500.css";
import "./style.css";
import { localize } from "./hindi";
import {
  Context,
  useApp,
  useT,
  api,
  Modal,
  Form,
  Field,
  Action,
  useLoad,
  type User,
  type Data,
} from "./ui";
function Workspace({ route }: { route: string }) {
  const { user, login } = useApp(),
    t = useT();
  if (route.startsWith("market"))
    return <Market key={user?.id} route={route} />;
  if (!user)
    return (
      <main className="page">
        <div className="panel stack gate">
          <img src="/colony.webp" alt="" />
          <h1>{t("Colony Planner", "कॉलोनी प्लानर")}</h1>
          <p>
            {t(
              "Sign in to create a colony or open your private projects.",
              "कॉलोनी बनाने या अपने प्रोजेक्ट खोलने के लिए लॉग इन करें।",
            )}
          </p>
          <button className="primary" onClick={login}>
            {t("Log in", "लॉग इन")}
          </button>
        </div>
      </main>
    );
  return <Planner key={user.id} route={route} />;
}
const Market = lazy(() => import("./Market"));
const Planner = lazy(() => import("./Planner"));
const pref = (k: string, d: string) => localStorage.getItem(k) || d;
function Welcome() {
  const { go } = useApp(),
    t = useT();
  const [remember, set] = useState(!!localStorage.start);
  function open(route: string) {
    if (remember) localStorage.start = route;
    else localStorage.removeItem("start");
    go(route);
  }
  const choices = [
    {
      route: "market",
      image: "property",
      icon: House,
      label: t("Buy / Sell Property", "संपत्ति खरीदें / बेचें"),
      title: t("Find Your Perfect Property", "अपनी पसंद की प्रॉपर्टी खोजें"),
      desc: t(
        "Discover land, residential plots, shops and commercial properties.",
        "ज़मीन, आवासीय प्लॉट, दुकानें और व्यावसायिक संपत्तियाँ खोजें।",
      ),
      cta: t("Explore Marketplace", "मार्केटप्लेस देखें"),
    },
    {
      route: "planner",
      image: "colony",
      icon: MapIcon,
      label: t("Colony Planner", "कॉलोनी प्लानर"),
      title: t(
        "Design Your Colony. Manage Your Partners.",
        "कॉलोनी डिज़ाइन करें। पार्टनर संभालें।",
      ),
      desc: t(
        "Create digital colony maps, optimize plots and manage bookings together.",
        "डिजिटल नक्शे बनाएँ, प्लॉट व्यवस्थित करें और साथ में बुकिंग संभालें।",
      ),
      cta: t("Open Colony Planner", "कॉलोनी प्लानर खोलें"),
    },
  ];
  return (
    <main className="welcome">
      <div className="contours" aria-hidden="true">
        {[0, 1].map((n) => (
          <svg key={n} viewBox="0 0 450 800" preserveAspectRatio="none">
            {Array.from({ length: 24 }, (_, i) => (
              <path
                key={i}
                transform={"translate(" + -i * 14 + " " + -i * 8 + ")"}
                d="M365 -60 C290 12 430 103 298 164 S195 197 165 279 S22 323 70 423 S272 493 194 641 S358 785 237 1040"
              />
            ))}
          </svg>
        ))}
      </div>
      <div className="intro">
        <div className="sunrise">
          <Sunrise size={32} strokeWidth={1.6} />
        </div>
        <h1>
          {t("Welcome to ", "")}
          <span>
            Zameen<b>360</b>
          </span>
          {t("", " में आपका स्वागत है")}
        </h1>
        <p>
          {t(
            "Choose how you’d like to get started.",
            "चुनें कि आप कैसे शुरुआत करना चाहते हैं।",
          )}
        </p>
      </div>
      <div className="choices">
        {choices.map((c) => (
          <a
            className={"choice " + c.route}
            key={c.route}
            href={"#" + c.route}
            onClick={(e) => {
              e.preventDefault();
              open(c.route);
            }}
          >
            <img
              src={"/" + c.image + ".webp"}
              alt=""
              width="1280"
              height="558"
              fetchPriority="high"
            />
            <div className="copy">
              <div className="eyebrow">
                <span>
                  <c.icon size={22} />
                </span>
                {c.label}
              </div>
              <h2>{c.title}</h2>
              <p>{c.desc}</p>
              <div className="cta">
                {c.cta}
                <ArrowRight size={19} />
              </div>
            </div>
          </a>
        ))}
      </div>
      <label className="remember">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => {
            set(e.target.checked);
            if (!e.target.checked) localStorage.removeItem("start");
          }}
        />
        {t("Remember my choice on this device", "इस डिवाइस पर मेरी पसंद याद रखें")}
      </label>
    </main>
  );
}
function Account({
  mode,
  open,
  close,
}: {
  mode: string;
  open: (s: string) => void;
  close: () => void;
}) {
  const { setUser, user, toast } = useApp(),
    t = useT();
  const reg = mode === "register",
    reset = mode === "reset";
  const [login, set] = useState("");
  const needsCode = reset || (reg && /^\d/.test(login));
  const sessions = useLoad<Data[]>(user ? "/sessions" : "/me", []);
  const title = user
    ? t("My account", "मेरा खाता")
    : reg
      ? t("Create account", "खाता बनाएँ")
      : reset
        ? t("Reset password", "पासवर्ड बदलें")
        : t("Log in", "लॉग इन");
  return (
    <Modal title={title} close={close}>
      {user ? (
        <>
          <p>
            {user.email || user.phone} ·{" "}
            {user.phone_verified ? "Phone verified" : "Phone unverified"}
          </p>
          <Form
            submit={async ({ name, ...d }) => {
              setUser(
                await api(
                  "/me",
                  { name, profile: { ...d, agent: !!d.agent } },
                  "PUT",
                ),
              );
              toast(t("Profile saved", "प्रोफ़ाइल सहेजी गई"));
              close();
            }}
          >
            <Field
              name="name"
              label={t("Full name", "पूरा नाम")}
              required
              defaultValue={user.name}
            />
            <div className="fields">
              {["state", "district", "city", "whatsapp"].map((k, i) => (
                <Field
                  key={k}
                  name={k}
                  label={t(
                    ["State", "District", "City or village", "WhatsApp"][i],
                    ["राज्य", "ज़िला", "शहर या गाँव", "व्हाट्सऐप"][i],
                  )}
                  defaultValue={user.profile[k]}
                />
              ))}
            </div>
            <Field
              name="agent"
              type="checkbox"
              label={t("I am an agent", "मैं एजेंट हूँ")}
              defaultChecked={user.profile.agent}
            />
            <button className="primary">{t("Save profile", "सहेजें")}</button>
          </Form>
          <p>
            {sessions.data?.length} {t("active session(s)", "सक्रिय सत्र")}
          </p>
          <div className="row">
            <Action
              className="outline"
              run={async () => {
                await api("/sessions", {});
                sessions.reload();
              }}
            >
              Log out other devices
            </Action>
            <Action
              className="outline"
              run={async () => {
                await api("/logout", {});
                setUser(null);
                close();
              }}
            >
              {t("Log out", "लॉग आउट")}
            </Action>
          </div>
          <details>
            <summary>Delete account</summary>
            <Form
              submit={async (d) => {
                if (
                  confirm(
                    "Permanently delete your account and remove listings?",
                  )
                ) {
                  await api("/me", d, "DELETE");
                  setUser(null);
                  close();
                }
              }}
            >
              <Field
                name="password"
                label="Password"
                type="password"
                required
              />
              <button className="error">Permanently delete account</button>
            </Form>
          </details>
        </>
      ) : (
        <>
          <Form
            submit={async (d) => {
              setUser(await api("/auth/" + mode, d));
              close();
            }}
          >
            {reg && (
              <Field
                name="name"
                label={t("Full name", "पूरा नाम")}
                required
                autoComplete="name"
              />
            )}
            <Field
              name="login"
              label={t("Email or mobile number", "ईमेल या मोबाइल नंबर")}
              value={login}
              onChange={(e: any) => set(e.target.value.trim())}
              required
              autoComplete="username"
            />
            {needsCode && (
              <>
                <Action
                  className="outline"
                  run={async () => {
                    await api("/auth/code", { login });
                    toast("Code sent");
                  }}
                >
                  {t("Send code", "कोड भेजें")}
                </Action>
                <Field
                  name="code"
                  label={t("One-time code", "ओटीपी")}
                  required
                />
              </>
            )}
            <Field
              name="password"
              label={
                reset
                  ? t("New password", "नया पासवर्ड")
                  : t("Password", "पासवर्ड")
              }
              type="password"
              placeholder={t("10 or more characters", "कम से कम 10 अक्षर")}
              minLength={10}
              required
              autoComplete={reg || reset ? "new-password" : "current-password"}
            />
            <button className="primary">
              {title}
              <ArrowRight size={18} />
            </button>
          </Form>
          <div className="row spread small">
            {!reg && !reset && (
              <button onClick={() => open("reset")}>
                {t("Forgot password?", "पासवर्ड भूल गए?")}
              </button>
            )}
            <button onClick={() => open(reg || reset ? "login" : "register")}>
              {reg || reset
                ? t("Log in", "लॉग इन")
                : t("Create account", "खाता बनाएँ")}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
function App() {
  const [lang, language] = useState(pref("lang", "en")),
    [theme, setTheme] = useState(pref("theme", "system")),
    [menu, toggle] = useState(""),
    [mode, open] = useState(""),
    [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false),
    [msg, toast] = useState(""),
    [offline, network] = useState(!navigator.onLine);
  const [route, setRoute] = useState(
    location.hash.slice(1) || pref("start", "home"),
  );
  const go = (s: string) => {
    location.hash = s;
    setRoute(s);
    scrollTo(0, 0);
  };
  const t = (a: string, b: string) => (lang === "hi" ? b : a);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang;
    localStorage.theme = theme;
    localStorage.lang = lang;
  }, [theme, lang]);
  useEffect(() => {
    const h = () => {
        setRoute(location.hash.slice(1) || "home");
        scrollTo(0, 0);
      },
      n = () => network(!navigator.onLine);
    window.addEventListener("session-ended", () => {
      setUser(null);
      open("login");
    });
    window.addEventListener("hashchange", h);
    window.addEventListener("online", n);
    window.addEventListener("offline", n);
    api("/me")
      .then(setUser)
      .catch((e) => toast(e.message))
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (msg) {
      const id = setTimeout(() => toast(""), 4800);
      return () => clearTimeout(id);
    }
  }, [msg]);
  const home = route === "home",
    market = route.startsWith("market");

  return (
    <Context.Provider
      value={{ lang, user, setUser, go, toast, login: () => open("login") }}
    >
      <div
        onClick={() => toggle("")}
        onKeyDown={(e) => {
          if (e.key === "Escape") toggle("");
        }}
      >
        <header>
          <div className="bar">
            <a className="brand" href="#home" onClick={() => go("home")}>
              <img src="/mark.svg" alt="" />
              Zameen<b>360</b>
            </a>
            <nav>
              {!home && (
                <button
                  aria-label={market ? "Colony Planner" : "Marketplace"}
                  className="switch"
                  onClick={() => go(market ? "planner" : "market")}
                >
                  <ArrowLeftRight size={17} />
                  <span>
                    {market
                      ? t("Colony Planner", "प्लानर")
                      : t("Marketplace", "मार्केटप्लेस")}
                  </span>
                </button>
              )}
              {["lang", "theme"].map((m) => (
                <div key={m} className="drop">
                  <button
                    className={m === "theme" ? "icon" : "language"}
                    aria-label={m === "theme" ? "Theme" : "Language"}
                    aria-expanded={menu === m}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(menu === m ? "" : m);
                    }}
                  >
                    {m === "theme" ? (
                      theme === "dark" ? (
                        <Sun size={21} />
                      ) : (
                        <Moon size={21} />
                      )
                    ) : (
                      <>
                        <Globe2 size={19} />
                        <span>{t("English", "हिन्दी")}</span>
                        <ChevronDown size={15} />
                      </>
                    )}
                  </button>
                  {menu === m && (
                    <div className="popup">
                      {(m === "lang"
                        ? ["en", "hi"]
                        : ["light", "dark", "system"]
                      ).map((v, i) => {
                        const Icon = [Sun, Moon, Monitor][i];
                        return (
                          <button
                            key={v}
                            onClick={() =>
                              m === "lang" ? language(v) : setTheme(v)
                            }
                          >
                            {m === "theme" && <Icon size={17} />}
                            {m === "lang"
                              ? ["English", "हिन्दी"][i]
                              : [
                                  t("Light", "हल्का"),
                                  t("Dark", "गहरा"),
                                  t("System", "सिस्टम"),
                                ][i]}
                            {[theme, lang].includes(v) && <Check size={16} />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
              <i />
              {user ? (
                <button className="primary" onClick={() => open("account")}>
                  <UserRound size={18} />
                  {user.name.split(" ")[0].slice(0, 14)}
                </button>
              ) : (
                <>
                  <button className="login" onClick={() => open("login")}>
                    {t("Log in", "लॉग इन")}
                  </button>
                  <button
                    className="primary register"
                    onClick={() => open("register")}
                  >
                    {t("Sign up", "खाता बनाएँ")}
                  </button>
                </>
              )}
            </nav>
          </div>
        </header>
        {offline && (
          <div role="alert" className="error">
            You are offline. Changes require a connection.
          </div>
        )}
        <Suspense fallback={<LoaderCircle className="spin" />}>
          {home ? (
            <Welcome />
          ) : !ready ? (
            <LoaderCircle className="spin" />
          ) : (
            <Workspace route={route} />
          )}
        </Suspense>
        {mode && <Account mode={mode} open={open} close={() => open("")} />}
        {msg && (
          <div className="toast" role="status" onClick={() => toast("")}>
            {localize(msg, lang)}
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
import "./market.css";
