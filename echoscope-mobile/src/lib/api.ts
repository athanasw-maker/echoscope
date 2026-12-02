export const DEFAULT_SERVER_URL =
  'https://ais-pre-bypzbqgtlc5qutin7rh7y7-725986236899.europe-west1.run.app';

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  responseType?: 'json' | 'text';
  baseUrl?: string;
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

export function normalizeBaseUrl(rawUrl: string): string {
  return String(rawUrl || DEFAULT_SERVER_URL)
    .trim()
    .replace(/\/+$/, '');
}

export async function api<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  const {
    method = 'GET',
    body,
    token,
    responseType = 'json',
    baseUrl = DEFAULT_SERVER_URL,
  } = options;

  const url = `${normalizeBaseUrl(baseUrl)}${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'Echoscope',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (responseType === 'text') {
      const text = await res.text();
      if (!res.ok) {
        let errMessage = `Request failed (${res.status})`;
        try {
          const parsed = JSON.parse(text) as { error?: string };
          if (parsed?.error) errMessage = parsed.error;
        } catch {
          // fallback status text
        }
        return { ok: false, status: res.status, data: null, error: errMessage };
      }
      return { ok: true, status: res.status, data: text as unknown as T, error: null };
    }

    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error: data?.error || `Request failed (${res.status}).`,
      };
    }
    return { ok: true, status: res.status, data, error: null };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error:
        'Unable to reach Echoscope server. Check your server URL or switch to On-Device Android mode.',
    };
  }
}
