"use client";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { ALT, MOD, SHIFT } from "@/lib/api";

const GROUPS: [string, [string, string][]][] = [
  ["Anywhere", [["Find a document", `${MOD}K`], ["Show these shortcuts", `${MOD}/`], ["Comment on the selected text", `${MOD}${ALT}M`]]],
  ["Formatting", [
    ["Bold", `${MOD}B`], ["Italic", `${MOD}I`], ["Underline", `${MOD}U`],
    ["Heading 1, 2 or 3", `${MOD}${ALT}1 to 3`], ["Plain text", `${MOD}${ALT}0`],
    ["Bulleted list", `${MOD}${SHIFT}8`], ["Numbered list", `${MOD}${SHIFT}7`],
    ["Undo", `${MOD}Z`], ["Redo", `${MOD}${SHIFT}Z`],
  ]],
  ["Code", [["Inline code", `${MOD}E`], ["Code block", `${MOD}${ALT}C`]]],
  ["Type at the start of a line", [["Heading", "# then space"], ["Bulleted list", "- then space"], ["Numbered list", "1. then space"], ["Quote", "> then space"], ["Code block", "``` then space"]]],
  ["Mouse", [["Formatting bar at the pointer", "Right-click"], ["Browser menu", "Shift + right-click"]]],
];

export function Shortcuts({ onClose }: { onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="sheet shortcuts" aria-label="Keyboard shortcuts" onClose={onClose} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div>
        <header><h3>Keyboard shortcuts</h3><button className="icon" aria-label="Close" title="Close" onClick={() => dialog.current?.close()}><X /></button></header>
        <div className="columns">{GROUPS.map(([title, rows]) => (
          <section key={title}>
            <h4>{title}</h4>
            <dl>{rows.map(([name, keys]) => <div key={name}><dt>{name}</dt><dd><kbd>{keys}</kbd></dd></div>)}</dl>
          </section>
        ))}</div>
      </div>
    </dialog>
  );
}
