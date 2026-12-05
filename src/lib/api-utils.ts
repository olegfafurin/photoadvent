import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

import {
  mutateAdvent,
  MutationError,
} from "./advent-storage";

export function authorize(req: NextRequest): boolean {
  const expected = process.env.ADVENT_UPDATE_KEY;
  const provided = req.headers.get("x-update-key");

  if (!expected || !provided) {
    return false;
  }

  const a = Buffer.from(expected);
  const b = Buffer.from(provided);

  if (a.length !== b.length) {
    return false;
  }

  return timingSafeEqual(a, b);
}

export async function handleMutation(
  req: NextRequest,
  mutation: Parameters<typeof mutateAdvent>[0]
) {
  if (!authorize(req)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const data = await mutateAdvent(mutation);

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    if (error instanceof MutationError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }

    console.error("Advent mutation failed:", error);

    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
