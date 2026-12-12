"use client";

import { motion } from "framer-motion";
import { titleFont, textFont } from "@/lib/fonts";


export default function HeroSection() {
  return (
    <section className="relative w-full min-h-[360px] sm:min-h-[420px] lg:min-h-[460px] flex flex-col justify-center pt-24 pb-12 sm:pt-32 sm:pb-16 lg:pt-36 lg:pb-20 overflow-hidden bg-[#15161b]">
      <div className="absolute inset-0 z-0">
        <motion.img
          src="/orake-blog-banner.png"
          alt="The Culture Blog Banner"
          initial={{ scale: 1.1 }}
          animate={{ scale: 1 }}
          transition={{ duration: 5, ease: "easeOut" }}
          className="w-full h-full object-cover object-center lg:object-[center_43%] opacity-100"

        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#15161b]/90 md:from-[#15161b] via-[#15161b]/40 md:via-[#15161b]/80 to-transparent w-[85%] md:w-1/2" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#15161b]/60 md:from-[#15161b] via-transparent md:via-[#15161b]/10 to-transparent" />
      </div>

      <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 xl:px-20">
        <h1 className={`${titleFont.className} text-white text-[clamp(2.75rem,8.5vw,7rem)] uppercase leading-[0.9] tracking-wide max-w-4xl mb-5 sm:mb-6`}>
          THE
          <br />
          <span className="text-[#de3e4f]">CULTURE.</span>
        </h1>

        <p className={`${textFont.className} text-base sm:text-xl md:text-2xl text-gray-300 font-light max-w-2xl border-l-4 border-[#de3e4f] pl-4`}>
          Dive into the lifestyle. The latest drops, creator interviews, and everything fueling the next generation.
        </p>
      </div>
    </section>
  );
}
