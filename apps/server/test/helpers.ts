import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider";
import { type Db, openDb } from "../src/db.ts";
import { startServer } from "../src/server.ts";
import * as Y from "yjs";

export const ORIGIN = "http://localhost:3000";
export const start = (db: Db) => startServer({ db, port: 0, jwtSecret: "test-secret-that-is-long-enough-1234", webOrigins: [ORIGIN] });
/** Embedded Postgres, or an empty real one when TEST_DATABASE_URL is set. */
export const memoryDb = () => openDb(process.env.TEST_DATABASE_URL);

export function client(port: number) {
  let cookie = "";
  const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const form = body instanceof FormData;
    const response = await fetch(`http://localhost:${port}${path}`, {
      method,
      headers: { cookie, origin: ORIGIN, ...(body && !form ? { "content-type": "application/json" } : {}), ...headers },
      body: form ? body : body ? JSON.stringify(body) : undefined,
    });
    const set = response.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0]!;
    return { status: response.status, data: response.status === 204 ? null : await response.json(), setCookie: set };
  };
  return {
    send,
    async signUp(name: string) {
      const { data } = await send("POST", "/api/signup", { name, email: `${name}@test.dev`, password: "long-enough-pass" });
      return data as { id: string; email: string };
    },
    get cookie() { return cookie; },
  };
}
export type Client = ReturnType<typeof client>;

class BrowserSocket extends WebSocket {
  constructor(url: string) {
    super(url, { headers: { origin: ORIGIN } } as never);
  }
}

/** A stand-in for one open editor tab. */
export function openEditor(port: number, user: Client, id: string) {
  const document = new Y.Doc();
  const events: string[] = [];
  const socket = new HocuspocusProviderWebsocket({ url: `ws://localhost:${port}/collab`, WebSocketPolyfill: BrowserSocket });
  const provider = new HocuspocusProvider({
    websocketProvider: socket, name: id, document,
    token: async () => (await user.send("POST", `/api/docs/${id}/ticket`)).data.ticket ?? "none",
    onAuthenticationFailed: () => void events.push("denied"),
    onClose: ({ event }) => void events.push(`closed:${event.reason}`),
    onStateless: ({ payload }) => void events.push(payload),
  });
  provider.attach();
  return {
    provider, events, document,
    type(text: string) {
      const paragraph = new Y.XmlElement("paragraph");
      paragraph.insert(0, [new Y.XmlText(text)]);
      const body = document.getXmlFragment("default");
      body.insert(body.length, [paragraph]);
    },
    text: () => document.getXmlFragment("default").toString(),
    close() { provider.destroy(); socket.destroy(); },
  };
}

export async function until(check: () => boolean | Promise<boolean>, what: string, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await Bun.sleep(20);
  }
  throw new Error(`Timed out waiting for: ${what}`);
}
