"use client";
import { useState, useEffect } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Eye,
  X,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  AlertTriangle,
  Loader2,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { adminTitleFont as tf, adminTextFont as tx } from "@/lib/fonts";
import {
  approveAndRefundCancellation,
  markManualRefundSettled,
  rejectCancellationRequest,
} from "@/actions/admin-orders";
import type { AdminOrder } from "@/lib/data/admin-orders";
import {
  isOrderDispatched,
  normalizeCancellationFilterValue,
  type CancellationFilters,
  type CancellationTabFilter,
} from "@/lib/order-state";
import {
  adminCancellationsQueryOptions,
  adminKeys,
  normalizeCancellationFilters,
} from "@/lib/queries/admin";
import { useDebouncedCallback } from "@/hooks/useDebounce";
import Pagination from "@/components/admin/Pagination";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

const FILTER_TABS: { key: CancellationTabFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending_review", label: "Pending Review" },
  { key: "refund_pending", label: "Refund Initiated" },
  { key: "refunded", label: "Refunded" },
  { key: "failed", label: "Refund Failed" },
  { key: "rejected", label: "Rejected" },
];

const CANCEL_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Pending Review", cls: "bg-amber-100 text-amber-800" },
  APPROVED: { label: "Approved", cls: "bg-emerald-100 text-emerald-700" },
  REJECTED: { label: "Rejected", cls: "bg-red-100 text-red-600" },
  NONE: { label: "Cancelled", cls: "bg-gray-100 text-gray-600" },
};

const REFUND_BADGE: Record<string, { label: string; cls: string }> = {
  NONE: { label: "Not Initiated", cls: "bg-gray-100 text-gray-500" },
  PENDING: { label: "Initiated", cls: "bg-blue-100 text-blue-700" },
  PROCESSED: { label: "Refunded", cls: "bg-emerald-100 text-emerald-700" },
  FAILED: { label: "Failed", cls: "bg-red-100 text-red-600" },
};

function syncUrl(filters: ReturnType<typeof normalizeCancellationFilters>) {
  const url = new URL(window.location.href);
  if (filters.search) url.searchParams.set("search", filters.search);
  else url.searchParams.delete("search");

  if (filters.filter && filters.filter !== "all") {
    url.searchParams.set("filter", filters.filter);
  } else {
    url.searchParams.delete("filter");
  }

  if (filters.page > 1) url.searchParams.set("page", String(filters.page));
  else url.searchParams.delete("page");

  const qs = url.searchParams.toString();
  const nextUrl = qs ? `${url.pathname}?${qs}` : url.pathname;
  if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
    window.history.replaceState(null, "", nextUrl);
  }
}

export default function AdminCancellationsClient({
  initialFilters,
}: {
  initialFilters: Required<CancellationFilters>;
}) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(() => normalizeCancellationFilters(initialFilters));
  const [searchValue, setSearchValue] = useState(filters.search);
  const [viewOrder, setViewOrder] = useState<AdminOrder | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [showManualRefundBox, setShowManualRefundBox] = useState(false);
  const [manualRefundRef, setManualRefundRef] = useState("");

  const { data, isPending, isFetching } = useQuery({
    ...adminCancellationsQueryOptions(filters),
    placeholderData: keepPreviousData,
  });

  const updateFilters = (patch: Partial<CancellationFilters>) => {
    setFilters((prev) => normalizeCancellationFilters({ ...prev, ...patch }));
  };

  const applyDebouncedSearch = useDebouncedCallback((value: string) => {
    setFilters((prev) => {
      const trimmed = value.trim();
      if (trimmed === prev.search) return prev;
      return normalizeCancellationFilters({ ...prev, search: trimmed, page: 1 });
    });
  }, 350);

  const handleSearchChange = (value: string) => {
    setSearchValue(value);
    if (!value.trim()) {
      setFilters((prev) =>
        prev.search === ""
          ? prev
          : normalizeCancellationFilters({ ...prev, search: "", page: 1 })
      );
      return;
    }
    applyDebouncedSearch(value);
  };

  useEffect(() => {
    syncUrl(filters);
  }, [filters]);

  const approveMutation = useMutation({
    mutationFn: (orderId: string) => approveAndRefundCancellation(orderId),
    onSuccess: (res, orderId) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to initiate Razorpay refund");
        if (res?.refundStatus === "FAILED") {
          setViewOrder((prev) =>
            prev && prev._id === orderId
              ? {
                  ...prev,
                  cancellationStatus: "APPROVED",
                  refundStatus: "FAILED",
                  isCancelled: true,
                  refundResult: {
                    ...prev.refundResult,
                    status: "failed",
                    failedReason: res.error,
                  },
                }
              : prev
          );
        }
        queryClient.invalidateQueries({ queryKey: adminKeys.all });
        return;
      }
      toast.success(res.message || "Cancellation approved & Razorpay refund initiated");
      setViewOrder((prev) =>
        prev && prev._id === orderId
          ? {
              ...prev,
              cancellationStatus: "APPROVED",
              refundStatus: res.refundStatus,
              isCancelled: true,
              refundResult: {
                ...prev.refundResult,
                id: res.refundId,
                status: res.refundStatus === "PROCESSED" ? "processed" : "pending",
                amount: prev.totalPrice,
                speed: "normal",
                arn: res.arn || prev.refundResult?.arn,
                initiatedAt: prev.refundResult?.initiatedAt || new Date().toISOString(),
                processedAt:
                  res.refundStatus === "PROCESSED"
                    ? new Date().toISOString()
                    : prev.refundResult?.processedAt,
              },
            }
          : prev
      );
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: () => {
      toast.error("Failed to approve & refund cancellation");
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason: string }) =>
      rejectCancellationRequest(orderId, reason),
    onSuccess: (res, { orderId, reason }) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to reject request");
        return;
      }
      toast.success(res.message || "Cancellation request rejected");
      setViewOrder((prev) =>
        prev && prev._id === orderId
          ? {
              ...prev,
              cancellationStatus: "REJECTED",
              cancelRejectionReason: reason.trim(),
            }
          : prev
      );
      setShowRejectBox(false);
      setRejectionReason("");
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: () => {
      toast.error("Failed to reject cancellation request");
    },
  });

  const manualRefundMutation = useMutation({
    mutationFn: ({ orderId, reference }: { orderId: string; reference: string }) =>
      markManualRefundSettled(orderId, reference),
    onSuccess: (res, { orderId }) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to mark refund settled");
        return;
      }
      toast.success(res.message || "Refund marked as settled");
      setViewOrder((prev) =>
        prev && prev._id === orderId
          ? {
              ...prev,
              cancellationStatus: "APPROVED",
              refundStatus: "PROCESSED",
              isCancelled: true,
              refundResult: {
                ...prev.refundResult,
                id: res.refundId,
                status: "processed",
                amount: prev.totalPrice,
                arn: res.arn || prev.refundResult?.arn,
                processedAt: new Date().toISOString(),
              },
            }
          : prev
      );
      setShowManualRefundBox(false);
      setManualRefundRef("");
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: () => {
      toast.error("Failed to mark refund settled");
    },
  });

  if (isPending && !data) {
    return <AdminTableSkeleton filtersCount={5} />;
  }

  const orders = data?.orders ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? filters.page;
  const isMutating =
    approveMutation.isPending || rejectMutation.isPending || manualRefundMutation.isPending;

  const handleOpen = (order: AdminOrder) => {
    setViewOrder(order);
    setShowRejectBox(false);
    setRejectionReason("");
    setShowManualRefundBox(false);
    setManualRefundRef("");
  };

  return (
    <div className="flex flex-col lg:h-full gap-4">
      <div className="shrink-0 space-y-3">
        <div>
          <h1 className={`${tf.className} text-2xl md:text-3xl uppercase tracking-wide text-[#15161b]`}>
            Cancellations &amp; Refunds
          </h1>
          <p className={`${tx.className} text-gray-400 text-xs uppercase tracking-wider mt-0.5`}>
            {isFetching || isMutating ? "Updating…" : `${total} cancellation record${total !== 1 ? "s" : ""}`}
          </p>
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
              <button
                onClick={() => handleSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 flex-1">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() =>
                  updateFilters({ filter: normalizeCancellationFilterValue(tab.key), page: 1 })
                }
                className={`${tx.className} px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest border transition-all ${
                  filters.filter === tab.key
                    ? "bg-[#15161b] text-white border-[#15161b]"
                    : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        className={`lg:flex-1 lg:min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col overflow-hidden transition-opacity ${
          isFetching ? "opacity-70" : "opacity-100"
        }`}
      >
        <div className="overflow-x-auto lg:flex-1 lg:overflow-y-auto">
          {orders.length === 0 ? (
            <div className="flex items-center justify-center h-40">
              <p className={`${tx.className} text-sm text-gray-400`}>
                No cancellation requests found
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[700px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gray-50 border-b border-gray-100">
                  {["Order #", "Customer", "Amount", "Cancel Status", "Refund Status", "Requested", ""].map(
                    (h) => (
                      <th
                        key={h}
                        className={`${tx.className} text-left px-5 py-3 text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 whitespace-nowrap`}
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {orders.map((order) => {
                  const cancelKey = order.cancellationStatus || "NONE";
                  const refundKey = order.refundStatus || "NONE";
                  const cBadge = CANCEL_BADGE[cancelKey] || CANCEL_BADGE.NONE;
                  const rBadge = REFUND_BADGE[refundKey] || REFUND_BADGE.NONE;

                  return (
                    <tr key={order._id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-5 py-3">
                        <span className={`${tx.className} text-xs font-mono font-bold text-[#c25b5e]`}>
                          #{order.orderNumber || order._id.slice(-6).toUpperCase()}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <p className={`${tx.className} text-sm font-semibold text-[#15161b] truncate max-w-[160px] xl:max-w-[240px]`}>
                          {order.customerName || "Unknown"}
                        </p>
                        <p className={`${tx.className} text-[11px] text-gray-400 truncate max-w-[160px] xl:max-w-[240px]`}>
                          {order.customerEmail}
                        </p>
                      </td>
                      <td className={`${tx.className} px-5 py-3 text-sm font-bold text-[#15161b] whitespace-nowrap`}>
                        ₹{order.totalPrice?.toLocaleString("en-IN")}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full whitespace-nowrap ${cBadge.cls}`}
                        >
                          {cBadge.label}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full whitespace-nowrap ${rBadge.cls}`}
                        >
                          {rBadge.label}
                        </span>
                      </td>
                      <td className={`${tx.className} px-5 py-3 text-xs text-gray-400 whitespace-nowrap`}>
                        {new Date(order.cancelRequestedAt || order.cancelledAt || order.createdAt).toLocaleDateString(
                          "en-IN",
                          { day: "2-digit", month: "short", year: "numeric" }
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <button
                          onClick={() => handleOpen(order)}
                          className="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-[#c25b5e] hover:text-white flex items-center justify-center transition-colors"
                          title="Review request"
                        >
                          <Eye size={13} />
                        </button>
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
          itemLabel="request"
          itemsPerPage={filters.limit}
          onPage={(p) => updateFilters({ page: p })}
        />
      </div>

      {/* Review & Refund Modal */}
      {viewOrder && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => setViewOrder(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between z-10">
              <div>
                <h3 className={`${tf.className} text-xl uppercase tracking-wide text-[#15161b]`}>
                  Cancellation Review
                </h3>
                <p className={`${tx.className} text-xs text-[#c25b5e] font-mono font-bold mt-0.5`}>
                  #{viewOrder.orderNumber || viewOrder._id}
                </p>
              </div>
              <button
                onClick={() => setViewOrder(null)}
                className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Customer & Payment Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 rounded-2xl p-4">
                <div>
                  <p className={`${tx.className} text-[10px] text-gray-400 uppercase tracking-widest mb-1`}>
                    Customer
                  </p>
                  <p className={`${tx.className} text-sm font-bold text-[#15161b]`}>
                    {viewOrder.customerName}
                  </p>
                  <p className={`${tx.className} text-xs text-gray-400 break-all`}>
                    {viewOrder.customerEmail}
                  </p>
                  {viewOrder.customerPhone && (
                    <p className={`${tx.className} text-xs text-gray-500 mt-0.5`}>
                      {viewOrder.customerPhone}
                    </p>
                  )}
                </div>
                <div>
                  <p className={`${tx.className} text-[10px] text-gray-400 uppercase tracking-widest mb-1`}>
                    Payment &amp; Fulfillment
                  </p>
                  <p className={`${tx.className} text-sm font-bold text-[#15161b]`}>
                    ₹{viewOrder.totalPrice?.toLocaleString("en-IN")} (Paid)
                  </p>
                  {viewOrder.paymentResult?.paymentId && (
                    <p className={`${tx.className} text-[11px] font-mono text-gray-500 mt-0.5 break-all`}>
                      {viewOrder.paymentResult.paymentId}
                    </p>
                  )}
                  <p className={`${tx.className} text-xs font-semibold mt-1 ${isOrderDispatched(viewOrder) ? "text-amber-700" : "text-emerald-700"}`}>
                    {isOrderDispatched(viewOrder)
                      ? viewOrder.trackingLink
                        ? "Dispatched (Tracking Set)"
                        : "Dispatched (No Tracking Link Yet)"
                      : "Not Dispatched Yet"}
                  </p>
                </div>
              </div>

              {/* Customer Reason */}
              {viewOrder.cancelReason && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className={`${tx.className} text-[10px] font-bold uppercase tracking-widest text-amber-800 mb-1`}>
                    Customer Cancellation Reason
                  </p>
                  <p className={`${tx.className} text-sm text-amber-950`}>{viewOrder.cancelReason}</p>
                  {viewOrder.cancelRequestedAt && (
                    <p className={`${tx.className} text-[11px] text-amber-700 mt-1.5`}>
                      Requested {new Date(viewOrder.cancelRequestedAt).toLocaleString("en-IN")}
                    </p>
                  )}
                </div>
              )}

              {/* Dispatched Warning */}
              {isOrderDispatched(viewOrder) && viewOrder.cancellationStatus === "PENDING" && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
                  <Truck size={18} className="text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <p className={`${tx.className} text-xs font-bold text-red-700 uppercase tracking-wider`}>
                      Order Already Dispatched
                    </p>
                    <p className={`${tx.className} text-xs text-red-600 mt-0.5`}>
                      This order is marked dispatched. Reject this cancellation request or resolve shipment recall first.
                    </p>
                  </div>
                </div>
              )}

              {/* Refund State Box */}
              {viewOrder.refundStatus === "PENDING" && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-1">
                  <div className="flex items-center gap-2 text-blue-700 font-bold text-xs uppercase tracking-wider">
                    <Clock size={14} /> Razorpay Refund Initiated
                  </div>
                  {viewOrder.refundResult?.id && (
                    <p className={`${tx.className} text-xs font-mono text-blue-900 break-all`}>
                      Refund ID: {viewOrder.refundResult.id}
                    </p>
                  )}
                  <p className={`${tx.className} text-xs text-blue-700`}>
                    Waiting for Razorpay <code>refund.processed</code> webhook confirmation (5–7 business days).
                  </p>
                </div>
              )}

              {viewOrder.refundStatus === "PROCESSED" && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
                  <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider">
                    <CheckCircle2 size={14} /> Refund Completed
                  </div>
                  {viewOrder.refundResult?.id && (
                    <p className={`${tx.className} text-xs font-mono text-emerald-900 break-all`}>
                      Refund ID: {viewOrder.refundResult.id}
                    </p>
                  )}
                  {viewOrder.refundResult?.arn && (
                    <p className={`${tx.className} text-xs font-mono text-emerald-800 break-all`}>
                      Bank Ref (ARN/RRN): {viewOrder.refundResult.arn}
                    </p>
                  )}
                </div>
              )}

              {viewOrder.refundStatus === "FAILED" && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-1">
                  <div className="flex items-center gap-2 text-red-700 font-bold text-xs uppercase tracking-wider">
                    <AlertTriangle size={14} /> Refund Failed
                  </div>
                  <p className={`${tx.className} text-xs text-red-700`}>
                    {viewOrder.refundResult?.failedReason || "Razorpay could not complete the refund."}
                  </p>
                </div>
              )}

              {viewOrder.cancellationStatus === "REJECTED" && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-1">
                  <div className="flex items-center gap-2 text-red-700 font-bold text-xs uppercase tracking-wider">
                    <XCircle size={14} /> Cancellation Rejected
                  </div>
                  <p className={`${tx.className} text-xs text-red-700`}>
                    Reason: {viewOrder.cancelRejectionReason}
                  </p>
                </div>
              )}

              {/* Action Controls */}
              {(viewOrder.cancellationStatus === "PENDING" ||
                viewOrder.refundStatus === "FAILED") && (
                <div className="space-y-3 pt-2 border-t border-gray-100">
                  {showRejectBox ? (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-3">
                      <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-red-700`}>
                        Rejection Reason (sent to customer) *
                      </label>
                      <textarea
                        rows={2}
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="e.g. Order has already been handed over to our courier partner."
                        className={`${tx.className} w-full bg-white border border-red-200 rounded-xl p-3 text-xs text-[#15161b] focus:outline-none focus:border-[#c25b5e]`}
                      />
                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          disabled={rejectMutation.isPending || !rejectionReason.trim()}
                          onClick={() =>
                            rejectMutation.mutate({
                              orderId: viewOrder._id,
                              reason: rejectionReason,
                            })
                          }
                          className={`${tx.className} flex-1 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest disabled:opacity-50 flex items-center justify-center gap-1.5`}
                        >
                          {rejectMutation.isPending && <Loader2 size={13} className="animate-spin" />}
                          Confirm Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowRejectBox(false);
                            setRejectionReason("");
                          }}
                          className={`${tx.className} px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold uppercase tracking-wider text-gray-600`}
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  ) : showManualRefundBox ? (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
                      <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-emerald-800`}>
                        Manual Refund Reference / UTR (optional)
                      </label>
                      <input
                        type="text"
                        value={manualRefundRef}
                        onChange={(e) => setManualRefundRef(e.target.value)}
                        placeholder="e.g. UTR / Razorpay Dashboard Refund ID"
                        className={`${tx.className} w-full bg-white border border-emerald-200 rounded-xl px-3 py-2.5 text-xs text-[#15161b] focus:outline-none focus:border-emerald-500`}
                      />
                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          disabled={manualRefundMutation.isPending}
                          onClick={() =>
                            manualRefundMutation.mutate({
                              orderId: viewOrder._id,
                              reference: manualRefundRef,
                            })
                          }
                          className={`${tx.className} flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest disabled:opacity-50 flex items-center justify-center gap-1.5`}
                        >
                          {manualRefundMutation.isPending && <Loader2 size={13} className="animate-spin" />}
                          Confirm Manual Refund
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowManualRefundBox(false);
                            setManualRefundRef("");
                          }}
                          className={`${tx.className} px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold uppercase tracking-wider text-gray-600`}
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-3">
                      {!isOrderDispatched(viewOrder) && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => approveMutation.mutate(viewOrder._id)}
                          className={`${tx.className} flex-1 flex items-center justify-center gap-2 bg-[#15161b] hover:bg-emerald-600 text-white py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50`}
                        >
                          {approveMutation.isPending ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <RotateCcw size={14} />
                          )}
                          {viewOrder.refundStatus === "FAILED"
                            ? "Retry Razorpay Refund"
                            : `Approve & Refund ₹${viewOrder.totalPrice}`}
                        </button>
                      )}
                      {viewOrder.refundStatus === "FAILED" && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => setShowManualRefundBox(true)}
                          className={`${tx.className} flex-1 flex items-center justify-center gap-2 border-2 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50`}
                        >
                          <CheckCircle2 size={14} /> Mark Settled Manually
                        </button>
                      )}
                      {viewOrder.cancellationStatus === "PENDING" && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => setShowRejectBox(true)}
                          className={`${tx.className} flex-1 flex items-center justify-center gap-2 border-2 border-red-200 bg-red-50 text-red-600 hover:bg-red-100 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50`}
                        >
                          <XCircle size={14} /> Reject Request
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
