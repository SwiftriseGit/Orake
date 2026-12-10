"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw, Home } from "lucide-react";
import { titleFont, textFont } from "@/lib/fonts";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

  return (
    <div className="min-h-[70vh] bg-white flex items-center justify-center px-6 py-20">
      <div className="max-w-md w-full text-center space-y-5 bg-gray-50 border border-gray-100 rounded-3xl p-8 shadow-sm">
        <h2 className={`${titleFont.className} text-3xl uppercase tracking-wide text-[#15161b]`}>
          Something Went Wrong
        </h2>
        <p className={`${textFont.className} text-sm text-gray-500`}>
          We couldn&apos;t load this page right now. Please try again.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
          <button
            onClick={() => reset()}
            className={`${textFont.className} inline-flex items-center justify-center gap-2 bg-[#c25b5e] hover:bg-[#de3e4f] text-white px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors`}
          >
            <RotateCcw size={14} /> Try Again
          </button>
          <Link
            href="/"
            className={`${textFont.className} inline-flex items-center justify-center gap-2 bg-white border border-gray-200 hover:border-gray-400 text-[#15161b] px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors`}
          >
            <Home size={14} /> Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
