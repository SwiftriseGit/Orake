"use client";
import { motion } from "framer-motion";
import { titleFont, textFont } from "@/lib/fonts";


export default function AboutUs() {
	return (
		<section className="relative bg-[#e8e8e9] overflow-hidden py-16 sm:py-20 md:py-28 lg:py-32">
			{/* Subtle background texture dots */}
			<div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: "radial-gradient(circle, #000 1px, transparent 1px)", backgroundSize: "24px 24px" }} />

			<div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14">
				<div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-16 xl:gap-24">

					{/* ─────── Left: Two Cans Stacked Vertically ─────── */}
					<motion.div 
						initial={{ opacity: 0, x: -50 }}
						whileInView={{ opacity: 1, x: 0 }}
						viewport={{ once: false, margin: "-100px" }}
						transition={{ duration: 0.8, ease: "easeOut" }}
						className="relative flex flex-row items-center justify-center w-full lg:w-[45%] shrink-0 gap-4 md:gap-6"
					>
						{/* Left glow - yellow */}
						<div className="absolute top-1/2 left-[20%] -translate-y-1/2 w-64 h-64 bg-[#dbba53] blur-[120px] opacity-15 pointer-events-none rounded-full" />
						{/* Right glow - pink */}
						<div className="absolute top-1/2 right-[20%] -translate-y-1/2 w-64 h-64 bg-[#c25b5e] blur-[120px] opacity-15 pointer-events-none rounded-full" />

						{/* ── Can 1: Ginger Lemon (Yellow) — LEFT ── */}
						<motion.div
							initial={{ opacity: 0, x: -30 }}
							whileInView={{ opacity: 1, x: 0 }}
							viewport={{ once: false }}
							transition={{ duration: 0.7, ease: "easeOut" }}
							className="relative w-1/2 max-w-[220px] md:max-w-[260px] xl:max-w-[360px]"
						>
							<img
								src="/caneyellow.png"
								alt="Orake Ginger Lemon"
								className="w-full h-auto object-contain drop-shadow-[0_30px_40px_rgba(219,186,83,0.25)] transform rotate-[9deg]"
							/>
							{/* Floating Badge — 6g Prebiotic */}
							<motion.div
								initial={{ scale: 0 }}
								whileInView={{ scale: 1 }}
								viewport={{ once: false }}
								transition={{ duration: 0.6, delay: 0.5, type: "spring", bounce: 0.5 }}
								className="absolute -bottom-2 left-1 sm:left-2 md:left-0 w-16 h-16 md:w-20 md:h-20 xl:w-24 xl:h-24 bg-[#15161b] rounded-full flex flex-col items-center justify-center text-white border-[3px] border-[#e8e8e9] shadow-2xl z-20"
							>
								<span className={`${titleFont.className} text-lg md:text-2xl leading-none tracking-widest text-[#dbba53]`}>6G</span>
								<span className={`${textFont.className} text-[8px] md:text-[9px] font-bold uppercase tracking-[0.12em]`}>Prebiotic</span>
							</motion.div>
						</motion.div>

						{/* ── Can 2: Strawberry (Pink) — RIGHT ── */}
						<motion.div
							initial={{ opacity: 0, x: 30 }}
							whileInView={{ opacity: 1, x: 0 }}
							viewport={{ once: false }}
							transition={{ duration: 0.7, ease: "easeOut", delay: 0.15 }}
							className="relative w-1/2 max-w-[220px] md:max-w-[260px] xl:max-w-[360px]"
						>
							<img
								src="/canepink.png"
								alt="Orake Strawberry Vanilla"
								className="w-full h-auto object-contain drop-shadow-[0_30px_40px_rgba(194,91,94,0.25)] transform -rotate-[6deg]"
							/>
							{/* Floating Badge — 0g Sucralose */}
							<motion.div
								initial={{ scale: 0 }}
								whileInView={{ scale: 1 }}
								viewport={{ once: false }}
								transition={{ duration: 0.6, delay: 0.65, type: "spring", bounce: 0.5 }}
								className="absolute -bottom-2 right-1 sm:right-2 md:right-0 w-16 h-16 md:w-20 md:h-20 xl:w-24 xl:h-24 bg-[#15161b] rounded-full flex flex-col items-center justify-center text-white border-[3px] border-[#e8e8e9] shadow-2xl z-20"
							>
								<span className={`${titleFont.className} text-lg md:text-2xl leading-none tracking-widest text-[#c25b5e]`}>0G</span>
								<span className={`${textFont.className} text-[8px] md:text-[9px] font-bold uppercase tracking-[0.12em]`}>Sugar</span>
							</motion.div>
						</motion.div>

					</motion.div>

					{/* ─────── Right: Content ─────── */}
					<motion.div 
						initial={{ opacity: 0, x: 50 }}
						whileInView={{ opacity: 1, x: 0 }}
						viewport={{ once: false, margin: "-100px" }}
						transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
						className="w-full lg:w-[55%] text-center lg:text-left pt-4 lg:pt-0"
					>
						<p className={`${textFont.className} text-[#c25b5e] text-sm font-bold uppercase tracking-[0.4em] mb-4`}>
							The Lab
						</p>

						<h2 className={`${titleFont.className} text-gray-900 leading-[0.9] mb-6 sm:mb-8 text-[clamp(2.4rem,6vw,4.75rem)] uppercase tracking-wide`}>
							WE KILLED <br />
							<span className="text-[#c25b5e]">THE CRASH.</span>
						</h2>

						<div className={`${textFont.className} text-gray-600 space-y-5 sm:space-y-6 text-base sm:text-xl font-light leading-relaxed max-w-2xl mx-auto lg:mx-0`}>
							<p>
								Every soda you&apos;ve ever loved was quietly working against you. Sugary crashes, fake health drinks in pastel cans, the same lie in different colors. We were done with it.
							</p>
							<p>
								So we locked ourselves in a lab and rebuilt soda from the inside out — starting with your gut. 47 flavor iterations. Months of microbiome research. The result is Orake: 6g of real prebiotic fiber in every 250ml can, wrapped in flavors so good you&apos;ll forget it&apos;s good for you.
							</p>
						</div>

						{/* Stats */}
						<div className="grid grid-cols-3 gap-3 sm:gap-6 mt-10 sm:mt-12 pt-8 sm:pt-12 border-t border-black/10">
							<div className="text-center lg:text-left">
								<p className={`${titleFont.className} text-2xl sm:text-4xl md:text-5xl text-[#15161b] mb-1`}>6G</p>
								<p className={`${textFont.className} text-[9px] sm:text-[11px] text-gray-500 font-bold uppercase tracking-[0.1em] sm:tracking-[0.2em]`}>Prebiotic Fiber</p>
							</div>
							<div className="text-center lg:text-left">
								<p className={`${titleFont.className} text-2xl sm:text-4xl md:text-5xl text-[#15161b] mb-1`}>100%</p>
								<p className={`${textFont.className} text-[9px] sm:text-[11px] text-gray-500 font-bold uppercase tracking-[0.1em] sm:tracking-[0.2em]`}>Real Fruit</p>
							</div>
							<div className="text-center lg:text-left">
								<p className={`${titleFont.className} text-2xl sm:text-4xl md:text-5xl text-[#15161b] mb-1`}>ZERO</p>
								<p className={`${textFont.className} text-[9px] sm:text-[11px] text-gray-500 font-bold uppercase tracking-[0.1em] sm:tracking-[0.2em]`}>Added Sugar</p>
							</div>
						</div>
					</motion.div>

				</div>
			</div>
		</section>
	);
}
