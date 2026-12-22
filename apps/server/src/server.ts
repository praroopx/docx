import crossws from "crossws/adapters/bun";
import { createApi } from "./api.ts";
import { createAuth } from "./auth.ts";
import type { Db } from "./db.ts";
import { createRealtime } from "./realtime.ts";
import { createStore } from "./store.ts";

type Options = { db: Db; port: number; jwtSecret: string; webOrigins: string[] };
type Client = ReturnType<ReturnType<typeof createRealtime>["hocuspocus"]["handleConnection"]>;

export function startServer({ db, port, jwtSecret, webOrigins }: Options) {
  const store = createStore(db);
  const auth = createAuth(jwtSecret, webOrigins[0]!.startsWith("https:"));
  const realtime = createRealtime(store, auth);
  const { hocuspocus } = realtime;

  const clients = new Map<string, Client>();
  const ws = crossws({
    hooks: {
      open(peer) {
        const socket = {
          get readyState() {
            return peer.websocket.readyState ?? WebSocket.CLOSED;
          },
          send: (data: Uint8Array) => void peer.send(data),
          close: (code?: number, reason?: string) => peer.close(code, reason),
        };
        clients.set(peer.id, hocuspocus.handleConnection(socket, peer.request as Request));
      },
      message: (peer, message) => clients.get(peer.id)?.handleMessage(message.uint8Array()),
      pong: (peer) => clients.get(peer.id)?.touch(),
      close(peer, event) {
        clients.get(peer.id)?.handleClose({ code: event.code ?? 1000, reason: event.reason ?? "" });
        clients.delete(peer.id);
      },
      error: (_, error) => console.error("WebSocket error", error),
    },
  });

  const server = Bun.serve({
    port,
    maxRequestBodySize: 4 * 1024 * 1024,
    routes: createApi({ store, auth, realtime, webOrigins }),
    websocket: { ...ws.websocket, maxPayloadLength: 4 * 1024 * 1024 } as Bun.WebSocketHandler<never>,
    fetch(request, bun) {
      const url = new URL(request.url);
      if (url.pathname === "/collab" && request.headers.get("upgrade") === "websocket") {
        if (!webOrigins.includes(request.headers.get("origin") ?? "")) return new Response("Forbidden", { status: 403 });
        return ws.handleUpgrade(request, bun as never) as Promise<Response>;
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
  });

  return {
    port: server.port!,
    store,
    /** Saves every open document before closing. */
    async stop() {
      await hocuspocus.destroy();
      await server.stop(true);
    },
  };
}
