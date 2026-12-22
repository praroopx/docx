"use client";
import type { DocSummary } from "@docx/editor";
import { Plus, Upload } from "lucide-react";
import Link from "next/link";
import { type DragEvent, useState } from "react";
import { timeAgo } from "@/lib/api";
import { Avatar } from "./avatar";
import { Bin } from "./bin";
import { ROLE_LABEL, useWorkspace } from "./workspace";

const sharedWith = (count: number) => (count === 0 ? "Only you" : `Shared with ${count} ${count === 1 ? "person" : "people"}`);

export function Home() {
  const { docs, busy, create, chooseFile, importFile, logOut } = useWorkspace();
  const [dragging, setDragging] = useState(false);

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void importFile(file);
  }

  const section = (title: string, items: DocSummary[], empty: string) => (
    <section className="list">
      <h2>{title}</h2>
      {items.map((doc) => (
        <Link key={doc.id} className="item" href={`/docs/${doc.id}`}>
          <b>{doc.title}</b>
          <span>{doc.role === "owner" ? sharedWith(doc.shareCount) : <><Avatar {...doc.owner} />{doc.owner.name.split(" ")[0]} · {ROLE_LABEL[doc.role]}</>}</span>
          <time dateTime={doc.updatedAt}>{timeAgo(doc.updatedAt)}</time>
        </Link>
      ))}
      {!items.length && <p className="empty">{empty}</p>}
    </section>
  );

  return (
    <main
      className="main"
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
      onDrop={drop}
    >
      <div className="home">
        <h1>Documents</h1>
        <div className={dragging ? "drop over" : "drop"}>
          <div>
            <strong>{busy ? "Opening your document" : dragging ? "Let go to import it" : "Drop a file here to start from it"}</strong>
            <p>.txt, .md, .docx or .pdf, up to 2 MB. Pictures are left out.</p>
          </div>
          <div className="row">
            <button className="btn quiet" onClick={chooseFile} disabled={busy}><Upload />Choose file</button>
            <button className="btn primary" onClick={create} disabled={busy}><Plus />New document</button>
          </div>
        </div>
        {docs ? (
          <>
            {section("My documents", docs.filter((d) => d.role === "owner"), "Nothing here yet. Start a document or drop in a file.")}
            {section("Shared with me", docs.filter((d) => d.role !== "owner"), "When someone shares a document with you, it shows up here.")}
            <Bin />
          </>
        ) : (
          <div className="skeleton" aria-label="Loading documents"><i /><i /><i /></div>
        )}
        <button className="link only-phone" onClick={logOut}>Log out</button>
      </div>
    </main>
  );
}
