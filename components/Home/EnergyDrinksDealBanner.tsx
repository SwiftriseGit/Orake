"use client";
import React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { bodyFont } from "@/lib/fonts";
export default function EnergyDrinksDealBanner() {
  return (
    <div className={`w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 xl:px-24 pt-8 pb-8 sm:pt-14 sm:pb-12 md:pt-20 md:pb-16 ${bodyFont.className}`}>

      {/* Container: Rounded floating pill */}
      <motion.section
        initial={{ opacity: 0, y: 60 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: false, amount: 0.15 }}
        transition={{ duration: 0.8, ease: [0.25, 0.8, 0.25, 1] }}
        className="relative w-full bg-[#8a9b87] rounded-[32px] sm:rounded-[40px] lg:rounded-[52px] flex flex-col lg:flex-row items-center justify-between gap-8 lg:gap-6 p-6 pt-10 pb-8 sm:p-10 lg:p-12 xl:p-16 shadow-[0_30px_60px_rgba(138,155,135,0.4)] overflow-hidden"
      >

        {/* INNER BOUNDARY FOR Background Effects */}
        <div className="absolute inset-0 rounded-[32px] sm:rounded-[40px] lg:rounded-[52px] overflow-hidden pointer-events-none z-0">

          {/* Subtle Water Texture Overlay */}
          <div
            className="absolute inset-0 bg-cover bg-center opacity-20 mix-blend-overlay"
            style={{ backgroundImage: "url('/water-splash.png')" }}
          />

          {/* Subtle Right glow */}
          <div className="absolute right-0 top-0 w-[80%] lg:w-[50%] h-[150%] bg-[#a3b3a0] rounded-full blur-[80px] opacity-70 translate-x-[20%] -translate-y-[10%]"></div>
          {/* Subtle Left glow */}
          <div className="absolute left-[-20%] bottom-[-40%] w-[60%] h-[100%] bg-[#778b73] rounded-full blur-[100px] opacity-80"></div>

          {/* Premium Decorative lines (SVG) */}
          <svg
            className="absolute left-[-5%] bottom-[-10%] z-0 w-[400px] sm:w-[500px] lg:w-[700px] opacity-60"
            viewBox="0 0 600 440"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M0 540 Q300 300 600 540" stroke="#ffffff" strokeWidth="2" strokeDasharray="4 8" fill="none" opacity="0.35" />
            <path d="M0 480 Q300 240 600 480" stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.25" />
            <path d="M0 420 Q300 180 600 420" stroke="#ffffff" strokeWidth="1.5" fill="none" opacity="0.35" />
            <path d="M0 360 Q300 120 600 360" stroke="#ffffff" strokeWidth="2" strokeDasharray="10 10" fill="none" opacity="0.15" />
          </svg>
        </div>

        {/* Text Content */}
        <motion.div
          initial={{ opacity: 0, x: -40 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: false, amount: 0.3 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.25, 0.8, 0.25, 1] }}
          className="flex flex-col justify-center items-center lg:items-start text-center lg:text-left w-full lg:w-[54%] z-10 relative"
        >
          <div className="w-fit mb-5 lg:mb-6 overflow-hidden rounded-full p-[2px] bg-gradient-to-r from-[#f3f3e7] to-white/10 shadow-sm">
            <span className="inline-block px-4 sm:px-5 py-2 bg-[#8a9b87] rounded-full text-xs sm:text-sm lg:text-base text-[#f3f3e7] font-semibold tracking-widest uppercase shadow-[inset_0_2px_4px_rgba(0,0,0,0.1)]">
              ☀️ Summer Limited Deal
            </span>
          </div>

          <h2 className="text-[clamp(2rem,4.5vw,4.5rem)] font-bold text-white leading-[1.05] mb-4 lg:mb-6 drop-shadow-sm tracking-tight">
            Save 15% or More<br className="hidden sm:block lg:hidden" /> on Gut Fuel
          </h2>

          <p className="text-[#f3f3e7] text-sm sm:text-base lg:text-lg xl:text-xl font-medium mb-7 lg:mb-9 opacity-95 max-w-[34ch] lg:max-w-[40ch]">
            Your gut&apos;s been waiting for this. Grab your favorite prebiotic fiber blends before they sell out.
          </p>

          <Link href="/products" className="relative w-fit px-8 sm:px-10 lg:px-12 py-3.5 sm:py-4 bg-white text-[#8a9b87] rounded-full font-bold shadow-[0_15px_30px_rgba(0,0,0,0.15)] overflow-hidden hover:bg-[#15161b] hover:text-white transition-all duration-300 group block">
            <span className="relative z-10 text-sm sm:text-base lg:text-xl flex items-center gap-3">
              Shop Now <span className="text-lg sm:text-xl lg:text-2xl leading-none transition-transform group-hover:translate-x-1">→</span>
            </span>
          </Link>
        </motion.div>

        {/* 3D Floating Cans */}
        <div className="relative w-full max-w-[360px] sm:max-w-[440px] lg:max-w-none lg:w-[46%] h-[280px] sm:h-[340px] lg:h-[380px] xl:h-[440px] z-20 pointer-events-none flex items-center justify-center">

          {/* Back Can (Strawberry) */}
          <motion.div
            initial={{ opacity: 0, y: 80 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.9, delay: 0.4, ease: [0.25, 0.8, 0.25, 1] }}
            className="absolute top-1/2 left-1/2 -translate-x-[58%] -translate-y-1/2 rotate-[12deg] w-[380px] sm:w-[460px] lg:w-[500px] xl:w-[600px] h-[250px] sm:h-[310px] lg:h-[340px] xl:h-[400px] drop-shadow-[0_20px_30px_rgba(0,0,0,0.4)] z-10"
          >
            <Image src="/can1.png" alt="Orake Strawberry Vanilla" fill sizes="(max-width: 768px) 90vw, 600px" className="object-contain" />
          </motion.div>

          {/* Front Can (Lemon) - Larger and foreground */}
          <motion.div
            initial={{ opacity: 0, y: 100 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.9, delay: 0.6, ease: [0.25, 0.8, 0.25, 1] }}
            className="absolute top-1/2 left-1/2 -translate-x-[40%] -translate-y-[46%] -rotate-[10deg] w-[420px] sm:w-[510px] lg:w-[560px] xl:w-[660px] h-[280px] sm:h-[340px] lg:h-[375px] xl:h-[440px] drop-shadow-[0_30px_40px_rgba(0,0,0,0.5)] z-20"
          >
            <Image src="/can2.png" alt="Orake Ginger Lemon" fill sizes="(max-width: 1024px) 100vw, 660px" className="object-contain" priority />
          </motion.div>

        </div>

      </motion.section>
    </div>
  );
}
