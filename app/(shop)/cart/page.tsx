import type { Metadata } from "next";
import { getCart } from "@/lib/data/cart";
import { getOrders } from "@/lib/data/order";
import { getSession } from "@/lib/session";
import CartHero from "@/components/Cart/CartHero";
import CartList from "@/components/Cart/CartList";
import { Suspense } from "react";
import { headers } from "next/headers";

export const metadata: Metadata = {
  title: "Your Cart — Orake",
  description: "Review your Orake prebiotic soda selections and checkout.",
};

async function CartContent() {
  await headers();
  const [session, res, ordersData] = await Promise.all([
    getSession(),
    getCart(),
    getOrders(),
  ]);
  const items = res?.items ?? [];
  const pastOrdersCount = ordersData.total;
  const isLoggedIn = !!session?.user;
  return (
    <>
      <CartHero itemCount={items.length} />
      <CartList initialItems={items} pastOrdersCount={pastOrdersCount} isLoggedIn={isLoggedIn} />
    </>
  );
}

export default function CartPage() {
  return (
    <div className="min-h-screen bg-white">
      <Suspense fallback={null}>
        <CartContent />
      </Suspense>
    </div>
  );
}