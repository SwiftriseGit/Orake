import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAdminBlogs } from "@/lib/data/admin-blogs";
import { normalizeBlogFilters } from "@/lib/queries/admin";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = req.nextUrl;
  const rawStatus = searchParams.get("status");
  const status =
    rawStatus === "published" || rawStatus === "draft" ? rawStatus : "all";

  const filters = normalizeBlogFilters({
    search: searchParams.get("search") || "",
    status,
    page: Number(searchParams.get("page") || 1),
    limit: Number(searchParams.get("limit") || 8),
  });

  try {
    const data = await getAdminBlogs(filters);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to fetch admin blogs:", error);
    return NextResponse.json({ error: "Failed to fetch admin blogs" }, { status: 500 });
  }
}
