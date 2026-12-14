"use client";

import { useState } from "react";
import { useMinuteTimestamp } from "@/hooks/useMinuteTimestamp";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Search,
  Package,
  Truck,
  XCircle,
  ExternalLink,
  Loader2,
  MapPin,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { titleFont, textFont } from "@/lib/fonts";
import {
  formatRemainingCancellationTime,
  hasPrintedShippingLabel,
  isWithinCancellationWindow,
  type CancellationStatus,
  type DerivedOrderStage,
  type RefundStatus,
} from "@/lib/order-state";

interface TrackedOrder {
  orderNumber: string;
  stage: DerivedOrderStage;
  isPaid: boolean;
  paidAt?: string | null;
  dispatchedAt?: string | null;
  shippingLabelPrintedAt?: string | null;
  shippingLabelPrintCount?: number;
  isCancelled?: boolean;
  cancellationStatus: CancellationStatus;
  cancelReason?: string;
  cancelRequestedAt?: string | null;
  cancelRejectionReason?: string;
  refundStatus: RefundStatus;
  refundResult?: {
    id?: string;
    status?: string;
    amount?: number | null;
    arn?: string;
    initiatedAt?: string | null;
    processedAt?: string | null;
    failedReason?: string;
  } | null;
  canCancel: boolean;
  createdAt: string;
  trackingLink?: string;
  totalPrice: number;
  shippingPrice: number;
  orderItems: { name: string; quantity: number; price: number; image?: string }[];
  shippingSummary: {
    fullName: string;
    city: string;
    state: string;
    postalCode: string;
  };
}

function getDisplayBadge(data: TrackedOrder) {
  if (data.refundStatus === "PROCESSED") {
    return { label: "Cancelled • Refunded", cls: "bg-emerald-100 text-emerald-700" };
  }
  if (data.refundStatus === "FAILED") {
    return { label: "Cancelled • Refund Issue", cls: "bg-red-100 text-red-600" };
  }
  if (data.cancellationStatus === "APPROVED" && data.refundStatus === "PENDING") {
    return { label: "Cancelled • Refund Initiated", cls: "bg-blue-100 text-blue-700" };
  }
  if (data.cancellationStatus === "PENDING") {
    return { label: "Cancellation Pending Review", cls: "bg-amber-100 text-amber-800" };
  }
  if (data.stage === "cancelled") {
    return { label: "Cancelled", cls: "bg-red-100 text-red-600" };
  }
  if (data.stage === "dispatched") {
    return { label: "Dispatched • Tracking Live", cls: "bg-emerald-100 text-emerald-700" };
  }
  if (hasPrintedShippingLabel(data)) {
    return { label: "Packed • Ready to Dispatch", cls: "bg-indigo-100 text-indigo-700" };
  }
  return { label: "Confirmed • Preparing", cls: "bg-amber-100 text-amber-800" };
}

export default function TrackOrderClient() {
  const searchParams = useSearchParams();
  const initialOrder = searchParams.get("order") || "";
  const initialToken = searchParams.get("token") || "";

  const [orderInput, setOrderInput] = useState(initialOrder);
  const [contactInput, setContactInput] = useState("");
  const [signedToken, setSignedToken] = useState(initialToken.trim());

  // OTP Verification State (required before showing details on manual lookup, and before cancel)
  const [otpStepOpen, setOtpStepOpen] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [verifiedOrder, setVerifiedOrder] = useState<TrackedOrder | null>(null);
  const [cancelToken, setCancelToken] = useState("");
  const [lookupError, setLookupError] = useState("");

  // Cancel modal state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("Changed my mind");
  const [cancelling, setCancelling] = useState(false);
  const [cancelOtpInput, setCancelOtpInput] = useState("");
  const [needsCancelOtp, setNeedsCancelOtp] = useState(false);
  const nowMs = useMinuteTimestamp();

  const canTokenQuery = Boolean(initialOrder.trim() && signedToken && !verifiedOrder);

  const tokenQuery = useQuery({
    queryKey: ["track-order-token", initialOrder.trim().replace(/^#/, ""), signedToken],
    queryFn: async (): Promise<TrackedOrder> => {
      const qs = new URLSearchParams({
        order: initialOrder.trim().replace(/^#/, ""),
        token: signedToken,
      });
      const res = await fetch(`/api/orders/track?${qs.toString()}`, { cache: "no-store" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Order not found");
      return payload.order;
    },
    enabled: canTokenQuery,
    retry: false,
  });

  const activeOrder = verifiedOrder || tokenQuery.data || null;

  const formatDate = (value?: string | null) =>
    value
      ? new Date(value).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "";

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOrder = orderInput.trim().replace(/^#/, "");
    const cleanedContact = contactInput.trim();
    if (!cleanedOrder || !cleanedContact) return;

    setLookupError("");
    setOtpSending(true);
    try {
      const res = await fetch("/api/orders/track/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: cleanedOrder, contact: cleanedContact }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setLookupError(payload.error || "Order not found");
        return;
      }
      setMaskedEmail(payload.maskedEmail || "your email");
      setOtpStepOpen(true);
      setOtpInput("");
      toast.success(`Verification code sent to ${payload.maskedEmail || "your email"}`);
    } catch {
      setLookupError("Unable to send verification code. Please try again.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOrder = orderInput.trim().replace(/^#/, "");
    const cleanedContact = contactInput.trim();
    if (!cleanedOrder || !cleanedContact || !otpInput.trim()) return;

    setLookupError("");
    setOtpVerifying(true);
    try {
      const res = await fetch("/api/orders/track/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order: cleanedOrder,
          contact: cleanedContact,
          otp: otpInput.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setLookupError(payload.error || "Invalid verification code");
        return;
      }
      setVerifiedOrder(payload.order);
      setCancelToken(payload.cancelToken || "");
      setOtpStepOpen(false);
      setSignedToken("");
    } catch {
      setLookupError("Failed to verify code. Please try again.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleOpenCancelModal = async () => {
    if (!activeOrder) return;
    setCancelReason("Changed my mind");
    setCancelOtpInput("");

    // If user verified via OTP in this session and still has unused cancelToken, open cancel form directly
    if (cancelToken) {
      setNeedsCancelOtp(false);
      setShowCancelModal(true);
      return;
    }

    // If arriving from confirmation email token (?token=...), require fresh single-use OTP verification before cancelling
    setOtpSending(true);
    try {
      const res = await fetch("/api/orders/track/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order: activeOrder.orderNumber,
          token: signedToken || undefined,
          contact: contactInput.trim() || undefined,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        toast.error(payload.error || "Unable to send verification code.");
        return;
      }
      setMaskedEmail(payload.maskedEmail || "your email");
      setNeedsCancelOtp(true);
      setShowCancelModal(true);
      toast.success(`Verification code sent to ${payload.maskedEmail || "your email"}`);
    } catch {
      toast.error("Failed to send verification code.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleConfirmGuestCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;

    setCancelling(true);
    try {
      let tokenToUse = cancelToken;

      if (needsCancelOtp || !tokenToUse) {
        const verifyRes = await fetch("/api/orders/track/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order: activeOrder.orderNumber,
            token: signedToken || undefined,
            contact: contactInput.trim() || undefined,
            otp: cancelOtpInput.trim(),
          }),
        });
        const verifyPayload = await verifyRes.json();
        if (!verifyRes.ok || !verifyPayload.cancelToken) {
          toast.error(verifyPayload.error || "Invalid verification code.");
          return;
        }
        tokenToUse = verifyPayload.cancelToken;
      }

      const res = await fetch("/api/orders/track/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order: activeOrder.orderNumber,
          cancelToken: tokenToUse,
          reason: cancelReason,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        toast.error(payload.error || "Unable to cancel order.");
        return;
      }

      setVerifiedOrder(payload.order);
      setCancelToken("");
      setShowCancelModal(false);
      toast.success("Cancellation request submitted for admin review.");
    } catch {
      toast.error("Failed to submit cancellation request.");
    } finally {
      setCancelling(false);
    }
  };

  const remainingWindow = activeOrder && nowMs !== null ? formatRemainingCancellationTime(activeOrder, nowMs) : "";
  const windowExpired = activeOrder && nowMs !== null ? !isWithinCancellationWindow(activeOrder, nowMs) : false;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 lg:px-12 py-8 sm:py-12 md:py-16 space-y-6 sm:space-y-8">
      {/* Verified Lookup Form */}
      <div className="bg-gray-50 border border-gray-100 rounded-3xl p-5 sm:p-8 shadow-sm space-y-5">
        <div>
          <h2 className={`${titleFont.className} text-2xl uppercase tracking-wide text-[#15161b]`}>
            Find &amp; Verify Your Order
          </h2>
          <p className={`${textFont.className} text-xs sm:text-sm text-gray-500 mt-1`}>
            Enter your Order Number and Email or Mobile Number. We will send a single-use OTP to verify your identity before showing order details.
          </p>
        </div>

        <form onSubmit={handleRequestOtp} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                Order Number *
              </label>
              <input
                required
                type="text"
                placeholder="e.g. 261210-0001"
                value={orderInput}
                onChange={(e) => {
                  setOrderInput(e.target.value);
                  setOtpStepOpen(false);
                }}
                className={`${textFont.className} w-full bg-white border border-gray-200 px-4 py-3 rounded-xl text-base sm:text-sm font-mono font-semibold text-[#15161b] placeholder-gray-400 focus:border-[#c25b5e] focus:outline-none`}
              />
            </div>
            <div>
              <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                Email or Mobile Number *
              </label>
              <input
                required
                type="text"
                placeholder="Email or 10-digit mobile"
                value={contactInput}
                onChange={(e) => {
                  setContactInput(e.target.value);
                  setOtpStepOpen(false);
                }}
                className={`${textFont.className} w-full bg-white border border-gray-200 px-4 py-3 rounded-xl text-base sm:text-sm font-medium text-[#15161b] placeholder-gray-400 focus:border-[#c25b5e] focus:outline-none`}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={otpSending}
            className={`${textFont.className} w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#15161b] hover:bg-[#c25b5e] text-white px-7 py-3.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50`}
          >
            {otpSending ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
            {otpSending ? "Sending Code…" : otpStepOpen ? "Resend OTP" : "Send Verification OTP"}
          </button>
        </form>

        {otpStepOpen && (
          <form onSubmit={handleVerifyOtp} className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-start sm:items-center gap-2 text-[#15161b]">
              <ShieldCheck size={18} className="text-[#c25b5e] shrink-0 mt-0.5 sm:mt-0" />
              <p className={`${textFont.className} text-xs sm:text-sm font-semibold min-w-0`}>
                Enter the 6-digit code sent to <span className="text-[#c25b5e] break-all">{maskedEmail}</span>
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                required
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6-digit OTP"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={`${textFont.className} w-full min-w-0 flex-1 bg-gray-50 border border-gray-200 px-4 py-3 rounded-xl text-base font-mono font-bold tracking-[0.25em] sm:tracking-[0.35em] text-[#15161b] placeholder:tracking-normal placeholder:font-sans focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
              />
              <button
                type="submit"
                disabled={otpVerifying || otpInput.length !== 6}
                className={`${textFont.className} shrink-0 inline-flex items-center justify-center gap-2 bg-[#c25b5e] hover:bg-[#de3e4f] text-white px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50 whitespace-nowrap`}
              >
                {otpVerifying && <Loader2 size={14} className="animate-spin" />}
                Verify &amp; View Order
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Loading State (for signed email token redirect) */}
      {canTokenQuery && tokenQuery.isPending && (
        <div className="bg-white border border-gray-100 rounded-3xl p-8 animate-pulse space-y-6">
          <div className="h-7 w-48 bg-gray-200 rounded" />
          <div className="h-16 bg-gray-100 rounded-2xl" />
          <div className="h-32 bg-gray-100 rounded-2xl" />
        </div>
      )}

      {/* Error State */}
      {(lookupError || (canTokenQuery && tokenQuery.error)) && (
        <div className="bg-red-50 border border-red-100 rounded-2xl p-6 text-center space-y-2">
          <XCircle size={28} className="mx-auto text-red-500" />
          <p className={`${textFont.className} text-sm font-semibold text-red-700`}>
            {lookupError || (tokenQuery.error as Error)?.message}
          </p>
        </div>
      )}

      {/* Order Result */}
      {activeOrder && (
        <div className="bg-white border border-gray-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-gray-100">
            <div>
              <p className={`${textFont.className} text-[10px] font-bold uppercase tracking-widest text-gray-400`}>
                Order Reference
              </p>
              <h3 className={`${titleFont.className} text-2xl sm:text-3xl text-[#15161b] mt-0.5`}>
                #{activeOrder.orderNumber}
              </h3>
              <p className={`${textFont.className} text-xs text-gray-400 mt-1`}>
                Placed on {formatDate(activeOrder.createdAt)}
              </p>
            </div>
            <span className={`${textFont.className} text-xs font-bold uppercase tracking-widest px-3.5 py-1.5 rounded-full w-fit ${getDisplayBadge(activeOrder).cls}`}>
              {getDisplayBadge(activeOrder).label}
            </span>
          </div>

          {/* Cancellation / Refund Alerts */}
          {activeOrder.cancellationStatus === "PENDING" && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
              <Clock size={20} className="text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className={`${textFont.className} text-sm font-bold text-amber-900`}>
                  Cancellation Request Pending Review
                </p>
                <p className={`${textFont.className} text-xs text-amber-800 mt-0.5`}>
                  Our team is reviewing your request. Once approved, a full refund of ₹{activeOrder.totalPrice} will be initiated via Razorpay.
                </p>
              </div>
            </div>
          )}

          {activeOrder.cancellationStatus === "REJECTED" && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertTriangle size={20} className="text-red-500 shrink-0 mt-0.5" />
              <div>
                <p className={`${textFont.className} text-sm font-bold text-red-700`}>
                  Cancellation Request Rejected
                </p>
                <p className={`${textFont.className} text-xs text-red-600 mt-0.5`}>
                  {activeOrder.cancelRejectionReason || "Order is no longer eligible for cancellation."}
                </p>
              </div>
            </div>
          )}

          {activeOrder.stage === "cancelled" && (
            <div className={`rounded-2xl p-4 flex items-start gap-3 border ${activeOrder.refundStatus === "PROCESSED" ? "bg-emerald-50 border-emerald-200" : activeOrder.refundStatus === "FAILED" ? "bg-red-50 border-red-200" : "bg-blue-50 border-blue-200"}`}>
              {activeOrder.refundStatus === "PROCESSED" ? (
                <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
              ) : activeOrder.refundStatus === "FAILED" ? (
                <AlertTriangle size={20} className="text-red-500 shrink-0 mt-0.5" />
              ) : (
                <Clock size={20} className="text-blue-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className={`${textFont.className} text-sm font-bold ${activeOrder.refundStatus === "PROCESSED" ? "text-emerald-800" : activeOrder.refundStatus === "FAILED" ? "text-red-700" : "text-blue-900"}`}>
                  {activeOrder.refundStatus === "PROCESSED"
                    ? "Refund Completed"
                    : activeOrder.refundStatus === "FAILED"
                      ? "Refund Under Review"
                      : "Order Cancelled · Refund Initiated"}
                </p>
                <p className={`${textFont.className} text-xs ${activeOrder.refundStatus === "PROCESSED" ? "text-emerald-700" : activeOrder.refundStatus === "FAILED" ? "text-red-600" : "text-blue-700"}`}>
                  {activeOrder.refundStatus === "PROCESSED"
                    ? "Your refund has been processed by Razorpay to your original payment method."
                    : activeOrder.refundStatus === "FAILED"
                      ? "There was a delay initiating the refund; our team will retry or assist shortly."
                      : "Your refund is initiated via Razorpay and normally settles within 5–7 business days."}
                </p>
                {activeOrder.refundResult?.id && (
                  <p className={`${textFont.className} text-[11px] font-mono text-gray-600 break-all`}>
                    Refund ID: {activeOrder.refundResult.id}
                    {activeOrder.refundResult.arn ? ` · Bank Ref: ${activeOrder.refundResult.arn}` : ""}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 2-Step Milestone (for active non-cancelled orders) */}
          {activeOrder.stage !== "cancelled" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl p-4 border bg-[#15161b] text-white border-[#15161b] flex items-center gap-3">
                <Package size={20} className="text-[#f2c56f] shrink-0" />
                <div>
                  <p className={`${textFont.className} text-xs font-bold uppercase tracking-wider`}>
                    1. Order Confirmed
                  </p>
                  <p className={`${textFont.className} text-[11px] text-white/70 mt-0.5`}>
                    Payment verified {activeOrder.paidAt ? `on ${formatDate(activeOrder.paidAt)}` : ""}
                  </p>
                </div>
              </div>
              <div
                className={`rounded-2xl p-4 border flex items-center gap-3 transition-all ${
                  activeOrder.stage === "dispatched"
                    ? "bg-[#15161b] text-white border-[#15161b]"
                    : "bg-gray-50 text-gray-500 border-gray-100"
                }`}
              >
                <Truck
                  size={20}
                  className={`shrink-0 ${activeOrder.stage === "dispatched" ? "text-[#f2c56f]" : "text-gray-300"}`}
                />
                <div>
                  <p className={`${textFont.className} text-xs font-bold uppercase tracking-wider`}>
                    2. {activeOrder.stage === "dispatched"
                      ? "Dispatched & Trackable"
                      : hasPrintedShippingLabel(activeOrder)
                        ? "Ready to Dispatch"
                        : "Preparing Shipment"}
                  </p>
                  <p className={`${textFont.className} text-[11px] mt-0.5 ${activeOrder.stage === "dispatched" ? "text-white/70" : "text-gray-400"}`}>
                    {activeOrder.stage === "dispatched"
                      ? activeOrder.dispatchedAt
                        ? `Dispatched on ${formatDate(activeOrder.dispatchedAt)}`
                        : "Dispatched"
                      : hasPrintedShippingLabel(activeOrder)
                        ? "Label printed — parcel ready for courier pickup"
                        : "Delivery expected within 7 days"}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Courier Tracking Box & Cancel Action */}
          {activeOrder.stage !== "cancelled" && (
            <div className="bg-gray-50 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-gray-100">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                {activeOrder.stage === "dispatched" ? (
                  <Truck size={20} className="text-[#c25b5e] shrink-0 mt-0.5" />
                ) : (
                  <Clock size={20} className="text-gray-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className={`${textFont.className} text-xs font-bold uppercase tracking-wider text-[#15161b]`}>
                    {activeOrder.trackingLink
                      ? "Live Courier Tracking Ready"
                      : activeOrder.stage === "dispatched"
                        ? "Dispatched · Tracking Link Updating Soon"
                        : hasPrintedShippingLabel(activeOrder)
                          ? "Ready to Dispatch · Tracking Updating Soon"
                          : "Awaiting Dispatch Link"}
                  </p>
                  <p className={`${textFont.className} text-xs text-gray-500 mt-0.5`}>
                    {activeOrder.trackingLink
                      ? "Follow real-time transit and delivery updates directly on the courier page."
                      : activeOrder.stage === "dispatched"
                        ? "Your order has been handed over for delivery and courier tracking details will appear here soon."
                        : hasPrintedShippingLabel(activeOrder)
                          ? "Your order is packed and ready for dispatch. Courier tracking will update soon (cancellation is closed)."
                          : "Tracking link will update soon. Orders can be requested for cancellation within 12 hours before dispatch."}
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 w-full sm:w-auto sm:shrink-0">
                {activeOrder.trackingLink && (
                  <a
                    href={activeOrder.trackingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${textFont.className} w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#c25b5e] hover:bg-[#de3e4f] text-white px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors whitespace-nowrap`}
                  >
                    Track Shipment <ExternalLink size={14} />
                  </a>
                )}
                {activeOrder.stage === "preparing" && activeOrder.cancellationStatus === "NONE" && (
                  activeOrder.canCancel && !windowExpired ? (
                    <button
                      type="button"
                      disabled={otpSending}
                      onClick={handleOpenCancelModal}
                      className={`${textFont.className} w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50`}
                    >
                      {otpSending ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                      Cancel Order{remainingWindow ? ` (${remainingWindow} left)` : ""}
                    </button>
                  ) : windowExpired || !activeOrder.canCancel ? (
                    <button
                      type="button"
                      disabled
                      title={
                        hasPrintedShippingLabel(activeOrder)
                          ? "Order is packed and ready to dispatch — cancellation is closed."
                          : "Cancellation is only available within 12 hours of placing the order."
                      }
                      className={`${textFont.className} w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-gray-200 bg-gray-100 text-gray-400 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest cursor-not-allowed`}
                    >
                      <Clock size={14} />{" "}
                      {hasPrintedShippingLabel(activeOrder)
                        ? "Ready to Dispatch · Cancel Closed"
                        : "Cancel Closed (12h Expired)"}
                    </button>
                  ) : null
                )}
              </div>
            </div>
          )}

          {/* Items & Delivery Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div>
              <p className={`${textFont.className} text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3`}>
                Items Ordered
              </p>
              <div className="space-y-3">
                {activeOrder.orderItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3 bg-gray-50 rounded-xl p-3">
                    <div className="w-11 h-11 bg-white rounded-lg flex items-center justify-center p-1 border border-gray-100 shrink-0">
                      <img src={item.image || "/can1.png"} alt={item.name} className="h-full object-contain" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`${textFont.className} text-sm font-bold text-[#15161b] truncate`}>
                        {item.name}
                      </p>
                      <p className={`${textFont.className} text-xs text-gray-500`}>
                        Qty: {item.quantity} × ₹{item.price}
                      </p>
                    </div>
                    <p className={`${textFont.className} text-sm font-bold text-[#15161b] shrink-0`}>
                      ₹{item.price * item.quantity}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <p className={`${textFont.className} text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3 flex items-center gap-1.5`}>
                  <MapPin size={12} /> Delivery Destination
                </p>
                <div className="bg-gray-50 rounded-xl p-4 space-y-1">
                  <p className={`${textFont.className} text-sm font-bold text-[#15161b]`}>
                    {activeOrder.shippingSummary.fullName}
                  </p>
                  <p className={`${textFont.className} text-xs text-gray-600`}>
                    {[
                      activeOrder.shippingSummary.city,
                      activeOrder.shippingSummary.state,
                      activeOrder.shippingSummary.postalCode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                <div className="flex justify-between text-xs text-gray-500">
                  <span>Shipping</span>
                  <span>{activeOrder.shippingPrice === 0 ? "FREE" : `₹${activeOrder.shippingPrice}`}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-[#15161b] pt-2 border-t border-gray-200">
                  <span>Total Paid</span>
                  <span className="text-[#c25b5e]">₹{activeOrder.totalPrice}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Guest Cancellation Confirmation Modal */}
      {showCancelModal && activeOrder && (
        <div
          className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4"
          onClick={() => setShowCancelModal(false)}
        >
          <form
            onSubmit={handleConfirmGuestCancel}
            className="bg-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl p-5 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto">
              <XCircle size={24} className="text-red-500" />
            </div>
            <div className="text-center">
              <h3 className={`${titleFont.className} text-xl uppercase tracking-wide text-[#15161b]`}>
                Request Order Cancellation
              </h3>
              <p className={`${textFont.className} text-xs text-gray-500 mt-1 leading-relaxed`}>
                Order #{activeOrder.orderNumber} · Cancellation requests go to admin review. Once approved, ₹{activeOrder.totalPrice} is refunded via Razorpay in 5–7 working days.
              </p>
            </div>

            {needsCancelOtp && (
              <div>
                <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5 break-all`}>
                  6-Digit OTP sent to {maskedEmail} *
                </label>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit OTP"
                  value={cancelOtpInput}
                  onChange={(e) =>
                    setCancelOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  className={`${textFont.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-base font-mono font-bold tracking-[0.25em] sm:tracking-[0.3em] text-[#15161b] placeholder:tracking-normal placeholder:font-sans focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                />
              </div>
            )}

            <div>
              <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5`}>
                Reason for Cancellation
              </label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className={`${textFont.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-[#15161b] focus:border-[#c25b5e] focus:outline-none`}
              >
                <option value="Changed my mind">Changed my mind</option>
                <option value="Ordered by mistake">Ordered by mistake</option>
                <option value="Incorrect delivery address">Incorrect delivery address</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className={`${textFont.className} flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest border-2 border-gray-200 text-gray-500 hover:bg-gray-50`}
              >
                Keep Order
              </button>
              <button
                type="submit"
                disabled={cancelling || (needsCancelOtp && cancelOtpInput.length !== 6)}
                className={`${textFont.className} flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 flex items-center justify-center gap-2`}
              >
                {cancelling && <Loader2 size={14} className="animate-spin" />}
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
