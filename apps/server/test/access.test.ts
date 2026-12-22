import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Db } from "../src/db.ts";
import { SAMPLE_IDS } from "../src/seed.ts";
import { type Client, client, memoryDb, start } from "./helpers.ts";

let db: Db, server: ReturnType<typeof start>;
let owner: Client, editor: Client, viewer: Client, stranger: Client;
let id: string;

beforeAll(async () => {
  db = await memoryDb();
  server = start(db);
  [owner, editor, viewer, stranger] = [0, 0, 0, 0].map(() => client(server.port)) as [Client, Client, Client, Client];
  await Promise.all([owner.signUp("olga"), editor.signUp("eli"), viewer.signUp("vera"), stranger.signUp("sam")]);
  id = (await owner.send("POST", "/api/docs")).data.id;
  await owner.send("PUT", `/api/docs/${id}/shares`, { email: "eli@test.dev", role: "editor" });
  await owner.send("PUT", `/api/docs/${id}/shares`, { email: "Vera@test.dev", role: "viewer" });
});
afterAll(async () => { await server.stop(); await db.close(); });

test("every role gets exactly the access it should", async () => {
  const attempt = async (who: Client) => [
    (await who.send("GET", `/api/docs/${id}`)).status,
    (await who.send("PATCH", `/api/docs/${id}`, { title: "Plan" })).status,
    (await who.send("GET", `/api/docs/${id}/shares`)).status,
    (await who.send("PUT", `/api/docs/${id}/shares`, { email: "eli@test.dev", role: "editor" })).status,
    (await who.send("POST", `/api/docs/${id}/ticket`)).status,
  ];
  expect(await attempt(owner)).toEqual([200, 200, 200, 200, 200]);
  expect(await attempt(editor)).toEqual([200, 200, 403, 403, 200]);
  expect(await attempt(viewer)).toEqual([200, 403, 403, 403, 200]);
  expect(await attempt(stranger)).toEqual([404, 404, 404, 404, 404]);
  expect(await attempt(client(server.port))).toEqual([401, 401, 401, 401, 401]);
});

test("only the owner can delete a document, and it is gone for everyone", async () => {
  const { id } = (await owner.send("POST", "/api/docs")).data;
  await owner.send("PUT", `/api/docs/${id}/shares`, { email: "eli@test.dev", role: "editor" });
  expect((await editor.send("DELETE", `/api/docs/${id}`)).status).toBe(403);
  expect((await stranger.send("DELETE", `/api/docs/${id}`)).status).toBe(404);
  expect((await owner.send("DELETE", `/api/docs/${id}`)).status).toBe(204);
  expect((await editor.send("GET", `/api/docs/${id}`)).status).toBe(404);
  expect((await owner.send("GET", `/api/docs/${id}`)).status).toBe(404);
});

test("the shared sample documents cannot be deleted", async () => {
  const sample = await server.store.createDoc((await owner.send("GET", "/api/me")).data.id, "Sample", null, SAMPLE_IDS[0]);
  expect((await owner.send("DELETE", `/api/docs/${sample}`)).status).toBe(403);
  await server.store.deleteDoc(sample);
});

test("the list separates owned from shared, and hides everything else", async () => {
  const list = async (who: Client) => (await who.send("GET", "/api/docs")).data;
  expect(await list(owner)).toMatchObject([{ id, role: "owner", shareCount: 2 }]);
  expect(await list(viewer)).toMatchObject([{ id, role: "viewer", owner: { name: "olga" } }]);
  expect(await list(stranger)).toEqual([]);
});

test("bad ids, titles and share targets give clear errors", async () => {
  expect((await owner.send("GET", "/api/docs/not-an-id")).status).toBe(404);
  expect((await owner.send("PATCH", `/api/docs/${id}`, { title: "   " })).status).toBe(422);
  expect((await owner.send("PUT", `/api/docs/${id}/shares`, { email: "ghost@test.dev", role: "editor" })).status).toBe(404);
  expect((await owner.send("PUT", `/api/docs/${id}/shares`, { email: "olga@test.dev", role: "editor" })).status).toBe(422);
  expect((await owner.send("PUT", `/api/docs/${id}/shares`, { email: "eli@test.dev", role: "owner" })).status).toBe(422);
});

test("login checks the password, limits guessing and never returns the hash", async () => {
  const visitor = client(server.port);
  const good = await visitor.send("POST", "/api/session", { email: "OLGA@test.dev", password: "long-enough-pass" });
  expect(good.status).toBe(200);
  expect(good.setCookie).toContain("HttpOnly");
  expect(JSON.stringify(good.data)).not.toContain("hash");
  for (let i = 0; i < 10; i++) {
    expect((await visitor.send("POST", "/api/session", { email: "olga@test.dev", password: "wrong" })).status).toBe(401);
  }
  expect((await visitor.send("POST", "/api/session", { email: "olga@test.dev", password: "long-enough-pass" })).status).toBe(429);
});

test("forged tokens, tickets used as sessions and other sites are refused", async () => {
  const get = (cookie: string) => fetch(`http://localhost:${server.port}/api/me`, { headers: { cookie } });
  expect((await get(owner.cookie)).status).toBe(200);
  expect((await get(`${owner.cookie.slice(0, -4)}AAAA`)).status).toBe(401);
  const { ticket } = (await owner.send("POST", `/api/docs/${id}/ticket`)).data;
  expect((await get(`session=${ticket}`)).status).toBe(401);
  expect((await owner.send("POST", "/api/docs", undefined, { origin: "https://evil.example" })).status).toBe(403);
});

test("people who join one after another get different colours", async () => {
  const people = [];
  for (const name of ["ann", "ben", "cat"]) people.push((await client(server.port).signUp(name)) as unknown as { color: string });
  expect(new Set(people.map((person) => person.color)).size).toBe(3);
  expect(people[0]!.color).toMatch(/^#[0-9a-f]{6}$/);
});

test("signing up twice with one email is refused", async () => {
  expect((await client(server.port).send("POST", "/api/signup", { name: "x", email: "olga@test.dev", password: "long-enough-pass" })).status).toBe(409);
});
