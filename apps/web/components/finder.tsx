"use client";
import type { DocSummary } from "@docx/editor";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function Finder({ docs, onClose }: { docs: DocSummary[]; onClose(): void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const matches = docs.filter((doc) => doc.title.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8);

  useEffect(() => dialog.current?.showModal(), []);

  const go = (doc?: DocSummary) => {
    if (!doc) return;
    onClose();
    router.push(`/docs/${doc.id}`);
  };

  return (
    <dialog ref={dialog} className="finder" aria-label="Find a document" onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()}>
      <input
        autoFocus placeholder="Find a document" value={query} role="combobox" aria-expanded aria-controls="finder-list"
        aria-activedescendant={matches[active] ? `find-${matches[active].id}` : undefined}
        onChange={(event) => { setQuery(event.target.value); setActive(0); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((active + step + matches.length) % Math.max(matches.length, 1));
          }
          if (event.key === "Enter") go(matches[active]);
        }}
      />
      <div id="finder-list" role="listbox">
        {matches.map((doc, index) => (
          <button key={doc.id} id={`find-${doc.id}`} role="option" aria-selected={index === active} tabIndex={-1} onMouseMove={() => setActive(index)} onClick={() => go(doc)}>
            <span className="t">{doc.title}</span>
            <small>{doc.role === "owner" ? "Mine" : doc.owner.name}</small>
          </button>
        ))}
        {!matches.length && <p>No document matches that name</p>}
      </div>
    </dialog>
  );
}
