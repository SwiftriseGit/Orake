import "server-only";
// lib/data/admin-orders.ts
// Plain async data function (server-only)

import { getDb } from "@/lib/db";
import {
  FULFILLMENT_FILTERS,
  normalizeFulfillmentFilter,
  type CancellationStatus,
  type FulfillmentFilter,
  type RefundStatus,
} from "@/lib/order-state";

export { FULFILLMENT_FILTERS, type FulfillmentFilter };

export interface OrderFilters {
  search?: string;
  fulfillment?: FulfillmentFilter;
  page?: number;
  limit?: number;
}

export interface AdminOrder {
  _id: string;
  orderNumber?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  orderItems: { name: string; price: number; quantity: number; image?: string }[];
  totalPrice: number;
  paymentMethod?: string;
  paymentResult?: { id?: string; paymentId?: string; status?: string };
  isPaid: boolean;
  paidAt?: string;
  trackingLink?: string;
  dispatchedAt?: string;
  isCancelled?: boolean;
  cancelledAt?: string;
  status?: string; // Legacy compatibility
  cancellationStatus?: CancellationStatus;
  cancelReason?: string;
  cancelRequestedAt?: string;
  cancelReviewedAt?: string;
  cancelRejectionReason?: string;
  refundStatus?: RefundStatus;
  refundResult?: {
    id?: string;
    status?: string;
    amount?: number;
    speed?: string;
    arn?: string;
    initiatedAt?: string;
    processedAt?: string;
    failedReason?: string;
  };
  shippingAddress: { street?: string; city?: string; state?: string; postalCode?: string };
  createdAt: string;
}

export async function aggregateAdminOrders(options: {
  baseMatch: Record<string, any>;
  search?: string;
  page?: number;
  limit?: number;
  sortField?: string;
}): Promise<{ orders: AdminOrder[]; total: number; totalPages: number; page: number }> {
  const { baseMatch, search = "", page = 1, limit = 8, sortField = "createdAt" } = options;
  const db = await getDb();
  const skip = (page - 1) * limit;

  const [results] = await db.collection("orders").aggregate([
    { $match: baseMatch },
    { $lookup: { from: "user", localField: "userId", foreignField: "_id", as: "userDoc" } },
    {
      $addFields: {
        customerName: {
          $ifNull: [{ $arrayElemAt: ["$userDoc.name", 0] }, "$shippingAddress.fullName"],
        },
        customerEmail: {
          $ifNull: [
            { $arrayElemAt: ["$userDoc.email", 0] },
            { $ifNull: ["$customerEmail", { $ifNull: ["$guestEmail", "$shippingAddress.email"] }] },
          ],
        },
        customerPhone: {
          $ifNull: [{ $arrayElemAt: ["$userDoc.phone", 0] }, "$shippingAddress.phone"],
        },
      },
    },
    ...(search.trim()
      ? [
          {
            $match: {
              $or: [
                { orderNumber: { $regex: search.trim(), $options: "i" } },
                { customerName: { $regex: search.trim(), $options: "i" } },
                { customerEmail: { $regex: search.trim(), $options: "i" } },
                { customerPhone: { $regex: search.trim(), $options: "i" } },
              ],
            },
          },
        ]
      : []),
    { $project: { userDoc: 0 } },
    {
      $facet: {
        total: [{ $count: "count" }],
        data: [{ $sort: { [sortField]: -1, createdAt: -1 } }, { $skip: skip }, { $limit: limit }],
      },
    },
  ]).toArray();

  const total = results?.total?.[0]?.count ?? 0;

  return {
    orders: JSON.parse(JSON.stringify(results?.data ?? [])),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

// Orders are NOT cached — live financial data
export async function getAdminOrders(
  filters: OrderFilters = {}
): Promise<{ orders: AdminOrder[]; total: number; totalPages: number; page: number }> {
  const { search = "", page = 1, limit = 8 } = filters;
  const fulfillment = normalizeFulfillmentFilter(filters.fulfillment);

  const baseMatch: Record<string, any> = { isPaid: true };

  if (fulfillment === "cancelled") {
    baseMatch.$or = [
      { isCancelled: true },
      { status: "Cancelled" },
      { cancellationStatus: "APPROVED" },
    ];
  } else if (fulfillment === "dispatched") {
    baseMatch.isCancelled = { $ne: true };
    baseMatch.status = { $ne: "Cancelled" };
    baseMatch.cancellationStatus = { $ne: "APPROVED" };
    baseMatch.$or = [
      { trackingLink: { $exists: true, $nin: ["", null] } },
      { dispatchedAt: { $ne: null } },
    ];
  } else if (fulfillment === "needs_tracking") {
    baseMatch.isCancelled = { $ne: true };
    baseMatch.status = { $ne: "Cancelled" };
    baseMatch.cancellationStatus = { $ne: "APPROVED" };
    baseMatch.$or = [
      { trackingLink: { $exists: false } },
      { trackingLink: null },
      { trackingLink: "" },
    ];
  }

  return aggregateAdminOrders({ baseMatch, search, page, limit });
}
