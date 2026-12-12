"use client";

import Image from "next/image";
import { useState, useEffect } from "react";

export default function HeroSection() {

  const canImages = ["/can1.png", "/can2.png"];
  const [canIdx, setCanIdx] = useState(0);
  const caramelSplash = "/can2.png"; // Place can2.png in public/

  // Background color changes with image
  const bgColors = ["#ce777b", "#d7b452"];

  // Auto-slide between can images
  useEffect(() => {
    const interval = setInterval(() => {
      setCanIdx((prev) => (prev + 1) % canImages.length);
    }, 2000); // 3 seconds
    return () => clearInterval(interval);
  }, []);
  // Coffee bean or lemon
  const beanImgs = ["/food1.png", "/lemon.png"];
  const beanImg = beanImgs[canIdx];
  // Product cans
  const productCans = [
    "/can1.png",
    "/can2.png",
    "/can1.png",
    "/can2.png",
    "/can1.png",
    "/can2.png",
  ];



  return (
    <section
      className="relative min-h-[580px] sm:min-h-[640px] h-[100dvh] max-h-[1040px] flex flex-col justify-between overflow-hidden transition-colors duration-700 [--hero-arc:clamp(135px,31vw,410px)]"
      style={{ backgroundColor: bgColors[canIdx] }}
    >
      {/* Removed top fog effect for solid background */}

      {/* Large faded background text, animated */}
      <div className="absolute inset-0 flex items-center justify-center z-0 select-none px-4">
        <span className="text-[clamp(2.75rem,13vw,11.25rem)] font-extrabold uppercase whitespace-nowrap transition-colors duration-700 tracking-[0.18em] sm:tracking-[0.28em] lg:tracking-[0.4em]" style={{
          color: canIdx === 0 ? '#ae5d61' : '#b89c3a',
        }}>
          {canIdx === 0 ? 'VANILLA' : 'LEMON'}
        </span>
      </div>

      {/* Modern 3D rotating coffee beans or lemons */}
      <Image src={beanImg} alt={canIdx === 0 ? "bean" : "lemon"} width={158} height={48} className="absolute top-[22%] left-2 sm:left-4 w-16 sm:w-28 lg:w-36 xl:w-[158px] h-auto z-20 animate-rot3d-1 pointer-events-none" style={{ transformStyle: 'preserve-3d' }} />
      <Image src={beanImg} alt={canIdx === 0 ? "bean" : "lemon"} width={196} height={76} className="absolute top-[16%] right-2 sm:right-4 w-20 sm:w-32 lg:w-44 xl:w-[196px] h-auto z-20 animate-rot3d-2 pointer-events-none" style={{ transformStyle: 'preserve-3d' }} />
      <Image src={beanImg} alt={canIdx === 0 ? "bean" : "lemon"} width={112} height={32} className="absolute bottom-[28%] left-[8%] sm:left-[18%] lg:left-[25%] w-12 sm:w-20 lg:w-28 h-auto z-20 animate-rot3d-3 pointer-events-none" style={{ transformStyle: 'preserve-3d' }} />
      <Image src={beanImg} alt={canIdx === 0 ? "bean" : "lemon"} width={124} height={40} className="absolute bottom-[25%] right-[10%] sm:right-[22%] lg:right-[30%] w-14 sm:w-24 lg:w-[124px] h-auto z-20 animate-rot3d-4 pointer-events-none" style={{ transformStyle: 'preserve-3d' }} />

      {/* Center can and caramel splash */}
      <div className="relative flex-1 flex flex-col items-center justify-center pt-20 sm:pt-24 pb-20 sm:pb-24 z-30">
        <div className="relative flex items-center justify-center w-full">
          {/* Caramel splash behind can */}
          <Image src={caramelSplash} alt="caramel splash" width={380} height={320} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[58vw] max-w-[240px] sm:max-w-[320px] lg:max-w-[380px] h-auto z-10 pointer-events-none" style={{ filter: 'drop-shadow(0 8px 32px #b97a3c88)' }} />
          {/* Animated central can */}
          <div className="relative z-20 w-[min(125vw,560px)] sm:w-[min(96vw,700px)] lg:w-[min(68vw,860px)] h-[46dvh] sm:h-[52dvh] max-h-[560px] flex items-center justify-center overflow-hidden">
            {canImages.map((src, idx) => (
              <Image
                key={src}
                src={src}
                alt="cold brew can"
                fill
                sizes="(max-width: 640px) 120vw, (max-width: 1024px) 95vw, 860px"
                className={`object-contain transition-opacity duration-700 ${canIdx === idx ? 'opacity-100' : 'opacity-0'}`}
                priority={idx === 0}
              />
            ))}
          </div>

        </div>

      </div>

      {/* Product cans row - curved layout at bottom */}
      <div className="absolute left-0 bottom-0 w-full h-0 z-30 flex justify-center pointer-events-none">
        {productCans.map((src, i) => {
          const total = productCans.length - 1;
          const arc = Math.PI / 1.8; // arc in radians
          const angle = arc * (i / total) - arc / 2;
          const sinA = Math.sin(angle).toFixed(4);
          const cosA = (Math.cos(angle) * 0.4).toFixed(4);
          // Highlight the can if it matches the current canIdx (even indices: 0,2,4 = can1.png; odd: 1,3,5 = can2.png)
          const isActive = (canIdx === 0 && src === "/can1.png") || (canIdx === 1 && src === "/can2.png");
          return (
            <div
              key={i}
              className="absolute left-1/2"
              style={{
                transform: `translate(-50%, 0) translateX(calc(var(--hero-arc) * ${sinA})) translateY(calc(-1 * var(--hero-arc) * ${cosA}))`,
                zIndex: 10 + i,
              }}
            >
              {isActive && (
                <div
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full w-10 h-10 sm:w-16 sm:h-16 lg:w-20 lg:h-20"
                  style={{
                    background: canIdx === 0
                      ? 'radial-gradient(circle, #fbeee6 60%, #ae5d61 100%)'
                      : 'radial-gradient(circle, #fffbe6 60%, #b89c3a 100%)',
                    opacity: 0.45,
                    zIndex: 1,
                  }}
                />
              )}
              <Image
                src={src}
                alt={`can${i + 1}`}
                width={170}
                height={300}
                className={`w-[110px] sm:w-[155px] md:w-[185px] lg:w-[220px] h-auto object-contain transition-all duration-500 ${isActive ? 'opacity-100' : 'opacity-60'} ${isActive ? 'z-20' : ''}`}
                style={{ position: 'relative', zIndex: 2 }}
              />
            </div>
          );
        })}
      </div>

      {/* White curved background behind product cans row (z-10, visually behind cans) */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-0 z-10 pointer-events-none w-[min(92vw,960px)] sm:w-[min(80vw,960px)] lg:w-[min(64vw,980px)] h-[72px] sm:h-[100px] lg:h-[120px]">
        <svg viewBox="0 0 900 120" className="w-full h-full block" preserveAspectRatio="none">
          <path d="M0,120 Q450,-60 900,120 L900,120 L0,120 Z" fill="#fff" />
        </svg>
      </div>

      {/* Modern 3D rotating animations for beans/lemons */}
      <style jsx>{`
        @keyframes rot3d-1 {
          0% { transform: rotateY(-18deg) rotateX(0deg); }
          30% { transform: rotateY(12deg) rotateX(8deg); }
          60% { transform: rotateY(18deg) rotateX(-8deg); }
          100% { transform: rotateY(-18deg) rotateX(0deg); }
        }
        @keyframes rot3d-2 {
          0% { transform: rotateX(14deg) rotateY(0deg); }
          40% { transform: rotateX(-10deg) rotateY(16deg); }
          80% { transform: rotateX(10deg) rotateY(-12deg); }
          100% { transform: rotateX(14deg) rotateY(0deg); }
        }
        @keyframes rot3d-3 {
          0% { transform: rotateY(0deg) rotateX(-10deg); }
          50% { transform: rotateY(18deg) rotateX(10deg); }
          100% { transform: rotateY(0deg) rotateX(-10deg); }
        }
        @keyframes rot3d-4 {
          0% { transform: rotateX(-16deg) rotateY(8deg); }
          60% { transform: rotateX(12deg) rotateY(-14deg); }
          100% { transform: rotateX(-16deg) rotateY(8deg); }
        }
        .animate-rot3d-1 { animation: rot3d-1 7s cubic-bezier(0.4,0,0.2,1) infinite; }
        .animate-rot3d-2 { animation: rot3d-2 8.5s cubic-bezier(0.4,0,0.2,1) infinite 1.1s; }
        .animate-rot3d-3 { animation: rot3d-3 7.8s cubic-bezier(0.4,0,0.2,1) infinite 0.6s; }
        .animate-rot3d-4 { animation: rot3d-4 9s cubic-bezier(0.4,0,0.2,1) infinite 1.6s; }
      `}</style>
    </section>
  );
}
