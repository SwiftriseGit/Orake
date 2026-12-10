import "server-only";
import { aggregateAdminOrders, type AdminOrder } from "@/lib/data/admin-orders";
import {
  normalizeCancellationFilterValue,
  type CancellationFilters,
} from "@/lib/order-state";

export async function getAdminCancellations(
  filters: CancellationFilters = {}
): Promise<{ orders: AdminOrder[]; total: number; totalPages: number; page: number }> {
  const { search = "", page = 1, limit = 8 } = filters;
  const tab = normalizeCancellationFilterValue(filters.filter);

  const baseMatch: Record<string, any> = { isPaid: true };

  if (tab === "pending_review") {
    baseMatch.cancellationStatus = "PENDING";
  } else if (tab === "refund_pending") {
    baseMatch.cancellationStatus = "APPROVED";
    baseMatch.refundStatus = "PENDING";
  } else if (tab === "refunded") {
    baseMatch.refundStatus = "PROCESSED";
  } else if (tab === "failed") {
    baseMatch.refundStatus = "FAILED";
  } else if (tab === "rejected") {
    baseMatch.cancellationStatus = "REJECTED";
  } else {
    baseMatch.$or = [
      { cancellationStatus: { $in: ["PENDING", "APPROVED", "REJECTED"] } },
      { isCancelled: true },
    ];
  }

  return aggregateAdminOrders({
    baseMatch,
    search,
    page,
    limit,
    sortField: "cancelRequestedAt",
  });
}
