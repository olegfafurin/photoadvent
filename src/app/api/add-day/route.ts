
import { NextRequest, NextResponse } from "next/server";
import { handleMutation } from "@/lib/api-utils";
import { MutationError } from "@/lib/advent-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (
    !Array.isArray(body) ||
    body.length !== 1 ||
    !Number.isInteger(body[0]) ||
    body[0] < 1
  ) {
    return NextResponse.json(
      { success: false, error: "Expected [dayId]" },
      { status: 400 }
    );
  }

  const [dayId] = body;

  return handleMutation(req, (data) => {
    if (dayId > data.totalDays || dayId > 31) {
      throw new MutationError(
        "Day exceeds the Advent season",
        400
      );
    }

    if (data.days.some((d) => d.day === dayId)) {
      throw new MutationError(
        `Day ${dayId} already exists`,
        409
      );
    }

    const year = Number(
      data.days[0]?.date.slice(0, 4) ??
      data.seasonLabel.match(/\d{4}/)?.[0]
    );

    if (!Number.isInteger(year) || year < 2000) {
      throw new MutationError(
        "Cannot determine Advent year",
        500
      );
    }

    const newDay = {
      day: dayId,
      date: `${year}-12-${String(dayId).padStart(2, "0")}`,
      photo: `/photos/day-${String(dayId).padStart(2, "0")}.jpg`,
      country: null,
      winners: [],
    };

    data.days.push(newDay);

    data.days.sort((a, b) => a.day - b.day);
  });
}
