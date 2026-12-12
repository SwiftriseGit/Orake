"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { headingFont, bodyFont } from "@/lib/fonts";
import ProductCard from "@/components/Product/ProductCard";
import type { ProductType } from "@/models/Product";

interface CollectionsSectionProps {
  initialProducts?: ProductType[];
  initialWishlistIds?: string[];
  isLoggedIn?: boolean;
}

export default function CollectionsSection({
  initialProducts = [],
  initialWishlistIds = [],
  isLoggedIn = false,
}: CollectionsSectionProps) {
  const count = initialProducts.length;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(count >= 3);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    if (count < 3) return;
    updateScrollButtons();
    window.addEventListener("resize", updateScrollButtons);
    return () => window.removeEventListener("resize", updateScrollButtons);
  }, [count, updateScrollButtons]);

  const scrollByAmount = (direction: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.min(el.clientWidth * 0.8, 380);
    el.scrollBy({
      left: direction === "left" ? -step : step,
      behavior: "smooth",
    });
  };

  return (
    <section className="relative bg-white pt-20 pb-24 px-6 sm:px-12 lg:px-20 overflow-hidden">
      {/* Subtle decorative radial glow behind featured lineup */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-32 left-1/2 -translate-x-1/2 w-[min(90vw,560px)] h-[320px] rounded-full bg-[radial-gradient(ellipse,rgba(194,91,94,0.08)_0%,transparent_70%)]"
      />

      <div className="relative max-w-[1200px] mx-auto">
        {/* Heading */}
        <motion.div
          initial={{ opacity: 0, y: -30, filter: "blur(10px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={{ once: false, margin: "-100px" }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="mb-10 sm:mb-12 text-center flex flex-col items-center"
        >
          <div className="bg-black text-white px-4 py-1 rounded-full text-xs font-bold tracking-[0.3em] uppercase mb-4 shadow-[0_0_15px_rgba(0,0,0,0.5)]">
            Fresh Drops
          </div>
          <h2 className={`${headingFont.className} text-[clamp(2.35rem,6.5vw,5.5rem)] font-black uppercase tracking-tight leading-[0.95] text-transparent bg-clip-text bg-black`}>
            OUR COLLECTIONS
          </h2>
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false }}
            transition={{ duration: 0.6 }}
            className={`${bodyFont.className} mt-4 text-sm md:text-base text-gray-900 max-w-2xl`}
          >
            Curated small-batch flavors and limited drops — crafted for bold taste seekers. Discover what&apos;s new and shop featured releases before they sell out.
          </motion.p>
        </motion.div>

        {/* 0 Featured Products — Positive Coming Soon Card */}
        {count === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl mx-auto rounded-[2rem] bg-gradient-to-br from-[#f8f8fa] via-[#f4f4f5] to-[#fdf2f2] border border-black/5 p-8 sm:p-12 text-center shadow-[0_14px_40px_rgba(0,0,0,0.05)]"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#15161b] text-[#f2c56f] flex items-center justify-center mx-auto mb-5 shadow-md">
              <Sparkles size={22} />
            </div>
            <p className={`${bodyFont.className} text-[11px] font-bold uppercase tracking-[0.25em] text-[#c25b5e] mb-2`}>
              Fresh Drops Brewing
            </p>
            <h3 className={`${headingFont.className} text-3xl sm:text-4xl font-black uppercase tracking-wide text-[#15161b]`}>
              Exciting Flavors Coming Soon
            </h3>
            <p className={`${bodyFont.className} text-sm sm:text-base text-gray-600 mt-3 max-w-lg mx-auto leading-relaxed`}>
              We&apos;re crafting our next batch of crisp prebiotic sodas. Stay tuned for new limited releases — or sip our full signature lineup available right now!
            </p>
            <div className="mt-7">
              <Link
                href="/products"
                className={`${bodyFont.className} inline-flex items-center gap-2 bg-[#15161b] hover:bg-[#c25b5e] text-white px-8 py-3.5 rounded-full text-xs font-bold uppercase tracking-widest transition-all shadow-md hover:shadow-lg`}
              >
                Explore All Products <ArrowRight size={15} />
              </Link>
            </div>
          </motion.div>
        )}

        {/* 1 Featured Product — Centered Single Showcase */}
        {count === 1 && (
          <div className="flex justify-center pt-4 md:pt-8">
            <div className="w-full max-w-[340px]">
              <ProductCard
                product={initialProducts[0]}
                isWishlist={initialWishlistIds.includes(initialProducts[0]._id)}
                isLoggedIn={isLoggedIn}
              />
            </div>
          </div>
        )}

        {/* 2 Featured Products — Balanced Centered Duo */}
        {count === 2 && (
          <div className="flex flex-col sm:flex-row items-center justify-center gap-12 md:gap-16 pt-4 md:pt-8">
            {initialProducts.map((product) => (
              <div key={product._id} className="w-full max-w-[340px]">
                <ProductCard
                  product={product}
                  isWishlist={initialWishlistIds.includes(product._id)}
                  isLoggedIn={isLoggedIn}
                />
              </div>
            ))}
          </div>
        )}

        {/* 3+ Featured Products — Sleek Horizontal Scroll Track */}
        {count >= 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#f4f4f5] border border-black/5">
                <span className="w-2 h-2 rounded-full bg-[#c25b5e]" />
                <span className={`${bodyFont.className} text-[11px] font-bold uppercase tracking-[0.16em] sm:tracking-[0.2em] text-[#15161b]`}>
                  {count} Featured Releases
                </span>
              </div>

              {(canScrollLeft || canScrollRight) && (
                <div className="flex items-center gap-2">
                  <span className={`${bodyFont.className} sm:hidden text-[10px] font-bold uppercase tracking-widest text-gray-400 mr-1`}>
                    Swipe
                  </span>
                  <button
                    type="button"
                    aria-label="Scroll featured products left"
                    onClick={() => scrollByAmount("left")}
                    disabled={!canScrollLeft}
                    className="w-10 h-10 rounded-full border border-black/10 bg-white hover:bg-[#15161b] hover:text-white text-[#15161b] flex items-center justify-center transition-all shadow-sm disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll featured products right"
                    onClick={() => scrollByAmount("right")}
                    disabled={!canScrollRight}
                    className="w-10 h-10 rounded-full border border-black/10 bg-white hover:bg-[#15161b] hover:text-white text-[#15161b] flex items-center justify-center transition-all shadow-sm disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              {canScrollLeft && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden md:block absolute left-0 top-0 bottom-0 w-10 z-20 bg-gradient-to-r from-white to-transparent"
                />
              )}
              {canScrollRight && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden md:block absolute right-0 top-0 bottom-0 w-12 z-20 bg-gradient-to-l from-white to-transparent"
                />
              )}

              <div
                ref={scrollRef}
                onScroll={updateScrollButtons}
                className="flex gap-7 md:gap-10 overflow-x-auto snap-x snap-mandatory scroll-smooth pt-6 pb-8 px-2 sm:px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {initialProducts.map((product) => (
                  <div
                    key={product._id}
                    className="shrink-0 w-[285px] sm:w-[320px] md:w-[340px] snap-center"
                  >
                    <ProductCard
                      product={product}
                      isWishlist={initialWishlistIds.includes(product._id)}
                      isLoggedIn={isLoggedIn}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {count > 0 && (
          <div className="mt-10 text-center">
            <Link
              href="/products"
              className={`${bodyFont.className} inline-flex items-center gap-2 px-7 py-3.5 rounded-full border-2 border-[#15161b] text-[#15161b] hover:bg-[#15161b] hover:text-white text-xs font-bold uppercase tracking-widest transition-all`}
            >
              View All Products <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
