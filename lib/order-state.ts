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
  status?: string | null;
  cancellationStatus?: CancellationStatus | string | null;
  refundStatus?: RefundStatus | string | null;
  isPaid?: boolean;
  paidAt?: string | Date | null;
  createdAt?: string | Date | null;
}

export function isOrderCancelled(order?: OrderFulfillmentFields | null): boolean {
  if (!order) return false;
  return Boolean(
    order.isCancelled ||
      order.status === "Cancelled" ||
      order.cancellationStatus === "APPROVED"
  );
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
