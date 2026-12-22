import type { Extensions, JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

export type { JSONContent };

// One schema for the browser editor and the server's importer, so an imported
// document can never contain something the editor cannot show.
// Undo is off here because Yjs provides its own, which only reverses your own changes.
export const extensions: Extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, undoRedo: false }),
];

export type Role = "owner" | "editor" | "viewer";
export type ShareRole = Exclude<Role, "owner">;
export type User = { id: string; email: string; name: string; color: string };
export type DocSummary = {
  id: string;
  title: string;
  role: Role;
  owner: Pick<User, "name" | "color">;
  shareCount: number;
  updatedAt: string;
};
export type Share = User & { role: ShareRole };

export type BinnedDoc = { id: string; title: string; deletedAt: string };
export type Comment = {
  id: string;
  body: string;
  /** The text it was written about, or empty when it is about the whole document. */
  quote: string;
  resolved: boolean;
  createdAt: string;
  author: Pick<User, "id" | "name" | "color">;
};

export const COMMENT_MAX = 2000;
export const QUOTE_MAX = 200;
export const IMPORT_TYPES = [".txt", ".md", ".docx", ".pdf"] as const;
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const TITLE_MAX = 120;
