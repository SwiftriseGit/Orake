import "server-only";
import crypto from "crypto";
import { connectDB, getDb } from "@/lib/db";
import { Order } from "@/models/Order";
import { sendOrderVerificationOTPEmail } from "@/lib/mailer";
import { normalizeEmail, verifyOrderTrackingToken } from "@/lib/order-tracking";
import {
  CANCELLATION_WINDOW_MS,
  canRequestOrderCancellation,
  getOrderFulfillmentStage,
  hasPrintedShippingLabel,
  isOrderCancelled,
  isOrderDispatched,
  isWithinCancellationWindow,
} from "@/lib/order-state";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_COOLDOWN_MS = 45 * 1000; // 45 seconds between resends
const MAX_OTP_ATTEMPTS = 5;
const CANCEL_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}${"*".repeat(Math.max(2, local.length - prefix.length))}@${domain}`;
}

export function serializeTrackedOrder(order: any) {
  return {
    orderNumber: order.orderNumber || order._id.toString(),
    stage: getOrderFulfillmentStage(order),
    isPaid: Boolean(order.isPaid),
    paidAt: order.paidAt || null,
    dispatchedAt: order.dispatchedAt || null,
    shippingLabelPrintedAt: order.shippingLabelPrintedAt || null,
    shippingLabelPrintCount: order.shippingLabelPrintCount ?? 0,
    isCancelled: isOrderCancelled(order),
    cancellationStatus: order.cancellationStatus || (isOrderCancelled(order) ? "APPROVED" : "NONE"),
    cancelReason: order.cancelReason || "",
    cancelRequestedAt: order.cancelRequestedAt || null,
    cancelRejectionReason: order.cancelRejectionReason || "",
    refundStatus: order.refundStatus || "NONE",
    refundResult: order.refundResult
      ? {
          id: order.refundResult.id || "",
          status: order.refundResult.status || "",
          amount: order.refundResult.amount ?? null,
          arn: order.refundResult.arn || "",
          initiatedAt: order.refundResult.initiatedAt || null,
          processedAt: order.refundResult.processedAt || null,
          failedReason: order.refundResult.failedReason || "",
        }
      : null,
    canCancel: canRequestOrderCancellation(order),
    createdAt: order.createdAt,
    trackingLink: order.trackingLink || "",
    totalPrice: order.totalPrice,
    shippingPrice: order.shippingPrice,
    orderItems: (order.orderItems || []).map((item: any) => ({
      name: item.name,
      quantity: item.quantity,
      price: item.price,
      image: item.image,
    })),
    shippingSummary: {
      fullName: order.shippingAddress?.fullName || "",
      city: order.shippingAddress?.city || "",
      state: order.shippingAddress?.state || "",
      postalCode: order.shippingAddress?.postalCode || "",
    },
  };
}

export function getCancellationIneligibleReason(order: any): string | null {
  if (!order) return "Order not found.";
  if (!order.isPaid) return "Only paid orders can be cancelled.";
  if (isOrderCancelled(order)) return "This order is already cancelled.";
  if (isOrderDispatched(order)) {
    return "This order has already been dispatched and cannot be cancelled.";
  }
  if (hasPrintedShippingLabel(order)) {
    return "Your order is packed and ready for dispatch, so cancellation is no longer available.";
  }

  const cancelStatus = order.cancellationStatus || "NONE";
  if (cancelStatus === "PENDING") {
    return "A cancellation request is already pending admin review.";
  }
  if (cancelStatus === "APPROVED") {
    return "Cancellation for this order has already been approved.";
  }
  if (cancelStatus === "REJECTED") {
    return "A cancellation request for this order was already reviewed and rejected.";
  }
  if (!isWithinCancellationWindow(order)) {
    return "The 12-hour cancellation window has expired.";
  }
  return null;
}

export async function submitCancellationRequest(orderId: string, rawReason?: string) {
  await connectDB();

  const existing = (await Order.findById(orderId).lean()) as any;
  const ineligible = getCancellationIneligibleReason(existing);
  if (ineligible) {
    return { success: false as const, error: ineligible };
  }

  const reason = (rawReason || "").trim().slice(0, 400) || "Cancelled by customer";
  const cutoffDate = new Date(Date.now() - CANCELLATION_WINDOW_MS);

  const updated = (await Order.findOneAndUpdate(
    {
      _id: orderId,
      isPaid: true,
      isCancelled: { $ne: true },
      $and: [
        {
          $or: [
            { cancellationStatus: "NONE" },
            { cancellationStatus: { $exists: false } },
          ],
        },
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
        {
          $or: [
            { shippingLabelPrintCount: { $exists: false } },
            { shippingLabelPrintCount: null },
            { shippingLabelPrintCount: { $lte: 0 } },
          ],
        },
        {
          $or: [{ shippingLabelPrintedAt: { $exists: false } }, { shippingLabelPrintedAt: null }],
        },
        {
          $or: [
            { paidAt: { $gte: cutoffDate } },
            { paidAt: null, createdAt: { $gte: cutoffDate } },
            { paidAt: { $exists: false }, createdAt: { $gte: cutoffDate } },
          ],
        },
      ],
    },
    {
      $set: {
        cancellationStatus: "PENDING",
        cancelReason: reason,
        cancelRequestedAt: new Date(),
      },
    },
    { new: true }
  ).lean()) as any;

  if (!updated) {
    return {
      success: false as const,
      error: "Order is no longer eligible for cancellation.",
    };
  }

  return { success: true as const, order: updated };
}

export async function verifyOrderOwnershipByContactOrToken(params: {
  orderNumber: string;
  contact?: string;
  token?: string;
}) {
  const orderNumber = params.orderNumber.trim().replace(/^#/, "");
  const contact = (params.contact || "").trim();
  const token = (params.token || "").trim();

  if (!orderNumber || (!contact && !token)) {
    return { ok: false as const, status: 400, error: "Order Number and Email/Mobile or Token are required." };
  }

  await connectDB();
  const order = (await Order.findOne({ orderNumber, isPaid: true }).lean()) as any;
  if (!order) {
    return { ok: false as const, status: 404, error: "No matching order found. Please check your details and try again." };
  }

  const orderEmail = normalizeEmail(
    order.customerEmail || order.guestEmail || order.shippingAddress?.email
  );
  const orderPhoneDigits = String(order.shippingAddress?.phone || "").replace(/\D/g, "");

  let verified = false;
  if (token && orderEmail) {
    verified = verifyOrderTrackingToken(
      order.orderNumber || order._id.toString(),
      orderEmail,
      token
    );
  } else if (contact) {
    const normalizedContactEmail = normalizeEmail(contact);
    const contactDigits = contact.replace(/\D/g, "");
    if (orderEmail && normalizedContactEmail === orderEmail) {
      verified = true;
    } else if (
      contactDigits.length >= 10 &&
      orderPhoneDigits.length >= 10 &&
      orderPhoneDigits.slice(-10) === contactDigits.slice(-10)
    ) {
      verified = true;
    }
  }

  if (!verified || !orderEmail) {
    return { ok: false as const, status: 404, error: "No matching order found. Please check your details and try again." };
  }

  return { ok: true as const, order, orderEmail };
}

export async function issueGuestOrderOtp(params: {
  orderNumber: string;
  contact?: string;
  token?: string;
}) {
  const check = await verifyOrderOwnershipByContactOrToken(params);
  if (!check.ok) return check;

  const db = await getDb();
  const col = db.collection("order_verifications");
  const orderNumber = check.order.orderNumber || check.order._id.toString();

  // Rate limit resends to protect email delivery
  const recent = await col.findOne({
    type: "otp",
    orderNumber,
    used: false,
    createdAt: { $gt: new Date(Date.now() - OTP_COOLDOWN_MS) },
  });
  if (recent) {
    return {
      ok: false as const,
      status: 429,
      error: "Please wait a moment before requesting another verification code.",
    };
  }

  // Invalidate any prior unused OTPs for this order
  await col.updateMany(
    { type: "otp", orderNumber, used: false },
    { $set: { used: true } }
  );

  const otp = String(crypto.randomInt(100000, 1000000));
  const now = new Date();
  await col.insertOne({
    type: "otp",
    orderId: check.order._id.toString(),
    orderNumber,
    otpHash: sha256(`${orderNumber}:${otp}`),
    attempts: 0,
    used: false,
    createdAt: now,
    expiresAt: new Date(now.getTime() + OTP_TTL_MS),
  });

  await sendOrderVerificationOTPEmail({
    to: check.orderEmail,
    orderNumber,
    otp,
  });

  return {
    ok: true as const,
    maskedEmail: maskEmail(check.orderEmail),
  };
}

export async function verifyGuestOrderOtp(params: {
  orderNumber: string;
  contact?: string;
  token?: string;
  otp: string;
}) {
  const otp = params.otp.trim();
  if (!/^\d{6}$/.test(otp)) {
    return { ok: false as const, status: 400, error: "Please enter a valid 6-digit verification code." };
  }

  const check = await verifyOrderOwnershipByContactOrToken(params);
  if (!check.ok) return check;

  const db = await getDb();
  const col = db.collection("order_verifications");
  const orderNumber = check.order.orderNumber || check.order._id.toString();

  const otpRecord = await col.findOne(
    {
      type: "otp",
      orderNumber,
      used: false,
      expiresAt: { $gt: new Date() },
    },
    { sort: { createdAt: -1 } }
  );

  if (!otpRecord) {
    return { ok: false as const, status: 400, error: "Verification code expired or not found. Please request a new one." };
  }

  if ((otpRecord.attempts || 0) >= MAX_OTP_ATTEMPTS) {
    await col.updateOne({ _id: otpRecord._id }, { $set: { used: true } });
    return { ok: false as const, status: 429, error: "Too many failed attempts. Please request a new code." };
  }

  const candidateHash = sha256(`${orderNumber}:${otp}`);
  if (!timingSafeHexEqual(candidateHash, otpRecord.otpHash)) {
    const newAttempts = (otpRecord.attempts || 0) + 1;
    await col.updateOne(
      { _id: otpRecord._id },
      { $set: { attempts: newAttempts, ...(newAttempts >= MAX_OTP_ATTEMPTS ? { used: true } : {}) } }
    );
    return { ok: false as const, status: 400, error: "Invalid verification code. Please try again." };
  }

  // Mark OTP consumed (strictly single-use)
  const consumed = await col.findOneAndUpdate(
    { _id: otpRecord._id, used: false },
    { $set: { used: true, usedAt: new Date() } }
  );
  if (!consumed) {
    return { ok: false as const, status: 400, error: "Verification code already used." };
  }

  // Issue a short-lived, single-use token authorizing cancellation submission
  const rawActionToken = crypto.randomBytes(24).toString("hex");
  const now = new Date();
  await col.insertOne({
    type: "cancel_action",
    orderId: check.order._id.toString(),
    orderNumber,
    tokenHash: sha256(rawActionToken),
    used: false,
    createdAt: now,
    expiresAt: new Date(now.getTime() + CANCEL_TOKEN_TTL_MS),
  });

  return {
    ok: true as const,
    order: serializeTrackedOrder(check.order),
    cancelToken: rawActionToken,
  };
}

export async function cancelGuestOrderWithToken(params: {
  orderNumber: string;
  cancelToken: string;
  reason?: string;
}) {
  const orderNumber = params.orderNumber.trim().replace(/^#/, "");
  const cancelToken = params.cancelToken.trim();
  if (!orderNumber || !cancelToken) {
    return { ok: false as const, status: 400, error: "Missing order or verification token." };
  }

  await connectDB();
  const db = await getDb();
  const col = db.collection("order_verifications");

  const tokenRecord = await col.findOneAndUpdate(
    {
      type: "cancel_action",
      orderNumber,
      tokenHash: sha256(cancelToken),
      used: false,
      expiresAt: { $gt: new Date() },
    },
    { $set: { used: true, usedAt: new Date() } }
  );

  if (!tokenRecord) {
    return {
      ok: false as const,
      status: 401,
      error: "Your verification session has expired or was already used. Please verify with a new OTP.",
    };
  }

  const result = await submitCancellationRequest(tokenRecord.orderId, params.reason);
  if (!result.success) {
    return { ok: false as const, status: 400, error: result.error };
  }

  return {
    ok: true as const,
    order: serializeTrackedOrder(result.order),
  };
}
