import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getTodayLabelSummary } from "@/lib/data/admin-orders";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const summary = await getTodayLabelSummary();
    return NextResponse.json(summary, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to fetch today's shipping label summary:", error);
    return NextResponse.json(
      { error: "Failed to fetch today's shipping label summary" },
      { status: 500 }
    );
  }
}
