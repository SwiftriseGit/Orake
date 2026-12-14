import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAdminOrders } from "@/lib/data/admin-orders";
import { normalizeOrderFilters } from "@/lib/queries/admin";

import { normalizeFulfillmentFilter } from "@/lib/order-state";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = req.nextUrl;
  const filters = normalizeOrderFilters({
    search: searchParams.get("search") || "",
    fulfillment: normalizeFulfillmentFilter(searchParams.get("fulfillment")),
    dateFrom: searchParams.get("dateFrom") || "",
    dateTo: searchParams.get("dateTo") || "",
    page: Number(searchParams.get("page") || 1),
    limit: Number(searchParams.get("limit") || 8),
  });

  try {
    const data = await getAdminOrders(filters);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to fetch admin orders:", error);
    return NextResponse.json({ error: "Failed to fetch admin orders" }, { status: 500 });
  }
}
