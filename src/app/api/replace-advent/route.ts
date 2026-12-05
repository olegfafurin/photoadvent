import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";

import { authorize } from "@/lib/api-utils";
import { writeAdvent, MutationError } from "@/lib/advent-storage";
import { AdventQuizSchema } from "@/lib/advent-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!authorize(req)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const validation = AdventQuizSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid Advent document",
        details: validation.error.issues,
      },
      { status: 422 }
    );
  }

  try {
    const current = await get("advent.json", {
      access: "private",
      useCache: false,
    });

    if (!current || current.statusCode !== 200) {
      return NextResponse.json(
        { success: false, error: "Current Blob not found" },
        { status: 404 }
      );
    }

    const etag = current.blob.etag;

    await writeAdvent(validation.data, etag);

    return NextResponse.json({
      success: true,
      message: "Advent data replaced",
    });
  } catch (error) {
    if (error instanceof MutationError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }

    console.error("Advent replacement failed:", error);

    return NextResponse.json(
      { success: false, error: "Replacement failed" },
      { status: 500 }
    );
  }
}
