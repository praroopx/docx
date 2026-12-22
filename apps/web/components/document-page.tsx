"use client";
import type { DocSummary } from "@docx/editor";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api, messageOf } from "@/lib/api";
import { DocEditor } from "./doc-editor";
import { ROLE_LABEL, useWorkspace } from "./workspace";

/** Loads the document and its role, and reloads both when the server says access changed. */
export function DocumentPage({ id }: { id: string }) {
  const { notify, refresh } = useWorkspace();
  const [doc, setDoc] = useState<DocSummary | null>(null);
  const [session, setSession] = useState(0);
  const [problem, setProblem] = useState<{ title: string; detail: string } | null>(null);

  const load = useCallback(async () => {
    setProblem(null);
    try {
      const next = await api<DocSummary>("GET", `/docs/${id}`);
      setDoc(next);
      setSession((n) => n + 1);
      return next;
    } catch (error) {
      const missing = error instanceof ApiError && error.status === 404;
      setProblem({
        title: missing ? "You do not have access to this document" : "We could not open this document",
        detail: missing ? "It may have been unshared, or the link may be wrong. Ask the owner to share it with you." : messageOf(error),
      });
      return null;
    }
  }, [id]);

  useEffect(() => void load(), [load]);

  const accessChanged = useCallback(async () => {
    const next = await load();
    void refresh();
    if (next) notify(`Your access changed. You are now: ${ROLE_LABEL[next.role]}.`);
  }, [load, notify, refresh]);

  if (problem) {
    return (
      <main className="main notice">
        <h1>{problem.title}</h1>
        <p>{problem.detail}</p>
        <div className="row">
          <button className="btn quiet" onClick={load}>Try again</button>
          <Link className="btn primary" href="/docs">Go to documents</Link>
        </div>
      </main>
    );
  }
  if (!doc) return <main className="main"><div className="page skeleton" aria-label="Loading document"><i /><i /><i /><i /></div></main>;
  // A new session gets a fresh editor, so edits the server refused never stay on screen.
  return <DocEditor key={session} doc={doc} onAccessChanged={accessChanged} />;
}
