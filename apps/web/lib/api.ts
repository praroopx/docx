export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && !form ? { "content-type": "application/json" } : undefined,
      body: form ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "We could not reach the server. Check your connection and try again.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data?.error ?? "Something went wrong. Please try again.");
  return data as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");

export function timeAgo(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

const mac = typeof navigator === "undefined" || /Mac|iPhone|iPad/.test(navigator.platform);
export const [MOD, ALT, SHIFT] = mac ? ["⌘", "⌥", "⇧"] : ["Ctrl+", "Alt+", "Shift+"];
