import { ChevronLeft, ChevronRight } from "lucide-react";
import { adminTextFont as tx } from "@/lib/fonts";

interface Props {
  page: number;
  totalPages: number;
  total: number;
  itemLabel?: string;
  itemsPerPage?: number;
  onPage: (page: number) => void;
}

export default function Pagination({
  page,
  totalPages,
  total,
  itemLabel = "item",
  itemsPerPage = 8,
  onPage,
}: Props) {
  if (totalPages <= 1) return null;

  const getPages = (): (number | "...")[] => {
    const pages: (number | "...")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push("...");
      const start = Math.max(2, page - 1);
      const end = Math.min(totalPages - 1, page + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (page < totalPages - 2) pages.push("...");
      pages.push(totalPages);
    }
    return pages;
  };

  const from = (page - 1) * itemsPerPage + 1;
  const to = Math.min(page * itemsPerPage, total);

  return (
    <div className={`${tx.className} shrink-0 px-5 py-3 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3`}>
      <p className="text-xs text-gray-400">
        Showing {from}–{to} of {total} {itemLabel}{total !== 1 ? "s" : ""}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="min-w-[32px] h-8 px-2 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:bg-gray-200 hover:text-[#15161b] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft size={14} />
        </button>

        {getPages().map((p, i) =>
          p === "..." ? (
            <span key={`dots-${i}`} className="min-w-[28px] h-8 flex items-center justify-center text-xs text-gray-400">
              ···
            </span>
          ) : (
            <button
              type="button"
              key={p}
              onClick={() => onPage(p)}
              className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold transition-colors ${
                page === p
                  ? "bg-[#c25b5e] text-white shadow-sm"
                  : "bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-[#15161b]"
              }`}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
          className="min-w-[32px] h-8 px-2 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:bg-gray-200 hover:text-[#15161b] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
