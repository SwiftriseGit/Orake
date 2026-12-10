import HeroSection from "@/components/Home/HeroSection";
import EnergyDrinksDealBanner from "@/components/Home/EnergyDrinksDealBanner";
import SmoothieShowcaseSection from "@/components/Home/SmoothieShowcaseSection";
import CollectionsSection from "@/components/Home/CollectionsSection";
import TaglineBanner from "@/components/Home/TaglineBanner";
import GiftExperienceSection from "@/components/Home/GiftExperienceSection";
import VideoShowcaseSection from "@/components/Home/VideoShowcaseSection";
import Testimonials from "@/components/Home/Testimonials";
import ProductSkeleton from "@/components/Product/ProductSkeleton";
import { getFeaturedProducts } from "@/lib/data/product";
import { getUserWishlist } from "@/lib/data/wishlist";
import { getSession } from "@/lib/session";
import { Suspense } from "react";

async function CollectionsSectionWrapper() {
  const [session, featuredProducts, wishlistIds] = await Promise.all([
    getSession(),
    getFeaturedProducts(),
    getUserWishlist(),
  ]);

  return (
    <CollectionsSection
      initialProducts={featuredProducts}
      initialWishlistIds={wishlistIds}
      isLoggedIn={!!session?.user}
    />
  );
}

export default function Home() {
  return (
    <div className="min-h-screen bg-white overflow-x-clip w-full relative">
      <HeroSection />
      <Suspense fallback={<ProductSkeleton />}>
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
