import "server-only";
// lib/data/admin-orders.ts
// Plain async data function (server-only)

import { getDb } from "@/lib/db";
import {
  FULFILLMENT_FILTERS,
  hasPrintedShippingLabel,
  isEligibleForShippingLabel,
  normalizeFulfillmentFilter,
  normalizeOrderDateRange,
  type CancellationStatus,
  type FulfillmentFilter,
  type RefundStatus,
} from "@/lib/order-state";
import { ObjectId } from "mongodb";

export { FULFILLMENT_FILTERS, type FulfillmentFilter };

export const ELIGIBLE_SHIPPING_LABEL_MONGO_MATCH: Record<string, unknown> = {
  isPaid: true,
  "paymentResult.status": {
    $nin: ["failed", "created", "pending", "attempted", "refunded"],
  },
  isCancelled: { $ne: true },
  status: { $nin: ["Cancelled", "cancelled", "Delivered", "delivered"] },
  isDelivered: { $ne: true },
  cancellationStatus: { $nin: ["APPROVED", "PENDING"] },
  refundStatus: { $nin: ["PENDING", "PROCESSED"] },
  "orderItems.0": { $exists: true },
};

export const UNPRINTED_LABEL_MONGO_MATCH: Record<string, unknown> = {
  $and: [
    {
      $or: [
        { shippingLabelPrintCount: { $exists: false } },
        { shippingLabelPrintCount: null },
        { shippingLabelPrintCount: { $lte: 0 } },
      ],
    },
    {
      $or: [
        { shippingLabelPrintedAt: { $exists: false } },
        { shippingLabelPrintedAt: null },
      ],
    },
  ],
};

export interface TodayLabelSummary {
  dateKey: string;
  totalTodayCount: number;
  eligibleCount: number;
  printedCount: number;
  pendingCount: number;
  excludedCount: number;
  pendingOrderIds: string[];
  pendingOrderNumbers: string[];
}

export interface OrderFilters {
  search?: string;
  fulfillment?: FulfillmentFilter;
  dateFrom?: string;
  dateTo?: string;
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
  isDelivered?: boolean;
  isCancelled?: boolean;
  cancelledAt?: string;
  status?: string; // Legacy compatibility
  shippingLabelPrintedAt?: string;
  shippingLabelPrintCount?: number;
  courierName?: string;
  courierTrackingNumber?: string;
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
  shippingAddress: {
    fullName?: string;
    phone?: string;
    email?: string;
    street?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  createdAt: string;
}

export function getIstDayBounds(referenceDate: Date = new Date()): {
  startOfDay: Date;
  endOfDay: Date;
  dateKey: string;
} {
  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(referenceDate);

  return {
    startOfDay: new Date(`${dateKey}T00:00:00.000+05:30`),
    endOfDay: new Date(`${dateKey}T23:59:59.999+05:30`),
    dateKey,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildOrderHydrationStages(
  baseMatch: Record<string, unknown>,
  search: string = ""
): Record<string, unknown>[] {
  const trimmedSearch = search.trim();
  const escaped = trimmedSearch ? escapeRegex(trimmedSearch) : "";

  return [
    { $match: baseMatch },
    {
      $lookup: {
        from: "user",
        localField: "userId",
        foreignField: "_id",
        as: "userDoc",
      },
    },
    {
      $addFields: {
        customerName: {
          $ifNull: [
            { $arrayElemAt: ["$userDoc.name", 0] },
            "$shippingAddress.fullName",
          ],
        },
        customerEmail: {
          $ifNull: [
            { $arrayElemAt: ["$userDoc.email", 0] },
            {
              $ifNull: [
                "$customerEmail",
                { $ifNull: ["$guestEmail", "$shippingAddress.email"] },
              ],
            },
          ],
        },
        customerPhone: {
          $ifNull: [
            { $arrayElemAt: ["$userDoc.phone", 0] },
            "$shippingAddress.phone",
          ],
        },
      },
    },
    ...(escaped
      ? [
          {
            $match: {
              $or: [
                { orderNumber: { $regex: escaped, $options: "i" } },
                { customerName: { $regex: escaped, $options: "i" } },
                { customerEmail: { $regex: escaped, $options: "i" } },
                { customerPhone: { $regex: escaped, $options: "i" } },
              ],
            },
          },
        ]
      : []),
    { $project: { userDoc: 0 } },
  ];
}

export function buildAdminOrdersBaseMatch(
  filters: Pick<OrderFilters, "fulfillment" | "dateFrom" | "dateTo">
): Record<string, unknown> {
  const fulfillment = normalizeFulfillmentFilter(filters.fulfillment);
  const { dateFrom, dateTo } = normalizeOrderDateRange(filters.dateFrom, filters.dateTo);

  const baseMatch: Record<string, unknown> = { isPaid: true };

  if (dateFrom || dateTo) {
    const createdAtFilter: Record<string, Date> = {};
    if (dateFrom) {
      createdAtFilter.$gte = new Date(`${dateFrom}T00:00:00.000+05:30`);
    }
    if (dateTo) {
      createdAtFilter.$lte = new Date(`${dateTo}T23:59:59.999+05:30`);
    }
    baseMatch.createdAt = createdAtFilter;
  }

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

  return baseMatch;
}

export async function getFilteredAdminOrdersForLabels(
  filters: Pick<OrderFilters, "search" | "fulfillment" | "dateFrom" | "dateTo">,
  maxCount: number = 100
): Promise<{ orders: AdminOrder[]; truncated: boolean }> {
  const db = await getDb();
  const baseMatch = buildAdminOrdersBaseMatch(filters);
  const pipeline = [
    ...buildOrderHydrationStages(baseMatch, filters.search || ""),
    { $sort: { createdAt: 1 } },
    { $limit: maxCount + 1 },
  ];
  const docs = await db.collection("orders").aggregate(pipeline).toArray();
  const truncated = docs.length > maxCount;
  const sliced = truncated ? docs.slice(0, maxCount) : docs;
  return {
    orders: JSON.parse(JSON.stringify(sliced)) as AdminOrder[],
    truncated,
  };
}

async function hydrateOrdersWithCustomerFields(
  match: Record<string, unknown>,
  sort: Record<string, 1 | -1> = { createdAt: -1 }
): Promise<AdminOrder[]> {
  const db = await getDb();
  const docs = await db
    .collection("orders")
    .aggregate([
      ...buildOrderHydrationStages(match),
      { $sort: sort },
    ])
    .toArray();

  return JSON.parse(JSON.stringify(docs)) as AdminOrder[];
}

export async function getAdminOrderByIdentifier(
  identifier: string
): Promise<AdminOrder | null> {
  const clean = identifier.trim();
  if (!clean) return null;

  const orClauses: Record<string, unknown>[] = [{ orderNumber: clean }];
  if (ObjectId.isValid(clean)) {
    orClauses.push({ _id: new ObjectId(clean) });
  }

  const results = await hydrateOrdersWithCustomerFields({ $or: orClauses });
  return results[0] ?? null;
}

export async function getAdminOrdersByIds(ids: string[]): Promise<AdminOrder[]> {
  const objectIds = Array.from(
    new Set(ids.map((id) => id.trim()).filter((id) => ObjectId.isValid(id)))
  ).map((id) => new ObjectId(id));

  if (objectIds.length === 0) return [];
  return hydrateOrdersWithCustomerFields(
    { _id: { $in: objectIds } },
    { createdAt: 1 }
  );
}

export async function getTodayEligibleOrders(options?: {
  onlyUnprinted?: boolean;
}): Promise<AdminOrder[]> {
  const { startOfDay, endOfDay } = getIstDayBounds();
  const match: Record<string, unknown> = {
    ...ELIGIBLE_SHIPPING_LABEL_MONGO_MATCH,
    createdAt: { $gte: startOfDay, $lte: endOfDay },
  };
  if (options?.onlyUnprinted) {
    Object.assign(match, UNPRINTED_LABEL_MONGO_MATCH);
  }
  const candidates = await hydrateOrdersWithCustomerFields(match, { createdAt: 1 });
  return candidates.filter((order) => {
    if (!isEligibleForShippingLabel(order)) return false;
    if (options?.onlyUnprinted && hasPrintedShippingLabel(order)) return false;
    return true;
  });
}

export async function getTodayLabelSummary(): Promise<TodayLabelSummary> {
  const db = await getDb();
  const { startOfDay, endOfDay, dateKey } = getIstDayBounds();

  const todayDocs = await db
    .collection("orders")
    .find(
      { createdAt: { $gte: startOfDay, $lte: endOfDay } },
      {
        projection: {
          _id: 1,
          orderNumber: 1,
          isPaid: 1,
          paymentMethod: 1,
          paymentResult: 1,
          isCancelled: 1,
          status: 1,
          isDelivered: 1,
          cancellationStatus: 1,
          refundStatus: 1,
          orderItems: 1,
          shippingLabelPrintedAt: 1,
          shippingLabelPrintCount: 1,
          createdAt: 1,
        },
      }
    )
    .sort({ createdAt: 1 })
    .toArray();

  let eligibleCount = 0;
  let printedCount = 0;
  let excludedCount = 0;
  const pendingOrderIds: string[] = [];
  const pendingOrderNumbers: string[] = [];

  for (const doc of todayDocs) {
    const order = JSON.parse(JSON.stringify(doc)) as AdminOrder;
    if (!isEligibleForShippingLabel(order)) {
      excludedCount += 1;
      continue;
    }
    eligibleCount += 1;
    if (hasPrintedShippingLabel(order)) {
      printedCount += 1;
    } else {
      pendingOrderIds.push(order._id);
      pendingOrderNumbers.push(order.orderNumber || order._id);
    }
  }

  return {
    dateKey,
    totalTodayCount: todayDocs.length,
    eligibleCount,
    printedCount,
    pendingCount: pendingOrderIds.length,
    excludedCount,
    pendingOrderIds,
    pendingOrderNumbers,
  };
}

export async function aggregateAdminOrders(options: {
  baseMatch: Record<string, unknown>;
  search?: string;
  page?: number;
  limit?: number;
  sortField?: string;
}): Promise<{ orders: AdminOrder[]; total: number; totalPages: number; page: number }> {
  const { baseMatch, search = "", page = 1, limit = 8, sortField = "createdAt" } = options;
  const db = await getDb();
  const skip = (page - 1) * limit;

  const [results] = await db.collection("orders").aggregate([
    ...buildOrderHydrationStages(baseMatch, search),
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
  const baseMatch = buildAdminOrdersBaseMatch(filters);

  return aggregateAdminOrders({ baseMatch, search, page, limit });
}
