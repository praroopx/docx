import { mkdirSync } from "node:fs";
import { openDb } from "./db.ts";
import { seed } from "./seed.ts";
import { startServer } from "./server.ts";
import { createStore } from "./store.ts";

const { DATABASE_URL, EXTRA_WEB_ORIGINS, JWT_SECRET, NODE_ENV, PORT, WEB_ORIGIN } = process.env;
if (NODE_ENV === "production" && !(DATABASE_URL && JWT_SECRET && WEB_ORIGIN)) {
  throw new Error("DATABASE_URL, JWT_SECRET and WEB_ORIGIN must be set in production");
}

if (!DATABASE_URL) mkdirSync(".data", { recursive: true });
const db = await openDb(DATABASE_URL, ".data/pg");
// Before the server starts, so nobody can try a demo login too early.
await seed(createStore(db));
const server = startServer({
  db,
  port: Number(PORT ?? 4000),
  jwtSecret: JWT_SECRET ?? "local-development-secret-not-for-production",
  webOrigins: [WEB_ORIGIN ?? "http://localhost:3000", ...(EXTRA_WEB_ORIGINS?.split(",") ?? [])],
});
console.log(`Server ready on port ${server.port}`);

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    if (stopping) return;
    stopping = true;
    await server.stop();
    await db.close();
    process.exit(0);
  });
}
