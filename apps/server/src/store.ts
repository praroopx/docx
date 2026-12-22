import type { BinnedDoc, Comment, DocSummary, Role, Share, ShareRole, User } from "@docx/editor";
import type { Db } from "./db.ts";
import { HttpError } from "./errors.ts";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const COLORS = ["#2456c9", "#b8500a", "#a8246b", "#6d5a00", "#0a6e85", "#8a3324"];

const SUMMARY = `
  SELECT d.id, d.title, d.updated_at AS "updatedAt",
    CASE WHEN d.owner_id = $1 THEN 'owner' ELSE s.role END AS role,
    json_build_object('name', o.name, 'color', o.color) AS owner,
    (SELECT count(*)::int FROM document_shares c WHERE c.document_id = d.id) AS "shareCount"
  FROM documents d
  JOIN users o ON o.id = d.owner_id
  LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = $1
  WHERE d.deleted_at IS NULL AND (d.owner_id = $1 OR s.user_id IS NOT NULL)`;

export function createStore(db: Db) {
  const store = {
    async createUser(email: string, name: string, password: string): Promise<User> {
      const hash = await Bun.password.hash(password);
      // Colours are handed out in turn, so people who join together look different.
      const [user] = await db.query<User>(
        `INSERT INTO users (email, name, color, password_hash)
         VALUES ($1, $2, ($3::json)->>((SELECT count(*) FROM users)::int % ${COLORS.length}), $4)
         ON CONFLICT (email) DO NOTHING RETURNING id, email, name, color`,
        [email, name, JSON.stringify(COLORS), hash],
      );
      if (!user) throw new HttpError(409, "That email already has an account. Log in instead.");
      return user;
    },

    async findUser(id: string) {
      const [user] = await db.query<User>(`SELECT id, email, name, color FROM users WHERE id = $1`, [id]);
      return user ?? null;
    },

    async findByEmail(email: string) {
      const [user] = await db.query<User & { password_hash: string }>(`SELECT * FROM users WHERE email = $1`, [email.toLowerCase()]);
      return user ?? null;
    },

    /** The single source of truth for access. Returns null for "no access" and for "no such document". */
    async getRole(userId: string, documentId: string): Promise<Role | null> {
      return (await store.getDoc(userId, documentId))?.role ?? null;
    },

    async getDoc(userId: string, documentId: string): Promise<DocSummary | null> {
      if (!UUID.test(documentId)) return null;
      const [doc] = await db.query<DocSummary>(`${SUMMARY} AND d.id = $2`, [userId, documentId]);
      return doc ?? null;
    },

    listDocs: (userId: string) => db.query<DocSummary>(`${SUMMARY} ORDER BY d.updated_at DESC`, [userId]),

    async createDoc(ownerId: string, title: string, ydoc: Uint8Array | null = null, id: string = crypto.randomUUID()): Promise<string> {
      const [row] = await db.query<{ id: string }>(
        `INSERT INTO documents (owner_id, title, ydoc, id) VALUES ($1, $2, $3, $4) RETURNING id`,
        [ownerId, title, ydoc && Buffer.from(ydoc), id],
      );
      return row!.id;
    },

    rename: (documentId: string, title: string) =>
      db.query(`UPDATE documents SET title = $2, updated_at = now() WHERE id = $1`, [documentId, title]),

    /** Moves it to the owner's bin. Shares, comments and content stay, so a restore brings everything back. */
    deleteDoc: (documentId: string) => db.query(`UPDATE documents SET deleted_at = now() WHERE id = $1`, [documentId]),

    listBin: (ownerId: string) =>
      db.query<BinnedDoc>(
        `SELECT id, title, deleted_at AS "deletedAt" FROM documents WHERE owner_id = $1 AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`,
        [ownerId],
      ),

    async restoreDoc(ownerId: string, documentId: string) {
      if (!UUID.test(documentId)) return false;
      const rows = await db.query(`UPDATE documents SET deleted_at = NULL WHERE id = $1 AND owner_id = $2 AND deleted_at IS NOT NULL RETURNING id`, [documentId, ownerId]);
      return rows.length > 0;
    },

    /** Only works on a document that is already in the bin. */
    async deleteForever(ownerId: string, documentId: string) {
      if (!UUID.test(documentId)) return false;
      const rows = await db.query(`DELETE FROM documents WHERE id = $1 AND owner_id = $2 AND deleted_at IS NOT NULL RETURNING id`, [documentId, ownerId]);
      return rows.length > 0;
    },

    listComments: (documentId: string) =>
      db.query<Comment>(
        `SELECT c.id, c.body, c.quote, c.resolved, c.created_at AS "createdAt",
           json_build_object('id', u.id, 'name', u.name, 'color', u.color) AS author
         FROM comments c JOIN users u ON u.id = c.author_id WHERE c.document_id = $1 ORDER BY c.created_at`,
        [documentId],
      ),

    addComment: (documentId: string, authorId: string, body: string, quote: string) =>
      db.query(`INSERT INTO comments (document_id, author_id, body, quote) VALUES ($1, $2, $3, $4)`, [documentId, authorId, body, quote]),

    resolveComment: (commentId: string, resolved: boolean) => db.query(`UPDATE comments SET resolved = $2 WHERE id = $1`, [commentId, resolved]),

    deleteComment: (commentId: string) => db.query(`DELETE FROM comments WHERE id = $1`, [commentId]),

    async loadContent(documentId: string) {
      const [row] = await db.query<{ ydoc: Uint8Array | null }>(`SELECT ydoc FROM documents WHERE id = $1`, [documentId]);
      return row?.ydoc ?? null;
    },

    saveContent: (documentId: string, ydoc: Uint8Array) =>
      db.query(`UPDATE documents SET ydoc = $2, updated_at = now() WHERE id = $1`, [documentId, Buffer.from(ydoc)]),

    listShares: (documentId: string) =>
      db.query<Share>(
        `SELECT u.id, u.email, u.name, u.color, s.role FROM document_shares s
         JOIN users u ON u.id = s.user_id WHERE s.document_id = $1 ORDER BY u.name`,
        [documentId],
      ),

    share: (documentId: string, userId: string, role: ShareRole) =>
      db.query(
        `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role`,
        [documentId, userId, role],
      ),

    unshare: (documentId: string, userId: string) =>
      db.query(`DELETE FROM document_shares WHERE document_id = $1 AND user_id = $2`, [documentId, userId]),
  };
  return store;
}
export type Store = ReturnType<typeof createStore>;
