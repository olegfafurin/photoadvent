import { NextResponse } from "next/server";
import { buildAvatarResponseHeaders, isIfNoneMatchHit } from "@/lib/avatar-http";
import {
  getOrFetchInstagramAvatar,
  isValidInstagramUsername,
  normalizeUsername,
} from "@/lib/instagram-avatar";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username: rawUsername } = await context.params;
  const username = normalizeUsername(rawUsername);

  if (!isValidInstagramUsername(username)) {
    return NextResponse.json(
      { error: "Invalid Instagram username" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const result = await getOrFetchInstagramAvatar(username);
  const headers = buildAvatarResponseHeaders(result);

  if (
    result.source !== "fallback" &&
    isIfNoneMatchHit(request.headers.get("if-none-match"), headers.ETag)
  ) {
    return new NextResponse(null, { status: 304, headers });
  }

  return new NextResponse(new Uint8Array(result.buffer), {
    status: 200,
    headers,
  });
}
