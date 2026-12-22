import { Hocuspocus } from "@hocuspocus/server";
import { applyUpdate, encodeStateAsUpdate } from "yjs";
import type { Auth } from "./auth.ts";
import type { Store } from "./store.ts";

type Context = { userId: string };

export function createRealtime(store: Store, auth: Auth) {
  const hocuspocus = new Hocuspocus<Context>({
    quiet: true,
    // Write 2s after typing stops, and at least every 10s while it continues.
    debounce: 2_000,
    maxDebounce: 10_000,

    async onAuthenticate({ token, documentName, connectionConfig }) {
      const userId = await auth.readTicket(token, documentName);
      const role = userId && (await store.getRole(userId, documentName));
      if (!role) throw new Error("no-access");
      // Hocuspocus drops edits from read-only connections, whatever the browser sends.
      connectionConfig.readOnly = role === "viewer";
      return { userId };
    },

    async onLoadDocument({ document, documentName }) {
      const saved = await store.loadContent(documentName);
      if (saved) applyUpdate(document, new Uint8Array(saved));
    },

    async onStoreDocument({ document, documentName }) {
      await store.saveContent(documentName, encodeStateAsUpdate(document));
    },
  });

  const tell = (documentId: string, message: object) => hocuspocus.documents.get(documentId)?.broadcastStateless(JSON.stringify(message));

  return {
    hocuspocus,
    /** Cuts live connections, for one person or everyone. Their browser asks for a new ticket and gets the new role, or none. */
    drop(documentId: string, userId?: string) {
      for (const connection of hocuspocus.documents.get(documentId)?.getConnections() ?? []) {
        if (!userId || connection.context.userId === userId) connection.close({ code: 4403, reason: "access-changed" });
      }
    },
    titleChanged: (documentId: string, title: string) => tell(documentId, { type: "title", title }),
    commentsChanged: (documentId: string) => tell(documentId, { type: "comments" }),
  };
}
export type Realtime = ReturnType<typeof createRealtime>;
