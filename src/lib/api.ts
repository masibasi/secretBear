export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown; adminKey?: string }): Promise<T> {
  const headers: Record<string, string> = {};
  if (init?.json !== undefined) headers["content-type"] = "application/json";
  if (init?.adminKey) headers["x-admin-key"] = init.adminKey;
  const res = await fetch(path, {
    ...init,
    headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "문제가 생겼어요", res.status);
  return data as T;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}
