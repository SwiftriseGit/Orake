import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAdminCancellations } from "@/lib/data/admin-cancellations";
import { normalizeCancellationFilterValue } from "@/lib/order-state";
import { normalizeCancellationFilters } from "@/lib/queries/admin";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = req.nextUrl;
  const filters = normalizeCancellationFilters({
    search: searchParams.get("search") || "",
    filter: normalizeCancellationFilterValue(searchParams.get("filter")),
    page: Number(searchParams.get("page") || 1),
    limit: Number(searchParams.get("limit") || 8),
  });

  try {
    const data = await getAdminCancellations(filters);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to fetch admin cancellations:", error);
    return NextResponse.json(
      { error: "Failed to fetch cancellation requests" },
      { status: 500 }
    );
  }
}
