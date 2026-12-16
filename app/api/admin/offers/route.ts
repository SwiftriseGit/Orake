import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getOrCreateNewUserOffer } from "@/lib/data/offers";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const offer = await getOrCreateNewUserOffer();
    return NextResponse.json(
      { offer },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Failed to fetch new user offer:", error);
    return NextResponse.json(
      { error: "Failed to fetch offer settings" },
      { status: 500 }
    );
  }
}
