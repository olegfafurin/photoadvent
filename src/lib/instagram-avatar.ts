import { promises as fs } from "node:fs";
import path from "node:path";
import {
  getInitials,
  isValidInstagramUsername,
  normalizeUsername,
} from "./username";

export { isValidInstagramUsername, normalizeUsername };

export type AvatarSource = "static" | "memory" | "disk" | "fetched" | "fallback";

export interface AvatarResult {
  buffer: Buffer;
  contentType: string;
  source: AvatarSource;
}

interface MemoryCacheEntry {
  buffer: Buffer;
  contentType: string;
  expiresAt: number;
}

const IMAGE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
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

async function readStaticAvatar(username: string): Promise<AvatarResult | null> {
  const avatarsDir = path.join(process.cwd(), "public", "avatars");
  for (const { ext, mime } of STATIC_EXTENSIONS) {
    const filePath = path.join(avatarsDir, `${username}${ext}`);
    try {
      const buffer = await fs.readFile(filePath);
      if (buffer.length > 0) {
        return { buffer, contentType: mime, source: "static" };
      }
    } catch {
      // File doesn't exist; try next extension
    }
  }
  return null;
}

async function readDiskCache(username: string): Promise<AvatarResult | null> {
  const metaPath = path.join(TMP_CACHE_DIR, `${username}.json`);
  const binPath = path.join(TMP_CACHE_DIR, `${username}.bin`);
  try {
    const metaRaw = await fs.readFile(metaPath, "utf8");
    const meta = JSON.parse(metaRaw) as { contentType: string; expiresAt: number };
    if (Date.now() > meta.expiresAt) {
      return null;
    }
    const buffer = await fs.readFile(binPath);
    if (buffer.length === 0) return null;
    return { buffer, contentType: meta.contentType, source: "disk" };
  } catch {
    return null;
  }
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

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

async function resolveInstagramImageUrl(username: string): Promise<string | null> {
  // Strategy 1: Public web profile API endpoint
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
    if (apiRes.ok) {
      const payload = (await apiRes.json()) as {
        data?: { user?: { profile_pic_url_hd?: string; profile_pic_url?: string } };
      };
      const picUrl =
        payload?.data?.user?.profile_pic_url_hd || payload?.data?.user?.profile_pic_url;
      if (picUrl && isAllowedInstagramImageHost(picUrl)) {
        return picUrl;
      }
    }
  } catch {
    // Fall through to HTML scraping
  }

  // Strategy 2: Profile page HTML og:image / embedded JSON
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
    if (pageRes.ok) {
      const html = await pageRes.text();
      const extracted = extractInstagramAvatarUrlFromHtml(html);
      if (extracted) return extracted;
    }
  } catch {
    // Fall through to fallback avatar
  }

  return null;
}

export async function fetchLiveInstagramAvatar(
  username: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const imageUrl = await resolveInstagramImageUrl(username);
  if (!imageUrl) return null;

  try {
    const imgRes = await fetchWithTimeout(imageUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });
    if (!imgRes.ok) return null;

    const contentType = imgRes.headers.get("content-type")?.split(";")[0]?.trim() || "";
    if (!contentType.startsWith("image/")) return null;

    const arrayBuffer = await imgRes.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_AVATAR_BYTES) {
      return null;
    }

    return { buffer: Buffer.from(arrayBuffer), contentType };
  } catch {
    return null;
  }
}

async function loadAndCacheAvatar(username: string): Promise<AvatarResult> {
  const staticHit = await readStaticAvatar(username);
  if (staticHit) return staticHit;

  const memHit = memoryCache.get(username);
  if (memHit && Date.now() < memHit.expiresAt) {
    return { buffer: memHit.buffer, contentType: memHit.contentType, source: "memory" };
  }

  const diskHit = await readDiskCache(username);
  if (diskHit) {
    memoryCache.set(username, {
      buffer: diskHit.buffer,
      contentType: diskHit.contentType,
      expiresAt: Date.now() + IMAGE_CACHE_TTL_MS,
    });
    return diskHit;
  }

  const live = await fetchLiveInstagramAvatar(username);
  if (live) {
    const expiresAt = Date.now() + IMAGE_CACHE_TTL_MS;
    memoryCache.set(username, { ...live, expiresAt });
    await writeDiskCache(username, live.buffer, live.contentType, expiresAt);
    return { ...live, source: "fetched" };
  }

  const fallbackSvg = buildFallbackAvatarSvg(username);
  return {
    buffer: Buffer.from(fallbackSvg, "utf8"),
    contentType: "image/svg+xml",
    source: "fallback",
  };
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
