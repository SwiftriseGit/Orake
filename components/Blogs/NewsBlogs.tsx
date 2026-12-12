"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { titleFont, textFont } from "@/lib/fonts";
import {
  formatBlogDateLabel,
  getBlogImageUrl,
  isBlogImageOptimizedByNext,
  type SerializedBlogPost,
} from "@/lib/blog-utils";

export default function NewsBlogs({ posts }: { posts: SerializedBlogPost[] }) {
  const [selectedTag, setSelectedTag] = useState<string>("All");

  const tags = useMemo(() => {
    const unique = Array.from(new Set(posts.map((p) => p.tag).filter(Boolean)));
    return unique.length > 1 ? ["All", ...unique] : [];
  }, [posts]);

  const visiblePosts =
    selectedTag === "All" ? posts : posts.filter((p) => p.tag === selectedTag);

  return (
    <section id="blogs" className="py-20 md:py-32 bg-white relative overflow-hidden">
      <div className="relative z-10 max-w-[1400px] mx-auto px-6 sm:px-12 lg:px-20">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false, amount: 0.3 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="text-center mb-12 md:mb-16 py-4"
        >
          <div className="inline-flex items-center justify-center gap-3 mb-6">
            <span className="h-[2px] w-8 bg-[#de3e4f]" />
            <span className={`${textFont.className} text-[#de3e4f] text-sm font-bold uppercase tracking-[0.2em]`}>
              THE GRID
            </span>
            <span className="h-[2px] w-8 bg-[#de3e4f]" />
          </div>
          <h2 className={`${titleFont.className} text-[clamp(3.5rem,6vw,5.5rem)] uppercase leading-[0.95] tracking-wide text-[#15161b]`}>
            Latest <span className="text-[#de3e4f] block sm:inline">Intel.</span>
          </h2>
          <p className={`${textFont.className} text-gray-400 text-sm md:text-base tracking-[0.15em] uppercase max-w-lg mx-auto mt-5`}>
            Raw stories, bold ideas, and the science behind every sip. This is where the Orake culture lives.
          </p>
        </motion.div>

        {/* Category filter pills */}
        {tags.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 mb-12 md:mb-16">
            {tags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(tag)}
                  className={`${textFont.className} px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest transition-all border ${
                    active
                      ? "bg-[#15161b] text-white border-[#15161b] shadow-sm"
                      : "bg-white text-gray-500 border-gray-200 hover:border-[#de3e4f] hover:text-[#de3e4f]"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}

        {/* Grid */}
        {visiblePosts.length === 0 ? (
          <div className="text-center py-16 bg-gray-50 rounded-3xl border border-gray-100">
            <p className={`${titleFont.className} text-2xl uppercase tracking-wide text-[#15161b]`}>
              Fresh Articles Coming Soon
            </p>
            <p className={`${textFont.className} text-gray-500 text-sm mt-2`}>
              Check back shortly for new stories from the Orake team.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 lg:gap-20 w-full mx-auto">
            {visiblePosts.map((post, idx) => (
              <motion.div
                key={post._id || post.slug}
                initial={{ opacity: 0, y: 50 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.2 }}
                transition={{ duration: 0.8, delay: Math.min(idx, 3) * 0.1, ease: "easeOut" }}
              >
                <Link href={`/blog/${post.slug}`} className="block group">
                  <article className="cursor-pointer flex flex-col items-start text-left relative h-full">
                    {/* Image Container */}
                    <div className="relative w-full aspect-[4/5] md:aspect-square lg:aspect-[4/3] xl:aspect-[16/10] overflow-hidden rounded-[2rem] lg:rounded-[3rem] mb-8 bg-[#15161b]">
                      {(() => {
                        const coverUrl = getBlogImageUrl(post.image);
                        return (
                          <Image
                            src={coverUrl}
                            alt={post.title}
                            fill
                            sizes="(max-width: 768px) 100vw, 50vw"
                            unoptimized={!isBlogImageOptimizedByNext(coverUrl)}
                            className="object-cover transition-transform duration-1000 group-hover:scale-105"
                          />
                        );
                      })()}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

                      {/* Floating Tag */}
                      <div className={`${textFont.className} absolute top-6 left-6 bg-white/90 backdrop-blur-md text-[#15161b] text-xs font-bold px-4 py-2 rounded-full uppercase tracking-wider shadow-lg transform -translate-y-2 group-hover:translate-y-0 transition-transform duration-500`}>
                        {post.tag}
                      </div>
                    </div>

                    {/* Meta */}
                    <div className={`${textFont.className} flex flex-wrap items-center gap-2.5 text-[12px] font-bold text-gray-400 uppercase tracking-[0.15em] mb-4`}>
                      <span>BY {post.author}</span>
                      <span className="text-[#de3e4f] text-[16px] leading-none">•</span>
                      <span>{formatBlogDateLabel(post.publishedDate)}</span>
                      {post.readTimeMinutes > 0 && (
                        <>
                          <span className="text-[#de3e4f] text-[16px] leading-none">•</span>
                          <span>{post.readTimeMinutes} MIN READ</span>
                        </>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className={`${titleFont.className} text-3xl uppercase tracking-wide text-[#15161b] leading-[1.1] mb-4 group-hover:text-[#de3e4f] transition-colors duration-300 line-clamp-3`}>
                      {post.title}
                    </h3>

                    {/* Excerpt */}
                    <p className={`${textFont.className} text-gray-500 text-lg leading-relaxed mb-8 line-clamp-3 font-light flex-grow`}>
                      {post.excerpt}
                    </p>

                    {/* Action Button */}
                    <div className={`${textFont.className} mt-auto flex items-center text-[#15161b] font-bold text-lg uppercase tracking-wider group-hover:text-[#de3e4f] transition-colors duration-300`}>
                      Read Article
                      <span className="ml-2 w-8 h-[2px] bg-[#15161b] block group-hover:bg-[#de3e4f] group-hover:w-12 transition-all duration-300" />
                    </div>
                  </article>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
