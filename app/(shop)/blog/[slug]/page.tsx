import { Suspense } from "react";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";
import { titleFont, textFont } from "@/lib/fonts";
import { getPublishedBlogBySlug, getPublishedBlogs } from "@/lib/data/blog";
import {
  formatBlogDateLabel,
  getBlogImageUrl,
  isBlogImageOptimizedByNext,
} from "@/lib/blog-utils";
import BlogMarkdown from "@/components/Blogs/BlogMarkdown";
import { InfoPageSkeleton } from "@/components/ShopSkeletons";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPublishedBlogBySlug(slug);

  if (!post) {
    return { title: "Post Not Found — Orake Blog" };
  }

  return {
    title: `${post.title} — Orake Blog`,
    description:
      post.excerpt ||
      `${post.tag} • By ${post.author} • ${formatBlogDateLabel(post.publishedDate)}. Read the full article on the Orake blog.`,
  };
}

async function BlogPostContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [post, allPosts] = await Promise.all([
    getPublishedBlogBySlug(slug),
    getPublishedBlogs(),
  ]);

  if (!post) {
    notFound();
  }

  const coverUrl = getBlogImageUrl(post.image);
  const dateLabel = formatBlogDateLabel(post.publishedDate);
  const morePosts = allPosts.filter((p) => p.slug !== post.slug).slice(0, 2);

  return (
    <>
      {/* Hero Section */}
      <div className="relative w-full min-h-[65vh] md:min-h-[70vh] bg-[#15161b] pt-32 pb-12 md:pt-40 md:pb-20 flex flex-col justify-end">
        <div className="absolute inset-0 z-0">
          <Image
            src={coverUrl}
            alt={post.title}
            fill
            unoptimized={!isBlogImageOptimizedByNext(coverUrl)}
            className="object-cover opacity-100"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#15161b] via-[#15161b]/70 md:via-[#15161b]/40 to-[#15161b]/30 md:to-transparent" />
        </div>

        <div className="relative z-10 w-full px-6 md:px-12 lg:px-24">
          <div className="max-w-4xl mx-auto">
            <Link
              href="/blog"
              className={`${textFont.className} inline-flex items-center gap-2 text-white/80 hover:text-white text-sm font-bold uppercase tracking-widest mb-8 transition-colors`}
            >
              <ArrowLeft size={16} />
              Back to Intel
            </Link>

            <div className="flex flex-wrap items-center gap-4 mb-6">
              <span className={`${textFont.className} bg-[#de3e4f] text-white text-xs font-bold px-4 py-1.5 rounded-full uppercase tracking-wider`}>
                {post.tag}
              </span>
              {dateLabel && (
                <span className={`${textFont.className} text-white/70 text-xs font-bold uppercase tracking-widest`}>
                  {dateLabel}
                </span>
              )}
              {post.readTimeMinutes > 0 && (
                <span className={`${textFont.className} inline-flex items-center gap-1.5 text-white/70 text-xs font-bold uppercase tracking-widest`}>
                  <Clock size={13} />
                  {post.readTimeMinutes} MIN READ
                </span>
              )}
            </div>

            <h1 className={`${titleFont.className} text-4xl md:text-6xl lg:text-7xl text-white uppercase leading-[1.05] tracking-wide mb-8`}>
              {post.title}
            </h1>

            <div className={`${textFont.className} flex items-center gap-3 text-white/90 text-sm font-bold uppercase tracking-[0.2em]`}>
              <div className="w-8 h-[2px] bg-[#de3e4f]" />
              <span>Written by {post.author}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Article Content */}
      <div className="max-w-3xl mx-auto px-6 md:px-12 pt-16 md:pt-24">
        <BlogMarkdown content={post.content} />
      </div>

      {/* More Articles */}
      {morePosts.length > 0 && (
        <div className="max-w-5xl mx-auto px-6 md:px-12 pt-20 mt-16 border-t border-gray-200">
          <div className="flex items-center justify-between mb-8">
            <h2 className={`${titleFont.className} text-2xl sm:text-3xl uppercase tracking-wide text-[#15161b]`}>
              More From The Grid
            </h2>
            <Link
              href="/blog"
              className={`${textFont.className} text-xs font-bold uppercase tracking-widest text-[#de3e4f] hover:text-[#15161b] transition-colors`}
            >
              All Articles →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {morePosts.map((other) => (
              <Link
                key={other._id || other.slug}
                href={`/blog/${other.slug}`}
                className="group bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col"
              >
                <div className="relative aspect-[16/9] bg-[#15161b] overflow-hidden">
                  {(() => {
                    const otherCover = getBlogImageUrl(other.image);
                    return (
                      <Image
                        src={otherCover}
                        alt={other.title}
                        fill
                        sizes="(max-width: 768px) 100vw, 50vw"
                        unoptimized={!isBlogImageOptimizedByNext(otherCover)}
                        className="object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    );
                  })()}
                  <span className={`${textFont.className} absolute top-4 left-4 bg-white/90 text-[#15161b] text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider`}>
                    {other.tag}
                  </span>
                </div>
                <div className="p-6 flex-1 flex flex-col">
                  <p className={`${textFont.className} text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-2`}>
                    BY {other.author} • {formatBlogDateLabel(other.publishedDate)}
                  </p>
                  <h3 className={`${titleFont.className} text-xl uppercase tracking-wide text-[#15161b] group-hover:text-[#de3e4f] transition-colors line-clamp-2`}>
                    {other.title}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export default function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <div className="bg-[#fafafa] min-h-screen pb-24">
      <Suspense fallback={<InfoPageSkeleton />}>
        <BlogPostContent params={params} />
      </Suspense>
    </div>
  );
}
