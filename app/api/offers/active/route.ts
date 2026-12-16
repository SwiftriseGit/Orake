import { NextResponse } from "next/server";
import { getActivePublicOffer } from "@/lib/data/offers";

export async function GET() {
  try {
    const offer = await getActivePublicOffer();
    return NextResponse.json(
      { offer },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Failed to load active offer:", error);
    return NextResponse.json(
      { error: "Failed to load offer" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
