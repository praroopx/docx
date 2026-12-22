"use client";
import { type Comment, COMMENT_MAX, QUOTE_MAX } from "@docx/editor";
import type { HocuspocusProvider } from "@hocuspocus/provider";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { type Editor, Extension } from "@tiptap/react";
import { Check, RotateCcw, Trash2, X } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { api, messageOf, MOD, timeAgo } from "@/lib/api";
import { Avatar } from "./avatar";
import { useWorkspace } from "./workspace";

type Marks = { comments: Comment[]; set: DecorationSet };
const key = new PluginKey<Marks>("comments");

// shortcut: finds the first place the quoted words appear, so a repeated phrase can mark the wrong one; store Yjs positions to fix that.
function mark(doc: Node, comments: Comment[]) {
  const found: Decoration[] = [];
  for (const { id, quote, resolved } of comments) {
    if (!quote || resolved) continue;
    let done = false;
    doc.descendants((node, pos) => {
      if (done) return false;
      if (!node.isTextblock) return true;
      const at = node.textBetween(0, node.content.size, undefined, " ").indexOf(quote);
      if (at >= 0) {
        found.push(Decoration.inline(pos + 1 + at, pos + 1 + at + quote.length, { class: "commented", "data-comment": id }));
        done = true;
      }
      return false;
    });
  }
  return DecorationSet.create(doc, found);
}

/** Underlines commented text. Drawn on top of the document, so comments never change its content. */
export const CommentMarks = Extension.create<{ onShortcut(): void }>({
  name: "commentMarks",
  addOptions: () => ({ onShortcut: () => {} }),
  addKeyboardShortcuts() {
    return { "Mod-Alt-m": () => { this.options.onShortcut(); return true; } };
  },
  addProseMirrorPlugins: () => [
    new Plugin<Marks>({
      key,
      state: {
        init: () => ({ comments: [], set: DecorationSet.empty }),
        apply(tr, old) {
          const comments: Comment[] = tr.getMeta(key) ?? old.comments;
          return comments === old.comments && !tr.docChanged ? old : { comments, set: mark(tr.doc, comments) };
        },
      },
      props: { decorations: (state) => key.getState(state)?.set },
    }),
  ],
});

/** The selected words, or the first line of them when the selection spans paragraphs. */
export function selectedQuote(editor: Editor) {
  const { from, to } = editor.state.selection;
  const lines = editor.state.doc.textBetween(from, to, "\n", " ").split("\n");
  return lines.map((line) => line.trim()).find(Boolean)?.slice(0, QUOTE_MAX).trim() ?? "";
}

/** The document's comments, reloaded whenever someone changes one or the connection returns. */
export function useComments(id: string, provider: HocuspocusProvider, editor: Editor | null) {
  const [comments, setComments] = useState<Comment[]>([]);
  const load = useCallback(() => api<Comment[]>("GET", `/docs/${id}/comments`).then(setComments, () => {}), [id]);
  useEffect(() => {
    const changed = ({ payload }: { payload: string }) => { if (JSON.parse(payload).type === "comments") void load(); };
    void load();
    provider.on("stateless", changed);
    provider.on("synced", load);
    return () => { provider.off("stateless", changed); provider.off("synced", load); };
  }, [provider, load]);
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(key, comments).setMeta("addToHistory", false));
  }, [editor, comments]);
  return [comments, setComments] as const;
}

type Props = {
  id: string; comments: Comment[]; setComments(next: Comment[]): void;
  quote: string; clearQuote(): void; canEdit: boolean; isOwner: boolean; onClose(): void;
};

export function CommentsPanel({ id, comments, setComments, quote, clearQuote, canEdit, isOwner, onClose }: Props) {
  const { me, notify } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => input.current?.focus(), [quote]);

  async function run(method: string, path: string, body?: unknown) {
    setBusy(true);
    try {
      setComments(await api<Comment[]>(method, `/docs/${id}/comments${path}`, body));
      return true;
    } catch (error) {
      notify(messageOf(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await run("POST", "", { body: new FormData(form).get("body"), quote })) { form.reset(); clearQuote(); }
  }

  function goTo(commentId: string) {
    const target = document.querySelector(`[data-comment="${commentId}"]`);
    if (!target) return notify("That text has been changed or removed since.");
    target.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  const card = (comment: Comment) => (
    <article key={comment.id} aria-label={`Comment by ${comment.author.name}`}>
      <header>
        <Avatar {...comment.author} />
        <div>{comment.author.name}<small>{timeAgo(comment.createdAt)}</small></div>
        {canEdit && (
          <button className="icon" disabled={busy} onClick={() => run("PATCH", `/${comment.id}`, { resolved: !comment.resolved })} aria-label={comment.resolved ? "Reopen" : "Resolve"} title={comment.resolved ? "Reopen" : "Resolve"}>
            {comment.resolved ? <RotateCcw /> : <Check />}
          </button>
        )}
        {canEdit && (isOwner || comment.author.id === me.id) && (
          <button className="icon" disabled={busy} onClick={() => run("DELETE", `/${comment.id}`)} aria-label="Delete comment" title="Delete comment"><Trash2 /></button>
        )}
      </header>
      {comment.quote && (comment.resolved ? <q>{comment.quote}</q> : <button className="quote" title="Show in the document" onClick={() => goTo(comment.id)}><q>{comment.quote}</q></button>)}
      <p>{comment.body}</p>
    </article>
  );
  const open = comments.filter((comment) => !comment.resolved);
  const resolved = comments.filter((comment) => comment.resolved);

  return (
    <aside className="comments" aria-label="Comments" onKeyDown={(event) => event.key === "Escape" && onClose()}>
      <header><h3>Comments</h3><button className="icon" onClick={onClose} aria-label="Close comments" title="Close"><X /></button></header>
      {canEdit && (
        <form onSubmit={add}>
          {quote && <div className="about"><q>{quote}</q><button type="button" className="icon" onClick={clearQuote} aria-label="Comment on the whole document instead" title="Comment on the whole document instead"><X /></button></div>}
          <textarea
            ref={input} name="body" required rows={3} maxLength={COMMENT_MAX} aria-label="Your comment" placeholder={quote ? "Comment on this text" : "Comment on the document"}
            onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) event.currentTarget.form!.requestSubmit(); }}
          />
          <button className="btn primary" disabled={busy} title={`Comment (${MOD}Enter)`}>Comment</button>
        </form>
      )}
      {open.map(card)}
      {!open.length && <p className="empty">{canEdit ? "No open comments. Select some text to comment on it." : "No open comments."}</p>}
      {resolved.length > 0 && <details><summary>Resolved ({resolved.length})</summary>{resolved.map(card)}</details>}
    </aside>
  );
}
