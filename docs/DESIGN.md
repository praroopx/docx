# Design: Docx

Status: approved 22 Dec 2026, updated as built. Read [PRD.md](PRD.md) first.

## What I prioritised

1. **Live editing that never loses text.** It is the reason to use a shared editor, so it got the most time and tests.
2. **Sharing the server enforces.** Hiding a button is not access control. Every request and every connection is checked, and a changed role applies to documents already open.
3. **Import that keeps formatting.** Files become normal editable documents, not attachments.
4. **A quick review.** One-click demo accounts, and a local setup that needs only Bun.

Comments and a bin for deleted documents were added last, once those four worked. Version history was left out.

## Stack

TypeScript everywhere, with Bun as the runtime and package manager.

| Part | Choice | Hosted on |
|---|---|---|
| Web app | Next.js, Tiptap editor | Vercel, `docx.praroop.site` |
| API and real-time server | `Bun.serve` with Hocuspocus | Render |
| Data | Postgres | Neon |
| Keep-awake job | GitHub Actions schedule | GitHub |

```mermaid
flowchart LR
  B[Browser] -->|pages and /api| V[Next.js on Vercel]
  V -->|/api rewrite| S[Bun server on Render]
  B <-->|WebSocket, document edits| S
  S --> P[(Postgres on Neon)]
  C[Scheduled job] -->|/health| S
```

## Approaches considered

| Option | For | Against |
|---|---|---|
| **A. Yjs over WebSocket to one Bun server (chosen)** | The server checks every connection, saves every change and can remove someone at once | Needs a server that stays running |
| B. A plus WebRTC between browsers | Edits can travel directly between two people | See below |
| C. Autosave over HTTP with a conflict warning | Simplest | Not real-time |

**Yjs** merges edits made at the same time, so neither person's typing is lost. **Hocuspocus** is the open-source Yjs server, with hooks for access checks and saving.

### Why not WebRTC

- **It weakens sharing.** Browsers would send edits straight to each other, so the server could not stop a viewer's edits or cut off a removed person.
- **It does not replace the WebSocket.** WebRTC needs a server to introduce the browsers, and Postgres still has to be written by our server. We would run two paths for the same edits.
- **It adds cost and failure modes.** Some office networks block direct connections, which then need a paid relay (TURN) server. The Yjs WebRTC package was last released in December 2023.
- **It gains little here.** Text edits are tiny. WebRTC would earn its place if we added voice or video calls.

## Data

| Table | Columns |
|---|---|
| `users` | `id`, `email` (unique), `name`, `color`, `password_hash` |
| `documents` | `id`, `owner_id`, `title`, `ydoc` (binary Yjs state), `created_at`, `updated_at`, `deleted_at` (set while in the bin) |
| `document_shares` | `document_id`, `user_id`, `role` (`viewer` or `editor`), primary key on both ids |
| `comments` | `id`, `document_id`, `author_id`, `body`, `quote` (the text it is about), `resolved`, `created_at` |

The Yjs state is the only copy of the content, so formatting is not converted on each save. The owner lives on the document, not in shares, so a document always has exactly one owner.

## Access rules

One function, `getRole(userId, documentId)`, returns `owner`, `editor`, `viewer` or nothing. Every API route and every WebSocket connection uses it.

| Action | Owner | Editor | Viewer | Others |
|---|---|---|---|---|
| Read | yes | yes | yes | 404 |
| Edit and rename | yes | yes | no | 404 |
| Read comments | yes | yes | yes | 404 |
| Write and resolve comments | yes | yes | no | 404 |
| Manage sharing, delete and restore | yes | no | no | 404 |

People without access get 404, so they cannot tell that a document exists.

## API

| Route | Purpose |
|---|---|
| `POST /api/signup`, `GET /api/me` | Create an account, current user |
| `POST /api/session`, `DELETE /api/session` | Log in, log out |
| `GET /api/docs`, `POST /api/docs` | List owned and shared, create |
| `POST /api/docs/import` | File to new document |
| `GET`, `PATCH`, `DELETE /api/docs/:id` | Details with your role, rename, move to the bin |
| `GET /api/bin`, `POST /api/bin/:id/restore`, `DELETE /api/bin/:id` | Your deleted documents, restore, delete forever |
| `GET`, `POST /api/docs/:id/comments` | List, add |
| `PATCH`, `DELETE /api/docs/:id/comments/:commentId` | Resolve or reopen, delete |
| `GET`, `PUT /api/docs/:id/shares` | List, add or change role |
| `DELETE /api/docs/:id/shares/:userId` | Remove |
| `POST /api/docs/:id/ticket` | One-minute token for the WebSocket |
| `GET /health` | Server check. Leaves the database alone so Neon can sleep |

Errors are always `{ "error": "message a person can read" }` with the right status code.

## How the hard parts work

**Passwords and sessions.** Passwords are hashed with argon2id. A login returns a 7-day JWT in an HTTP-only, SameSite cookie, so page scripts cannot read it. Ten wrong passwords for one email pause that login for 15 minutes. A JWT cannot be cancelled early, so logging out clears the cookie but would not stop a stolen copy. A sessions table would fix that.

**Sign-in across two hosts.** The browser calls `/api` on the Vercel domain and Vercel forwards it to Render, so the session cookie stays on one domain. A WebSocket goes directly to Render and does not get that cookie, so the page first asks for a one-minute signed ticket and sends it when connecting. The server also checks the page's origin.

**Comments.** They live in their own table, not in the Yjs document, so a comment can never change the text. The editor finds the quoted words and marks them on screen. When a comment changes, the server tells everyone with the document open, and their browsers reload the list.

**Deleting.** The document gets a `deleted_at` date, and `getRole` ignores documents that have one. That closes every route and live connection at once, while the content, shares and comments stay ready for a restore.

**Opening a document.** The server verifies the ticket, looks up the role again, loads the Yjs state and marks viewers read-only. A viewer's edits are rejected by the server even if the browser is tampered with.

**Saving.** Edits are written to Postgres 2 seconds after typing stops, and at least every 10 seconds. The server also saves before a normal shutdown. "Synced" means the server has the edit, not that Postgres does. After a crash, any open browser sends its missing edits again when it reconnects. Text is lost only if the server crashes and every tab closes within that window.

**Changing access.** A share change closes that person's open connections and nobody else's. Their browser asks for a new ticket, so the new role applies, and a removed person sees "You do not have access to this document".

**Import.** The server checks extension, size and content. Mammoth converts `.docx` to HTML and Marked converts Markdown. The HTML is then parsed into the editor's own schema, which drops scripts and unsupported markup. The result is stored as Yjs state.

**PDF import.** A PDF holds positioned words rather than paragraphs. We read text size to find headings, bullets and numbers to find lists, and join a line to the next when it runs to the edge of the page. Each PDF is read in a separate process with a 30-second limit, one at a time, so a huge or hostile file cannot freeze live editing.

**PDF export.** The browser's print window makes the PDF from a print stylesheet. Text stays selectable, and the server does no work.

**One server instance.** Live documents are held in memory, so we run exactly one instance. Running several would need Redis to pass edits between them.

**Staying awake.** Render's free server sleeps after 15 minutes without traffic and takes about a minute to wake. A scheduled GitHub Action calls `/health` to avoid that during review.

## Screens

See [UX.md](UX.md) and the mockups in `docs/mockup/`.

## Code layout

```
apps/web       Next.js app
apps/server    Bun API, real-time server, tests
packages/editor  Tiptap schema used by both, so import and editing cannot drift apart
```

Local runs and tests use PGlite, an embedded Postgres, so reviewers need only Bun. Setting `TEST_DATABASE_URL` runs the same tests against an empty real Postgres.

## Tests

1. Access: every role against every action, including a stranger.
2. Real-time: two clients type at once and end with identical content.
3. Real-time: a viewer's edit is rejected, and a removed person is disconnected.
4. Saving: formatting survives a server restart.
5. Import: each file type keeps its headings and lists. Wrong type, oversized and corrupt files fail cleanly.
6. By hand: the PRD flow on the live site, in two Chrome profiles signed in as different demo users.
