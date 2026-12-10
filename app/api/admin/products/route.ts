import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAdminProducts } from "@/lib/data/admin-products";
import { normalizeProductFilters } from "@/lib/queries/admin";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = req.nextUrl;
  const filters = normalizeProductFilters({
    search: searchParams.get("search") || "",
    page: Number(searchParams.get("page") || 1),
    limit: Number(searchParams.get("limit") || 8),
  });

  try {
    const data = await getAdminProducts(filters);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to fetch admin products:", error);
    return NextResponse.json({ error: "Failed to fetch admin products" }, { status: 500 });
  }
}
