"use client";
import { useState, useMemo } from "react";
import { useMinuteTimestamp } from "@/hooks/useMinuteTimestamp";
import Link from "next/link";
import { ShoppingBag, ChevronDown, ChevronLeft, ChevronRight, MapPin, CreditCard, Truck, Package, XCircle, Loader2, Clock, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { cancelOrder } from "@/actions/order";
import { titleFont, textFont } from "@/lib/fonts";
import {
  canRequestOrderCancellation,
  formatRemainingCancellationTime,
  getOrderFulfillmentStage,
  hasPrintedShippingLabel,
  isWithinCancellationWindow,
  type CancellationStatus,
  type DerivedOrderStage,
  type RefundStatus,
} from "@/lib/order-state";


const ORDERS_PER_PAGE = 3;

interface OrderItem {
  name: string;
  quantity: number;
  price: number;
  image: string;
}

interface Order {
  _id: string;
  orderNumber?: string;
  trackingLink?: string;
  createdAt: string;
  orderItems: OrderItem[];
  shippingAddress: {
    fullName: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  paymentMethod: string;
  isPaid: boolean;
  paidAt?: string;
  taxPrice: number;
  shippingPrice: number;
  totalPrice: number;
  status?: string;
  dispatchedAt?: string;
  shippingLabelPrintedAt?: string;
  shippingLabelPrintCount?: number;
  isCancelled?: boolean;
  cancellationStatus?: CancellationStatus;
  cancelReason?: string;
  cancelRequestedAt?: string;
  cancelRejectionReason?: string;
  refundStatus?: RefundStatus;
  refundResult?: {
    id?: string;
    status?: string;
    amount?: number;
    arn?: string;
    processedAt?: string;
    failedReason?: string;
  };
}

const STAGE_BADGE: Record<DerivedOrderStage, { label: string; cls: string }> = {
  preparing: { label: "Preparing", cls: "bg-amber-100 text-amber-800" },
  dispatched: { label: "Dispatched", cls: "bg-emerald-100 text-emerald-700" },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-600" },
};

function getOrderSummaryBadge(order: Order) {
  if (order.refundStatus === "PROCESSED") {
    return { label: "Refunded", cls: "bg-emerald-100 text-emerald-700" };
  }
  if (order.refundStatus === "FAILED") {
    return { label: "Refund Failed", cls: "bg-red-100 text-red-600" };
  }
  if (order.cancellationStatus === "APPROVED" && order.refundStatus === "PENDING") {
    return { label: "Refund Initiated", cls: "bg-blue-100 text-blue-700" };
  }
  if (order.cancellationStatus === "PENDING") {
    return { label: "Cancel Requested", cls: "bg-amber-100 text-amber-800" };
  }
  const stage = getOrderFulfillmentStage(order);
  if (stage === "preparing" && hasPrintedShippingLabel(order)) {
    return { label: "Ready to Dispatch", cls: "bg-indigo-100 text-indigo-700" };
  }
  return STAGE_BADGE[stage];
}

const paymentBadge: Record<string, { bg: string; text: string }> = {
  Online: { bg: "bg-emerald-50 border-emerald-200", text: "text-emerald-700" },
  Razorpay: { bg: "bg-emerald-50 border-emerald-200", text: "text-emerald-700" },
};

function ProductImage({ src, alt }: { src: string; alt: string }) {
  const [error, setError] = useState(false);
  if (error || !src) {
    return (
      <div className="w-full h-full bg-gray-100 flex items-center justify-center rounded-lg">
        <Package size={16} className="text-gray-300" />
      </div>
    );
  }
  return <img src={src} alt={alt} className="h-full object-contain" onError={() => setError(true)} />;
}

interface OrdersTabProps {
  initialOrders?: Order[];
}

export default function OrdersTab({ initialOrders = [] }: OrdersTabProps) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("Changed my mind");
  const nowMs = useMinuteTimestamp();

  // Client-side pagination — no server calls needed
  const totalPages = Math.ceil(orders.length / ORDERS_PER_PAGE);
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * ORDERS_PER_PAGE;
    return orders.slice(start, start + ORDERS_PER_PAGE);
  }, [orders, page]);

  const toggleExpand = (id: string) => setExpandedId(p => p === id ? null : id);
  const formatDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const getSubtotal = (items: OrderItem[]) => items.reduce((s, i) => s + i.price * i.quantity, 0);

  const handleCancel = async (id: string) => {
    setCancellingId(id);
    try {
      const res = await cancelOrder(id, cancelReason);
      if (res.success) {
        setOrders(prev =>
          prev.map(o =>
            o._id === id
              ? {
                  ...o,
                  cancellationStatus: "PENDING",
                  cancelReason: cancelReason.trim() || "Cancelled by customer",
                  cancelRequestedAt: new Date().toISOString(),
                }
              : o
          )
        );
        toast.success("Cancellation request submitted for admin review");
      } else {
        toast.error(res.error || "Failed to request cancellation");
      }
    } catch {
      toast.error("Something went wrong");
    } finally {
      setCancellingId(null);
      setShowCancelConfirm(null);
      setCancelReason("Changed my mind");
    }
  };

  const changePage = (p: number) => {
    setPage(p);
    setExpandedId(null);
  };



  return (
    <div className="bg-white border border-gray-200 rounded-[2rem] p-5 sm:p-8 lg:p-10 shadow-[0_20px_50px_rgba(0,0,0,0.06)]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
        <div>
          <h3 className={`${titleFont.className} text-xl sm:text-2xl uppercase tracking-wide text-[#15161b]`}>Order History</h3>
          <Link
            href="/track-order"
            className={`${textFont.className} inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 hover:text-[#c25b5e] transition-colors mt-0.5`}
          >
            <Truck size={12} /> Placed a guest order with another email? Track Order →
          </Link>
        </div>
        {orders.length > 0 && <span className={`${textFont.className} text-xs text-gray-400`}>{orders.length} orders</span>}
      </div>

      {orders.length > 0 ? (
        <>
          <div className="space-y-3">
            {paginatedOrders.map(order => {
              const isExpanded = expandedId === order._id;
              const itemCount = order.orderItems.reduce((s, i) => s + i.quantity, 0);
              const stage = getOrderFulfillmentStage(order);
              const stageBadge = getOrderSummaryBadge(order);
              const cancelStatus = order.cancellationStatus || "NONE";
              const eligibleToCancel = nowMs !== null && canRequestOrderCancellation(order, nowMs);
              const labelPrinted = hasPrintedShippingLabel(order);
              const remainingWindow = nowMs !== null ? formatRemainingCancellationTime(order, nowMs) : "";
              const windowExpired = nowMs !== null && !isWithinCancellationWindow(order, nowMs);

              return (
                <div key={order._id} className={`rounded-2xl border transition-all duration-300 overflow-hidden ${isExpanded ? "border-[#c25b5e]/30 shadow-lg shadow-[#c25b5e]/5" : "border-gray-100 hover:border-gray-200"}`}>
                  {/* Summary */}
                  <button onClick={() => toggleExpand(order._id)} className="w-full p-4 sm:p-5 text-left">
                    <div className="flex items-start sm:items-center gap-3 sm:gap-4">
                      <div className="flex -space-x-2.5 shrink-0 pt-0.5 sm:pt-0">
                        {order.orderItems.slice(0, 2).map((item, idx) => (
                          <div key={idx} className="w-10 h-10 sm:w-11 sm:h-11 bg-gray-50 rounded-xl flex items-center justify-center border-2 border-white shadow-sm overflow-hidden p-1" style={{ zIndex: 10 - idx }}>
                            <ProductImage src={item.image} alt={item.name} />
                          </div>
                        ))}
                        {order.orderItems.length > 2 && (
                          <div className="w-10 h-10 sm:w-11 sm:h-11 bg-[#15161b] rounded-xl flex items-center justify-center border-2 border-white shadow-sm" style={{ zIndex: 7 }}>
                            <span className={`${textFont.className} text-[9px] font-bold text-white`}>+{order.orderItems.length - 2}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4">
                          <div className="min-w-0">
                            <p className={`${textFont.className} text-sm font-bold text-[#15161b] truncate`}>
                              {order.orderItems.length === 1 ? order.orderItems[0].name : `${order.orderItems[0].name} + ${order.orderItems.length - 1} more`}
                            </p>
                            <p className={`${textFont.className} text-[11px] text-gray-400 mt-0.5`}>
                              <span className="font-mono font-semibold text-[#c25b5e] mr-1.5">#{order.orderNumber || order._id.slice(-6).toUpperCase()}</span>
                              • {formatDate(order.createdAt)} • {itemCount} {itemCount === 1 ? "item" : "items"}
                            </p>
                          </div>
                          <div className="flex items-center justify-between sm:justify-end gap-2 mt-2 sm:mt-0 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`${textFont.className} text-[8px] sm:text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border ${paymentBadge[order.paymentMethod]?.bg || "bg-gray-50 border-gray-200"} ${paymentBadge[order.paymentMethod]?.text || "text-gray-600"}`}>
                                {order.isPaid ? "Paid" : "Unpaid"}
                              </span>
                              <span className={`${textFont.className} text-[8px] sm:text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full whitespace-nowrap ${stageBadge.cls}`}>
                                {stageBadge.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 ml-auto sm:ml-2">
                              <p className={`${titleFont.className} text-base sm:text-lg text-[#15161b] text-right`}>₹{order.totalPrice}</p>
                              <ChevronDown size={14} className={`text-gray-400 transition-transform duration-300 shrink-0 ${isExpanded ? "rotate-180" : ""}`} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>

                  {/* Expanded */}
                  {isExpanded && (
                    <div className="border-t border-gray-100 px-4 sm:px-5 pb-5">
                      <div className="pt-4 pb-2">
                        <p className={`${textFont.className} text-[10px] text-gray-400 uppercase tracking-widest mb-3`}>Items Ordered</p>
                        <div className="space-y-0.5">
                          {order.orderItems.map((item, i) => (
                            <div key={i} className="flex items-center gap-3 sm:gap-4 py-2.5 border-b border-gray-50 last:border-0">
                              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-50 rounded-xl flex items-center justify-center shrink-0 border border-gray-100 p-1 overflow-hidden">
                                <ProductImage src={item.image} alt={item.name} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className={`${textFont.className} text-sm font-bold text-[#15161b] truncate`}>{item.name}</p>
                                <p className={`${textFont.className} text-xs text-gray-400`}>Qty: {item.quantity} × ₹{item.price}</p>
                              </div>
                              <p className={`${textFont.className} text-sm font-bold text-[#15161b] shrink-0`}>₹{item.price * item.quantity}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
                        <div className="space-y-3">
                          <div>
                            <p className={`${textFont.className} text-[10px] text-gray-400 uppercase tracking-widest mb-1.5 flex items-center gap-1.5`}><MapPin size={10} /> Shipping To</p>
                            <div className="bg-gray-50 rounded-xl p-3">
                              <p className={`${textFont.className} text-sm font-bold text-[#15161b]`}>{order.shippingAddress.fullName}</p>
                              <p className={`${textFont.className} text-xs text-gray-500 mt-0.5`}>{order.shippingAddress.phone}</p>
                              <p className={`${textFont.className} text-xs text-gray-500 mt-1 leading-relaxed`}>
                                {order.shippingAddress.street}, {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}
                              </p>
                            </div>
                          </div>
                          <div>
                            <p className={`${textFont.className} text-[10px] text-gray-400 uppercase tracking-widest mb-1.5 flex items-center gap-1.5`}><CreditCard size={10} /> Payment</p>
                            <div className="bg-gray-50 rounded-xl p-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className={`${textFont.className} text-sm font-semibold text-[#15161b]`}>Online Payment (Razorpay)</p>
                                <p className={`${textFont.className} text-xs ${order.isPaid ? "text-green-600" : "text-amber-600"} mt-0.5`}>
                                  {order.isPaid && order.paidAt ? `Paid on ${formatDate(order.paidAt)}` : "Payment pending"}
                                </p>
                              </div>
                              <span className={`${textFont.className} text-[8px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border shrink-0 ${order.isPaid ? "bg-green-50 border-green-200 text-green-700" : "bg-amber-50 border-amber-200 text-amber-700"}`}>
                                {order.isPaid ? "Paid" : "Unpaid"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <p className={`${textFont.className} text-[10px] text-gray-400 uppercase tracking-widest mb-1.5`}>Price Summary</p>
                          <div className="bg-gray-50 rounded-xl p-3 space-y-2">
                            <div className="flex justify-between">
                              <span className={`${textFont.className} text-xs text-gray-500`}>Subtotal ({order.orderItems.reduce((s, i) => s + i.quantity, 0)} items)</span>
                              <span className={`${textFont.className} text-xs font-semibold text-[#15161b]`}>₹{getSubtotal(order.orderItems)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className={`${textFont.className} text-xs text-gray-500`}>Shipping</span>
                              <span className={`${textFont.className} text-xs font-semibold ${order.shippingPrice === 0 ? "text-green-600" : "text-[#15161b]"}`}>
                                {order.shippingPrice === 0 ? "FREE" : `₹${order.shippingPrice}`}
                              </span>
                            </div>
                            {order.taxPrice > 0 && (
                              <div className="flex justify-between">
                                <span className={`${textFont.className} text-xs text-gray-500`}>Tax</span>
                                <span className={`${textFont.className} text-xs font-semibold text-[#15161b]`}>₹{order.taxPrice}</span>
                              </div>
                            )}
                            <div className="flex justify-between pt-2 border-t border-gray-200">
                              <span className={`${titleFont.className} text-sm uppercase text-[#15161b]`}>Total</span>
                              <span className={`${titleFont.className} text-sm text-[#c25b5e]`}>₹{order.totalPrice}</span>
                            </div>
                          </div>

                          {stage === "dispatched" && (
                            <div className="mt-2.5 bg-emerald-50 rounded-xl p-3 flex items-center gap-2.5">
                              <Truck size={14} className="text-emerald-600 shrink-0" />
                              <p className={`${textFont.className} text-xs text-emerald-700`}>
                                {order.trackingLink
                                  ? `Dispatched${order.dispatchedAt ? ` on ${formatDate(order.dispatchedAt)}` : ""} — track live delivery via your courier link below.`
                                  : `Dispatched${order.dispatchedAt ? ` on ${formatDate(order.dispatchedAt)}` : ""} — courier tracking link will update shortly.`}
                              </p>
                            </div>
                          )}
                          {stage === "preparing" && cancelStatus === "NONE" && (
                            <div className="mt-2.5 bg-blue-50 rounded-xl p-3 flex items-center gap-2.5">
                              <Package size={14} className="text-blue-600 shrink-0" />
                              <p className={`${textFont.className} text-xs text-blue-700`}>
                                {labelPrinted
                                  ? "Order packed & ready for dispatch (delivery within 7 days)."
                                  : "Order confirmed & preparing for dispatch (delivery within 7 days)."}
                              </p>
                            </div>
                          )}
                          {cancelStatus === "PENDING" && (
                            <div className="mt-2.5 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5">
                              <Clock size={14} className="text-amber-700 shrink-0 mt-0.5" />
                              <p className={`${textFont.className} text-xs text-amber-800`}>
                                Cancellation request pending admin review. Refund will be initiated once approved.
                              </p>
                            </div>
                          )}
                          {cancelStatus === "REJECTED" && (
                            <div className="mt-2.5 bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2.5">
                              <AlertTriangle size={14} className="text-red-500 shrink-0 mt-0.5" />
                              <p className={`${textFont.className} text-xs text-red-700`}>
                                Cancellation rejected: {order.cancelRejectionReason || "Order is no longer eligible."}
                              </p>
                            </div>
                          )}
                          {stage === "cancelled" && (
                            <div className={`mt-2.5 rounded-xl p-3 space-y-1 ${order.refundStatus === "PROCESSED" ? "bg-emerald-50 border border-emerald-200" : order.refundStatus === "FAILED" ? "bg-red-50 border border-red-200" : "bg-blue-50 border border-blue-200"}`}>
                              <div className="flex items-center gap-2">
                                {order.refundStatus === "PROCESSED" ? (
                                  <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                ) : order.refundStatus === "FAILED" ? (
                                  <AlertTriangle size={14} className="text-red-500 shrink-0" />
                                ) : (
                                  <Clock size={14} className="text-blue-600 shrink-0" />
                                )}
                                <p className={`${textFont.className} text-xs font-semibold ${order.refundStatus === "PROCESSED" ? "text-emerald-800" : order.refundStatus === "FAILED" ? "text-red-700" : "text-blue-800"}`}>
                                  {order.refundStatus === "PROCESSED"
                                    ? "Order cancelled · Refund completed"
                                    : order.refundStatus === "FAILED"
                                      ? "Order cancelled · Refund issue under review"
                                      : "Order cancelled · Razorpay refund initiated (5–7 working days)"}
                                </p>
                              </div>
                              {order.refundResult?.id && (
                                <p className={`${textFont.className} text-[11px] font-mono text-gray-600 pl-5 break-all`}>
                                  Refund ID: {order.refundResult.id}
                                  {order.refundResult.arn ? ` · Bank Ref: ${order.refundResult.arn}` : ""}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 pt-5 mt-3 border-t border-gray-100">
                        {stage === "dispatched" && (
                          order.trackingLink ? (
                            <a
                              href={order.trackingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`${textFont.className} flex-1 flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-white bg-[#15161b] hover:bg-[#c25b5e] py-2.5 px-4 rounded-xl transition-all shadow-sm`}
                            >
                              <Truck size={13} /> Track Order ↗
                            </a>
                          ) : (
                            <button
                              disabled
                              title="Order dispatched — courier tracking link will be updated shortly"
                              className={`${textFont.className} flex-1 flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-200 py-2.5 px-4 rounded-xl cursor-not-allowed`}
                            >
                              <Truck size={13} /> Dispatched · Link updating soon
                            </button>
                          )
                        )}
                        {stage === "preparing" && (
                          <button
                            disabled
                            title="Tracking link will be updated soon"
                            className={`${textFont.className} flex-1 flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-gray-400 bg-gray-100 py-2.5 px-4 rounded-xl cursor-not-allowed`}
                          >
                            <Truck size={13} /> Track link will update soon
                          </button>
                        )}
                        {stage === "preparing" && cancelStatus === "NONE" && (
                          eligibleToCancel ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setCancelReason("Changed my mind");
                                setShowCancelConfirm(order._id);
                              }}
                              className={`${textFont.className} flex-1 sm:flex-none flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-red-500 border border-red-200 bg-red-50 hover:bg-red-100 py-2.5 px-4 rounded-xl transition-colors`}
                            >
                              <XCircle size={13} /> Cancel ({remainingWindow} left)
                            </button>
                          ) : labelPrinted ? (
                            <button
                              disabled
                              title="Your order is packed and ready for dispatch — cancellation is closed."
                              className={`${textFont.className} flex-1 sm:flex-none flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-indigo-700 border border-indigo-200 bg-indigo-50 py-2.5 px-4 rounded-xl cursor-not-allowed`}
                            >
                              <Package size={13} /> Ready to Dispatch · Cancel Closed
                            </button>
                          ) : windowExpired ? (
                            <button
                              disabled
                              title="Cancellation is only available within 12 hours of placing the order."
                              className={`${textFont.className} flex-1 sm:flex-none flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-gray-400 border border-gray-200 bg-gray-100 py-2.5 px-4 rounded-xl cursor-not-allowed`}
                            >
                              <Clock size={13} /> Cancel Closed (12h Passed)
                            </button>
                          ) : null
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6 pt-4 border-t border-gray-100">
              <button onClick={() => changePage(Math.max(1, page - 1))} disabled={page === 1}
                className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                <ChevronLeft size={14} />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button key={p} onClick={() => changePage(p)}
                  className={`${textFont.className} w-9 h-9 rounded-xl text-xs font-bold transition-all ${p === page ? "bg-[#15161b] text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}>
                  {p}
                </button>
              ))}
              <button onClick={() => changePage(Math.min(totalPages, page + 1))} disabled={page === totalPages}
                className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-16">
          <ShoppingBag size={48} className="mx-auto text-gray-200 mb-4" />
          <p className={`${textFont.className} text-gray-400 text-sm uppercase tracking-wider`}>No orders yet</p>
          <Link href="/products" className={`${textFont.className} inline-block mt-4 bg-[#c25b5e] text-white px-6 py-2.5 rounded-full text-xs font-bold uppercase tracking-widest hover:bg-[#de3e4f] transition-colors`}>
            Start Shopping
          </Link>
          <div className="mt-4">
            <Link href="/track-order" className={`${textFont.className} text-xs font-semibold text-gray-500 hover:text-[#c25b5e] underline underline-offset-4 transition-colors`}>
              Ordered as a guest? Track your order here
            </Link>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {showCancelConfirm && (
        <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4" onClick={() => setShowCancelConfirm(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl p-5 sm:p-8" onClick={e => e.stopPropagation()}>
            <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <XCircle size={24} className="text-red-500" />
            </div>
            <h3 className={`${titleFont.className} text-xl uppercase tracking-wide text-[#15161b] text-center mb-2`}>Request Cancellation?</h3>
            <p className={`${textFont.className} text-gray-500 text-xs sm:text-sm text-center mb-5 leading-relaxed`}>
              Your cancellation request will be reviewed by our team before dispatch. Once approved, a full refund via Razorpay is initiated (5–7 working days).
            </p>
            <div className="mb-5">
              <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2`}>
                Reason for Cancellation
              </label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className={`${textFont.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-[#15161b] focus:border-[#c25b5e] focus:outline-none`}
              >
                <option value="Changed my mind">Changed my mind</option>
                <option value="Ordered by mistake">Ordered by mistake</option>
                <option value="Incorrect delivery address">Incorrect delivery address</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3">
              <button onClick={() => setShowCancelConfirm(null)} className={`${textFont.className} flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest border-2 border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors`}>
                Keep Order
              </button>
              <button onClick={() => handleCancel(showCancelConfirm)} disabled={cancellingId === showCancelConfirm}
                className={`${textFont.className} flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2`}>
                {cancellingId === showCancelConfirm && <Loader2 size={13} className="animate-spin" />}
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
