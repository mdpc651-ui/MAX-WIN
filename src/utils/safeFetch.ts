export interface SafeFetchOptions {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
}

const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Network-resilient fetch wrapper with timeout protection and automatic retry
 * for transient connection drops / gateway hiccups.
 */
export async function safeFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: SafeFetchOptions = {},
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 10000;
  const method = (init.method || 'GET').toUpperCase();
  const maxRetries =
    options.retries ?? (method === 'GET' || method === 'HEAD' ? 2 : 1);
  const baseDelayMs = options.retryDelayMs ?? 350;

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(input, {
        ...init,
        signal: init.signal ?? controller.signal,
      });

      window.clearTimeout(timeoutId);

      if (
        RETRYABLE_STATUSES.has(response.status) &&
        attempt < maxRetries &&
        (method === 'GET' || method === 'HEAD')
      ) {
        await sleep(baseDelayMs * (attempt + 1));
        continue;
      }

      return response;
    } catch (err) {
      window.clearTimeout(timeoutId);
      lastError = err;

      if (init.signal?.aborted) {
        throw err;
      }

      if (attempt < maxRetries) {
        await sleep(baseDelayMs * (attempt + 1));
        continue;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Network request failed');
}

/**
 * Safely parses JSON from a Response without throwing SyntaxError if a proxy
 * returns an empty response or HTML error page.
 */
export async function safeJsonResponse<T extends object>(
  response: Response,
): Promise<T> {
  try {
    const raw = await response.text();
    if (!raw || !raw.trim()) {
      return {} as T;
    }
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as T;
    }
    return {} as T;
  } catch {
    return {} as T;
  }
}

export function buildProxiedImageUrl(remoteUrl: string): string {
  return `/api/media?url=${encodeURIComponent(remoteUrl)}`;
}
