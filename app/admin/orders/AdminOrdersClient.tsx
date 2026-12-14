"use client";
import { useState, useEffect } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Eye,
  Package,
  Truck,
  Clock,
  X,
  ExternalLink,
  XCircle,
  Printer,
  CheckSquare,
  Loader2,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { adminTitleFont as tf, adminTextFont as tx } from "@/lib/fonts";
import {
  approveAndRefundCancellation,
  markOrderDispatched,
  updateOrderTrackingLink,
} from "@/actions/admin-orders";
import type { AdminOrder, OrderFilters } from "@/lib/data/admin-orders";
import {
  getIstDateKey,
  getOrderFulfillmentStage,
  getOrderPaymentLabel,
  getShippingLabelIneligibleReason,
  hasPrintedShippingLabel,
  isEligibleForShippingLabel,
  type DerivedOrderStage,
  type FulfillmentFilter,
} from "@/lib/order-state";
import {
  adminKeys,
  adminOrdersQueryOptions,
  adminTodayLabelsSummaryQueryOptions,
  normalizeOrderFilters,
} from "@/lib/queries/admin";
import { useDebouncedCallback } from "@/hooks/useDebounce";
import Pagination from "@/components/admin/Pagination";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";
import {
  BulkLabelPrintModal,
  SingleLabelPrintModal,
  type BulkPdfSession,
} from "@/components/admin/ShippingLabelPrintModal";

const FULFILLMENT_TABS: {
  key: FulfillmentFilter;
  label: string;
  icon?: any;
}[] = [
  { key: "all", label: "All" },
  { key: "needs_tracking", label: "Needs Tracking", icon: Clock },
  { key: "dispatched", label: "Dispatched", icon: Truck },
  { key: "cancelled", label: "Cancelled", icon: X },
];

const STAGE_UI: Record<
  DerivedOrderStage,
  { label: string; color: string; icon: any }
> = {
  preparing: {
    label: "Needs Tracking",
    color: "bg-amber-100 text-amber-700",
    icon: Clock,
  },
  dispatched: {
    label: "Dispatched",
    color: "bg-emerald-100 text-emerald-700",
    icon: Truck,
  },
  cancelled: {
    label: "Cancelled",
    color: "bg-red-100 text-red-600",
    icon: X,
  },
};

function syncUrl(filters: ReturnType<typeof normalizeOrderFilters>) {
  const url = new URL(window.location.href);
  if (filters.search) url.searchParams.set("search", filters.search);
  else url.searchParams.delete("search");

  if (filters.fulfillment && filters.fulfillment !== "all") {
    url.searchParams.set("fulfillment", filters.fulfillment);
  } else {
    url.searchParams.delete("fulfillment");
  }

  if (filters.dateFrom) url.searchParams.set("dateFrom", filters.dateFrom);
  else url.searchParams.delete("dateFrom");

  if (filters.dateTo) url.searchParams.set("dateTo", filters.dateTo);
  else url.searchParams.delete("dateTo");

  if (filters.page > 1) url.searchParams.set("page", String(filters.page));
  else url.searchParams.delete("page");

  const qs = url.searchParams.toString();
  const nextUrl = qs ? `${url.pathname}?${qs}` : url.pathname;
  if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
    window.history.replaceState(null, "", nextUrl);
  }
}

export default function AdminOrdersClient({
  initialFilters,
}: {
  initialFilters: Required<OrderFilters>;
}) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(() => normalizeOrderFilters(initialFilters));
  const [searchValue, setSearchValue] = useState(filters.search);
  const [dateMode, setDateMode] = useState<"single" | "range">(() =>
    filters.dateFrom && filters.dateTo && filters.dateFrom !== filters.dateTo
      ? "range"
      : filters.dateFrom && !filters.dateTo
        ? "range"
        : !filters.dateFrom && filters.dateTo
          ? "range"
          : "single"
  );
  const [viewOrder, setViewOrder] = useState<AdminOrder | null>(null);
  const [trackingInput, setTrackingInput] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [labelOrderId, setLabelOrderId] = useState<string | null>(null);
  const [bulkSession, setBulkSession] = useState<BulkPdfSession | null>(null);

  const { data, isPending, isFetching } = useQuery({
    ...adminOrdersQueryOptions(filters),
    placeholderData: keepPreviousData,
  });

  const { data: todaySummary, isFetching: isSummaryFetching } = useQuery(
    adminTodayLabelsSummaryQueryOptions()
  );

  const bulkPdfMutation = useMutation({
    mutationFn: async (
      payload:
        | { mode: "today_pending" }
        | { mode: "selected"; orderIds: string[] }
        | {
            mode: "filtered";
            filters: {
              search: string;
              fulfillment: FulfillmentFilter;
              dateFrom: string;
              dateTo: string;
            };
            filterLabel?: string;
          }
    ) => {
      const apiBody =
        payload.mode === "filtered"
          ? { mode: "filtered", filters: payload.filters }
          : payload;
      const res = await fetch("/api/admin/orders/labels/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(apiBody),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to generate shipping labels PDF");
      }

      const blob = await res.blob();
      const parseHeaderList = (headerName: string): string[] => {
        try {
          const raw = res.headers.get(headerName);
          if (!raw) return [];
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch {
          return [];
        }
      };

      const includedOrderIds = parseHeaderList("X-Included-Order-Ids");
      const includedOrderNumbers = parseHeaderList("X-Included-Order-Numbers");
      const excludedOrderNumbers = parseHeaderList("X-Excluded-Order-Numbers");
      const disposition = res.headers.get("Content-Disposition") || "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/);

      return {
        mode: payload.mode,
        filterLabel: payload.mode === "filtered" ? payload.filterLabel : undefined,
        pdfUrl: URL.createObjectURL(blob),
        filename:
          filenameMatch?.[1] ||
          `orake-labels-${new Date().toISOString().slice(0, 10)}.pdf`,
        includedOrderIds,
        includedOrderNumbers,
        excludedOrderNumbers,
        requestId: crypto.randomUUID(),
      } satisfies BulkPdfSession;
    },
    onSuccess: (session) => {
      if (session.excludedOrderNumbers.length > 0) {
        toast.warning(
          `Excluded ${session.excludedOrderNumbers.length} ineligible order(s): ${session.excludedOrderNumbers.join(", ")}`
        );
      }
      setBulkSession(session);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not prepare shipping labels PDF");
    },
  });

  const updateFilters = (patch: Partial<OrderFilters>) => {
    setFilters((prev) => normalizeOrderFilters({ ...prev, ...patch }));
  };

  const applyDebouncedSearch = useDebouncedCallback((value: string) => {
    setFilters((prev) => {
      const trimmed = value.trim();
      if (trimmed === prev.search) return prev;
      return normalizeOrderFilters({ ...prev, search: trimmed, page: 1 });
    });
  }, 350);

  const handleSearchChange = (value: string) => {
    setSearchValue(value);
    if (!value.trim()) {
      setFilters((prev) =>
        prev.search === "" ? prev : normalizeOrderFilters({ ...prev, search: "", page: 1 })
      );
      return;
    }
    applyDebouncedSearch(value);
  };

  useEffect(() => {
    syncUrl(filters);
  }, [filters]);

  const trackingMutation = useMutation({
    mutationFn: ({ id, link }: { id: string; link: string }) =>
      updateOrderTrackingLink(id, link),
    onSuccess: (res, { id, link }) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to update tracking link");
        return;
      }
      const trimmed = link.trim();
      setViewOrder((p) =>
        p && p._id === id
          ? {
              ...p,
              trackingLink: trimmed,
              dispatchedAt: trimmed ? p.dispatchedAt || new Date().toISOString() : undefined,
            }
          : p
      );
      toast.success(
        trimmed
          ? "Tracking link saved & customer notified"
          : "Tracking link removed"
      );
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: () => {
      toast.error("Failed to update tracking link");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => approveAndRefundCancellation(id),
    onSuccess: (res, id) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to initiate Razorpay refund");
        if (res?.refundStatus === "FAILED") {
          setViewOrder((p) =>
            p && p._id === id
              ? {
                  ...p,
                  isCancelled: true,
                  cancellationStatus: "APPROVED",
                  refundStatus: "FAILED",
                }
              : p
          );
        }
        queryClient.invalidateQueries({ queryKey: adminKeys.all });
        return;
      }
      setViewOrder((p) =>
        p && p._id === id
          ? {
              ...p,
              isCancelled: true,
              cancellationStatus: "APPROVED",
              refundStatus: res.refundStatus,
            }
          : p
      );
      setConfirmCancel(false);
      toast.success(res.message || "Order cancelled & refund initiated");
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: () => {
      toast.error("Failed to cancel & refund order");
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: (id: string) => markOrderDispatched(id),
    onSuccess: (res, id) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to mark order dispatched");
        return;
      }
      setViewOrder((p) =>
        p && p._id === id ? { ...p, dispatchedAt: res.dispatchedAt } : p
      );
      toast.success("Order marked as dispatched");
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: () => {
      toast.error("Failed to mark order dispatched");
    },
  });

  if (isPending && !data) {
    return <AdminTableSkeleton filtersCount={4} />;
  }

  const orders = data?.orders ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? filters.page;
  const isMutating =
    trackingMutation.isPending ||
    cancelMutation.isPending ||
    dispatchMutation.isPending ||
    bulkPdfMutation.isPending;

  const eligibleVisibleIds = orders
    .filter((o) => isEligibleForShippingLabel(o))
    .map((o) => o._id);

  const allVisibleSelected =
    eligibleVisibleIds.length > 0 &&
    eligibleVisibleIds.every((id) => selectedOrderIds.includes(id));

  const toggleSelectOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedOrderIds((prev) =>
        prev.filter((id) => !eligibleVisibleIds.includes(id))
      );
    } else {
      setSelectedOrderIds((prev) =>
        Array.from(new Set([...prev, ...eligibleVisibleIds]))
      );
    }
  };

  const handleOpenOrder = (order: AdminOrder) => {
    setViewOrder(order);
    setTrackingInput(order.trackingLink || "");
    setConfirmCancel(false);
  };

  const modalStage = viewOrder ? getOrderFulfillmentStage(viewOrder) : null;
  const modalLabelIneligibleReason = viewOrder
    ? getShippingLabelIneligibleReason(viewOrder)
    : null;

  const todayKey = getIstDateKey(0);
  const yesterdayKey = getIstDateKey(1);
  const last7StartKey = getIstDateKey(6);
  const hasDateFilter = Boolean(filters.dateFrom || filters.dateTo);
  const isTodaySelected =
    filters.dateFrom === todayKey && filters.dateTo === todayKey;
  const isYesterdaySelected =
    filters.dateFrom === yesterdayKey && filters.dateTo === yesterdayKey;
  const isLast7Selected =
    filters.dateFrom === last7StartKey && filters.dateTo === todayKey;

  const formatShortIstDate = (ymd: string) => {
    if (!ymd) return "";
    return new Date(`${ymd}T00:00:00.000+05:30`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
  };

  const activeDateSummary = (() => {
    if (!filters.dateFrom && !filters.dateTo) return "";
    if (filters.dateFrom && filters.dateTo) {
      if (filters.dateFrom === filters.dateTo) {
        return formatShortIstDate(filters.dateFrom);
      }
      return `${formatShortIstDate(filters.dateFrom)} – ${formatShortIstDate(filters.dateTo)}`;
    }
    if (filters.dateFrom) return `From ${formatShortIstDate(filters.dateFrom)}`;
    return `Up to ${formatShortIstDate(filters.dateTo)}`;
  })();

  const hasAnyFilter = Boolean(
    hasDateFilter || filters.search.trim() || filters.fulfillment !== "all"
  );
  const activeFilterDescription = [
    activeDateSummary,
    filters.fulfillment !== "all"
      ? FULFILLMENT_TABS.find((t) => t.key === filters.fulfillment)?.label
      : "",
    filters.search.trim() ? `"${filters.search.trim()}"` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col lg:h-full gap-4">
      <div className="shrink-0 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div>
            <h1 className={`${tf.className} text-2xl md:text-3xl uppercase tracking-wide text-[#15161b]`}>Orders</h1>
            <p className={`${tx.className} text-gray-400 text-xs uppercase tracking-wider mt-0.5`}>
              {isFetching || isMutating ? "Updating…" : `${total} order${total !== 1 ? "s" : ""}`}
            </p>
          </div>

          {/* Bulk Shipping Label Controls */}
          <div className="bg-white border border-gray-200/80 rounded-2xl p-3 sm:px-4 flex flex-col lg:flex-row lg:items-center gap-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <div className={tx.className}>
                <span className="text-gray-400 uppercase text-[10px] font-bold tracking-wider">Today Eligible: </span>
                <span className="font-bold text-[#15161b]">
                  {isSummaryFetching && !todaySummary ? "…" : (todaySummary?.eligibleCount ?? 0)}
                </span>
              </div>
              <div className={tx.className}>
                <span className="text-gray-400 uppercase text-[10px] font-bold tracking-wider">Printed: </span>
                <span className="font-bold text-emerald-700">
                  {isSummaryFetching && !todaySummary ? "…" : (todaySummary?.printedCount ?? 0)}
                </span>
              </div>
              <div className={tx.className}>
                <span className="text-gray-400 uppercase text-[10px] font-bold tracking-wider">Pending: </span>
                <span className="font-bold text-[#c25b5e]">
                  {isSummaryFetching && !todaySummary ? "…" : (todaySummary?.pendingCount ?? 0)}
                </span>
              </div>
              <div className={tx.className}>
                <span className="text-gray-400 uppercase text-[10px] font-bold tracking-wider">Excluded: </span>
                <span className="font-bold text-gray-500">
                  {isSummaryFetching && !todaySummary ? "…" : (todaySummary?.excludedCount ?? 0)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:pl-3 lg:border-l lg:border-gray-200">
              {selectedOrderIds.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={bulkPdfMutation.isPending}
                    onClick={() =>
                      bulkPdfMutation.mutate({
                        mode: "selected",
                        orderIds: selectedOrderIds,
                      })
                    }
                    className={`${tx.className} flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest bg-[#15161b] hover:bg-gray-800 text-white transition-colors disabled:opacity-50`}
                  >
                    {bulkPdfMutation.isPending && bulkPdfMutation.variables?.mode === "selected" ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <CheckSquare size={12} />
                    )}
                    Print Selected ({selectedOrderIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedOrderIds([])}
                    className={`${tx.className} px-2.5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider text-gray-500 hover:text-[#15161b] border border-gray-200 hover:bg-gray-50`}
                  >
                    Clear
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={bulkPdfMutation.isPending || (todaySummary?.pendingCount ?? 0) === 0}
                onClick={() => bulkPdfMutation.mutate({ mode: "today_pending" })}
                title="Generate 4x6 PDF for all unprinted eligible paid orders created today"
                className={`${tx.className} flex items-center gap-1.5 px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest bg-[#c25b5e] hover:bg-[#de3e4f] text-white shadow-sm transition-colors disabled:opacity-45 disabled:cursor-not-allowed`}
              >
                {bulkPdfMutation.isPending && bulkPdfMutation.variables?.mode === "today_pending" ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Printer size={12} />
                )}
                {(todaySummary?.pendingCount ?? 0) > 0
                  ? `Print ${todaySummary?.pendingCount} Pending Label${todaySummary?.pendingCount !== 1 ? "s" : ""}`
                  : "Print Today's Pending Orders (0)"}
              </button>
            </div>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative w-full sm:w-72 lg:w-80 shrink-0">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Order #, name, email or phone…"
              value={searchValue}
              onChange={(e) => handleSearchChange(e.target.value)}
              className={`${tx.className} w-full bg-white border border-gray-200 pl-9 pr-8 py-2 rounded-xl text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:outline-none`}
            />
            {searchValue && (
              <button onClick={() => handleSearchChange("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <X size={12} />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 flex-1">
            {FULFILLMENT_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.key}
                  onClick={() => updateFilters({ fulfillment: tab.key, page: 1 })}
                  className={`${tx.className} flex items-center gap-1.5 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest border transition-all ${
                    filters.fulfillment === tab.key
                      ? "bg-[#15161b] text-white border-[#15161b]"
                      : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"
                  }`}
                >
                  {Icon && <Icon size={9} />}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date & Date Range Filter Bar */}
        <div className="bg-white border border-gray-200/80 rounded-2xl p-2.5 sm:px-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`${tx.className} inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-400 mr-1`}>
              <Calendar size={12} className="text-[#c25b5e]" /> Date:
            </span>
            <button
              type="button"
              onClick={() => updateFilters({ dateFrom: "", dateTo: "", page: 1 })}
              className={`${tx.className} px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                !hasDateFilter
                  ? "bg-[#15161b] text-white border-[#15161b]"
                  : "bg-gray-50 text-gray-600 border-gray-200 hover:border-gray-400"
              }`}
            >
              All Dates
            </button>
            <button
              type="button"
              onClick={() => {
                setDateMode("single");
                updateFilters({ dateFrom: todayKey, dateTo: todayKey, page: 1 });
              }}
              className={`${tx.className} px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                isTodaySelected
                  ? "bg-[#c25b5e] text-white border-[#c25b5e]"
                  : "bg-gray-50 text-gray-600 border-gray-200 hover:border-gray-400"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setDateMode("single");
                updateFilters({ dateFrom: yesterdayKey, dateTo: yesterdayKey, page: 1 });
              }}
              className={`${tx.className} px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                isYesterdaySelected
                  ? "bg-[#c25b5e] text-white border-[#c25b5e]"
                  : "bg-gray-50 text-gray-600 border-gray-200 hover:border-gray-400"
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => {
                setDateMode("range");
                updateFilters({ dateFrom: last7StartKey, dateTo: todayKey, page: 1 });
              }}
              className={`${tx.className} px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                isLast7Selected
                  ? "bg-[#c25b5e] text-white border-[#c25b5e]"
                  : "bg-gray-50 text-gray-600 border-gray-200 hover:border-gray-400"
              }`}
            >
              Last 7 Days
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Single Date vs Range Toggle */}
            <div className="inline-flex bg-gray-100 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setDateMode("single");
                  if (filters.dateFrom && filters.dateFrom !== filters.dateTo) {
                    updateFilters({
                      dateFrom: filters.dateFrom,
                      dateTo: filters.dateFrom,
                      page: 1,
                    });
                  }
                }}
                className={`${tx.className} px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  dateMode === "single"
                    ? "bg-white text-[#15161b] shadow-sm"
                    : "text-gray-500 hover:text-[#15161b]"
                }`}
              >
                Single Date
              </button>
              <button
                type="button"
                onClick={() => setDateMode("range")}
                className={`${tx.className} px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  dateMode === "range"
                    ? "bg-white text-[#15161b] shadow-sm"
                    : "text-gray-500 hover:text-[#15161b]"
                }`}
              >
                Date Range
              </button>
            </div>

            {dateMode === "single" ? (
              <input
                type="date"
                aria-label="Filter orders by single date"
                max={todayKey}
                value={filters.dateFrom && filters.dateFrom === filters.dateTo ? filters.dateFrom : ""}
                onChange={(e) => {
                  const val = e.target.value;
                  updateFilters({ dateFrom: val, dateTo: val, page: 1 });
                }}
                className={`${tx.className} bg-gray-50 border border-gray-200 px-2.5 py-1.5 rounded-lg text-xs text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Start date"
                  max={filters.dateTo || todayKey}
                  value={filters.dateFrom}
                  onChange={(e) =>
                    updateFilters({ dateFrom: e.target.value, page: 1 })
                  }
                  className={`${tx.className} bg-gray-50 border border-gray-200 px-2.5 py-1.5 rounded-lg text-xs text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                />
                <span className={`${tx.className} text-[10px] font-bold text-gray-400 uppercase`}>to</span>
                <input
                  type="date"
                  aria-label="End date"
                  min={filters.dateFrom || undefined}
                  max={todayKey}
                  value={filters.dateTo}
                  onChange={(e) =>
                    updateFilters({ dateTo: e.target.value, page: 1 })
                  }
                  className={`${tx.className} bg-gray-50 border border-gray-200 px-2.5 py-1.5 rounded-lg text-xs text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                />
              </div>
            )}

            {hasDateFilter && (
              <button
                type="button"
                onClick={() => updateFilters({ dateFrom: "", dateTo: "", page: 1 })}
                className={`${tx.className} inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-red-50 text-[#c25b5e] hover:bg-red-100 transition-colors`}
                title={`Active date filter: ${activeDateSummary}`}
              >
                <span>{activeDateSummary}</span>
                <X size={11} />
              </button>
            )}

            {hasAnyFilter && (
              <button
                type="button"
                disabled={
                  bulkPdfMutation.isPending ||
                  total === 0 ||
                  filters.fulfillment === "cancelled"
                }
                onClick={() =>
                  bulkPdfMutation.mutate({
                    mode: "filtered",
                    filters: {
                      search: filters.search,
                      fulfillment: filters.fulfillment,
                      dateFrom: filters.dateFrom,
                      dateTo: filters.dateTo,
                    },
                    filterLabel: activeFilterDescription,
                  })
                }
                title={
                  filters.fulfillment === "cancelled"
                    ? "Cancelled orders cannot have shipping labels printed"
                    : "Print 4×6 shipping labels for all eligible orders matching active filters"
                }
                className={`${tx.className} inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-widest bg-[#15161b] hover:bg-[#c25b5e] text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                {bulkPdfMutation.isPending &&
                bulkPdfMutation.variables?.mode === "filtered" ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <Printer size={11} />
                )}
                Print Filtered ({total})
              </button>
            )}
          </div>
        </div>
      </div>

      <div className={`lg:flex-1 lg:min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col overflow-hidden transition-opacity ${isFetching ? "opacity-70" : "opacity-100"}`}>
        <div className="overflow-x-auto lg:flex-1 lg:overflow-y-auto">
          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-2">
              <p className={`${tx.className} text-sm text-gray-400`}>
                {hasDateFilter || filters.search
                  ? `No orders found${activeDateSummary ? ` for ${activeDateSummary}` : ""}`
                  : "No orders found"}
              </p>
              {(hasDateFilter || filters.search || filters.fulfillment !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchValue("");
                    updateFilters({
                      search: "",
                      fulfillment: "all",
                      dateFrom: "",
                      dateTo: "",
                      page: 1,
                    });
                  }}
                  className={`${tx.className} text-xs text-[#c25b5e] hover:underline font-semibold`}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[760px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="pl-5 pr-2 py-3 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all eligible orders on this page"
                      checked={allVisibleSelected}
                      disabled={eligibleVisibleIds.length === 0}
                      onChange={toggleSelectAllVisible}
                      className="w-4 h-4 accent-[#c25b5e] rounded cursor-pointer disabled:opacity-40"
                    />
                  </th>
                  {["Order #", "Customer", "Items", "Total", "Tracking", "Label", "Date", ""].map((h) => (
                    <th key={h} className={`${tx.className} text-left px-4 py-3 text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 whitespace-nowrap`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {orders.map((order) => {
                  const stage = getOrderFulfillmentStage(order);
                  const badge = STAGE_UI[stage] || {
                    label: "Needs Tracking",
                    color: "bg-gray-100 text-gray-600",
                    icon: Package,
                  };
                  const StageIcon = badge.icon;
                  const labelReason = getShippingLabelIneligibleReason(order);
                  const labelEligible = labelReason === null;
                  const labelPrinted = hasPrintedShippingLabel(order);
                  const isSelected = labelEligible && selectedOrderIds.includes(order._id);

                  return (
                    <tr key={order._id} className={`hover:bg-gray-50/60 transition-colors ${isSelected ? "bg-[#c25b5e]/[0.04]" : ""}`}>
                      <td className="pl-5 pr-2 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select order ${order.orderNumber || order._id}`}
                          checked={isSelected}
                          disabled={!labelEligible}
                          title={
                            labelEligible
                              ? labelPrinted
                                ? "Select order for batch label PDF (already printed — will reprint)"
                                : "Select order for bulk label PDF"
                              : labelReason || "Ineligible for label printing"
                          }
                          onChange={() => toggleSelectOrder(order._id)}
                          className="w-4 h-4 accent-[#c25b5e] rounded cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <span className={`${tx.className} text-xs font-mono font-bold text-[#c25b5e]`}>
                          #{order.orderNumber || order._id.slice(-6).toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className={`${tx.className} text-sm font-semibold text-[#15161b] truncate max-w-[160px] xl:max-w-[240px]`}>{order.customerName || "Unknown"}</p>
                        <p className={`${tx.className} text-[11px] text-gray-400 truncate max-w-[160px] xl:max-w-[240px]`}>{order.customerEmail}</p>
                      </td>
                      <td className={`${tx.className} px-4 py-3 text-xs text-gray-500 whitespace-nowrap`}>
                        {order.orderItems?.length} item{order.orderItems?.length !== 1 ? "s" : ""}
                      </td>
                      <td className={`${tx.className} px-4 py-3 text-sm font-bold text-[#15161b] whitespace-nowrap`}>
                        ₹{order.totalPrice?.toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full flex items-center gap-1 w-fit whitespace-nowrap ${badge.color}`}>
                            <StageIcon size={9} /> {badge.label}
                          </span>
                          {order.cancellationStatus === "PENDING" && (
                            <span className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-100 text-amber-800`}>
                              Cancel Req
                            </span>
                          )}
                          {order.refundStatus === "PROCESSED" && (
                            <span className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700`}>
                              Refunded
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {!labelEligible ? (
                          <span
                            title={labelReason || "Excluded from printing"}
                            className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-gray-100 text-gray-400 whitespace-nowrap`}
                          >
                            Excluded
                          </span>
                        ) : labelPrinted ? (
                          <span
                            title={
                              order.shippingLabelPrintedAt
                                ? `Last printed ${new Date(order.shippingLabelPrintedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`
                                : undefined
                            }
                            className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 whitespace-nowrap`}
                          >
                            Printed ({order.shippingLabelPrintCount || 1}×)
                          </span>
                        ) : (
                          <span className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 whitespace-nowrap`}>
                            Pending
                          </span>
                        )}
                      </td>
                      <td className={`${tx.className} px-4 py-3 text-xs text-gray-400 whitespace-nowrap`}>
                        {new Date(order.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setLabelOrderId(order._id)}
                            disabled={!labelEligible}
                            className="w-8 h-8 rounded-lg bg-gray-100 text-gray-600 hover:bg-[#15161b] hover:text-white flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                            title={
                              labelEligible
                                ? labelPrinted
                                  ? `Reprint Shipping Label (printed ${order.shippingLabelPrintCount || 1}×)`
                                  : "Print Shipping Label"
                                : labelReason || "Ineligible for shipping label"
                            }
                            aria-label="Print Shipping Label"
                          >
                            <Printer size={13} />
                          </button>
                          <button
                            onClick={() => handleOpenOrder(order)}
                            className="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-[#c25b5e] hover:text-white flex items-center justify-center transition-colors"
                            title="Manage order & tracking"
                            aria-label="Manage order & tracking"
                          >
                            <Eye size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          total={total}
          itemLabel="order"
          itemsPerPage={filters.limit}
          onPage={(p) => updateFilters({ page: p })}
        />
      </div>

      {viewOrder && modalStage && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setViewOrder(null)}>
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between z-10">
              <div>
                <h3 className={`${tf.className} text-xl uppercase tracking-wide text-[#15161b]`}>Order Details</h3>
                <p className={`${tx.className} text-xs text-[#c25b5e] font-mono font-bold mt-0.5`}>
                  #{viewOrder.orderNumber || viewOrder._id}
                </p>
              </div>
              <button onClick={() => setViewOrder(null)} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b]">
                <X size={16} />
              </button>
            </div>
            <div className="p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 rounded-2xl p-4">
                <div>
                  <p className={`${tx.className} text-[10px] text-gray-400 uppercase tracking-widest mb-1`}>Customer</p>
                  <p className={`${tx.className} text-sm font-bold text-[#15161b]`}>{viewOrder.customerName || "Unknown"}</p>
                  <p className={`${tx.className} text-xs text-gray-400 break-all`}>{viewOrder.customerEmail}</p>
                  {viewOrder.customerPhone && (
                    <p className={`${tx.className} text-xs text-gray-500 mt-0.5`}>{viewOrder.customerPhone}</p>
                  )}
                </div>
                <div>
                  <p className={`${tx.className} text-[10px] text-gray-400 uppercase tracking-widest mb-1`}>Ship To</p>
                  <p className={`${tx.className} text-sm text-gray-600 leading-relaxed`}>
                    {[viewOrder.shippingAddress?.street, viewOrder.shippingAddress?.city, viewOrder.shippingAddress?.state, viewOrder.shippingAddress?.postalCode].filter(Boolean).join(", ")}
                  </p>
                </div>
              </div>

              <div>
                <p className={`${tx.className} text-[10px] text-gray-400 uppercase tracking-widest mb-3`}>Items</p>
                <div className="space-y-1">
                  {viewOrder.orderItems?.map((item: any, i: number) => (
                    <div key={i} className="flex items-center gap-4 py-3 border-b border-gray-50 last:border-0">
                      <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center shrink-0 border border-gray-100 p-1">
                        <img src={item.image || "/can1.png"} alt={item.name} className="h-full object-contain" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`${tx.className} text-sm font-bold text-[#15161b] truncate`}>{item.name}</p>
                        <p className={`${tx.className} text-xs text-gray-500 mt-0.5`}>Qty: {item.quantity} × ₹{item.price}</p>
                      </div>
                      <span className={`${tx.className} text-sm font-bold text-[#15161b]`}>₹{item.price * item.quantity}</span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between pt-4 mt-2 border-t border-gray-100">
                  <span className={`${tf.className} text-lg uppercase text-[#15161b]`}>Total</span>
                  <span className={`${tf.className} text-lg text-[#c25b5e]`}>₹{viewOrder.totalPrice?.toLocaleString("en-IN")}</span>
                </div>
              </div>

              {/* Payment Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 bg-gray-50 rounded-xl">
                <div>
                  <p className={`${tx.className} text-[10px] text-gray-400 uppercase tracking-widest`}>
                    Payment Method:{" "}
                    <span className="font-bold text-[#15161b]">
                      {getOrderPaymentLabel(viewOrder) === "COD"
                        ? "Cash on Delivery (COD)"
                        : "Razorpay Online"}
                    </span>
                  </p>
                  <p className={`${tx.className} text-xs font-bold mt-0.5 ${viewOrder.isPaid ? "text-green-600" : "text-amber-600"}`}>
                    {viewOrder.isPaid ? "✓ Paid" : "Unpaid"}
                  </p>
                </div>
                <span className={`${tx.className} px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${STAGE_UI[modalStage].color}`}>
                  {STAGE_UI[modalStage].label}
                </span>
              </div>

              {/* Shipping Label Action inside Order Details */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                <div className="min-w-0">
                  <p className={`${tx.className} text-[10px] text-gray-400 uppercase tracking-widest font-bold`}>
                    4 × 6 Shipping Label
                  </p>
                  <p className={`${tx.className} text-xs font-semibold text-[#15161b] mt-0.5`}>
                    {modalLabelIneligibleReason
                      ? modalLabelIneligibleReason
                      : hasPrintedShippingLabel(viewOrder)
                        ? `Printed ${viewOrder.shippingLabelPrintCount || 1}×${viewOrder.courierName ? ` · ${viewOrder.courierName}` : ""}`
                        : "Ready to print thermal label"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(modalLabelIneligibleReason)}
                  onClick={() => setLabelOrderId(viewOrder._id)}
                  title={
                    modalLabelIneligibleReason
                      ? modalLabelIneligibleReason
                      : hasPrintedShippingLabel(viewOrder)
                        ? "Reprint 4×6 Shipping Label"
                        : "Print 4×6 Shipping Label"
                  }
                  className={`${tx.className} flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest bg-[#15161b] hover:bg-[#c25b5e] text-white transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed`}
                >
                  <Printer size={12} />{" "}
                  {hasPrintedShippingLabel(viewOrder)
                    ? "Reprint Shipping Label"
                    : "Print Shipping Label"}
                </button>
              </div>

              {/* Cancellation Request Notice */}
              {viewOrder.cancellationStatus === "PENDING" && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className={`${tx.className} text-xs font-bold uppercase tracking-wider text-amber-800`}>
                      Customer Requested Cancellation
                    </p>
                    <p className={`${tx.className} text-xs text-amber-700 mt-0.5`}>
                      {viewOrder.cancelReason || "Pending review before shipping."}
                    </p>
                  </div>
                  <Link
                    href="/admin/cancellations?filter=pending_review"
                    className={`${tx.className} px-3.5 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest bg-[#15161b] hover:bg-[#c25b5e] text-white shrink-0`}
                  >
                    Review
                  </Link>
                </div>
              )}

              {/* Delivery Tracking Link */}
              {modalStage !== "cancelled" && viewOrder.cancellationStatus !== "PENDING" && (
                <div className="bg-gray-50 rounded-xl p-4 space-y-2.5 border border-gray-100">
                  <div className="flex items-center justify-between">
                    <p className={`${tx.className} text-[10px] text-gray-500 font-bold uppercase tracking-widest flex items-center gap-1.5`}>
                      <Truck size={12} /> Courier Tracking Link
                    </p>
                    {viewOrder.trackingLink && (
                      <a
                        href={viewOrder.trackingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${tx.className} text-[10px] text-[#c25b5e] hover:underline flex items-center gap-1 font-semibold`}
                      >
                        Open Link <ExternalLink size={10} />
                      </a>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      placeholder="https://track.courier.com/12345"
                      value={trackingInput}
                      onChange={(e) => setTrackingInput(e.target.value)}
                      className={`${tx.className} w-full min-w-0 flex-1 bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs placeholder-gray-400 focus:border-[#c25b5e] focus:outline-none`}
                    />
                    <button
                      disabled={trackingMutation.isPending}
                      onClick={() => trackingMutation.mutate({ id: viewOrder._id, link: trackingInput })}
                      className={`${tx.className} px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider bg-[#15161b] text-white hover:bg-[#c25b5e] transition-colors disabled:opacity-50 shrink-0 w-full sm:w-auto`}
                    >
                      {trackingMutation.isPending ? "Saving…" : "Save Link"}
                    </button>
                  </div>
                  {viewOrder.trackingLink ? (
                    <p className={`${tx.className} text-[11px] text-emerald-700 flex items-center gap-1 truncate`}>
                      ✓ Dispatched &amp; customer notified: <span className="font-mono text-gray-600 truncate">{viewOrder.trackingLink}</span>
                    </p>
                  ) : viewOrder.dispatchedAt ? (
                    <p className={`${tx.className} text-[11px] text-emerald-700`}>
                      ✓ Marked as dispatched on {new Date(viewOrder.dispatchedAt).toLocaleDateString("en-IN")} — paste courier tracking URL above when available.
                    </p>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                      <p className={`${tx.className} text-[11px] text-gray-400`}>
                        Paste the courier link when dispatched, or mark dispatched now if shipped without a link yet.
                      </p>
                      <button
                        type="button"
                        disabled={dispatchMutation.isPending}
                        onClick={() => dispatchMutation.mutate(viewOrder._id)}
                        className={`${tx.className} text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors disabled:opacity-50 shrink-0 w-fit`}
                      >
                        {dispatchMutation.isPending ? "Marking…" : "Mark Dispatched"}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Optional Cancel & Refund before tracking is issued */}
              {modalStage === "preparing" && viewOrder.cancellationStatus !== "PENDING" && (
                <div className="pt-2 border-t border-gray-100">
                  {!confirmCancel ? (
                    <button
                      onClick={() => setConfirmCancel(true)}
                      className={`${tx.className} w-full flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-red-500 border border-red-200 bg-red-50/70 hover:bg-red-100 py-2.5 px-4 rounded-xl transition-colors`}
                    >
                      <XCircle size={13} /> Cancel &amp; Refund via Razorpay
                    </button>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-red-50 p-3 rounded-xl border border-red-200">
                      <span className={`${tx.className} text-xs text-red-700 font-semibold`}>Initiate Razorpay refund of ₹{viewOrder.totalPrice}?</span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => cancelMutation.mutate(viewOrder._id)}
                          disabled={cancelMutation.isPending}
                          className={`${tx.className} text-[10px] font-bold uppercase tracking-wider bg-red-600 text-white px-3 py-1.5 rounded-lg disabled:opacity-50`}
                        >
                          {cancelMutation.isPending ? "Refunding…" : "Yes, Refund"}
                        </button>
                        <button
                          onClick={() => setConfirmCancel(false)}
                          className={`${tx.className} text-[10px] font-bold uppercase tracking-wider bg-white text-gray-600 px-3 py-1.5 rounded-lg border border-gray-200`}
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <SingleLabelPrintModal
        orderId={labelOrderId}
        onClose={() => setLabelOrderId(null)}
        onOrderUpdated={(freshOrder) =>
          setViewOrder((prev) =>
            prev && prev._id === freshOrder._id ? freshOrder : prev
          )
        }
      />

      <BulkLabelPrintModal
        session={bulkSession}
        onClose={() => setBulkSession(null)}
        onRecorded={() => {
          setSelectedOrderIds([]);
          queryClient.invalidateQueries({ queryKey: adminKeys.all });
        }}
      />
    </div>
  );
}
