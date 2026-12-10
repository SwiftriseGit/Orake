import { NextRequest, NextResponse } from "next/server";
import { getProductsBySlugs } from "@/lib/data/product";

export async function GET(req: NextRequest) {
  const rawSlugs = req.nextUrl.searchParams.get("slugs") || "";
  const slugs = rawSlugs
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const products = await getProductsBySlugs(slugs);
    return NextResponse.json({ products });
  } catch (error) {
    console.error("Failed to fetch products by slugs:", error);
    return NextResponse.json({ products: [], error: "Failed to fetch products" }, { status: 500 });
  }
}
