/** One fetch wrapper for every platform: timeouts, readable errors, no tokens in messages. */
export class SocialError extends Error {
  constructor(
    message: string,
    /** The saved sign-in no longer works: the owner has to connect again. */
    readonly reconnect = false,
    /** The request may have reached the platform, so trying again could post twice. */
    readonly unknownOutcome = false,
  ) {
    super(message);
    this.name = 'SocialError';
  }
}

export interface CallOptions {
  method?: string;
  token?: string;
  query?: Record<string, string | undefined>;
  form?: Record<string, string>;
  json?: unknown;
  body?: RequestInit['body'];
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface CallResult<T> {
  data: T;
  headers: Headers;
  status: number;
}

/** The platform's own sentence, wherever it hides it. */
function reason(data: unknown, fallback: string): string {
  const d = data as Record<string, unknown> | null;
  const e = d?.error as Record<string, unknown> | string | undefined;
  const text =
    (typeof e === 'object' ? (e?.error_user_msg ?? e?.message) : undefined) ??
    d?.error_description ??
    d?.error_message ??
    d?.detail ??
    d?.message ??
    d?.title ??
    (typeof e === 'string' ? e : undefined);
  return typeof text === 'string' && text ? text : fallback;
}

const clean = (s: string) =>
  s.replace(/(access_token|client_secret|refresh_token|code)=[^&\s"]+/gi, '$1=…').slice(0, 300);

export async function call<T>(
  platform: string,
  url: string,
  o: CallOptions = {},
): Promise<CallResult<T>> {
  const u = new URL(url);
  for (const [k, v] of Object.entries(o.query ?? {})) if (v !== undefined) u.searchParams.set(k, v);
  const headers: Record<string, string> = { accept: 'application/json', ...o.headers };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  let body = o.body;
  if (o.form) body = new URLSearchParams(o.form);
  if (o.json !== undefined) {
    body = JSON.stringify(o.json);
    headers['content-type'] ??= 'application/json';
  }
  const method = o.method ?? (body ? 'POST' : 'GET');
  let res: Response;
  let text: string;
  try {
    res = await fetch(u, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(o.timeoutMs ?? 20_000),
    });
    text = await res.text();
  } catch {
    throw new SocialError(`${platform} did not answer.`, false, method !== 'GET');
  }
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok && res.status !== 308) {
    const code = (data as { error?: { code?: number } } | null)?.error?.code;
    // 190 = Meta's "token expired or revoked", sent as a 400.
    const reconnect = res.status === 401 || code === 190;
    throw new SocialError(
      `${platform}: ${clean(reason(data, `error ${res.status}`))}`,
      reconnect,
      res.status >= 500,
    );
  }
  return { data: data as T, headers: res.headers, status: res.status };
}
