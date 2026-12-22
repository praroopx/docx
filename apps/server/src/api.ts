import type { User } from "@docx/editor";
import { COMMENT_MAX, QUOTE_MAX, TITLE_MAX } from "@docx/editor";
import type { Auth } from "./auth.ts";
import { createLimiter } from "./auth.ts";
import { HttpError } from "./errors.ts";
import { importFile } from "./import.ts";
import type { Realtime } from "./realtime.ts";
import { SAMPLE_IDS } from "./seed.ts";
import type { Store } from "./store.ts";

type Params = Record<string, string>;
type Handler = (request: Request, params: Params) => Promise<Response>;
type UserHandler = (request: Request, user: User, params: Params) => Promise<Response>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NOT_FOUND = "We could not find that document, or you do not have access to it.";
// Checked when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = Bun.password.hashSync("not-a-real-password");

export function createApi({ store, auth, realtime, webOrigins }: { store: Store; auth: Auth; realtime: Realtime; webOrigins: string[] }) {
  const limiter = createLimiter();

  const handle = (handler: Handler) => async (request: Request & { params?: Params }) => {
    try {
      const origin = request.headers.get("origin");
      if (request.method !== "GET" && origin && !webOrigins.includes(origin)) throw new HttpError(403, "This request came from another site.");
      return await handler(request, request.params ?? {});
    } catch (error) {
      if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
      console.error(error);
      return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
    }
  };

  const withUser = (handler: UserHandler) =>
    handle(async (request, params) => {
      const userId = await auth.userIdFrom(request);
      const user = userId && (await store.findUser(userId));
      if (!user) throw new HttpError(401, "Log in to continue.");
      return handler(request, user, params);
    });

  const findDoc = async (user: User, id: string) => {
    const doc = await store.getDoc(user.id, id);
    if (!doc) throw new HttpError(404, NOT_FOUND);
    return doc;
  };
  const requireOwner = async (user: User, id: string) => {
    if ((await findDoc(user, id)).role !== "owner") throw new HttpError(403, "Only the owner can do that.");
  };

  const findComment = async (user: User, id: string, commentId: string) => {
    const { role } = await findDoc(user, id);
    if (role === "viewer") throw new HttpError(403, "You can read the comments here but not change them.");
    const comment = (await store.listComments(id)).find((item) => item.id === commentId);
    if (!comment) throw new HttpError(404, "That comment is no longer there.");
    return { role, comment };
  };
  const commentsAfterChange = async (id: string, status = 200) => {
    realtime.commentsChanged(id);
    return Response.json(await store.listComments(id), { status });
  };

  const signedIn = async (user: User, status = 200) =>
    Response.json({ id: user.id, email: user.email, name: user.name, color: user.color }, { status, headers: { "set-cookie": await auth.sessionCookie(user.id) } });

  return {
    // Does not touch the database: hosts call this every few seconds, which would stop Neon from ever sleeping.
    "/health": { GET: () => Response.json({ ok: true }) },
    "/api/health": { GET: () => Response.json({ ok: true }) },

    "/api/signup": {
      POST: handle(async (request) => {
        const body = await readBody(request);
        const name = text(body.name, "Enter your name.", 60);
        const email = readEmail(body.email);
        const password = typeof body.password === "string" ? body.password : "";
        if (password.length < 8 || password.length > 128) throw new HttpError(422, "Use a password of 8 to 128 characters.");
        return signedIn(await store.createUser(email, name, password), 201);
      }),
    },

    "/api/session": {
      POST: handle(async (request) => {
        const body = await readBody(request);
        const email = readEmail(body.email);
        const password = typeof body.password === "string" ? body.password.slice(0, 128) : "";
        const key = `${request.headers.get("x-forwarded-for")?.split(",")[0] ?? ""}|${email}`;
        if (limiter.blocked(key)) throw new HttpError(429, "Too many attempts. Wait 15 minutes and try again.");
        const user = await store.findByEmail(email);
        const valid = await Bun.password.verify(password, user?.password_hash ?? DUMMY_HASH);
        if (!user || !valid) {
          limiter.fail(key);
          throw new HttpError(401, "That email and password do not match.");
        }
        limiter.reset(key);
        return signedIn(user);
      }),
      DELETE: handle(async () => new Response(null, { status: 204, headers: { "set-cookie": auth.clearCookie() } })),
    },

    "/api/me": { GET: withUser(async (_, user) => Response.json(user)) },

    "/api/docs": {
      GET: withUser(async (_, user) => Response.json(await store.listDocs(user.id))),
      POST: withUser(async (_, user) => Response.json({ id: await store.createDoc(user.id, "Untitled") }, { status: 201 })),
    },

    "/api/docs/import": {
      POST: withUser(async (request, user) => {
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof File)) throw new HttpError(422, "Choose a file to import.");
        const { title, ydoc } = await importFile(file);
        return Response.json({ id: await store.createDoc(user.id, title, ydoc) }, { status: 201 });
      }),
    },

    "/api/docs/:id": {
      GET: withUser(async (_, user, { id }) => Response.json(await findDoc(user, id!))),
      PATCH: withUser(async (request, user, { id }) => {
        if ((await findDoc(user, id!)).role === "viewer") throw new HttpError(403, "You can view this document but not change it.");
        const title = text((await readBody(request)).title, "Give the document a name.", TITLE_MAX);
        await store.rename(id!, title);
        realtime.titleChanged(id!, title);
        return Response.json({ title });
      }),
      DELETE: withUser(async (_, user, { id }) => {
        await requireOwner(user, id!);
        if ((SAMPLE_IDS as readonly string[]).includes(id!.toLowerCase())) throw new HttpError(403, "This sample stays so other visitors can try it. Make a new document to test deleting.");
        await store.deleteDoc(id!);
        realtime.drop(id!);
        return new Response(null, { status: 204 });
      }),
    },

    "/api/bin": { GET: withUser(async (_, user) => Response.json(await store.listBin(user.id))) },
    "/api/bin/:id": {
      DELETE: withUser(async (_, user, { id }) => {
        if (!(await store.deleteForever(user.id, id!))) throw new HttpError(404, "That document is not in your bin.");
        return new Response(null, { status: 204 });
      }),
    },
    "/api/bin/:id/restore": {
      POST: withUser(async (_, user, { id }) => {
        if (!(await store.restoreDoc(user.id, id!))) throw new HttpError(404, "That document is not in your bin.");
        return new Response(null, { status: 204 });
      }),
    },

    "/api/docs/:id/comments": {
      GET: withUser(async (_, user, { id }) => {
        await findDoc(user, id!);
        return Response.json(await store.listComments(id!));
      }),
      POST: withUser(async (request, user, { id }) => {
        if ((await findDoc(user, id!)).role === "viewer") throw new HttpError(403, "You can read the comments here but not add one.");
        const body = await readBody(request);
        const quote = typeof body.quote === "string" ? body.quote.trim().slice(0, QUOTE_MAX) : "";
        await store.addComment(id!, user.id, text(body.body, "Write a comment first.", COMMENT_MAX), quote);
        return commentsAfterChange(id!, 201);
      }),
    },
    "/api/docs/:id/comments/:commentId": {
      PATCH: withUser(async (request, user, { id, commentId }) => {
        await findComment(user, id!, commentId!);
        await store.resolveComment(commentId!, (await readBody(request)).resolved === true);
        return commentsAfterChange(id!);
      }),
      DELETE: withUser(async (_, user, { id, commentId }) => {
        const { role, comment } = await findComment(user, id!, commentId!);
        if (comment.author.id !== user.id && role !== "owner") throw new HttpError(403, "Only the person who wrote it or the document owner can delete a comment.");
        await store.deleteComment(commentId!);
        return commentsAfterChange(id!);
      }),
    },

    "/api/docs/:id/ticket": {
      POST: withUser(async (_, user, { id }) => {
        await findDoc(user, id!);
        return Response.json({ ticket: await auth.ticket(user.id, id!) });
      }),
    },

    "/api/docs/:id/shares": {
      GET: withUser(async (_, user, { id }) => {
        await requireOwner(user, id!);
        return Response.json(await store.listShares(id!));
      }),
      PUT: withUser(async (request, user, { id }) => {
        await requireOwner(user, id!);
        const body = await readBody(request);
        const role = body.role;
        if (role !== "viewer" && role !== "editor") throw new HttpError(422, "Choose Viewer or Editor.");
        const target = await store.findByEmail(readEmail(body.email));
        if (!target) throw new HttpError(404, "No one here uses that email. Ask them to sign up first.");
        if (target.id === user.id) throw new HttpError(422, "You already own this document.");
        await store.share(id!, target.id, role);
        realtime.drop(id!, target.id);
        return Response.json(await store.listShares(id!));
      }),
    },

    "/api/docs/:id/shares/:userId": {
      DELETE: withUser(async (_, user, { id, userId }) => {
        await requireOwner(user, id!);
        if (!(await store.listShares(id!)).some((share) => share.id === userId)) throw new HttpError(404, "That person does not have access.");
        await store.unshare(id!, userId!);
        realtime.drop(id!, userId!);
        return Response.json(await store.listShares(id!));
      }),
    },
  };
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  // Postgres cannot store a zero character in text, and nobody can see one, so it is left out.
  const clean = (_: string, value: unknown) => (typeof value === "string" ? value.replaceAll("\0", "") : value);
  const body: unknown = await request.text().then((raw) => JSON.parse(raw, clean)).catch(() => null);
  if (typeof body !== "object" || body === null) throw new HttpError(400, "We could not read that request.");
  return body as Record<string, unknown>;
}

function text(value: unknown, message: string, max: number) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) throw new HttpError(422, message);
  if (trimmed.length > max) throw new HttpError(422, `Keep it under ${max} characters.`);
  return trimmed;
}

function readEmail(value: unknown) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 200) throw new HttpError(422, "Enter a valid email address.");
  return email;
}
