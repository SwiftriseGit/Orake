import { getFeaturedProducts } from "@/lib/data/product";
import BestSellingClient from "./BestSellingClient";
import { getUserWishlist } from "@/lib/data/wishlist"
import { getOrders } from "@/lib/data/order";
import { getSession } from "@/lib/session";

export default async function BestSelling() {
    const [session, wishlistSlugs, products, ordersData] = await Promise.all([
        getSession(),
        getUserWishlist(),
        getFeaturedProducts(),
        getOrders(),
    ]);
    const isLoggedIn = !!session?.user;
    const pastOrdersCount = ordersData.total || 0;
    
    return <BestSellingClient initialProducts={products} initialWishlistSlugs={wishlistSlugs} pastOrdersCount={pastOrdersCount} isLoggedIn={isLoggedIn} />;
}
