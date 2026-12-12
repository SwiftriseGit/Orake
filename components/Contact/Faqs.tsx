import { titleFont, textFont } from "@/lib/fonts";
import FaqAccordion from "./FaqAccordion";
import FaqSidebar from "./FaqSidebar";

export default function Faqs() {
  return (
    <section id="faqs" className="py-14 sm:py-20 md:py-28 relative overflow-hidden bg-white">
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 xl:px-20">

        {/* Header */}
        <div className="text-center mb-12 sm:mb-16 py-4">
          <div className="inline-flex items-center justify-center gap-3 mb-6">
            <span className="h-[2px] w-8 bg-[#de3e4f]"></span>
            <span className={`${textFont.className} text-[#de3e4f] text-sm font-bold uppercase tracking-[0.25em]`}>
              FAQ
            </span>
            <span className="h-[2px] w-8 bg-[#de3e4f]"></span>
          </div>
          <h2 className={`${titleFont.className} text-[clamp(2.25rem,6vw,5rem)] uppercase leading-[0.95] tracking-wide text-[#15161b]`}>
            Still Wondering? <br />
            <span className="text-[#de3e4f]">Look Here.</span>
          </h2>
        </div>

        <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 xl:gap-16">
          <FaqAccordion />
          <FaqSidebar />
        </div>
      </div>
    </section>
  );
}
