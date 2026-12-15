/**
 * Extra origins allowed to call better-auth endpoints (CSRF / Origin check).
 *
 * `NEXT_PUBLIC_APP_URL` is always included as the primary origin (baseURL).
 * vibecopy.trade hosts a surface that POSTs to this app's
 * `/api/auth/sign-in/social`; without these entries better-auth logs
 * "Invalid origin: https://vibecopy.trade" and rejects the request.
 */
export const EXTRA_TRUSTED_ORIGINS = [
  "https://vibecopy.trade",
  "https://www.vibecopy.trade",
] as const;

/** Deduped trustedOrigins list: app URL first, then known cross-origin clients. */
export function buildTrustedOrigins(appUrl: string): string[] {
  return Array.from(new Set([appUrl, ...EXTRA_TRUSTED_ORIGINS]));
}
