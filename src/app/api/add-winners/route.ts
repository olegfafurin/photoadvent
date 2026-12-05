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
      { success: false, error: "Expected [username, dayId]" },
      { status: 400 }
    );
  }

  const [username, dayId] = body;
  const normalizedUsername = username.trim();

  return handleMutation(req, (data) => {
    const day = data.days.find((d) => d.day === dayId);

    if (!day) {
      throw new MutationError("Day not found", 404);
    }

    if (!day.winners.includes(normalizedUsername)) {
      day.winners.push(normalizedUsername);
    }
  });
}
