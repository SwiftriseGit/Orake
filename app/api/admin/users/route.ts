import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAdminUsers, type UserStatusFilter } from "@/lib/data/admin-users";
import { normalizeUserFilters } from "@/lib/queries/admin";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = req.nextUrl;
  const filters = normalizeUserFilters({
    search: searchParams.get("search") || "",
    role: searchParams.get("role") || "all",
    provider: searchParams.get("provider") || "all",
    status: (searchParams.get("status") as UserStatusFilter) || "active",
    page: Number(searchParams.get("page") || 1),
    limit: Number(searchParams.get("limit") || 8),
  });

  try {
    const data = await getAdminUsers(filters);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to fetch admin users:", error);
    return NextResponse.json({ error: "Failed to fetch admin users" }, { status: 500 });
  }
}
