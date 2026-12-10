import "server-only";
import { connectDB } from "@/lib/db";
import { Cart } from "@/models/Cart";
import "@/models/Product";
import { getSession } from "@/lib/session";
import { headers, cookies } from "next/headers";
import { resolveProductPrices } from "@/lib/pricing";

export async function getCart() {
  // No 'use cache' — per-user data must always be fresh
  await headers();
  try {
    const session = await getSession();
    const cookieStore = await cookies();
    const guestId = cookieStore.get("guestId")?.value;

    if (!session?.user && !guestId) return { items: [] };

    await connectDB();
    const query = session?.user ? { userId: session.user.id } : { guestId };
    const cart = await Cart.findOne(query).populate('items.productId').lean();
    
    if (!cart) return { items: [] };

    // Map to the shape expected by the frontend
    const isAuthenticated = !!session?.user;
    const mappedItems = cart.items
      .filter((item: any) => item.productId)
      .map((item: any) => {
        const product = item.productId;
        const discounted = resolveProductPrices(product, true);
        const current = resolveProductPrices(product, isAuthenticated);
        return {
          id: product._id.toString(),
          name: product.name,
          flavor: product.slug,
          price: current.effectivePrice,
          discountedPrice: discounted.effectivePrice,
          oldPrice: current.basePrice,
          discount: discounted.discountPercent,
          qty: item.quantity,
          image: product.image,
        };
      });

    return { items: mappedItems };
  } catch (error) {
    console.error("Failed to fetch cart:", error);
    return { items: [] };
  }
}

export async function getCartCount(): Promise<number> {
  await headers();
  try {
    const session = await getSession();
    const cookieStore = await cookies();
    const guestId = cookieStore.get("guestId")?.value;

    if (!session?.user && !guestId) return 0;
    await connectDB();
    const query = session?.user ? { userId: session.user.id } : { guestId };
    const cart = await Cart.findOne(query);
    if (!cart) return 0;
    return cart.items.length;
  } catch {
    return 0;
  }
}
