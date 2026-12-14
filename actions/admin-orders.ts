'use server';

import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { razorpay } from "@/lib/razorpay";
import {
  sendCancellationRejectedEmail,
  sendRefundInitiatedEmail,
  sendRefundProcessedEmail,
  sendTrackingUpdatedEmail,
} from "@/lib/mailer";
import { buildTrackOrderPath, getAppBaseUrl } from "@/lib/order-tracking";
import {
  COURIER_PRESET_OPTIONS,
  getShippingLabelIneligibleReason,
  hasPrintedShippingLabel,
  isOrderCancelled,
  isOrderDispatched,
} from "@/lib/order-state";
import {
  ELIGIBLE_SHIPPING_LABEL_MONGO_MATCH,
  UNPRINTED_LABEL_MONGO_MATCH,
  getAdminOrdersByIds,
} from "@/lib/data/admin-orders";
import { ObjectId } from "mongodb";

function getOrderEmail(order: any): string {
  return order?.customerEmail || order?.guestEmail || order?.shippingAddress?.email || "";
}

function revalidateOrderAdminCaches() {
  updateTag("admin-orders");
  updateTag("admin-cancellations");
  updateTag("admin-stats");
  updateTag("orders");
  revalidatePath("/account");
}

async function notifyTrackingUpdate(order: any, trackingLink: string) {
  const email = getOrderEmail(order);
  if (!email || !trackingLink) return;
  const orderNumber = order.orderNumber || order._id.toString();
  const trackUrl = `${getAppBaseUrl()}${buildTrackOrderPath(orderNumber, email)}`;
  await sendTrackingUpdatedEmail({
    to: email,
    orderNumber,
    customerName: order.shippingAddress?.fullName || "Valued Customer",
    trackingLink,
    trackUrl,
  }).catch((err) => console.error("Failed to send tracking notification email:", err));
}

export async function updateOrderTrackingLink(id: string, trackingLink: string) {
  await requireAdmin();
  await connectDB();

  const trimmedLink = trackingLink.trim();
  if (trimmedLink) {
    try {
      const parsed = new URL(trimmedLink);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { success: false, error: "Tracking link must start with http:// or https://" };
      }
    } catch {
      return { success: false, error: "Please enter a valid courier tracking URL." };
    }
  }

  const existingOrder = (await Order.findById(id).lean()) as any;
  if (!existingOrder) {
    return { success: false, error: "Order not found" };
  }

  if (existingOrder.isCancelled || existingOrder.cancellationStatus === "APPROVED") {
    return { success: false, error: "Cannot add tracking link to a cancelled order." };
  }
  if (trimmedLink && existingOrder.cancellationStatus === "PENDING") {
    return {
      success: false,
      error: "This order has a pending cancellation request. Review it in Cancellations first.",
    };
  }

  const updateSet: Record<string, any> = trimmedLink
    ? {
        trackingLink: trimmedLink,
        dispatchedAt: existingOrder.dispatchedAt || new Date(),
      }
    : {
        trackingLink: "",
        dispatchedAt: null,
      };

  const updated = await Order.findByIdAndUpdate(
    id,
    { $set: updateSet },
    { new: true }
  ).lean();

  if (trimmedLink && trimmedLink !== existingOrder.trackingLink) {
    await notifyTrackingUpdate(updated, trimmedLink);
  }

  revalidateOrderAdminCaches();
  return { success: true };
}

export async function markOrderDispatched(id: string) {
  await requireAdmin();
  await connectDB();

  const existing = (await Order.findById(id).lean()) as any;
  if (!existing) {
    return { success: false, error: "Order not found." };
  }
  if (existing.isCancelled || existing.cancellationStatus === "APPROVED") {
    return { success: false, error: "Cannot mark a cancelled order as dispatched." };
  }
  if (existing.cancellationStatus === "PENDING") {
    return {
      success: false,
      error: "This order has a pending cancellation request. Review it in Cancellations first.",
    };
  }

  const dispatchedAt = existing.dispatchedAt || new Date();
  await Order.findByIdAndUpdate(id, { $set: { dispatchedAt } });
  revalidateOrderAdminCaches();
  return { success: true, dispatchedAt: dispatchedAt.toISOString() };
}

export async function updateOrderCourierDetails(
  id: string,
  courierNameInput: string,
  courierTrackingNumberInput: string = ""
) {
  await requireAdmin();
  if (!ObjectId.isValid(id)) {
    return { success: false, error: "Invalid order ID." };
  }

  await connectDB();

  const existing = (await Order.findById(id).lean()) as Record<string, unknown> | null;
  if (!existing) {
    return { success: false, error: "Order not found." };
  }
  if (isOrderCancelled(existing as Parameters<typeof isOrderCancelled>[0])) {
    return { success: false, error: "Cannot update courier info on a cancelled order." };
  }

  const trimmedCourier = courierNameInput.trim().slice(0, 60);
  const trimmedTracking = courierTrackingNumberInput.trim().slice(0, 80);

  if (
    trimmedCourier &&
    !COURIER_PRESET_OPTIONS.includes(trimmedCourier as (typeof COURIER_PRESET_OPTIONS)[number]) &&
    trimmedCourier.length < 2
  ) {
    return { success: false, error: "Courier name must be at least 2 characters." };
  }

  await Order.findByIdAndUpdate(id, {
    $set: {
      courierName: trimmedCourier,
      courierTrackingNumber: trimmedTracking,
    },
  });

  revalidateOrderAdminCaches();
  return {
    success: true,
    courierName: trimmedCourier,
    courierTrackingNumber: trimmedTracking,
  };
}

export async function recordShippingLabelPrints(input: {
  orderIds: string[];
  requestId: string;
  allowReprint?: boolean;
}) {
  await requireAdmin();
  const cleanRequestId = (input.requestId || "").trim();
  if (!cleanRequestId || cleanRequestId.length > 100) {
    return { success: false, error: "Invalid print request identifier." };
  }

  const uniqueIds = Array.from(
    new Set(
      (input.orderIds || [])
        .map((id) => id.trim())
        .filter((id) => ObjectId.isValid(id))
    )
  );

  if (uniqueIds.length === 0) {
    return { success: false, error: "No valid order IDs provided to record." };
  }

  await connectDB();

  // Always verify eligibility from fresh database docs — never trust frontend flags
  const freshOrders = await getAdminOrdersByIds(uniqueIds);
  const eligibleObjectIds = freshOrders
    .filter(
      (order) =>
        getShippingLabelIneligibleReason(order) === null &&
        (input.allowReprint || !hasPrintedShippingLabel(order))
    )
    .map((order) => new ObjectId(order._id));

  if (eligibleObjectIds.length === 0) {
    return {
      success: false,
      error: "No unprinted eligible orders left to mark as printed.",
    };
  }

  const printedAt = new Date();
  const mongoGuard: Record<string, unknown> = {
    _id: { $in: eligibleObjectIds },
    ...ELIGIBLE_SHIPPING_LABEL_MONGO_MATCH,
    lastLabelPrintRequestId: { $ne: cleanRequestId },
  };
  if (!input.allowReprint) {
    Object.assign(mongoGuard, UNPRINTED_LABEL_MONGO_MATCH);
  }

  const updateResult = await Order.updateMany(mongoGuard, {
    $inc: { shippingLabelPrintCount: 1 },
    $set: {
      shippingLabelPrintedAt: printedAt,
      lastLabelPrintRequestId: cleanRequestId,
    },
  });

  revalidateOrderAdminCaches();

  return {
    success: true,
    printedCount: updateResult.modifiedCount,
    eligibleCount: eligibleObjectIds.length,
    printedAt: printedAt.toISOString(),
    eligibleOrderIds: eligibleObjectIds.map((oid) => oid.toString()),
  };
}

export type ApproveRefundResult =
  | {
      success: true;
      refundId: string;
      refundStatus: "PENDING" | "PROCESSED";
      arn?: string;
      message: string;
    }
  | {
      success: false;
      error: string;
      refundStatus?: "FAILED";
    };

async function resolveCapturedPaymentId(existing: any): Promise<{
  paymentId?: string;
  error?: string;
}> {
  if (existing.paymentResult?.paymentId) {
    return { paymentId: existing.paymentResult.paymentId };
  }

  if (!existing.paymentResult?.id) {
    return {
      error: "Razorpay order/payment ID not found for this order. Cannot initiate automatic refund.",
    };
  }

  try {
    const paymentsRes = await razorpay.orders.fetchPayments(existing.paymentResult.id);
    const verifiedPayment = paymentsRes.items?.find(
      (p: any) => p.status === "captured" || p.status === "refunded"
    );
    if (!verifiedPayment?.id) {
      return {
        error: "No captured payment found for this Razorpay order. Only captured payments can be refunded.",
      };
    }
    return { paymentId: verifiedPayment.id };
  } catch (lookupErr: any) {
    console.error("Failed to fetch payments from Razorpay order:", lookupErr?.error || lookupErr?.message);
    return {
      error: "Unable to verify payment status from Razorpay. Please try again.",
    };
  }
}

async function syncExistingRazorpayRefund(params: {
  orderId: string;
  existing: any;
  paymentId: string;
  existingRefund: any;
}): Promise<ApproveRefundResult> {
  const { orderId, existing, paymentId, existingRefund } = params;
  const refundAmount = Number(existingRefund.amount || 0) / 100 || Number(existing.totalPrice || 0);
  const arn =
    existingRefund.acquirer_data?.arn ||
    existingRefund.acquirer_data?.rrn ||
    existingRefund.acquirer_data?.utr ||
    "";

  if (existingRefund.status === "processed") {
    const updated = (await Order.findOneAndUpdate(
      { _id: orderId, refundStatus: { $ne: "PROCESSED" } },
      {
        $set: {
          cancellationStatus: "APPROVED",
          isCancelled: true,
          cancelledAt: existing.cancelledAt || new Date(),
          cancelReviewedAt: existing.cancelReviewedAt || new Date(),
          "paymentResult.paymentId": paymentId,
          refundStatus: "PROCESSED",
          refundResult: {
            id: existingRefund.id,
            status: "processed",
            amount: refundAmount,
            speed: existingRefund.speed_processed || "normal",
            arn,
            initiatedAt: existing.refundResult?.initiatedAt || new Date(),
            processedAt: new Date(),
          },
        },
      },
      { new: true }
    ).lean()) as any;

    const email = getOrderEmail(updated || existing);
    if (updated && email) {
      await sendRefundProcessedEmail({
        to: email,
        orderNumber: updated.orderNumber || updated._id.toString(),
        customerName: updated.shippingAddress?.fullName || "Valued Customer",
        amount: refundAmount,
        refundId: existingRefund.id,
        arn,
      }).catch((err) => console.error("Failed to send synced refund processed email:", err));
    }

    revalidateOrderAdminCaches();
    return {
      success: true,
      refundId: existingRefund.id,
      refundStatus: "PROCESSED",
      arn,
      message: "Existing Razorpay refund is already completed and synced.",
    };
  }

  const wasAlreadyNotified =
    existing.refundStatus === "PENDING" && existing.refundResult?.id === existingRefund.id;

  const updated = (await Order.findOneAndUpdate(
    { _id: orderId, refundStatus: { $ne: "PROCESSED" } },
    {
      $set: {
        cancellationStatus: "APPROVED",
        isCancelled: true,
        cancelledAt: existing.cancelledAt || new Date(),
        cancelReviewedAt: existing.cancelReviewedAt || new Date(),
        "paymentResult.paymentId": paymentId,
        refundStatus: "PENDING",
        refundResult: {
          id: existingRefund.id,
          status: existingRefund.status || "pending",
          amount: refundAmount,
          speed: existingRefund.speed_processed || existingRefund.speed_requested || "normal",
          initiatedAt: existing.refundResult?.initiatedAt || new Date(),
        },
      },
    },
    { new: true }
  ).lean()) as any;

  const email = getOrderEmail(updated || existing);
  if (!wasAlreadyNotified && email) {
    const orderNumber = (updated || existing).orderNumber || existing._id.toString();
    const trackUrl = `${getAppBaseUrl()}${buildTrackOrderPath(orderNumber, email)}`;
    await sendRefundInitiatedEmail({
      to: email,
      orderNumber,
      customerName: existing.shippingAddress?.fullName || "Valued Customer",
      amount: refundAmount,
      refundId: existingRefund.id,
      trackUrl,
    }).catch((err) => console.error("Failed to send synced refund initiated email:", err));
  }

  revalidateOrderAdminCaches();
  return {
    success: true,
    refundId: existingRefund.id,
    refundStatus: "PENDING",
    message: "Existing Razorpay refund is already in progress and synced.",
  };
}

export async function approveAndRefundCancellation(
  orderId: string
): Promise<ApproveRefundResult> {
  await requireAdmin();
  await connectDB();

  const existing = (await Order.findById(orderId).lean()) as any;
  if (!existing) {
    return { success: false, error: "Order not found." };
  }
  if (!existing.isPaid) {
    return { success: false, error: "Order is not marked paid." };
  }
  if (isOrderDispatched(existing)) {
    return {
      success: false,
      error: "Order is already dispatched. Reject cancellation instead.",
    };
  }
  if (existing.refundStatus === "PROCESSED") {
    return { success: false, error: "Refund has already been processed for this order." };
  }

  // Only allow from PENDING review, retrying a FAILED refund, or a direct admin cancel of an unshipped order
  const canProceed =
    existing.cancellationStatus === "PENDING" ||
    existing.refundStatus === "FAILED" ||
    (!existing.isCancelled &&
      (!existing.cancellationStatus || existing.cancellationStatus === "NONE"));

  if (!canProceed) {
    return {
      success: false,
      error: "This order cannot be refunded in its current state.",
    };
  }
  if (existing.refundResult?.id && existing.refundStatus !== "FAILED") {
    return {
      success: false,
      error: "A refund has already been initiated for this order.",
    };
  }

  // Validate refund amount BEFORE acquiring the lock so refundStatus never gets stuck in PENDING
  const amountPaise = Math.round(Number(existing.totalPrice || 0) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    return { success: false, error: "Invalid order amount for refund (must be at least ₹1)." };
  }

  // Resolve and verify captured payment BEFORE locking
  const { paymentId, error: paymentLookupError } = await resolveCapturedPaymentId(existing);
  if (!paymentId) {
    return {
      success: false,
      error: paymentLookupError || "Razorpay payment ID not found for this order.",
    };
  }

  let livePayment: any;
  try {
    const [fetchedPayment, refundsRes] = await Promise.all([
      razorpay.payments.fetch(paymentId),
      razorpay.payments.fetchMultipleRefund(paymentId, { count: 25 }).catch(() => ({ items: [] })),
    ]);
    livePayment = fetchedPayment;

    if (livePayment.status !== "captured" && livePayment.status !== "refunded") {
      return {
        success: false,
        error: `Payment is not captured (status: ${livePayment.status}). Only captured payments can be refunded.`,
      };
    }

    // Timeout / duplicate protection: reconcile if Razorpay already has a processed or pending refund
    const existingActiveRefund =
      refundsRes?.items?.find((r: any) => r.status === "processed") ||
      refundsRes?.items?.find((r: any) => r.status === "pending");

    if (existingActiveRefund) {
      return await syncExistingRazorpayRefund({
        orderId,
        existing,
        paymentId,
        existingRefund: existingActiveRefund,
      });
    }

    const remainingRefundablePaise =
      Number(livePayment.amount || 0) - Number(livePayment.amount_refunded || 0);
    if (remainingRefundablePaise < amountPaise) {
      return {
        success: false,
        error: `Remaining refundable amount on Razorpay payment (${remainingRefundablePaise} paise) is less than order refund (${amountPaise} paise).`,
      };
    }
  } catch (preflightErr: any) {
    console.error("Razorpay preflight check failed:", {
      orderId,
      paymentId,
      razorpayError: preflightErr?.error || preflightErr?.message,
    });
    return {
      success: false,
      error:
        preflightErr?.error?.description ||
        preflightErr?.message ||
        "Could not verify payment state with Razorpay before refunding.",
    };
  }

  // Atomically claim the refund slot so concurrent clicks cannot issue duplicate refunds
  const locked = (await Order.findOneAndUpdate(
    {
      _id: orderId,
      isPaid: true,
      refundStatus: { $nin: ["PENDING", "PROCESSED"] },
      $and: [
        {
          $or: [
            { trackingLink: { $exists: false } },
            { trackingLink: null },
            { trackingLink: "" },
          ],
        },
        {
          $or: [{ dispatchedAt: { $exists: false } }, { dispatchedAt: null }],
        },
      ],
    },
    {
      $set: {
        cancellationStatus: "APPROVED",
        refundStatus: "PENDING",
        isCancelled: true,
        cancelledAt: existing.cancelledAt || new Date(),
        cancelReviewedAt: new Date(),
        "paymentResult.paymentId": paymentId,
      },
    },
    { new: true }
  ).lean()) as any;

  if (!locked) {
    return {
      success: false,
      error: "Refund is already in progress or the order state changed.",
    };
  }

  // Safe non-sensitive diagnostics for live refund debugging
  console.log("Payment ID:", paymentId);
  console.log("Payment status:", livePayment.status);
  console.log("Refund amount (paise):", amountPaise);

  try {
    const refund = await razorpay.payments.refund(paymentId, {
      amount: amountPaise,
      speed: "normal",
      receipt: locked.orderNumber || locked._id.toString(),
      notes: {
        orderId: locked._id.toString(),
        orderNumber: locked.orderNumber || "",
        reason: locked.cancelReason || "Admin approved order cancellation",
      },
    });

    // Only set PENDING unless webhook already flipped to PROCESSED
    const updated = (await Order.findOneAndUpdate(
      { _id: orderId, refundStatus: { $ne: "PROCESSED" } },
      {
        $set: {
          cancellationStatus: "APPROVED",
          isCancelled: true,
          refundStatus: "PENDING",
          refundResult: {
            id: refund.id,
            status: refund.status || "pending",
            amount: (refund.amount ?? amountPaise) / 100,
            speed: refund.speed_processed || "normal",
            initiatedAt: new Date(),
          },
        },
      },
      { new: true }
    ).lean()) as any;

    const email = getOrderEmail(updated || locked);
    if (email) {
      const orderNumber = (updated || locked).orderNumber || locked._id.toString();
      const trackUrl = `${getAppBaseUrl()}${buildTrackOrderPath(orderNumber, email)}`;
      await sendRefundInitiatedEmail({
        to: email,
        orderNumber,
        customerName: locked.shippingAddress?.fullName || "Valued Customer",
        amount: (refund.amount ?? amountPaise) / 100,
        refundId: refund.id,
        trackUrl,
      }).catch((err) => console.error("Failed to send refund initiated email:", err));
    }

    revalidateOrderAdminCaches();

    return {
      success: true,
      refundId: refund.id,
      refundStatus: "PENDING",
      message: "Cancellation approved and Razorpay refund initiated.",
    };
  } catch (err: any) {
    const errMsg =
      err?.error?.description || err?.message || "Razorpay refund API request failed.";
    console.error("Razorpay error:", err?.error || err?.message);

    await Order.findByIdAndUpdate(orderId, {
      $set: {
        refundStatus: "FAILED",
        "refundResult.status": "failed",
        "refundResult.failedReason": errMsg,
      },
    }).catch(() => {});

    revalidateOrderAdminCaches();

    return {
      success: false,
      error: errMsg,
      refundStatus: "FAILED",
    };
  }
}

export async function rejectCancellationRequest(
  orderId: string,
  rejectionReason: string
) {
  await requireAdmin();
  await connectDB();

  const trimmedReason = rejectionReason.trim();
  if (!trimmedReason) {
    return { success: false, error: "Please enter a rejection reason." };
  }

  const updated = (await Order.findOneAndUpdate(
    { _id: orderId, cancellationStatus: "PENDING" },
    {
      $set: {
        cancellationStatus: "REJECTED",
        cancelRejectionReason: trimmedReason.slice(0, 400),
        cancelReviewedAt: new Date(),
      },
    },
    { new: true }
  ).lean()) as any;

  if (!updated) {
    return {
      success: false,
      error: "No pending cancellation request found for this order.",
    };
  }

  const email = getOrderEmail(updated);
  if (email) {
    const orderNumber = updated.orderNumber || updated._id.toString();
    const trackUrl = `${getAppBaseUrl()}${buildTrackOrderPath(orderNumber, email)}`;
    await sendCancellationRejectedEmail({
      to: email,
      orderNumber,
      customerName: updated.shippingAddress?.fullName || "Valued Customer",
      reason: trimmedReason,
      trackUrl,
    }).catch((err) => console.error("Failed to send cancellation rejected email:", err));
  }

  revalidateOrderAdminCaches();

  return { success: true, message: "Cancellation request rejected." };
}

export async function markManualRefundSettled(
  orderId: string,
  reference?: string
) {
  await requireAdmin();
  await connectDB();

  const existing = (await Order.findById(orderId).lean()) as any;
  if (!existing) {
    return { success: false, error: "Order not found." };
  }
  if (!existing.isPaid) {
    return { success: false, error: "Order is not marked paid." };
  }
  if (existing.refundStatus === "PROCESSED") {
    return { success: false, error: "Refund is already marked processed." };
  }
  if (existing.refundStatus !== "FAILED") {
    return {
      success: false,
      error: "Manual settlement is only available after a failed Razorpay refund.",
    };
  }

  const trimmedRef = (reference || "").trim().slice(0, 120);
  const manualId = existing.refundResult?.id || `manual_${Date.now()}`;

  const updated = (await Order.findOneAndUpdate(
    { _id: orderId, refundStatus: "FAILED" },
    {
      $set: {
        cancellationStatus: "APPROVED",
        isCancelled: true,
        refundStatus: "PROCESSED",
        "refundResult.id": manualId,
        "refundResult.status": "processed",
        "refundResult.amount": existing.refundResult?.amount ?? existing.totalPrice,
        "refundResult.speed": "manual",
        ...(trimmedRef ? { "refundResult.arn": trimmedRef } : {}),
        "refundResult.processedAt": new Date(),
      },
    },
    { new: true }
  ).lean()) as any;

  if (!updated) {
    return { success: false, error: "Order refund state changed. Refresh and try again." };
  }

  const email = getOrderEmail(updated);
  if (email) {
    await sendRefundProcessedEmail({
      to: email,
      orderNumber: updated.orderNumber || updated._id.toString(),
      customerName: updated.shippingAddress?.fullName || "Valued Customer",
      amount: updated.refundResult?.amount ?? updated.totalPrice,
      refundId: manualId,
      arn: trimmedRef || undefined,
    }).catch((err) => console.error("Failed to send manual refund processed email:", err));
  }

  revalidateOrderAdminCaches();
  return {
    success: true,
    refundId: manualId,
    arn: trimmedRef,
    message: "Refund marked as settled manually.",
  };
}
