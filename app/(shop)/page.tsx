import HeroSection from "@/components/Home/HeroSection";
import EnergyDrinksDealBanner from "@/components/Home/EnergyDrinksDealBanner";
import SmoothieShowcaseSection from "@/components/Home/SmoothieShowcaseSection";
import CollectionsSection from "@/components/Home/CollectionsSection";
import TaglineBanner from "@/components/Home/TaglineBanner";
import GiftExperienceSection from "@/components/Home/GiftExperienceSection";
import VideoShowcaseSection from "@/components/Home/VideoShowcaseSection";
import Testimonials from "@/components/Home/Testimonials";

import { getOrders } from "@/lib/data/order";
import { getSession } from "@/lib/session";
import { Suspense } from "react";

async function CollectionsSectionWrapper() {
  const [session, ordersData] = await Promise.all([getSession(), getOrders()]);
  const isLoggedIn = !!session?.user;
  const pastOrdersCount = ordersData.total || 0;
  return <CollectionsSection pastOrdersCount={pastOrdersCount} isLoggedIn={isLoggedIn} />;
}

export default function Home() {
  return (
    <div className="min-h-screen bg-white overflow-x-clip w-full relative">
      <HeroSection />
      <Suspense fallback={<CollectionsSection pastOrdersCount={0} isLoggedIn={false} />}>
        <CollectionsSectionWrapper />
      </Suspense>
      <TaglineBanner />
      <SmoothieShowcaseSection />
      <EnergyDrinksDealBanner />      
      <GiftExperienceSection />
      <VideoShowcaseSection />
      <Testimonials />
    </div>
  );
}
