import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildReport } from "@/lib/report";

const querySchema = z.object({
  spotId: z.string().min(1)
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const parsed = querySchema.safeParse({
    spotId: request.nextUrl.searchParams.get("spotId")
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Missing or invalid `spotId` query parameter." },
      { status: 400 }
    );
  }

  try {
    const report = await buildReport(parsed.data.spotId);
    return NextResponse.json(report);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    const status = message === "Unknown spot" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
