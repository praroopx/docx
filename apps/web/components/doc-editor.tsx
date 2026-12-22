"use client";
import { type DocSummary, extensions, TITLE_MAX } from "@docx/editor";
import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider";
import { Collaboration } from "@tiptap/extension-collaboration";
import { CollaborationCaret } from "@tiptap/extension-collaboration-caret";
import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowLeft, Check, CloudOff, Eye, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { api, messageOf } from "@/lib/api";
import { SharePanel } from "./share-panel";
import { Toolbar } from "./toolbar";
import { useWorkspace } from "./workspace";

const COLLAB_URL = process.env.NEXT_PUBLIC_COLLAB_URL ?? "ws://localhost:4000/collab";

type Person = { id: string; name: string; color: string };
type Status = "connecting" | "offline" | "saving" | "synced";

function useConnection(id: string, onAccessChanged: () => void, onTitle: (title: string) => void) {
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const callbacks = useRef({ onAccessChanged, onTitle });
  callbacks.current = { onAccessChanged, onTitle };

  useEffect(() => {
    const socket = new HocuspocusProviderWebsocket({ url: COLLAB_URL });
    const next = new HocuspocusProvider({
      websocketProvider: socket,
      name: id,
      document: new Y.Doc(),
      // Tickets last a minute, so every reconnect asks for a new one.
      token: async () => (await api<{ ticket: string }>("POST", `/docs/${id}/ticket`)).ticket,
      onSynced: () => { setLoaded(true); setOnline(true); },
      onStatus: ({ status }) => { if (status === "disconnected") setOnline(false); },
      onUnsyncedChanges: ({ number }) => setPending(number > 0),
      onClose: ({ event }) => { if (event.reason === "access-changed") callbacks.current.onAccessChanged(); },
      onAuthenticationFailed: () => callbacks.current.onAccessChanged(),
      onStateless: ({ payload }) => {
        const message = JSON.parse(payload);
        if (message.type === "title") callbacks.current.onTitle(message.title);
      },
    });
    next.attach();
    setProvider(next);
    return () => { next.destroy(); socket.destroy(); };
  }, [id]);

  const status: Status = online === null ? "connecting" : !online ? "offline" : pending ? "saving" : "synced";
  return { provider, loaded, status };
}

export function DocEditor({ doc, onAccessChanged }: { doc: DocSummary; onAccessChanged(): void }) {
  const { refresh } = useWorkspace();
  const [title, setTitle] = useState(doc.title);
  const { provider, loaded, status } = useConnection(doc.id, onAccessChanged, (next) => { setTitle(next); void refresh(); });

  return (
    <main className="main">
      {provider && loaded ? (
        <Editing doc={doc} provider={provider} status={status} title={title} setTitle={setTitle} />
      ) : (
        <>
          <header className="bar"><strong className="title">{title}</strong><StatusLabel status={status} /></header>
          <div className="page skeleton" aria-label="Loading document"><i /><i /><i /><i /></div>
        </>
      )}
    </main>
  );
}

function Editing({ doc, provider, status, title, setTitle }: { doc: DocSummary; provider: HocuspocusProvider; status: Status; title: string; setTitle(t: string): void }) {
  const { me } = useWorkspace();
  const canEdit = doc.role !== "viewer";
  const people = usePeople(provider);
  const editor = useEditor({
    immediatelyRender: false,
    editable: canEdit,
    autofocus: canEdit ? "end" : false,
    editorProps: { attributes: { class: "page", "aria-label": "Document text", role: "textbox", "aria-multiline": "true" } },
    extensions: [
      ...extensions,
      Collaboration.configure({ document: provider.document }),
      CollaborationCaret.configure({
        provider,
        user: { id: me.id, name: me.name, color: me.color },
        render: renderCaret,
        selectionRender: (user) => ({ class: "sel", style: `--c:${safeColor(user.color)}` }),
      }),
    ],
  });

  return (
    <>
      <header className="bar">
        <Link className="icon only-phone" href="/docs" aria-label="Back to documents"><ArrowLeft /></Link>
        <Title doc={doc} title={title} setTitle={setTitle} readOnly={!canEdit} />
        <StatusLabel status={status} />
        {!canEdit && <span className="badge"><Eye />View only</span>}
        <div className="people">
          {people.map((person) => (
            <button key={person.id} className="av" style={{ background: person.color }} onClick={() => jumpTo(person.id)}
              title={person.id === me.id ? `${person.name} (you)` : `Go to ${person.name}`} aria-label={person.id === me.id ? `${person.name} (you)` : `Go to ${person.name}`}>
              {person.name[0]?.toUpperCase()}
            </button>
          ))}
        </div>
        {doc.role === "owner" ? <SharePanel id={doc.id} /> : <span className="by">Shared by {doc.owner.name.split(" ")[0]}</span>}
      </header>
      {editor && canEdit && <Toolbar editor={editor} />}
      <EditorContent editor={editor} className="surface" />
    </>
  );
}

function Title({ doc, title, setTitle, readOnly }: { doc: DocSummary; title: string; setTitle(t: string): void; readOnly: boolean }) {
  const { notify, refresh } = useWorkspace();
  const [draft, setDraft] = useState(title);
  useEffect(() => setDraft(title), [title]);
  if (readOnly) return <strong className="title">{title}</strong>;

  async function save() {
    const next = draft.trim();
    if (!next || next === title) return setDraft(title);
    try {
      await api("PATCH", `/docs/${doc.id}`, { title: next });
      setTitle(next);
      void refresh();
    } catch (error) {
      setDraft(title);
      notify(messageOf(error));
    }
  }
  return (
    <span className="title edit" data-value={draft}>
      <input
        size={1} value={draft} maxLength={TITLE_MAX} aria-label="Document name" onChange={(e) => setDraft(e.target.value)} onBlur={save}
        onFocus={(e) => title === "Untitled" && e.target.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setDraft(title);
        }}
      />
    </span>
  );
}

function StatusLabel({ status }: { status: Status }) {
  const label = {
    connecting: <><RefreshCw />Connecting</>,
    offline: <><CloudOff />Offline. Keep this tab open and your edits will sync.</>,
    saving: <><RefreshCw />Saving</>,
    synced: <><Check />Synced</>,
  }[status];
  return <span className="status" role="status" data-status={status}>{label}</span>;
}

/** Everyone with the document open, once each, however many tabs they have. */
function usePeople(provider: HocuspocusProvider) {
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => {
    const awareness = provider.awareness!;
    const update = () => {
      const seen = new Map<string, Person>();
      for (const { user } of awareness.getStates().values()) {
        if (user?.id) seen.set(user.id, { id: String(user.id), name: String(user.name), color: safeColor(user.color) });
      }
      setPeople([...seen.values()].sort((a, b) => a.name.localeCompare(b.name)));
    };
    update();
    awareness.on("change", update);
    return () => awareness.off("change", update);
  }, [provider]);
  return people;
}

// Names and colours arrive from other browsers, so they are never trusted as markup or CSS.
const safeColor = (color: unknown) => (/^#[0-9a-f]{6}$/i.test(String(color)) ? String(color) : "#55635c");

function renderCaret(user: Record<string, unknown>) {
  const caret = document.createElement("span");
  caret.className = "caret";
  caret.dataset.person = String(user.id);
  caret.style.setProperty("--c", safeColor(user.color));
  const name = document.createElement("b");
  name.textContent = String(user.name).split(" ")[0]!;
  caret.append(name);
  return caret;
}

function jumpTo(personId: string) {
  const caret = document.querySelector<HTMLElement>(`.caret[data-person="${CSS.escape(personId)}"]`);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  caret?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  const name = caret?.firstElementChild;
  name?.replaceWith(name.cloneNode(true));
}
