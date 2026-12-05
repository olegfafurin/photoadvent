import { NextRequest, NextResponse } from "next/server";
import { handleMutation } from "@/lib/api-utils";
import { MutationError } from "@/lib/advent-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (
    !Array.isArray(body) ||
    body.length !== 2 ||
    typeof body[0] !== "string" ||
    !body[0].trim() ||
    !Number.isInteger(body[1]) ||
    body[1] < 1
  ) {
    return NextResponse.json(
      { success: false, error: "Expected [countryName, dayId]" },
      { status: 400 }
    );
  }

  const [countryName, dayId] = body;
  const normalizedCountry = countryName.trim();

  return handleMutation(req, (data) => {
    const day = data.days.find((d) => d.day === dayId);

    if (!day) {
      throw new MutationError("Day not found", 404);
    }

    if (day.country !== null) {
      throw new MutationError(
        "Answer has already been set",
        409
      );
    }

    day.country = normalizedCountry;
  });
}
