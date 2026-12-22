import { jwtVerify, SignJWT } from "jose";

const SESSION_DAYS = 7;
const COOKIE = "session";

/** Session tokens and WebSocket tickets are both JWTs. The audience stops one being used as the other. */
export function createAuth(secret: string, secureCookies: boolean) {
  if (secret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
  const key = new TextEncoder().encode(secret);

  const sign = (sub: string, aud: string, expires: string, claims = {}) =>
    new SignJWT(claims).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setAudience(aud).setIssuedAt().setExpirationTime(expires).sign(key);

  const verify = async (token: string, audience: string) => {
    try {
      return (await jwtVerify(token, key, { audience, algorithms: ["HS256"] })).payload;
    } catch {
      return null;
    }
  };

  const cookie = (value: string, maxAge: number) =>
    `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureCookies ? "; Secure" : ""}`;

  return {
    sessionCookie: async (userId: string) => cookie(await sign(userId, "session", `${SESSION_DAYS}d`), SESSION_DAYS * 86400),
    clearCookie: () => cookie("", 0),
    async userIdFrom(request: Request) {
      const token = new Bun.CookieMap(request.headers.get("cookie") ?? "").get(COOKIE);
      return token ? ((await verify(token, "session"))?.sub ?? null) : null;
    },
    ticket: (userId: string, documentId: string) => sign(userId, "collab", "60s", { doc: documentId }),
    async readTicket(token: string, documentId: string) {
      const payload = await verify(token, "collab");
      return payload?.doc === documentId ? (payload.sub ?? null) : null;
    },
  };
}
export type Auth = ReturnType<typeof createAuth>;

/** Slows down password guessing. */
// shortcut: kept in memory, so it resets on restart and works for one instance; move to Postgres if we run several.
export function createLimiter(max = 10, windowMs = 15 * 60_000) {
  const attempts = new Map<string, { count: number; resetAt: number }>();
  return {
    blocked(key: string) {
      const entry = attempts.get(key);
      if (entry && entry.resetAt < Date.now()) attempts.delete(key);
      return (attempts.get(key)?.count ?? 0) >= max;
    },
    fail(key: string) {
      if (attempts.size > 10_000) attempts.clear();
      const entry = attempts.get(key) ?? { count: 0, resetAt: Date.now() + windowMs };
      entry.count++;
      attempts.set(key, entry);
    },
    reset: (key: string) => attempts.delete(key),
  };
}
