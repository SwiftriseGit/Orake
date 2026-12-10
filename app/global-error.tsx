"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Fatal application error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#15161b] text-white flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full text-center space-y-4 bg-white/5 border border-white/10 rounded-3xl p-8">
          <h2 className="text-2xl font-bold uppercase tracking-wide">Application Error</h2>
          <p className="text-sm text-gray-300">
            An unexpected error occurred. Please reload or try again.
          </p>
          <button
            onClick={() => reset()}
            className="bg-[#c25b5e] hover:bg-[#de3e4f] text-white px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors"
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
