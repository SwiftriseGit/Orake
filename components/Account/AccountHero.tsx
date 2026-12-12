import { titleFont, textFont } from "@/lib/fonts";

interface AccountHeroProps {
  name?: string | null;
  email?: string | null;
}

export default function AccountHero({ name, email }: AccountHeroProps) {
  return (
    <div className="relative bg-gradient-to-b from-[#15161b] via-[#1a1b22] to-[#15161b] pt-24 pb-10 sm:pt-32 sm:pb-14 md:pt-36 md:pb-16 px-4 sm:px-6 text-center overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute w-64 h-64 sm:w-96 sm:h-96 bg-[#c25b5e]/10 rounded-full blur-[120px] -top-20 -right-20" />
        <div className="absolute w-52 h-52 sm:w-72 sm:h-72 bg-[#dbba53]/8 rounded-full blur-[100px] bottom-0 left-10" />
      </div>
      <div className="relative z-10 max-w-3xl mx-auto">
        <h1 className={`${titleFont.className} text-3xl sm:text-4xl md:text-5xl text-white tracking-tight uppercase leading-none break-words`}>
          {name || "Welcome"}
        </h1>
        <p className={`${textFont.className} text-gray-400 text-xs sm:text-sm tracking-[0.12em] sm:tracking-[0.2em] uppercase mt-2 break-all`}>
          {email || "Loading..."}
        </p>
      </div>
    </div>
  );
}
