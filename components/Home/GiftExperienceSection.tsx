"use client";
import Image from "next/image";
import { motion } from "framer-motion";
import { titleFont, textFont } from "@/lib/fonts";


export default function GiftExperienceSection() {
  return (
    <section className="relative overflow-hidden bg-[#ffffff] px-4 sm:px-8 lg:px-14 xl:px-24 pt-10 pb-12 sm:pt-14 sm:pb-16 md:pt-20 md:pb-20">
       
 
      <div className="relative mx-auto grid w-full max-w-[1440px] items-center gap-8 sm:gap-10 lg:grid-cols-2 lg:gap-12">

        {/* ━━━ Left Typography & CTA ━━━ */}
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: false, amount: 0.3 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="pt-2 relative z-10 text-center lg:text-left flex flex-col items-center lg:items-start"
        >
          <h2 className={`${titleFont.className} text-[clamp(2.6rem,5.5vw,5.75rem)] uppercase leading-[0.88] tracking-[0.01em] text-[#15161b] drop-shadow-sm`}>
            Gift The
            <br />
            <span className="text-[#de3e4f]">Experience</span>
          </h2>

          <p className={`${textFont.className} mt-5 sm:mt-7 max-w-[34ch] text-[clamp(1.05rem,1.8vw,1.75rem)] font-medium leading-[1.35] text-[#292a31]`}>
            Whether it&apos;s a birthday, a major win, or just a Tuesday night vibe, our curated gift boxes are built to impress. Share the gut-loving fizz, drop the flavor.
          </p>

          <button className={`${textFont.className} group mt-7 sm:mt-9 inline-flex items-center gap-3.5 sm:gap-4 rounded-full bg-black pl-4 pr-6 sm:pl-5 sm:pr-8 py-3 sm:py-3.5 text-base sm:text-xl font-semibold leading-none text-white transition-all duration-300 hover:bg-[#1a1a1a] hover:scale-105 active:scale-95 shadow-[0_10px_20px_rgba(0,0,0,0.15)] hover:shadow-[0_15px_30px_rgba(0,0,0,0.25)]`}>
            <span className="inline-flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-white text-sm text-black transition-transform duration-300 group-hover:rotate-[20deg] shadow-inner">🔒</span>
            Coming soon!
          </button>
        </motion.div>

        {/* ━━━ Right Visual: Gift Image ━━━ */}
        <div className="relative flex justify-center lg:justify-end w-full mt-4 lg:mt-0 pb-6 lg:pb-0 z-10">

          {/* Grounding Shadow (No visible plate/pedestal, just the shadow effect) */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: false }}
            transition={{ duration: 1, delay: 0.5 }}
            className="absolute bottom-[2%] sm:bottom-[8%] lg:bottom-[4%] left-1/2 lg:left-[50%] -translate-x-1/2 w-[60%] sm:w-[50%] lg:w-[65%] h-[36px] sm:h-[52px] bg-black/25 rounded-[50%] blur-[12px] pointer-events-none z-0"
          />

          {/* Grounded Gift Box */}
          <motion.div
            initial={{ opacity: 0, y: -40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.3 }}
            transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
            className="relative w-full max-w-[300px] sm:max-w-[400px] lg:max-w-[460px] xl:max-w-[560px] aspect-square z-10 lg:origin-right hover:-translate-y-2 transition-transform duration-500"
          >
            <Image
              src="/gift.png"
              alt="Curated Gift Box"
              fill
              sizes="(max-width: 1024px) 80vw, 50vw"
              className="object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,0.3)]"
              priority
            />
          </motion.div>
        </div>

      </div>

      {/* Decorative Wave */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-18 w-full overflow-hidden">
        <style>{`
          @keyframes waveMove {
            0% { transform: translateX(0); }
            100% { transform: translateX(-50%); }
          }
        `}</style>
        <svg className="h-full w-[200%] animate-[waveMove_8s_linear_infinite]" viewBox="0 0 2880 120" preserveAspectRatio="none">
          <path
            d="M0 0 C60 0 60 38 120 38 C180 38 180 0 240 0 C300 0 300 38 360 38 C420 38 420 0 480 0 C540 0 540 38 600 38 C660 38 660 0 720 0 C780 0 780 38 840 38 C900 38 900 0 960 0 C1020 0 1020 38 1080 38 C1140 38 1140 0 1200 0 C1260 0 1260 38 1320 38 C1380 38 1380 0 1440 0 C1500 0 1500 38 1560 38 C1620 38 1620 0 1680 0 C1740 0 1740 38 1800 38 C1860 38 1860 0 1920 0 C1980 0 1980 38 2040 38 C2100 38 2100 0 2160 0 C2220 0 2220 38 2280 38 C2340 38 2340 0 2400 0 C2460 0 2460 38 2520 38 C2580 38 2580 0 2640 0 C2700 0 2700 38 2760 38 C2820 38 2820 0 2880 0 L2880 120 L0 120 Z"
            fill="#ffffff"
          />
        </svg>
      </div>
    </section>
  );
}



