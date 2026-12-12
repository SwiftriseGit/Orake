import Image from "next/image";
import { headingFont, bodyFont } from "@/lib/fonts";
export default function SmoothieShowcaseSection() {
  return (
    <div className={`relative w-full ${bodyFont.className}`}>

      {/* Collections-style header placed outside the showcase section */}
      <div className="max-w-[1400px] mx-auto text-center mb-10 md:mb-12 px-5 sm:px-10 lg:px-16">
        <div className="bg-black text-white px-4 py-1 rounded-full text-xs font-bold tracking-[0.3em] uppercase mb-4 inline-block shadow-[0_0_10px_rgba(0,0,0,0.25)]">
          Fresh Drops
        </div>
        <h2 className={`${headingFont.className} text-[clamp(2.2rem,5.8vw,4.5rem)] leading-[0.95] font-black uppercase tracking-tight text-transparent bg-clip-text bg-black`}>
          SMOOTHIE SHOWCASE
        </h2>
        <p className={`${bodyFont.className} mt-4 text-sm md:text-base text-gray-600 max-w-2xl mx-auto`}>
          Our limited small-batch flavors — crafted with care and ready to refresh your day.
        </p>
        <p className={`${bodyFont.className} mt-3 text-sm md:text-base text-gray-600 max-w-2xl mx-auto`}>
          Each drop is small-batch and prebiotic-forward — bright fruit notes, subtle botanicals, and a clean finish. We source ingredients sustainably and craft each flavor in limited runs to preserve quality.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <a href="/products" className="inline-block bg-black text-white px-5 py-3 rounded-full text-sm font-semibold hover:opacity-90 transition">
            See full lineup
          </a>
          <a href="/about" className="inline-block text-gray-700 underline text-sm">
            Learn about our process
          </a>
        </div>
      </div>

      {/* ========== DESKTOP ========== */}
      <div className="hidden md:block relative h-[185dvh] xl:h-[195dvh] w-full overflow-clip">

        {/* Layer 1: Vanilla left + Placeholder right */}
        <div className="sticky top-[72px] lg:top-[84px] w-full h-[calc(100dvh-72px)] lg:h-[calc(100dvh-84px)] max-h-[820px] min-h-[540px] overflow-hidden grid grid-cols-2 z-10 bg-[#f4f4f4]">

          {/* Left — Strawberry Vanilla */}
          <div className="col-span-1 bg-[#cf797e] flex flex-col items-center justify-between pt-8 pb-8 px-6 relative overflow-hidden group">


            <div className="relative z-10 flex-1 min-h-0 w-full max-w-[440px] lg:max-w-[540px] xl:max-w-[660px] flex items-center justify-center">
              <Image
                src="/can1.png"
                alt="Strawberry Vanilla"
                fill
                sizes="(max-width: 1024px) 60vw, 660px"
                className="object-contain drop-shadow-[0_35px_30px_rgba(0,0,0,0.45)] scale-100 lg:scale-105 transition-all duration-700 ease-[cubic-bezier(0.25,0.8,0.25,1)] group-hover:scale-110 group-hover:-translate-y-3"
              />
            </div>

            <div className="relative z-10 flex flex-col items-center text-center pt-4 shrink-0">
              <h2 className="text-white text-3xl lg:text-4xl xl:text-5xl font-bold mb-1.5">Strawberry Vanilla</h2>
              <p className="text-white/90 text-base lg:text-lg xl:text-xl font-normal">Prebiotic Fiber Drink</p>
            </div>
          </div>


        </div>

        {/* Layer 2: Transparent left + Ginger Lemon right */}
        <div className="sticky top-[72px] lg:top-[84px] w-full h-[calc(100dvh-72px)] lg:h-[calc(100dvh-84px)] max-h-[820px] min-h-[540px] overflow-hidden grid grid-cols-2 z-20 pointer-events-none">

          {/* Left — Transparent (Vanilla shows through) */}
          <div className="col-span-1 bg-transparent pointer-events-none" />

          {/* Right — Ginger Lemon */}
          <div className="col-span-1 bg-[#dbba53] flex flex-col items-center justify-between pt-8 pb-8 px-6 relative overflow-hidden group pointer-events-auto">



            <div className="relative z-10 flex-1 min-h-0 w-full max-w-[440px] lg:max-w-[540px] xl:max-w-[660px] flex items-center justify-center">
              <Image
                src="/can2.png"
                alt="Ginger Lemon"
                fill
                sizes="(max-width: 1024px) 60vw, 660px"
                className="object-contain drop-shadow-[0_35px_30px_rgba(0,0,0,0.45)] scale-100 lg:scale-105 transition-all duration-700 ease-[cubic-bezier(0.25,0.8,0.25,1)] group-hover:scale-110 group-hover:-translate-y-3"
              />
            </div>

            <div className="relative z-10 flex flex-col items-center text-center pt-4 shrink-0">
              <h2 className="text-white text-3xl lg:text-4xl xl:text-5xl font-bold mb-1.5">Ginger Lemon</h2>
              <p className="text-white/90 text-base lg:text-lg xl:text-xl font-normal">Zero Sugar</p>
            </div>
          </div>
        </div>

      </div>

      {/* ========== MOBILE — Full-width stacked sticky ========== */}
      <div className="md:hidden relative h-[200dvh] w-full overflow-clip">

        {/* Layer 1 — Vanilla */}
        <div className="sticky top-0 w-full h-[100dvh] bg-[#cf797e] flex flex-col items-center justify-between pt-20 pb-8 px-5 z-10 overflow-hidden group">
          <div className="w-full text-left z-30 pointer-events-none shrink-0">
            <h3 className={`${headingFont.className} text-xl text-white font-black`}>Strawberry Vanilla</h3>
            <p className="text-xs text-white/90">Prebiotic fiber — small-batch release</p>
          </div>
          <div className="relative flex-1 min-h-0 w-full max-w-[460px] sm:max-w-[540px] my-3 flex items-center justify-center">
            <Image src="/can1.png" alt="Vanilla" fill sizes="(max-width: 640px) 100vw, 540px" className="object-contain drop-shadow-[0_30px_25px_rgba(0,0,0,0.45)] transition-all duration-700 ease-[cubic-bezier(0.25,0.8,0.25,1)] group-hover:scale-105 group-hover:-translate-y-2" />
          </div>
          <div className="text-center w-full flex flex-col items-center shrink-0">
            <h2 className="text-white text-2xl sm:text-4xl font-bold mb-1">Strawberry Vanilla</h2>
            <p className="text-white/90 text-sm sm:text-base font-normal">Prebiotic Fiber Drink</p>
          </div>
        </div>

        {/* Layer 2 — Lemon (scrolls up over Vanilla) */}
        <div className="sticky top-0 w-full h-[100dvh] bg-[#dbba53] flex flex-col items-center justify-between pt-20 pb-8 px-5 shadow-[0_-10px_30px_rgba(0,0,0,0.2)] z-20 overflow-hidden group">
          <div className="w-full text-right z-30 pointer-events-none shrink-0">
            <h3 className={`${headingFont.className} text-xl text-white font-black`}>Ginger Lemon</h3>
            <p className="text-xs text-white/90">Zero sugar — award-winning</p>
          </div>
          <div className="relative flex-1 min-h-0 w-full max-w-[460px] sm:max-w-[540px] my-3 flex items-center justify-center">
            <Image src="/can2.png" alt="Lemon" fill sizes="(max-width: 640px) 100vw, 540px" className="object-contain drop-shadow-[0_30px_25px_rgba(0,0,0,0.45)] transition-all duration-700 ease-[cubic-bezier(0.25,0.8,0.25,1)] group-hover:scale-105 group-hover:-translate-y-2" />
          </div>
          <div className="text-center w-full flex flex-col items-center shrink-0">
            <h2 className="text-white text-2xl sm:text-4xl font-bold mb-1">Ginger Lemon</h2>
            <p className="text-white/90 text-sm sm:text-base font-normal">Zero Sugar</p>
          </div>
        </div>

      </div>

    </div>
  );
}
