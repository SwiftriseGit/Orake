import type { Metadata } from "next";
import { Suspense } from "react";
import { titleFont, textFont } from "@/lib/fonts";
import TrackOrderClient from "@/components/TrackOrder/TrackOrderClient";
import { InfoPageSkeleton } from "@/components/ShopSkeletons";

export const metadata: Metadata = {
  title: "Track Your Order — Orake",
  description: "Check live order status and courier tracking updates for your Orake order.",
};

export default function TrackOrderPage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="relative bg-gradient-to-b from-[#15161b] via-[#1a1b22] to-[#15161b] pt-28 pb-14 md:pt-36 md:pb-20 px-4 sm:px-6 text-center overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute w-64 h-64 sm:w-96 sm:h-96 bg-[#c25b5e]/10 rounded-full blur-[120px] -top-20 -right-20" />
        </div>
        <div className="relative z-10">
          <p className={`${textFont.className} text-[#f2c56f] text-xs font-bold uppercase tracking-[0.25em] mb-3`}>
            Live Order Lookup
          </p>
          <h1 className={`${titleFont.className} text-3xl sm:text-5xl md:text-7xl text-white tracking-tight uppercase leading-none`}>
            Track Order
          </h1>
        </div>
      </div>

      <Suspense fallback={<InfoPageSkeleton />}>
        <TrackOrderClient />
      </Suspense>
    </div>
  );
}
