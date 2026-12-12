"use client";
import { useState, useEffect } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Eye, Package, Truck, Clock, X, ExternalLink, XCircle } from "lucide-react";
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
  getOrderFulfillmentStage,
  type DerivedOrderStage,
  type FulfillmentFilter,
} from "@/lib/order-state";
import {
  adminKeys,
  adminOrdersQueryOptions,
  normalizeOrderFilters,
} from "@/lib/queries/admin";
import { useDebouncedCallback } from "@/hooks/useDebounce";
import Pagination from "@/components/admin/Pagination";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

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
  const [viewOrder, setViewOrder] = useState<AdminOrder | null>(null);
  const [trackingInput, setTrackingInput] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  const { data, isPending, isFetching } = useQuery({
    ...adminOrdersQueryOptions(filters),
    placeholderData: keepPreviousData,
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
    trackingMutation.isPending || cancelMutation.isPending || dispatchMutation.isPending;

  const handleOpenOrder = (order: AdminOrder) => {
    setViewOrder(order);
    setTrackingInput(order.trackingLink || "");
    setConfirmCancel(false);
  };

  const modalStage = viewOrder ? getOrderFulfillmentStage(viewOrder) : null;

  return (
    <div className="flex flex-col lg:h-full gap-4">
      <div className="shrink-0 space-y-3">
        <div>
          <h1 className={`${tf.className} text-2xl md:text-3xl uppercase tracking-wide text-[#15161b]`}>Orders</h1>
          <p className={`${tx.className} text-gray-400 text-xs uppercase tracking-wider mt-0.5`}>
            {isFetching || isMutating ? "Updating…" : `${total} order${total !== 1 ? "s" : ""}`}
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
      </div>

      <div className={`lg:flex-1 lg:min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col overflow-hidden transition-opacity ${isFetching ? "opacity-70" : "opacity-100"}`}>
        <div className="overflow-x-auto lg:flex-1 lg:overflow-y-auto">
          {orders.length === 0 ? (
            <div className="flex items-center justify-center h-40">
              <p className={`${tx.className} text-sm text-gray-400`}>No orders found</p>
            </div>
          ) : (
            <table className="w-full min-w-[640px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gray-50 border-b border-gray-100">
                  {["Order #", "Customer", "Items", "Total", "Tracking", "Date", ""].map((h) => (
                    <th key={h} className={`${tx.className} text-left px-5 py-3 text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 whitespace-nowrap`}>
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

                  return (
                    <tr key={order._id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-5 py-3">
                        <span className={`${tx.className} text-xs font-mono font-bold text-[#c25b5e]`}>
                          #{order.orderNumber || order._id.slice(-6).toUpperCase()}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <p className={`${tx.className} text-sm font-semibold text-[#15161b] truncate max-w-[160px] xl:max-w-[240px]`}>{order.customerName || "Unknown"}</p>
                        <p className={`${tx.className} text-[11px] text-gray-400 truncate max-w-[160px] xl:max-w-[240px]`}>{order.customerEmail}</p>
                      </td>
                      <td className={`${tx.className} px-5 py-3 text-xs text-gray-500 whitespace-nowrap`}>
                        {order.orderItems?.length} item{order.orderItems?.length !== 1 ? "s" : ""}
                      </td>
                      <td className={`${tx.className} px-5 py-3 text-sm font-bold text-[#15161b] whitespace-nowrap`}>
                        ₹{order.totalPrice?.toLocaleString("en-IN")}
                      </td>
                      <td className="px-5 py-3">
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
                      <td className={`${tx.className} px-5 py-3 text-xs text-gray-400 whitespace-nowrap`}>
                        {new Date(order.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                      </td>
                      <td className="px-5 py-3">
                        <button
                          onClick={() => handleOpenOrder(order)}
                          className="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-[#c25b5e] hover:text-white flex items-center justify-center transition-colors"
                          title="Manage order & tracking"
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
                    Payment Method: <span className="font-bold text-[#15161b]">Razorpay Online</span>
                  </p>
                  <p className={`${tx.className} text-xs font-bold mt-0.5 text-green-600`}>
                    ✓ Paid
                  </p>
                </div>
                <span className={`${tx.className} px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${STAGE_UI[modalStage].color}`}>
                  {STAGE_UI[modalStage].label}
                </span>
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
    </div>
  );
}
