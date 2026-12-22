# AI workflow note

## Tools

**Claude Code** wrote most of the code, tests and documents from my direction. It also ran the tests, drove the browser checks and carried out the deployment steps. I set the scope, chose the stack and hosting, and made the product decisions.

## Where it sped things up

- **Planning.** Product requirements, architecture and clickable mockups came before any code, so decisions were cheap to change.
- **Plumbing.** Connecting Yjs, the WebSocket server, login and Postgres is mostly known patterns with many small details.
- **Testing.** It wrote tests that act as real editor tabs, and checked the app with separate browser sessions as different users.

## What was changed or rejected

| First version | What happened |
|---|---|
| I wanted WebSockets and WebRTC | Dropped WebRTC after comparing them. Browsers sending edits directly to each other would bypass the server's access checks |
| AI planned one-click demo users with no passwords | I asked for real accounts with JWT login. The demo buttons stayed for reviewers |
| AI planned Postgres on the app host | I chose Neon, so the data does not depend on where the server runs |
| A scheduled check that queried the database every 10 minutes | Changed to leave the database alone, because it would have kept Neon awake and used up its free hours |
| The first toolbar floated over the page | Scrolled text showed around it. I spotted this and had it changed to a solid background |
| Design guidance suggested constantly looping animations | Left out. They distract people who are writing |

## Bugs that checking caught

The code looked right in each of these cases. Running it showed otherwise.

- **Neon refused to connect.** All tests passed on the embedded database, then failed on real Neon, because Bun's Postgres client rejects Neon's login handshake. We switched to the `pg` driver and ran the database tests on Neon before deploying.
- **The toolbar covered the Share panel.** Found in a screenshot.
- **Demo login could fail just after a deploy.** The server accepted visitors before the demo accounts existed. Found by running the production container.
- **The README commands failed on a clean install.** `bun run dev` started nothing, and the type check relied on a tool installed elsewhere. Found by following the README in an empty container.

## How correctness was checked

- **23 automated tests** cover access for every role, comments, deleting and restoring, two people typing at once, a viewer's edits being refused, removal and deletion while a document is open, saving across a restart, and good and bad imports.
- **Two users in separate browser sessions:** live edits, cursors, rename, role change, removal, and editing while the server was down. Live edits, role change and deletion were checked again on the deployed site.
- **A PDF round trip:** a document saved as PDF and imported again kept its headings, lists and paragraphs.
- **Type checks and a production build** from a clean copy.
