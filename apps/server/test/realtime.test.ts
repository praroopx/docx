import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Db } from "../src/db.ts";
import { type Client, client, memoryDb, openEditor, start, until } from "./helpers.ts";

let db: Db, server: ReturnType<typeof start>;
let maya: Client, arjun: Client, sam: Client;
let arjunId: string;

beforeAll(async () => {
  db = await memoryDb();
  server = start(db);
  [maya, arjun, sam] = [0, 0, 0].map(() => client(server.port)) as [Client, Client, Client];
  await maya.signUp("maya");
  arjunId = (await arjun.signUp("arjun")).id;
  await sam.signUp("sam");
});
afterAll(async () => { await server.stop(); await db.close(); });

const newDoc = async (role?: "viewer" | "editor") => {
  const { id } = (await maya.send("POST", "/api/docs")).data;
  if (role) await maya.send("PUT", `/api/docs/${id}/shares`, { email: "arjun@test.dev", role });
  return id as string;
};

test("two people typing at once end up with the same text", async () => {
  const id = await newDoc("editor");
  const a = openEditor(server.port, maya, id);
  const b = openEditor(server.port, arjun, id);
  await until(() => a.provider.synced && b.provider.synced, "both synced");
  a.type("from Maya");
  b.type("from Arjun");
  await until(() => [a, b].every((e) => e.text().includes("from Maya") && e.text().includes("from Arjun")), "both edits everywhere");
  expect(a.text()).toBe(b.text());
  a.close(); b.close();
});

test("the server refuses a viewer's edits even if the browser sends them", async () => {
  const id = await newDoc("viewer");
  const owner = openEditor(server.port, maya, id);
  const viewer = openEditor(server.port, arjun, id);
  await until(() => owner.provider.synced && viewer.provider.synced, "both synced");
  viewer.type("sneaky");
  owner.type("allowed");
  await until(() => viewer.text().includes("allowed"), "viewer sees the owner's edit");
  await Bun.sleep(200);
  expect(owner.text()).not.toContain("sneaky");
  owner.close(); viewer.close();
});

test("changing or removing access cuts the open connection, and only that person's", async () => {
  const id = await newDoc("editor");
  const owner = openEditor(server.port, maya, id);
  const guest = openEditor(server.port, arjun, id);
  await until(() => owner.provider.synced && guest.provider.synced, "both synced");
  await maya.send("DELETE", `/api/docs/${id}/shares/${arjunId}`);
  await until(() => guest.events.includes("closed:access-changed"), "guest cut off");
  expect(owner.events).toEqual([]);
  guest.close();
  const retry = openEditor(server.port, arjun, id);
  await until(() => retry.events.includes("denied"), "guest refused");
  owner.close(); retry.close();
});

test("a stranger cannot join, and a ticket only opens its own document", async () => {
  const id = await newDoc();
  const other = (await sam.send("POST", "/api/docs")).data.id;
  const stranger = openEditor(server.port, sam, id);
  await until(() => stranger.events.includes("denied"), "stranger refused");
  const { ticket } = (await sam.send("POST", `/api/docs/${other}/ticket`)).data;
  const reuse = openEditor(server.port, { ...sam, send: async () => ({ data: { ticket } }) } as never, id);
  await until(() => reuse.events.includes("denied"), "reused ticket refused");
  stranger.close(); reuse.close();
});

test("deleting a document cuts off everyone who has it open", async () => {
  const id = await newDoc("editor");
  const guest = openEditor(server.port, arjun, id);
  await until(() => guest.provider.synced, "synced");
  await maya.send("DELETE", `/api/docs/${id}`);
  await until(() => guest.events.includes("closed:access-changed"), "guest cut off");
  guest.close();
});

test("a rename reaches people who have the document open", async () => {
  const id = await newDoc("viewer");
  const viewer = openEditor(server.port, arjun, id);
  await until(() => viewer.provider.synced, "synced");
  await maya.send("PATCH", `/api/docs/${id}`, { title: "New name" });
  await until(() => viewer.events.some((e) => e.includes("New name")), "title message");
  viewer.close();
});

test("edits made just before a restart are still there afterwards", async () => {
  const id = await newDoc();
  const before = openEditor(server.port, maya, id);
  await until(() => before.provider.synced, "synced");
  before.type("written just before the restart");
  await until(() => !before.provider.hasUnsyncedChanges, "server has the edit");
  before.close();
  await server.stop();
  const next = start(db);
  server = next;
  const again = client(next.port);
  await again.send("POST", "/api/session", { email: "maya@test.dev", password: "long-enough-pass" });
  const after = openEditor(next.port, again, id);
  await until(() => after.text().includes("written just before the restart"), "content restored");
  after.close();
});
