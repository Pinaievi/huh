export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Json = Record<string, unknown>;

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function errorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const { message, errors } = body as { message?: unknown; errors?: unknown };
    if (Array.isArray(errors)) {
      const first = errors.find(
        (item): item is { message: string } =>
          !!item && typeof (item as { message?: unknown }).message === "string",
      );
      if (first) return first.message;
    }
    if (typeof message === "string") return message;
    if (Array.isArray(message) && typeof message[0] === "string") return message[0];
  }
  return `Request failed (${status})`;
}

async function send(method: string, path: string, body?: Json): Promise<Response> {
  return fetch(`/api${path}`, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

let refreshing: Promise<boolean> | null = null;

let onSessionExpired: (() => void) | null = null;

/** Called when a request got 401 and the session could not be refreshed. */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

function refreshSession(): Promise<boolean> {
  refreshing ??= send("POST", "/auth/refresh")
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T = void>(method: string, path: string, body?: Json): Promise<T> {
  let response = await send(method, path, body);

  if (response.status === 401 && !path.startsWith("/auth/")) {
    if (await refreshSession()) {
      response = await send(method, path, body);
    } else {
      onSessionExpired?.();
    }
  }

  const data = await readBody(response);
  if (!response.ok) {
    throw new ApiError(response.status, errorMessage(data, response.status));
  }
  return data as T;
}
