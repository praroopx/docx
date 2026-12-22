"use client";
import type { Share, ShareRole } from "@docx/editor";
import { X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { Avatar } from "./avatar";
import { useWorkspace } from "./workspace";

export function SharePanel({ id }: { id: string }) {
  const { me, refresh } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [shares, setShares] = useState<Share[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  async function run(request: () => Promise<Share[]>) {
    setBusy(true);
    setError("");
    try {
      setShares(await request());
      void refresh();
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    api<Share[]>("GET", `/docs/${id}/shares`).then(setShares, (e) => setError(messageOf(e)));
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, id]);

  const setRole = (email: string, role: ShareRole) => run(() => api("PUT", `/docs/${id}/shares`, { email, role }));

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await setRole(String(data.get("email")), data.get("role") as ShareRole)) form.reset();
  }

  return (
    <div ref={root}>
      <button ref={trigger} className="btn primary" aria-expanded={open} onClick={() => setOpen(!open)}>Share</button>
      {open && (
        <section className="pop" role="dialog" aria-label="Share this document">
          <h3>Share this document</h3>
          <form onSubmit={add}>
            <label htmlFor="share-email">Add someone by email</label>
            <div className="field">
              <input id="share-email" name="email" type="email" required autoFocus placeholder="lena@example.com" />
              <select name="role" aria-label="Access" defaultValue="editor"><option value="editor">Editor</option><option value="viewer">Viewer</option></select>
              <button className="btn primary" disabled={busy}>Add</button>
            </div>
          </form>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="person"><Avatar {...me} /><div>{me.name} (you)<small>{me.email}</small></div><span className="owner">Owner</span></div>
          {shares?.map((share) => (
            <div className="person" key={share.id}>
              <Avatar {...share} />
              <div>{share.name}<small>{share.email}</small></div>
              <select aria-label={`Access for ${share.name}`} value={share.role} disabled={busy} onChange={(e) => setRole(share.email, e.target.value as ShareRole)}>
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button className="icon" aria-label={`Remove ${share.name}`} title="Remove" disabled={busy} onClick={() => run(() => api("DELETE", `/docs/${id}/shares/${share.id}`))}><X /></button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
