import type { Metadata } from "next";
import { getCart } from "@/lib/data/cart";
import { getSession } from "@/lib/session";
import CartHero from "@/components/Cart/CartHero";
import CartList from "@/components/Cart/CartList";
import { Suspense } from "react";
import { headers } from "next/headers";
import { CartContentSkeleton } from "@/components/ShopSkeletons";

export const metadata: Metadata = {
  title: "Your Cart — Orake",
  description: "Review your Orake prebiotic soda selections and checkout.",
};

async function CartContent() {
  await headers();
  const [session, res] = await Promise.all([
    getSession(),
    getCart(),
  ]);
  const items = res?.items ?? [];
  const isLoggedIn = !!session?.user;
  return (
    <>
      <CartHero itemCount={items.length} />
      <CartList initialItems={items} isLoggedIn={isLoggedIn} />
    </>
  );
}

export default function CartPage() {
  return (
    <div className="min-h-screen bg-white">
      <Suspense fallback={<CartContentSkeleton />}>
        <CartContent />
      </Suspense>
    </div>
  );
}