"use client";
import { type Editor, useEditorState } from "@tiptap/react";
import { Bold, ChevronDown, Italic, List, ListOrdered, type LucideIcon, Redo2, Underline, Undo2 } from "lucide-react";

export function Toolbar({ editor }: { editor: Editor }) {
  const now = useEditorState({
    editor,
    selector: ({ editor }) => ({
      level: ([1, 2, 3] as const).find((level) => editor.isActive("heading", { level })) ?? 0,
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      bullets: editor.isActive("bulletList"),
      numbers: editor.isActive("orderedList"),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });

  const button = (Icon: LucideIcon, label: string, run: () => void, options: { pressed?: boolean; disabled?: boolean } = {}) => (
    // Keeps the text selection when the button is pressed with a mouse.
    <button aria-label={label} title={label} aria-pressed={options.pressed} disabled={options.disabled} onMouseDown={(e) => e.preventDefault()} onClick={run}><Icon /></button>
  );
  const chain = () => editor.chain().focus();

  return (
    <div className="tools-row"><div className="tools" role="toolbar" aria-label="Formatting">
      <label className="style">
        <select
          aria-label="Text style" value={now.level}
          onChange={(event) => {
            const level = Number(event.target.value) as 0 | 1 | 2 | 3;
            if (level) chain().setHeading({ level }).run();
            else chain().setParagraph().run();
          }}
        >
          <option value={0}>Text</option>
          <option value={1}>Heading 1</option>
          <option value={2}>Heading 2</option>
          <option value={3}>Heading 3</option>
        </select>
        <ChevronDown />
      </label>
      <i />
      {button(Bold, "Bold", () => chain().toggleBold().run(), { pressed: now.bold })}
      {button(Italic, "Italic", () => chain().toggleItalic().run(), { pressed: now.italic })}
      {button(Underline, "Underline", () => chain().toggleUnderline().run(), { pressed: now.underline })}
      <i />
      {button(List, "Bulleted list", () => chain().toggleBulletList().run(), { pressed: now.bullets })}
      {button(ListOrdered, "Numbered list", () => chain().toggleOrderedList().run(), { pressed: now.numbers })}
      <i />
      {button(Undo2, "Undo", () => chain().undo().run(), { disabled: !now.canUndo })}
      {button(Redo2, "Redo", () => chain().redo().run(), { disabled: !now.canRedo })}
    </div></div>
  );
}
