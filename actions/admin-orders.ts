'use server';

import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { razorpay } from "@/lib/razorpay";
import {
  sendCancellationRejectedEmail,
  sendRefundInitiatedEmail,
  sendTrackingUpdatedEmail,
} from "@/lib/mailer";
import { buildTrackOrderPath, getAppBaseUrl } from "@/lib/order-tracking";
import { hasTrackingLink } from "@/lib/order-state";

function getOrderEmail(order: any): string {
  return order?.customerEmail || order?.guestEmail || order?.shippingAddress?.email || "";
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

  updateTag("admin-orders");
  updateTag("admin-stats");
  updateTag("orders");
  return { success: true };
}

export async function approveAndRefundCancellation(orderId: string) {
  await requireAdmin();
  await connectDB();

  const existing = (await Order.findById(orderId).lean()) as any;
  if (!existing) {
    return { success: false, error: "Order not found." };
  }
  if (!existing.isPaid) {
    return { success: false, error: "Order is not marked paid." };
  }
  if (hasTrackingLink(existing)) {
    return {
      success: false,
      error: "Order already has a tracking link (dispatched). Reject cancellation instead.",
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

  // Resolve Razorpay payment ID
  let paymentId: string | undefined = existing.paymentResult?.paymentId;
  if (!paymentId && existing.paymentResult?.id) {
    try {
      const paymentsRes = await razorpay.orders.fetchPayments(existing.paymentResult.id);
      const capturedPayment = paymentsRes.items?.find(
        (p: any) => p.status === "captured"
      ) || paymentsRes.items?.[0];
      paymentId = capturedPayment?.id;
    } catch (lookupErr) {
      console.error("Failed to fetch payment ID from Razorpay order:", lookupErr);
    }
  }

  if (!paymentId) {
    return {
      success: false,
      error: "Razorpay payment ID not found for this order. Cannot initiate automatic refund.",
    };
  }

  // Atomically claim the refund slot so concurrent clicks cannot issue duplicate refunds
  const locked = (await Order.findOneAndUpdate(
    {
      _id: orderId,
      isPaid: true,
      refundStatus: { $nin: ["PENDING", "PROCESSED"] },
      $or: [
        { trackingLink: { $exists: false } },
        { trackingLink: null },
        { trackingLink: "" },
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

  const amountPaise = Math.round(Number(locked.totalPrice || 0) * 100);
  if (amountPaise < 100) {
    return { success: false, error: "Invalid order amount for refund." };
  }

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

    updateTag("admin-orders");
    updateTag("admin-cancellations");
    updateTag("admin-stats");
    updateTag("orders");
    revalidatePath("/account");

    return {
      success: true,
      refundId: refund.id,
      message: "Cancellation approved and Razorpay refund initiated.",
    };
  } catch (err: any) {
    const errMsg =
      err?.error?.description || err?.message || "Razorpay refund API request failed.";
    console.error("Razorpay refund failed:", err);

    await Order.findByIdAndUpdate(orderId, {
      $set: {
        refundStatus: "FAILED",
        "refundResult.status": "failed",
        "refundResult.failedReason": errMsg,
      },
    }).catch(() => {});

    updateTag("admin-orders");
    updateTag("admin-cancellations");
    updateTag("admin-stats");
    updateTag("orders");

    return {
      success: false,
      error: errMsg,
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

  updateTag("admin-orders");
  updateTag("admin-cancellations");
  updateTag("admin-stats");
  updateTag("orders");
  revalidatePath("/account");

  return { success: true, message: "Cancellation request rejected." };
}
