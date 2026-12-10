import { getAllProducts } from "@/lib/data/product";
import BestSellingClient from "./BestSellingClient";
import { getUserWishlist } from "@/lib/data/wishlist";
import { getSession } from "@/lib/session";

export default async function BestSelling() {
    const [session, wishlistSlugs, products] = await Promise.all([
        getSession(),
        getUserWishlist(),
        getAllProducts(),
    ]);
    const isLoggedIn = !!session?.user;

    return (
        <BestSellingClient
            initialProducts={products}
            initialWishlistSlugs={wishlistSlugs}
            isLoggedIn={isLoggedIn}
        />
    );
}
