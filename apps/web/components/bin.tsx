"use client";
import type { BinnedDoc } from "@docx/editor";
import { useEffect, useRef, useState } from "react";
import { api, messageOf, timeAgo } from "@/lib/api";
import { useWorkspace } from "./workspace";

/** The owner's deleted documents. Hidden while empty. */
export function Bin() {
  const { docs, refresh, notify } = useWorkspace();
  const [items, setItems] = useState<BinnedDoc[]>([]);
  const [chosen, setChosen] = useState<BinnedDoc | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useRef<HTMLDialogElement>(null);

  // The document list reloads after every change here, so the bin follows it.
  useEffect(() => void api<BinnedDoc[]>("GET", "/bin").then(setItems, () => {}), [docs]);

  async function run(method: string, path: string, done: string) {
    setBusy(true);
    try {
      await api(method, `/bin/${path}`);
      notify(done);
    } catch (error) {
      notify(messageOf(error));
    } finally {
      confirm.current?.close();
      await refresh();
      setBusy(false);
    }
  }

  return (
    <>
      {items.length > 0 && (
        <section className="list bin">
          <h2>Bin</h2>
          {items.map((doc) => (
            <div key={doc.id} className="item">
              <b>{doc.title}</b>
              <span>Deleted {timeAgo(doc.deletedAt).toLowerCase()}</span>
              <div className="row">
                <button className="btn quiet" disabled={busy} aria-label={`Restore ${doc.title}`} onClick={() => run("POST", `${doc.id}/restore`, `"${doc.title}" is back in your documents.`)}>Restore</button>
                <button className="btn quiet danger" disabled={busy} aria-label={`Delete ${doc.title} forever`} onClick={() => { setChosen(doc); confirm.current?.showModal(); }}>Delete forever</button>
              </div>
            </div>
          ))}
        </section>
      )}
      <dialog ref={confirm} className="sheet" aria-labelledby="forever-title">
        <h3 id="forever-title">Delete this forever?</h3>
        <p>&ldquo;{chosen?.title}&rdquo; and its comments will be gone for good. This cannot be undone.</p>
        <div className="row">
          <button className="btn quiet" autoFocus onClick={() => confirm.current?.close()}>Keep it</button>
          <button className="btn primary danger" disabled={busy} onClick={() => chosen && run("DELETE", chosen.id, `"${chosen.title}" was deleted forever.`)}>Delete forever</button>
        </div>
      </dialog>
    </>
  );
}
