"use client";
import { motion } from "framer-motion";
import { titleFont, textFont } from "@/lib/fonts";


export default function Hero() {
	return (
		<section className="relative w-full min-h-[360px] sm:min-h-[420px] lg:min-h-[480px] flex flex-col justify-center pt-24 pb-12 sm:pt-32 sm:pb-16 lg:pt-36 lg:pb-20 px-4 sm:px-8 lg:px-14 xl:px-20 bg-gradient-to-b from-[#15161b] via-[#1a1b22] to-[#15161b] overflow-hidden">
			{/* Aggressive Graphic Background */}
			<div className="absolute inset-0 pointer-events-none z-0 overflow-hidden bg-black">
				<motion.img
					src="/about_hero_bg.png"
					alt="About Us"
					initial={{ scale: 1.1 }}
					animate={{ scale: 1 }}
					transition={{ duration: 5, ease: "easeOut" }}
					className="w-full h-full object-cover object-center opacity-100"
				/>
				<div className="absolute inset-0 bg-[#15161b]/55" />
				<div className="absolute inset-0 bg-gradient-to-t from-[#15161b]/80 via-transparent to-[#15161b]/40" />
			</div>

			<div className="max-w-[1440px] mx-auto w-full relative z-10 flex flex-col items-center text-center">

				<motion.h1
					initial={{ opacity: 0, y: 30 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
					className={`${titleFont.className} text-[clamp(2.75rem,8vw,7rem)] uppercase leading-[0.95] tracking-wide text-white`}
				>
					THE <span className="text-[#de3e4f]">CULT.</span>
				</motion.h1>

				<motion.p
					initial={{ opacity: 0, y: 30 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 1, ease: "easeOut", delay: 0.4 }}
					className={`${textFont.className} text-gray-300 text-sm md:text-base tracking-[0.15em] uppercase max-w-lg mx-auto mt-6`}
				>

					We didn't just build a drink. We engineered a frequency. No sugar. No crash. Pure raw performance.
				</motion.p>
			</div>
		</section>
	);
}
