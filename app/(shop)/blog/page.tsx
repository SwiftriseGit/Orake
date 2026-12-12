import type { Metadata } from "next";
import { Suspense } from "react";
import HeroSection from "@/components/Blogs/HeroSection";
import CTASection from "@/components/Blogs/CTASection";
import NewsBlogs from "@/components/Blogs/NewsBlogs";
import { InfoPageSkeleton } from "@/components/ShopSkeletons";
import { getPublishedBlogs } from "@/lib/data/blog";

export const metadata: Metadata = {
  title: "Orake Blog — Gut Health, Flavor & Lifestyle",
  description:
    "Latest articles on gut health science, hydration, flavor development, and the Orake lifestyle. Stay informed, stay refreshed.",
};

async function BlogListContent() {
  const posts = await getPublishedBlogs();
  return <NewsBlogs posts={posts} />;
}

export default function BlogPage() {
  return (
    <div className="flex flex-col min-h-dvh bg-white">
      <HeroSection />

      <Suspense fallback={<InfoPageSkeleton />}>
        <BlogListContent />
      </Suspense>

      <CTASection />
    </div>
  );
}
