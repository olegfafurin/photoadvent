import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { get as getBlob, put as putBlob } from "@vercel/blob";
import {
  getInitials,
  isValidInstagramUsername,
  normalizeUsername,
} from "./username";

export { isValidInstagramUsername, normalizeUsername };

export type AvatarSource = "static" | "memory" | "disk" | "blob" | "fetched" | "fallback";

export interface AvatarResult {
  buffer: Buffer;
  contentType: string;
  source: AvatarSource;
  etag?: string;
}

interface MemoryCacheEntry {
  buffer: Buffer;
  contentType: string;
  expiresAt: number;
}

interface CachedAvatarRecord {
  buffer: Buffer;
  contentType: string;
  fresh: boolean;
}

export interface AvatarBlobObject {
  buffer: Buffer;
  contentType: string;
  uploadedAtMs: number;
}

export interface AvatarBlobStore {
  isConfigured(): boolean;
  read(pathname: string): Promise<AvatarBlobObject | null>;
  write(pathname: string, buffer: Buffer, contentType: string): Promise<void>;
}

const IMAGE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const STALE_MEMORY_GRACE_MS = 60 * 60 * 1000; // 1 hour before retrying live fetch for stale photos
const BLOB_AVATAR_PREFIX = "avatars/";
const BLOB_CACHE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days
const TMP_CACHE_DIR = "/tmp/photoadvent-avatars";
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
const FETCH_TIMEOUT_MS = 6000;

const STATIC_EXTENSIONS: ReadonlyArray<{ ext: string; mime: string }> = [
  { ext: ".jpg", mime: "image/jpeg" },
  { ext: ".jpeg", mime: "image/jpeg" },
  { ext: ".png", mime: "image/png" },
  { ext: ".webp", mime: "image/webp" },
];

const FESTIVE_PALETTES: ReadonlyArray<{ bg: string; fg: string; ring: string }> = [
  { bg: "#FEE2E2", fg: "#B91C1C", ring: "#FCA5A5" }, // Cranberry
  { bg: "#DCFCE7", fg: "#15803D", ring: "#86EFAC" }, // Evergreen
  { bg: "#FEF3C7", fg: "#B45309", ring: "#FCD34D" }, // Champagne Gold
  { bg: "#E0F2FE", fg: "#0369A1", ring: "#7DD3FC" }, // Winter Sky
  { bg: "#F3E8FF", fg: "#7E22CE", ring: "#D8B4FE" }, // Sugar Plum
  { bg: "#FFEDD5", fg: "#C2410C", ring: "#FDBA74" }, // Spiced Orange
];

const memoryCache = new Map<string, MemoryCacheEntry>();
const inFlightFetches = new Map<string, Promise<AvatarResult>>();

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#x26;/gi, "&")
    .replace(/&#38;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x2F;/gi, "/")
    .replace(/\\u0026/g, "&")
    .replace(/\\\//g, "/");
}

function isAllowedInstagramImageHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host.endsWith(".cdninstagram.com") ||
      host.endsWith(".fbcdn.net") ||
      host === "instagram.com" ||
      host.endsWith(".instagram.com")
    );
  } catch {
    return false;
  }
}

function isGenericInstagramGraphic(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("static.cdninstagram.com/rsrc.php") ||
    lower.includes("instagram_logo")
  );
}

export function extractInstagramAvatarUrlFromHtml(html: string): string | null {
  const metaPatterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
  ];

  for (const pattern of metaPatterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      const candidate = decodeHtmlEntities(match[1]);
      if (isAllowedInstagramImageHost(candidate) && !isGenericInstagramGraphic(candidate)) {
        return candidate;
      }
    }
  }

  const jsonPatterns = [
    /"profile_pic_url_hd"\s*:\s*"([^"]+)"/,
    /"profile_pic_url"\s*:\s*"([^"]+)"/,
  ];

  for (const pattern of jsonPatterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      const candidate = decodeHtmlEntities(match[1]);
      if (isAllowedInstagramImageHost(candidate) && !isGenericInstagramGraphic(candidate)) {
        return candidate;
      }
    }
  }

  return null;
}

function hashUsername(username: string): number {
  let hash = 0;
  for (let i = 0; i < username.length; i += 1) {
    hash = (hash * 31 + username.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function buildFallbackAvatarSvg(username: string): string {
  const normalized = normalizeUsername(username) || "user";
  const palette = FESTIVE_PALETTES[hashUsername(normalized) % FESTIVE_PALETTES.length];
  const initials = getInitials(normalized).replace(/[<>&"']/g, "");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" role="img" aria-label="@${normalized}">
  <rect width="128" height="128" rx="64" fill="${palette.bg}" />
  <circle cx="64" cy="64" r="59" fill="none" stroke="${palette.ring}" stroke-width="4" />
  <text x="64" y="66" text-anchor="middle" dominant-baseline="central" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="44" font-weight="700" fill="${palette.fg}">${initials}</text>
</svg>`;
}

/**
 * Computes a deterministic HTTP ETag from the image payload bytes and content type.
 * Kept strictly separate from Vercel Blob's internal storage ETag so all avatar
 * sources (static, memory, disk, blob, fetched) emit identical HTTP ETags.
 */
export function computeAvatarEtag(buffer: Buffer, contentType: string): string {
  const hash = createHash("sha256")
    .update(contentType)
    .update(":")
    .update(buffer)
    .digest("hex")
    .slice(0, 32);
  return `"${hash}"`;
}

function isRasterImageContentType(contentType: string): boolean {
  const normalized = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return normalized.startsWith("image/") && normalized !== "image/svg+xml";
}

function getBlobAvatarPathname(username: string): string {
  return `${BLOB_AVATAR_PREFIX}${username}`;
}

const defaultBlobStore: AvatarBlobStore = {
  isConfigured() {
    return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  },
  async read(pathname: string): Promise<AvatarBlobObject | null> {
    try {
      const result = await getBlob(pathname, {
        access: "private",
        useCache: true,
      });
      if (!result || result.statusCode !== 200) {
        return null;
      }
      const contentType = result.blob.contentType?.split(";")[0]?.trim() || "";
      if (!isRasterImageContentType(contentType)) {
        return null;
      }
      const arrayBuffer = await new Response(result.stream).arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_AVATAR_BYTES) {
        return null;
      }
      return {
        buffer: Buffer.from(arrayBuffer),
        contentType,
        uploadedAtMs: result.blob.uploadedAt.getTime(),
      };
    } catch (error) {
      console.warn("[Instagram Avatar] Blob read failed:", {
        pathname,
        error: String(error),
      });
      return null;
    }
  },
  async write(pathname: string, buffer: Buffer, contentType: string): Promise<void> {
    try {
      await putBlob(pathname, buffer, {
        access: "private",
        contentType,
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: BLOB_CACHE_MAX_AGE_SECONDS,
      });
    } catch (error) {
      console.warn("[Instagram Avatar] Blob write failed:", {
        pathname,
        error: String(error),
      });
    }
  },
};

async function readStaticAvatar(username: string): Promise<AvatarResult | null> {
  const avatarsDir = path.join(process.cwd(), "public", "avatars");
  for (const { ext, mime } of STATIC_EXTENSIONS) {
    const filePath = path.join(avatarsDir, `${username}${ext}`);
    try {
      const buffer = await fs.readFile(filePath);
      if (buffer.length > 0) {
        return {
          buffer,
          contentType: mime,
          source: "static",
          etag: computeAvatarEtag(buffer, mime),
        };
      }
    } catch {
      // File doesn't exist; try next extension
    }
  }
  return null;
}

async function readDiskCache(username: string): Promise<CachedAvatarRecord | null> {
  const metaPath = path.join(TMP_CACHE_DIR, `${username}.json`);
  const binPath = path.join(TMP_CACHE_DIR, `${username}.bin`);
  try {
    const metaRaw = await fs.readFile(metaPath, "utf8");
    const meta = JSON.parse(metaRaw) as { contentType: string; expiresAt: number };
    if (!isRasterImageContentType(meta.contentType)) {
      return null;
    }
    const buffer = await fs.readFile(binPath);
    if (buffer.length === 0) return null;
    return {
      buffer,
      contentType: meta.contentType,
      fresh: Date.now() <= meta.expiresAt,
    };
  } catch {
    return null;
  }
}

async function readBlobCache(
  username: string,
  blobStore: AvatarBlobStore
): Promise<CachedAvatarRecord | null> {
  if (!blobStore.isConfigured()) {
    return null;
  }
  const obj = await blobStore.read(getBlobAvatarPathname(username));
  if (!obj || !isRasterImageContentType(obj.contentType) || obj.buffer.length === 0) {
    return null;
  }
  return {
    buffer: obj.buffer,
    contentType: obj.contentType,
    fresh: Date.now() - obj.uploadedAtMs <= IMAGE_CACHE_TTL_MS,
  };
}

async function writeDiskCache(
  username: string,
  buffer: Buffer,
  contentType: string,
  expiresAt: number
): Promise<void> {
  try {
    await fs.mkdir(TMP_CACHE_DIR, { recursive: true });
    await Promise.all([
      fs.writeFile(
        path.join(TMP_CACHE_DIR, `${username}.json`),
        JSON.stringify({ contentType, expiresAt })
      ),
      fs.writeFile(path.join(TMP_CACHE_DIR, `${username}.bin`), buffer),
    ]);
  } catch {
    // Non-fatal if /tmp is read-only or unavailable
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit
): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  });
}

async function resolveInstagramImageUrl(
  username: string
): Promise<string | null> {
  // Strategy 1: Instagram web profile API
  try {
    const apiRes = await fetchWithTimeout(
      `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "x-ig-app-id": "936619743392459",
          Accept: "application/json",
          "Accept-Language": "en-US,en;q=0.9",
        },
      }
    );

    console.log("[Instagram Avatar] API response:", {
      username,
      status: apiRes.status,
      contentType: apiRes.headers.get("content-type"),
      finalUrl: apiRes.url,
    });

    const body = await apiRes.text();

    if (apiRes.ok) {
      try {
        const payload = JSON.parse(body);

        const picUrl =
          payload?.data?.user?.profile_pic_url_hd ||
          payload?.data?.user?.profile_pic_url;

        if (picUrl && isAllowedInstagramImageHost(picUrl)) {
          console.log("[Instagram Avatar] API image URL found:", username);
          return picUrl;
        }

        console.warn("[Instagram Avatar] API returned no usable image:", {
          username,
          hasData: !!payload?.data,
          hasUser: !!payload?.data?.user,
          hasProfilePic: !!picUrl,
        });
      } catch {
        console.warn("[Instagram Avatar] API returned invalid JSON:", {
          username,
          bodyPreview: body.slice(0, 300),
        });
      }
    } else {
      console.warn("[Instagram Avatar] API request failed:", {
        username,
        status: apiRes.status,
        bodyPreview: body.slice(0, 300),
      });
    }
  } catch (error) {
    console.error("[Instagram Avatar] API request exception:", {
      username,
      error: String(error),
    });
  }

  // Strategy 2: Instagram profile HTML
  try {
    const pageRes = await fetchWithTimeout(
      `https://www.instagram.com/${encodeURIComponent(username)}/`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "en-US,en;q=0.9",
        },
      }
    );

    const html = await pageRes.text();

    console.log("[Instagram Avatar] HTML response:", {
      username,
      status: pageRes.status,
      contentType: pageRes.headers.get("content-type"),
      htmlLength: html.length,
      containsLogin: html.includes("login"),
      containsChallenge: html.includes("challenge"),
    });

    if (pageRes.ok) {
      const extracted = extractInstagramAvatarUrlFromHtml(html);

      if (extracted) {
        console.log("[Instagram Avatar] HTML image URL found:", username);
        return extracted;
      }

      console.warn("[Instagram Avatar] HTML parsing found no image:", {
        username,
        hasOgImage: html.includes("og:image"),
        hasProfilePicHd: html.includes("profile_pic_url_hd"),
        hasProfilePic: html.includes("profile_pic_url"),
      });
    }
  } catch (error) {
    console.error("[Instagram Avatar] HTML request exception:", {
      username,
      error: String(error),
    });
  }

  console.error("[Instagram Avatar] All retrieval strategies failed:", username);

  return null;
}

export async function fetchLiveInstagramAvatar(
  username: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const imageUrl = await resolveInstagramImageUrl(username);

    if (!imageUrl) {
      console.warn("[Instagram Avatar] No image URL resolved:", username);
      return null;
    }

    console.log("[Instagram Avatar] Downloading image:", {
      username,
      host: new URL(imageUrl).hostname,
    });
    
  try {
    const imgRes = await fetchWithTimeout(imageUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });

    console.log("[Instagram Avatar] Image download response:", {
      username,
      status: imgRes.status,
      contentType: imgRes.headers.get("content-type"),
      contentLength: imgRes.headers.get("content-length"),
    });

    if (!imgRes.ok) {
      console.warn("[Instagram Avatar] Image download failed:", {
        username,
        status: imgRes.status,
      });
      return null;
    }
    const contentType = imgRes.headers.get("content-type")?.split(";")[0]?.trim() || "";
    if (!contentType.startsWith("image/")) {
      console.warn("[Instagram Avatar] Invalid image content type:", {
        username,
        contentType,
      });
      return null;
    }

    const arrayBuffer = await imgRes.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_AVATAR_BYTES) {
      console.warn("[Instagram Avatar] Empty arrayBuffer for imgRes:", {
        username,
        arrayBuffer,
      });
      return null;
    }

    return { buffer: Buffer.from(arrayBuffer), contentType };
  } catch {
    return null;
  }
}

function buildRealAvatarResult(
  buffer: Buffer,
  contentType: string,
  source: Exclude<AvatarSource, "fallback">
): AvatarResult {
  return {
    buffer,
    contentType,
    source,
    etag: computeAvatarEtag(buffer, contentType),
  };
}

export interface AvatarCacheDeps {
  blobStore?: AvatarBlobStore;
  fetchLive?: (username: string) => Promise<{ buffer: Buffer; contentType: string } | null>;
  readStatic?: (username: string) => Promise<AvatarResult | null>;
  readDisk?: (username: string) => Promise<CachedAvatarRecord | null>;
  writeDisk?: (
    username: string,
    buffer: Buffer,
    contentType: string,
    expiresAt: number
  ) => Promise<void>;
  memCache?: Map<string, MemoryCacheEntry>;
}

export async function resolveAvatarWithCache(
  username: string,
  deps: AvatarCacheDeps = {}
): Promise<AvatarResult> {
  const blobStore = deps.blobStore ?? defaultBlobStore;
  const fetchLive = deps.fetchLive ?? fetchLiveInstagramAvatar;
  const readStatic = deps.readStatic ?? readStaticAvatar;
  const readDisk = deps.readDisk ?? readDiskCache;
  const writeDisk = deps.writeDisk ?? writeDiskCache;
  const memCache = deps.memCache ?? memoryCache;

  const staticHit = await readStatic(username);
  if (staticHit) return staticHit;

  const memHit = memCache.get(username);
  if (memHit && Date.now() < memHit.expiresAt) {
    return buildRealAvatarResult(memHit.buffer, memHit.contentType, "memory");
  }

  const diskHit = await readDisk(username);
  if (diskHit?.fresh) {
    memCache.set(username, {
      buffer: diskHit.buffer,
      contentType: diskHit.contentType,
      expiresAt: Date.now() + IMAGE_CACHE_TTL_MS,
    });
    return buildRealAvatarResult(diskHit.buffer, diskHit.contentType, "disk");
  }

  const blobHit = await readBlobCache(username, blobStore);
  if (blobHit?.fresh) {
    const expiresAt = Date.now() + IMAGE_CACHE_TTL_MS;
    memCache.set(username, {
      buffer: blobHit.buffer,
      contentType: blobHit.contentType,
      expiresAt,
    });
    await writeDisk(username, blobHit.buffer, blobHit.contentType, expiresAt);
    return buildRealAvatarResult(blobHit.buffer, blobHit.contentType, "blob");
  }

  // Keep any older real photo so transient Instagram rate-limits never overwrite it with a fallback SVG.
  const staleReal: { buffer: Buffer; contentType: string; source: Exclude<AvatarSource, "fallback"> } | null =
    diskHit
      ? { buffer: diskHit.buffer, contentType: diskHit.contentType, source: "disk" }
      : blobHit
        ? { buffer: blobHit.buffer, contentType: blobHit.contentType, source: "blob" }
        : memHit
          ? { buffer: memHit.buffer, contentType: memHit.contentType, source: "memory" }
          : null;

  const live = await fetchLive(username);
  if (live && isRasterImageContentType(live.contentType) && live.buffer.length > 0) {
    const expiresAt = Date.now() + IMAGE_CACHE_TTL_MS;
    memCache.set(username, { ...live, expiresAt });
    await Promise.all([
      writeDisk(username, live.buffer, live.contentType, expiresAt),
      blobStore.isConfigured()
        ? blobStore.write(getBlobAvatarPathname(username), live.buffer, live.contentType)
        : Promise.resolve(),
    ]);
    return buildRealAvatarResult(live.buffer, live.contentType, "fetched");
  }

  if (staleReal) {
    memCache.set(username, {
      buffer: staleReal.buffer,
      contentType: staleReal.contentType,
      expiresAt: Date.now() + STALE_MEMORY_GRACE_MS,
    });
    return buildRealAvatarResult(staleReal.buffer, staleReal.contentType, staleReal.source);
  }

  const fallbackSvg = buildFallbackAvatarSvg(username);
  return {
    buffer: Buffer.from(fallbackSvg, "utf8"),
    contentType: "image/svg+xml",
    source: "fallback",
  };
}

async function loadAndCacheAvatar(username: string): Promise<AvatarResult> {
  return resolveAvatarWithCache(username);
}

export async function getOrFetchInstagramAvatar(rawUsername: string): Promise<AvatarResult> {
  const username = normalizeUsername(rawUsername);
  if (!isValidInstagramUsername(username)) {
    const svg = buildFallbackAvatarSvg("ig");
    return {
      buffer: Buffer.from(svg, "utf8"),
      contentType: "image/svg+xml",
      source: "fallback",
    };
  }

  const pending = inFlightFetches.get(username);
  if (pending) return pending;

  const task = loadAndCacheAvatar(username).finally(() => {
    inFlightFetches.delete(username);
  });
  inFlightFetches.set(username, task);
  return task;
}
