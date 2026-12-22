"use client";
import { Ellipsis, FileDown, Keyboard, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { useWorkspace } from "./workspace";

export function DocMenu({ id, title, isOwner }: { id: string; title: string; isOwner: boolean }) {
  const { refresh, notify, showShortcuts } = useWorkspace();
  const router = useRouter();
  const menu = useRef<HTMLDivElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = (action: () => void) => () => { menu.current?.hidePopover(); action(); };

  async function remove() {
    setBusy(true);
    try {
      await api("DELETE", `/docs/${id}`);
      router.replace("/docs");
      await refresh();
      notify(`"${title}" was deleted.`);
    } catch (error) {
      confirm.current?.close();
      notify(messageOf(error));
      setBusy(false);
    }
  }

  return (
    <>
      <button className="icon" popoverTarget="doc-menu" aria-label="More actions" title="More actions"><Ellipsis /></button>
      <div ref={menu} id="doc-menu" className="menu" popover="auto">
        <button onClick={pick(() => window.print())}><FileDown />Save as PDF</button>
        <button onClick={pick(showShortcuts)}><Keyboard />Keyboard shortcuts</button>
        {isOwner && <button className="danger" onClick={pick(() => confirm.current?.showModal())}><Trash2 />Delete document</button>}
      </div>
      {isOwner && (
        <dialog ref={confirm} className="sheet" aria-labelledby="delete-title">
          <h3 id="delete-title">Delete this document?</h3>
          <p>&ldquo;{title}&rdquo; will be removed for you and everyone it is shared with. This cannot be undone.</p>
          <div className="row">
            <button className="btn quiet" autoFocus onClick={() => confirm.current?.close()}>Keep it</button>
            <button className="btn primary danger" onClick={remove} disabled={busy}>Delete</button>
          </div>
        </dialog>
      )}
    </>
  );
}
