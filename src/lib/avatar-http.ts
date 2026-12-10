import { computeAvatarEtag, type AvatarResult } from "./instagram-avatar";

const REAL_AVATAR_BROWSER_CACHE_CONTROL =
  "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=2592000";
const REAL_AVATAR_CDN_CACHE_CONTROL =
  "public, max-age=2592000, stale-while-revalidate=2592000";

function stripWeakPrefix(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith("W/") ? trimmed.slice(2).trim() : trimmed;
}

/**
 * Evaluates RFC 9110 weak comparison for `If-None-Match` against a response `ETag`.
 */
export function isIfNoneMatchHit(
  ifNoneMatchHeader: string | null,
  etag: string
): boolean {
  if (!ifNoneMatchHeader) return false;
  const trimmed = ifNoneMatchHeader.trim();
  if (trimmed === "*") return true;

  const target = stripWeakPrefix(etag);
  return trimmed
    .split(",")
    .some((candidate) => stripWeakPrefix(candidate) === target);
}

/**
 * Builds explicit browser + Vercel Edge CDN caching headers for `/api/avatar/[username]`.
 * Real profile photos are aggressively cached; fallback initials SVGs are strictly `no-store`.
 */
export function buildAvatarResponseHeaders(
  result: AvatarResult
): Record<string, string> {
  if (result.source === "fallback") {
    return {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "CDN-Cache-Control": "no-store",
      "Vercel-CDN-Cache-Control": "no-store",
      Pragma: "no-cache",
      "X-Content-Type-Options": "nosniff",
      "X-Avatar-Source": "fallback",
    };
  }

  const etag = result.etag ?? computeAvatarEtag(result.buffer, result.contentType);
  return {
    "Content-Type": result.contentType,
    "Cache-Control": REAL_AVATAR_BROWSER_CACHE_CONTROL,
    "CDN-Cache-Control": REAL_AVATAR_CDN_CACHE_CONTROL,
    "Vercel-CDN-Cache-Control": REAL_AVATAR_CDN_CACHE_CONTROL,
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
    "X-Avatar-Source": result.source,
  };
}
