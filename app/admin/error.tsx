"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw, LayoutDashboard } from "lucide-react";
import { adminTitleFont as tf, adminTextFont as tx } from "@/lib/fonts";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Admin route error:", error);
  }, [error]);

  return (
    <div className="h-full min-h-[400px] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-gray-100 rounded-2xl p-8 text-center shadow-sm space-y-4">
        <h2 className={`${tf.className} text-2xl uppercase tracking-wide text-[#15161b]`}>
          Failed to Load Admin View
        </h2>
        <p className={`${tx.className} text-sm text-gray-500`}>
          Something went wrong while fetching admin data. Please try again.
        </p>
        <div className="flex flex-wrap gap-3 justify-center pt-2">
          <button
            onClick={() => reset()}
            className={`${tx.className} inline-flex items-center gap-2 bg-[#c25b5e] hover:bg-[#de3e4f] text-white px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors`}
          >
            <RotateCcw size={14} /> Retry
          </button>
          <Link
            href="/admin"
            className={`${tx.className} inline-flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-[#15161b] px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors`}
          >
            <LayoutDashboard size={14} /> Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
