import pg from "pg";

export type Db = {
  query<T>(text: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE CHECK (email = lower(email)),
    name text NOT NULL,
    color text NOT NULL,
    password_hash text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users(id),
    title text NOT NULL,
    ydoc bytea,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS documents_owner ON documents(owner_id)`,
  `CREATE TABLE IF NOT EXISTS document_shares (
    document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('viewer', 'editor')),
    PRIMARY KEY (document_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS shares_user ON document_shares(user_id)`,
  `ALTER TABLE documents ADD COLUMN IF NOT EXISTS deleted_at timestamptz`,
  `CREATE TABLE IF NOT EXISTS comments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body text NOT NULL,
    quote text NOT NULL,
    resolved boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS comments_document ON comments(document_id)`,
];

/** Postgres when a URL is given, otherwise embedded Postgres (PGlite) for local runs and tests. */
export async function openDb(url?: string, dataDir?: string): Promise<Db> {
  let db: Db;
  if (url) {
    // Bun's own client refuses Neon's login handshake (SCRAM iteration count of 1), so this uses pg.
    const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 60_000, connectionTimeoutMillis: 15_000 });
    // Neon closes idle connections when it sleeps. The pool replaces them; without a listener this would crash.
    pool.on("error", (error) => console.warn("Idle database connection closed:", error.message));
    db = {
      query: async <T>(text: string, params: unknown[] = []) => (await pool.query(text, params)).rows as T[],
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const lite = await PGlite.create(dataDir);
    db = {
      query: async <T>(text: string, params: unknown[] = []) => (await lite.query<T>(text, params)).rows,
      close: () => lite.close(),
    };
  }
  for (const statement of SCHEMA) await db.query(statement);
  return db;
}
