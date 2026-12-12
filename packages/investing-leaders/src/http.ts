/**
 * Shared fetch helper for copy-trading leader scrapers: timeout, JSON parse,
 * and 429 retries with Retry-After / exponential backoff.
 */

export const SCRAPE_TIMEOUT_MS = 20_000;
export const RATE_LIMIT_ATTEMPTS = 4;

export function snippet(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 160 ? `${flat.slice(0, 160)}…` : flat;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchJsonWithRetry(
  url: string | URL,
  init: RequestInit = {},
  label = "request",
): Promise<{ status: number; json: unknown; text: string; headers: Headers }> {
  let lastStatus = 0;
  let lastText = "";

  for (let attempt = 1; attempt <= RATE_LIMIT_ATTEMPTS; attempt++) {
    let resp: Response;
    try {
      resp = await fetch(url, {
        ...init,
        signal: init.signal ?? AbortSignal.timeout(SCRAPE_TIMEOUT_MS),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${label} request failed: ${reason}`);
    }

    const text = await resp.text().catch(() => "");
    lastStatus = resp.status;
    lastText = text;

    if (resp.status === 429 && attempt < RATE_LIMIT_ATTEMPTS) {
      const retryAfter = Number(resp.headers.get("Retry-After") || "");
      const baseMs =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : 500 * 2 ** (attempt - 1);
      await sleep(Math.min(30_000, baseMs));
      continue;
    }

    let json: unknown = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        if (resp.ok) {
          throw new Error(`${label} returned a non-JSON response: ${snippet(text)}`);
        }
      }
    }

    if (resp.status === 429) {
      throw new Error(`${label} rate limited after ${RATE_LIMIT_ATTEMPTS} attempts (HTTP 429)`);
    }

    return { status: resp.status, json, text, headers: resp.headers };
  }

  throw new Error(`${label} failed: HTTP ${lastStatus}${lastText ? ` — ${snippet(lastText)}` : ""}`);
}
