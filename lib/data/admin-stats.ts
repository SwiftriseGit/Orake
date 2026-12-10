import "server-only";
// lib/data/admin-stats.ts
// 'use cache' inside the function — correct Next.js 16 pattern.
// Called directly from app/admin/page.tsx (Server Component).

import { connectDB, getDb } from "@/lib/db";
import { Product } from "@/models/Product";
import { Order } from "@/models/Order";
import { cacheLife, cacheTag } from "next/cache";

export async function getAdminStats() {
  'use cache';
  cacheLife('minutes');
  cacheTag('admin-stats');

  const [mongoDb] = await Promise.all([getDb(), connectDB()]);

  const [totalProducts, totalOrders, revenueResult, totalUsers, pendingCancellations] =
    await Promise.all([
      Product.countDocuments(),
      Order.countDocuments({ isPaid: true }),
      Order.aggregate([
        {
          $match: {
            isPaid: true,
            isCancelled: { $ne: true },
            status: { $ne: "Cancelled" },
            cancellationStatus: { $ne: "APPROVED" },
            refundStatus: { $nin: ["PENDING", "PROCESSED"] },
          },
        },
        { $group: { _id: null, total: { $sum: "$totalPrice" } } },
      ]),
      mongoDb.collection("user").countDocuments({ isDelete: { $ne: true } }),
      Order.countDocuments({ isPaid: true, cancellationStatus: "PENDING" }),
    ]);

  return {
    totalProducts,
    totalUsers,
    totalOrders,
    totalRevenue: revenueResult[0]?.total ?? 0,
    pendingCancellations,
  };
}

export type AdminStats = Awaited<ReturnType<typeof getAdminStats>>;
