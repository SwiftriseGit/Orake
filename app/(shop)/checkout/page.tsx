import CheckoutForm from "@/components/Checkout/CheckoutForm";
import type { Metadata } from "next";
import { getCart } from "@/lib/data/cart";
import { getAddresses } from "@/lib/data/address";
import { getSession } from "@/lib/session";
import { headers } from "next/headers";
import { Suspense } from "react";

import { titleFont } from "@/lib/fonts";
import { CheckoutContentSkeleton } from "@/components/ShopSkeletons";

export const metadata: Metadata = {
  title: "Checkout | Orake",
  description: "Securely complete your purchase.",
};

async function CheckoutContent() {
  await headers();
  const [session, cartData, addresses] = await Promise.all([
    getSession(),
    getCart(),
    getAddresses(),
  ]);

  // Pass down session status to the client
  return (
    <CheckoutForm
      key={session?.user?.id || "guest"}
      initialCartItems={cartData?.items || []}
      user={session?.user || null}
      initialAddresses={addresses}
    />
  );
}

export default function CheckoutPage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="relative bg-gradient-to-b from-[#15161b] via-[#1a1b22] to-[#15161b] pt-24 pb-10 sm:pt-32 sm:pb-14 md:pt-40 md:pb-20 px-4 sm:px-6 text-center overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute w-64 h-64 sm:w-96 sm:h-96 bg-[#c25b5e]/10 rounded-full blur-[120px] -top-20 -right-20" />
        </div>
        <div className="relative z-10">
          <h1 className={`${titleFont.className} text-3xl sm:text-5xl md:text-7xl text-white tracking-tight uppercase leading-none`}>
            CHECKOUT
          </h1>
        </div>
      </div>
      <Suspense fallback={<CheckoutContentSkeleton />}>
        <CheckoutContent />
      </Suspense>
    </div>
  );
}
