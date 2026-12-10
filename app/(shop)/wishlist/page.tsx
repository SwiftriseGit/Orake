import type { Metadata } from "next";
import WishlistHero from "@/components/Wishlist/WishlistHero";
import WishlistList from "@/components/Wishlist/WishlistList";
import WishlistSkeleton from "@/components/Wishlist/WishlistSkeleton";
import { getWishlist } from "@/lib/data/wishlist";
import { Suspense } from "react";
import { headers } from "next/headers";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Wishlist — Orake",
  description: "Your saved Orake favorites. Save products and add them to cart when ready.",
};

async function WishlistContent() {
  await headers();
  const [session, data] = await Promise.all([
    getSession(),
    getWishlist(),
  ]);
  const isLoggedIn = !!session?.user;

  return (
    <>
      <WishlistHero itemCount={isLoggedIn ? data.items.length : -1} />
      <WishlistList 
        initialItems={data.items} 
        isLoggedIn={isLoggedIn}
      />
    </>
  );
}

export default function WishlistPage() {
  return (
    <div className="min-h-screen bg-white">
      <Suspense fallback={<WishlistSkeleton />}>
        <WishlistContent />
      </Suspense>
    </div>
  );
}
