"use client";
import { type DocSummary, IMPORT_TYPES, type User } from "@docx/editor";
import { FileText, LogOut, Plus, Search, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ApiError, api, messageOf, MOD } from "@/lib/api";
import { Avatar } from "./avatar";
import { Finder } from "./finder";
import { Shortcuts } from "./shortcuts";

type WorkspaceState = {
  me: User;
  docs: DocSummary[] | null;
  busy: boolean;
  refresh(): Promise<void>;
  create(): Promise<void>;
  importFile(file: File): Promise<void>;
  chooseFile(): void;
  logOut(): Promise<void>;
  notify(message: string): void;
  showShortcuts(): void;
};
const Context = createContext<WorkspaceState | null>(null);
export const useWorkspace = () => useContext(Context)!;

export const ROLE_LABEL = { owner: "Owner", editor: "Editor", viewer: "Viewer" } as const;

export function Workspace({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState<User | null>(null);
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [finding, setFinding] = useState(false);
  const [helping, setHelping] = useState(false);
  const [toast, setToast] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      setDocs(await api<DocSummary[]>("GET", "/docs"));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) router.replace("/login");
    }
  }, [router]);

  const start = useCallback(async () => {
    setFailure("");
    try {
      setMe(await api<User>("GET", "/me"));
      await refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) router.replace("/login");
      else setFailure(messageOf(error));
    }
  }, [refresh, router]);

  useEffect(() => void start(), [start]);

  // Picks up documents that other people share while this tab is open.
  useEffect(() => {
    const check = () => document.visibilityState === "visible" && void refresh();
    const timer = setInterval(check, 20_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const actions: Record<string, () => void> = {
        k: () => setFinding(true),
        "/": () => setHelping(true),
        s: () => setToast("Your changes save by themselves. The label next to the name shows when they are synced."),
      };
      const action = actions[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (failure) {
    return (
      <main className="notice">
        <h1>We could not load your documents</h1>
        <p>{failure}</p>
        <button className="btn primary" onClick={start}>Try again</button>
      </main>
    );
  }
  if (!me) return <main className="notice" aria-busy="true"><p>Opening your documents</p></main>;

  async function open(request: () => Promise<{ id: string }>) {
    if (busy) return;
    setBusy(true);
    try {
      const { id } = await request();
      await refresh();
      router.push(`/docs/${id}`);
    } catch (error) {
      setToast(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  const state: WorkspaceState = {
    me, docs, busy, refresh,
    create: () => open(() => api("POST", "/docs")),
    importFile: (file) => {
      const form = new FormData();
      form.set("file", file);
      return open(() => api("POST", "/docs/import", form));
    },
    chooseFile: () => fileInput.current?.click(),
    async logOut() {
      await api("DELETE", "/session").catch(() => {});
      router.replace("/login");
    },
    notify: setToast,
    showShortcuts: () => setHelping(true),
  };

  const group = (title: string, items: DocSummary[], empty: string) => (
    <nav className="group" aria-label={title}>
      <h2>{title}</h2>
      {items.map((doc) => (
        <Link key={doc.id} className="doc" href={`/docs/${doc.id}`} aria-current={path === `/docs/${doc.id}` ? "page" : undefined}>
          <FileText />
          <span className="t">{doc.title}</span>
          {doc.role !== "owner" && <small>{ROLE_LABEL[doc.role]}</small>}
        </Link>
      ))}
      {docs && !items.length && <p>{empty}</p>}
    </nav>
  );

  return (
    <Context value={state}>
      <div className="app">
        <aside className="side">
          <Link className="brand" href="/docs">Docx</Link>
          <div className="row">
            <button className="btn primary grow" onClick={state.create} disabled={busy}><Plus />New document</button>
            <button className="btn quiet" onClick={state.chooseFile} disabled={busy} aria-label="Import a file" title="Import a .txt, .md, .docx or .pdf file"><Upload /></button>
          </div>
          <button className="search" onClick={() => setFinding(true)}><Search />Find a document<kbd>{MOD}K</kbd></button>
          {group("My documents", docs?.filter((d) => d.role === "owner") ?? [], "Nothing here yet")}
          {group("Shared with me", docs?.filter((d) => d.role !== "owner") ?? [], "Nothing shared with you yet")}
          <div className="me">
            <Avatar {...me} />
            <span className="t" title={me.email}>{me.name}</span>
            <button className="icon" onClick={state.logOut} aria-label="Log out" title="Log out"><LogOut /></button>
          </div>
        </aside>
        {children}
      </div>
      <input
        ref={fileInput} type="file" hidden accept={IMPORT_TYPES.join(",")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void state.importFile(file);
        }}
      />
      {helping && <Shortcuts onClose={() => setHelping(false)} />}
      {finding && <Finder docs={docs ?? []} onClose={() => setFinding(false)} />}
      <div className="toast" role="status">{toast && <p>{toast}</p>}</div>
    </Context>
  );
}
