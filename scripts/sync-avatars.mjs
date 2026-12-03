#!/usr/bin/env node
/**
 * Optional local pre-cache helper:
 * Reads data/advent.json, collects all Instagram handles, and downloads any
 * missing profile photos into public/avatars/<handle>.<ext>.
 * Useful when running locally before `git push` if Instagram rate-limits cloud IPs.
 */
import { promises as fs } from "node:fs";
import path from "node:path";

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function normalizeUsername(raw) {
  return String(raw || "").trim().replace(/^@+/, "").toLowerCase();
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#x26;/gi, "&")
    .replace(/&#38;/g, "&")
    .replace(/\\u0026/g, "&")
    .replace(/\\\//g, "/");
}

function extractImageUrlFromHtml(html) {
  const metaMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  if (metaMatch?.[1]) return decodeHtmlEntities(metaMatch[1]);

  const jsonMatch =
    html.match(/"profile_pic_url_hd"\s*:\s*"([^"]+)"/) ||
    html.match(/"profile_pic_url"\s*:\s*"([^"]+)"/);
  return jsonMatch?.[1] ? decodeHtmlEntities(jsonMatch[1]) : null;
}

async function fetchAvatarUrl(username) {
  try {
    const res = await fetch(
      `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "x-ig-app-id": "936619743392459",
          Accept: "application/json",
        },
      }
    );
    if (res.ok) {
      const json = await res.json();
      const url = json?.data?.user?.profile_pic_url_hd || json?.data?.user?.profile_pic_url;
      if (url) return url;
    }
  } catch {
    // Fall through
  }

  try {
    const res = await fetch(`https://www.instagram.com/${encodeURIComponent(username)}/`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
        Accept: "text/html",
      },
    });
    if (res.ok) {
      const html = await res.text();
      return extractImageUrlFromHtml(html);
    }
  } catch {
    // Ignore
  }
  return null;
}

async function main() {
  const root = process.cwd();
  const dataPath = path.join(root, "data", "advent.json");
  const avatarsDir = path.join(root, "public", "avatars");
  await fs.mkdir(avatarsDir, { recursive: true });

  const quiz = JSON.parse(await fs.readFile(dataPath, "utf8"));
  const handles = new Set();

  for (const key of Object.keys(quiz.players || {})) {
    const h = normalizeUsername(key);
    if (h) handles.add(h);
  }
  for (const day of quiz.days || []) {
    for (const winner of day.winners || []) {
      const h = normalizeUsername(winner);
      if (h) handles.add(h);
    }
  }

  const force = process.argv.includes("--force");
  console.log(`Checking ${handles.size} Instagram handle(s)...`);

  for (const handle of [...handles].sort()) {
    const existing = await Promise.all(
      [".jpg", ".jpeg", ".png", ".webp"].map((ext) =>
        fs
          .access(path.join(avatarsDir, `${handle}${ext}`))
          .then(() => ext)
          .catch(() => null)
      )
    );
    if (!force && existing.some(Boolean)) {
      console.log(`  [cached] @${handle}`);
      continue;
    }

    const url = await fetchAvatarUrl(handle);
    if (!url) {
      console.log(`  [miss]   @${handle} (will use runtime fetch / monogram fallback)`);
      continue;
    }

    const imgRes = await fetch(url);
    if (!imgRes.ok) {
      console.log(`  [error]  @${handle} HTTP ${imgRes.status}`);
      continue;
    }
    const contentType = (imgRes.headers.get("content-type") || "").split(";")[0].trim();
    const ext = MIME_TO_EXT[contentType] || ".jpg";
    const buf = Buffer.from(await imgRes.arrayBuffer());
    await fs.writeFile(path.join(avatarsDir, `${handle}${ext}`), buf);
    console.log(`  [saved]  @${handle} -> public/avatars/${handle}${ext}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
