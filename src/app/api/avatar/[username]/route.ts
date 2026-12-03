import { NextResponse } from "next/server";
import {
  getOrFetchInstagramAvatar,
  isValidInstagramUsername,
  normalizeUsername,
} from "@/lib/instagram-avatar";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username: rawUsername } = await context.params;
  const username = normalizeUsername(rawUsername);

  if (!isValidInstagramUsername(username)) {
    return NextResponse.json({ error: "Invalid Instagram username" }, { status: 400 });
  }

  const result = await getOrFetchInstagramAvatar(username);

  // Cache real avatars aggressively at Vercel's Edge CDN after the first fetch;
  // keep fallback SVGs on a shorter cache so retries can pick up real photos later.
  const cacheControl =
    result.source === "fallback"
      ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=3600"
      : "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000";

  return new NextResponse(new Uint8Array(result.buffer), {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Cache-Control": cacheControl,
      "X-Avatar-Source": result.source,
    },
  });
}
