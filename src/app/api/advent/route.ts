
import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { AdventQuizSchema } from "@/lib/advent-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  try {
    const result = await get("advent.json", {
      access: "private",
      useCache: false,
    });

    if (!result || result.statusCode !== 200) {
      return NextResponse.json(
        { error: "Advent data not found" },
        {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const raw = await new Response(result.stream).text();
    const parsed = JSON.parse(raw);

    const validation = AdventQuizSchema.safeParse(parsed);

    if (!validation.success) {
      console.error(
        "Stored Advent data is invalid:",
        validation.error.issues
      );

      return NextResponse.json(
        { error: "Stored Advent data is invalid" },
        {
          status: 500,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    return NextResponse.json(validation.data, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Advent read failed:", error);

    return NextResponse.json(
      { error: "Failed to load Advent data" },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
