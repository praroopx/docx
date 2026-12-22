# Docx

A small collaborative document editor. Write or import a document, share it as Viewer or Editor, and edit together live.

**Live:** https://docx.praroop.site

## Try it in 3 minutes

| Person | Email | Password |
|---|---|---|
| Maya | maya@example.com | docx-demo-2026 |
| Arjun | arjun@example.com | docx-demo-2026 |
| Lena | lena@example.com | docx-demo-2026 |

The login page has one-click buttons for all three. You can also create your own account.

1. Log in as **Maya** and open "Support handover plan". Maya owns it, Arjun can edit, Lena can only read.
2. In a **second browser profile or a private window**, log in as **Arjun** and open the same document.
3. Type in both. Edits and named cursors appear live.
4. As Maya, press **Share** and change Arjun to **Viewer**. Arjun's editor becomes read-only without a refresh.
5. Drop a `.txt`, `.md`, `.docx` or `.pdf` file on the home screen.
6. Right-click in a document for the formatting bar, or press `Cmd /` (`Ctrl /` on Windows) for every shortcut.

The server is on a free plan. A scheduled job tries to keep it awake, but if it has gone to sleep the first load can take about a minute. The demo accounts are shared, so you may see other people's test documents.

## Run it locally

You need [Bun](https://bun.sh) 1.4 or newer, and nothing else. Without a `DATABASE_URL`, the server uses an embedded Postgres stored in `apps/server/.data`.

```bash
bun install
bun run dev
```

Open http://localhost:3000. The demo accounts are created on first start.

```bash
bun run test
bun run typecheck
```

Settings for production are listed in `apps/server/.env.example` and `apps/web/.env.example`.

## What works

- Accounts: sign up, log in, log out
- Documents: create, rename, edit, reopen. Deleting moves a document to a bin, where the owner can restore it or delete it forever. Bold, italic, underline, headings, lists, code, undo and redo
- Live editing with named cursors, and offline edits that sync after reconnecting
- Import of `.txt`, `.md`, `.docx` and `.pdf`, up to 2 MB
- Save as PDF, through the browser's print window
- Keyboard shortcuts, Markdown typing (`# `, `- `, `1. `) and a formatting bar on right-click
- Comments on selected text or the whole document, live for everyone, with resolve and reopen. Viewers can read them but not write
- Sharing by email as Viewer or Editor, enforced by the server and applied to open documents at once

## Limits

- Pictures in imported Word files are dropped, and tables become plain paragraphs
- A PDF stores positions, not structure, so headings, lists and paragraphs are worked out from the layout. Bold and italics are lost, tables become plain text, and scanned PDFs are refused
- Comments have no replies. A comment marks the first place its quoted words appear, so a repeated phrase can be marked in the wrong place
- Documents stay in the bin until the owner deletes them forever. The two sample documents cannot be deleted, because visitors share the demo accounts
- People you share with need an account first, and get no email about it
- Phones can read and edit, but the layout is designed for a laptop
- The server runs as a single instance, because open documents are held in memory

## Next 2 to 4 hours

1. Version history, using the saved Yjs state
2. Replies to comments, and comment positions stored in Yjs
3. An email when someone shares a document with you
4. Browser tests of the two-person flow in CI

## Layout

| Folder | What it holds |
|---|---|
| `apps/web` | Next.js app |
| `apps/server` | API, real-time server and tests |
| `packages/editor` | The document schema and types shared by both |
| `docs` | [Product requirements](docs/PRD.md), [architecture](docs/DESIGN.md), [UX](docs/UX.md), [AI workflow](docs/AI_WORKFLOW.md) |
