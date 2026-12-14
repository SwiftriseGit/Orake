export const MIN_ORDER_QTY = 4;

export const CANCELLATION_WINDOW_HOURS = 12;
export const CANCELLATION_WINDOW_MS = CANCELLATION_WINDOW_HOURS * 60 * 60 * 1000;

export const FULFILLMENT_FILTERS = [
  "all",
  "needs_tracking",
  "dispatched",
  "cancelled",
] as const;

export type FulfillmentFilter = (typeof FULFILLMENT_FILTERS)[number];

export type DerivedOrderStage = "preparing" | "dispatched" | "cancelled";

export const CANCELLATION_STATUSES = [
  "NONE",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;
export type CancellationStatus = (typeof CANCELLATION_STATUSES)[number];

export const REFUND_STATUSES = [
  "NONE",
  "PENDING",
  "PROCESSED",
  "FAILED",
] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const CANCELLATION_TAB_FILTERS = [
  "all",
  "pending_review",
  "refund_pending",
  "refunded",
  "failed",
  "rejected",
] as const;

export type CancellationTabFilter = (typeof CANCELLATION_TAB_FILTERS)[number];

export interface CancellationFilters {
  search?: string;
  filter?: CancellationTabFilter;
  page?: number;
  limit?: number;
}

export function normalizeCancellationFilterValue(value?: string | null): CancellationTabFilter {
  const v = (value || "").trim().toLowerCase();
  if (
    v === "pending_review" ||
    v === "refund_pending" ||
    v === "refunded" ||
    v === "failed" ||
    v === "rejected"
  ) {
    return v;
  }
  return "all";
}

export interface OrderFulfillmentFields {
  trackingLink?: string | null;
  dispatchedAt?: string | Date | null;
  isCancelled?: boolean;
  isDelivered?: boolean | null;
  status?: string | null;
  cancellationStatus?: CancellationStatus | string | null;
  refundStatus?: RefundStatus | string | null;
  isPaid?: boolean;
  paidAt?: string | Date | null;
  paymentMethod?: string | null;
  paymentResult?: {
    id?: string | null;
    paymentId?: string | null;
    status?: string | null;
  } | null;
  shippingLabelPrintedAt?: string | Date | null;
  shippingLabelPrintCount?: number | null;
  courierName?: string | null;
  courierTrackingNumber?: string | null;
  orderItems?: unknown[] | null;
  createdAt?: string | Date | null;
}

export const DRINK_ORAKE_SENDER = {
  headerTitle: "ORAKE",
  brand: "DRINK ORAKE",
  website: "drinkorake.com",
  addressLines: [
    "H/no.-011 S.R.I.T Plot,",
    "Railway Station Road, Bargarh,",
    "Odisha - 768028, India.",
  ],
  thankYouText: "THANK YOU FOR SHOPPING WITH DRINK ORAKE",
} as const;

export const COURIER_PRESET_OPTIONS = ["India Post", "Delhivery", "Other"] as const;
export type CourierPresetOption = (typeof COURIER_PRESET_OPTIONS)[number];

const INELIGIBLE_PAYMENT_STATUSES = new Set([
  "failed",
  "created",
  "pending",
  "attempted",
  "refunded",
]);

export function isOrderCancelled(order?: OrderFulfillmentFields | null): boolean {
  if (!order) return false;
  const normalizedStatus = (order.status || "").trim().toLowerCase();
  return Boolean(
    order.isCancelled ||
      normalizedStatus === "cancelled" ||
      order.cancellationStatus === "APPROVED"
  );
}

export function isOrderDelivered(order?: OrderFulfillmentFields | null): boolean {
  if (!order) return false;
  const normalizedStatus = (order.status || "").trim().toLowerCase();
  return Boolean(order.isDelivered || normalizedStatus === "delivered");
}

export function isOrderPaidVerified(order?: OrderFulfillmentFields | null): boolean {
  if (!order || order.isPaid !== true) return false;
  const paymentStatus = (order.paymentResult?.status || "").trim().toLowerCase();
  if (paymentStatus && INELIGIBLE_PAYMENT_STATUSES.has(paymentStatus)) {
    return false;
  }
  return true;
}

export function getOrderPaymentLabel(order?: OrderFulfillmentFields | null): "PREPAID" | "COD" {
  const method = (order?.paymentMethod || "").trim().toUpperCase();
  if (method === "COD") {
    return "COD";
  }
  return "PREPAID";
}

export function hasPrintedShippingLabel(order?: OrderFulfillmentFields | null): boolean {
  if (!order) return false;
  return Boolean((order.shippingLabelPrintCount ?? 0) > 0 || order.shippingLabelPrintedAt);
}

export function getShippingLabelIneligibleReason(
  order?: OrderFulfillmentFields | null
): string | null {
  if (!order) return "Order not found.";
  if (isOrderCancelled(order)) {
    return "Cancelled orders cannot have shipping labels printed.";
  }
  if (order.cancellationStatus === "PENDING") {
    return "This order has a pending cancellation request. Review it in Cancellations first.";
  }
  if (order.refundStatus === "PENDING" || order.refundStatus === "PROCESSED") {
    return "Refunded orders cannot have shipping labels printed.";
  }
  if (isOrderDelivered(order)) {
    return "Delivered orders do not require shipping labels.";
  }
  if (!isOrderPaidVerified(order)) {
    const method = (order.paymentMethod || "").trim().toUpperCase();
    const paymentStatus = (order.paymentResult?.status || "").trim().toLowerCase();
    if (method === "COD") {
      return "Unpaid COD orders are not verified for shipping label printing.";
    }
    if (paymentStatus === "failed") {
      return "Orders with failed payments cannot be printed.";
    }
    return "Only verified paid orders are eligible for shipping label printing.";
  }
  if (Array.isArray(order.orderItems) && order.orderItems.length === 0) {
    return "Order has no items to ship.";
  }
  return null;
}

export function isEligibleForShippingLabel(order?: OrderFulfillmentFields | null): boolean {
  return getShippingLabelIneligibleReason(order) === null;
}

export function hasTrackingLink(order?: OrderFulfillmentFields | null): boolean {
  return Boolean(order?.trackingLink && order.trackingLink.trim().length > 0);
}

export function isOrderDispatched(order?: OrderFulfillmentFields | null): boolean {
  return Boolean(hasTrackingLink(order) || order?.dispatchedAt);
}

export function getOrderFulfillmentStage(
  order?: OrderFulfillmentFields | null
): DerivedOrderStage {
  if (isOrderCancelled(order)) return "cancelled";
  if (isOrderDispatched(order)) return "dispatched";
  return "preparing";
}

export function normalizeFulfillmentFilter(value?: string | null): FulfillmentFilter {
  const normalized = (value || "").trim().toLowerCase();
  if (
    normalized === "needs_tracking" ||
    normalized === "dispatched" ||
    normalized === "cancelled"
  ) {
    return normalized;
  }
  return "all";
}

export function getCancellationDeadlineMs(
  order?: Pick<OrderFulfillmentFields, "paidAt" | "createdAt"> | null
): number | null {
  const baseDate = order?.paidAt || order?.createdAt;
  if (!baseDate) return null;
  const parsed = new Date(baseDate).getTime();
  if (!Number.isFinite(parsed)) return null;
  return parsed + CANCELLATION_WINDOW_MS;
}

export function getRemainingCancellationMs(
  order?: Pick<OrderFulfillmentFields, "paidAt" | "createdAt"> | null,
  nowMs: number = Date.now()
): number {
  const deadline = getCancellationDeadlineMs(order);
  if (deadline === null) return 0;
  return Math.max(0, deadline - nowMs);
}

export function isWithinCancellationWindow(
  order?: Pick<OrderFulfillmentFields, "paidAt" | "createdAt"> | null,
  nowMs: number = Date.now()
): boolean {
  return getRemainingCancellationMs(order, nowMs) > 0;
}

export function canRequestOrderCancellation(
  order?: OrderFulfillmentFields | null,
  nowMs: number = Date.now()
): boolean {
  if (!order || !order.isPaid) return false;
  if (isOrderCancelled(order)) return false;
  if (isOrderDispatched(order)) return false;
  if (hasPrintedShippingLabel(order)) return false;

  const cancelStatus = order.cancellationStatus || "NONE";
  if (cancelStatus !== "NONE") return false;

  return isWithinCancellationWindow(order, nowMs);
}

export function formatRemainingCancellationTime(
  order?: Pick<OrderFulfillmentFields, "paidAt" | "createdAt"> | null,
  nowMs: number = Date.now()
): string {
  const remainingMs = getRemainingCancellationMs(order, nowMs);
  if (remainingMs <= 0) return "";
  const totalMinutes = Math.ceil(remainingMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

export function isValidYyyyMmDd(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split("-").map(Number);
  const utcCheck = new Date(Date.UTC(y, m - 1, d));
  return (
    utcCheck.getUTCFullYear() === y &&
    utcCheck.getUTCMonth() === m - 1 &&
    utcCheck.getUTCDate() === d
  );
}

export function normalizeOrderDateRange(
  rawFrom?: string | null,
  rawTo?: string | null
): { dateFrom: string; dateTo: string } {
  let dateFrom = isValidYyyyMmDd(rawFrom) ? rawFrom.trim() : "";
  let dateTo = isValidYyyyMmDd(rawTo) ? rawTo.trim() : "";

  if (dateFrom && dateTo && dateFrom > dateTo) {
    [dateFrom, dateTo] = [dateTo, dateFrom];
  }

  return { dateFrom, dateTo };
}

export function getIstDateKey(daysAgo: number = 0): string {
  const target = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(target);
}
