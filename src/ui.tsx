import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
  type FormEvent,
} from "react";
import { localize } from "./hindi";
import { X, LoaderCircle } from "lucide-react";
export type Data = Record<string, any>;
export type User = {
  id: string;
  name: string;
  email: string;
  phone: string;
  admin: boolean;
  profile: Data;
  phone_verified: boolean;
};
export const Context = createContext({
  user: null as User | null,
  setUser: (u: User | null) => {},
  lang: "en",
  login: () => {},
  toast: (s: string) => {},
  go: (s: string) => {},
});
export const useApp = () => useContext(Context);
export const useT = () => {
  const { lang } = useApp();
  return (en: string, hi: string) => (lang === "hi" ? hi : en);
};
export async function api(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  key?: string,
) {
  const form = body instanceof FormData;
  const res = await fetch("/api" + path, {
    method,
    headers: {
      "X-Zameen": "1",
      ...(!form &&
        body !== undefined && { "Content-Type": "application/json" }),
      ...(key && { "Idempotency-Key": key }),
    },
    body: form ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("session-ended"));
    throw Error(
      localize(
        data?.error || "Request failed (" + res.status + ")",
        document.documentElement.lang,
      ),
    );
  }
  return data;
}
export function useLoad<T>(url: string, empty: T) {
  const [data, set] = useState<T>(empty),
    [busy, loading] = useState(true),
    [error, fail] = useState(""),
    [tick, bump] = useState(0);
  useEffect(() => {
    let current = true;
    loading(true);
    fail("");
    api(url)
      .then((v) => {
        if (current) set(v);
      })
      .catch((e) => {
        if (current) fail(e.message);
      })
      .finally(() => {
        if (current) loading(false);
      });
    return () => {
      current = false;
    };
  }, [url, tick]);
  const reload = () => bump((i) => i + 1);
  return {
    data,
    set,
    busy,
    reload,
    status: error ? (
      <p className="error" role="alert">
        {error} <button onClick={reload}>↻ Retry</button>
      </p>
    ) : busy ? (
      <LoaderCircle className="spin" aria-label="Loading" />
    ) : null,
  };
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="row spread">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function Form({
  submit,
  children,
  className = "stack",
}: {
  submit: (d: Data, f: HTMLFormElement) => Promise<unknown>;
  children: ReactNode;
  className?: string;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    fail("");
    set(true);
    const f = e.currentTarget;
    try {
      await submit(Object.fromEntries(new FormData(f)), f);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <form className={className} onSubmit={send}>
      <fieldset disabled={busy}>{children}</fieldset>
      {busy && <LoaderCircle className="spin" />}
      {error && (
        <p role="alert" className="error">
          {localize(error, document.documentElement.lang)}
        </p>
      )}
    </form>
  );
}
export function Field({
  label,
  name,
  type = "text",
  options,
  required = false,
  ...props
}: {
  label: string;
  name: string;
  type?: string;
  options?: readonly string[];
  required?: boolean;
  [k: string]: any;
}) {
  const { lang } = useApp();
  label = localize(label, lang);
  return (
    <label className={type === "checkbox" ? "check" : ""}>
      {type !== "checkbox" && label}
      {options ? (
        <select name={name} required={required} {...props}>
          {options.map((x) => (
            <option key={x} value={x}>
              {localize(x, lang) || "—"}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea name={name} required={required} {...props} />
      ) : (
        <input type={type} name={name} required={required} {...props} />
      )}
      {type === "checkbox" && label}
    </label>
  );
}
export const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
export const fmt = (n: number) =>
  Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export function Action({
  run,
  children,
  ...props
}: {
  run: () => Promise<unknown>;
  children: ReactNode;
  [k: string]: any;
}) {
  const { toast } = useApp(),
    [busy, set] = useState(false);
  return (
    <button
      type="button"
      {...props}
      disabled={busy || props.disabled}
      onClick={async () => {
        set(true);
        try {
          await run();
        } catch (e) {
          toast((e as Error).message);
        } finally {
          set(false);
        }
      }}
    >
      {busy ? <LoaderCircle className="spin" /> : children}
    </button>
  );
}
