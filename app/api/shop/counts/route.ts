import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getCartCount } from "@/lib/data/cart";
import { getWishlistCount } from "@/lib/data/wishlist";

export async function GET() {
  const session = await getSession();

  try {
    const [cartCount, wishlistCount] = await Promise.all([
      getCartCount(),
      session?.user ? getWishlistCount() : Promise.resolve(null),
    ]);

    return NextResponse.json(
      { cartCount, wishlistCount },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Failed to fetch shop counts:", error);
    return NextResponse.json(
      { cartCount: 0, wishlistCount: null },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

