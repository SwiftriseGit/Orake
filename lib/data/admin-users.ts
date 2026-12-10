import "server-only";
// lib/data/admin-users.ts
// Plain async data function (server-only).
// GET functions must NOT be Server Actions (Server Actions run as POST).
// Mutations (blockUser, unblockUser, setUserAdminRole) live in actions/admin-users.ts.

import { getDb } from "@/lib/db";
import type { UserRole } from "@/lib/roles";

export type UserStatusFilter = "active" | "blocked" | "deleted";

export interface UserFilters {
  search?: string;
  role?: string;       // "all" | "user" | "admin" | "super_admin"
  provider?: string;   // "all" | "google" | "credential"
  status?: UserStatusFilter;
  page?: number;
  limit?: number;
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  image?: string;
  role: UserRole;
  provider: "google" | "credential";
  isBlocked?: boolean;
  blockedAt?: string;
  isDelete?: boolean;
  deletedAt?: string;
  emailVerified?: boolean;
  createdAt: string;
  updatedAt: string;
  orderCount: number;
  cartCount: number;
  wishlistCount: number;
}

// Admin user listing is NOT cached — it's live admin data
export async function getAdminUsers(
  filters: UserFilters = {}
): Promise<{ users: AdminUser[]; total: number; totalPages: number; page: number }> {
  const {
    search = "",
    role = "all",
    provider = "all",
    status = "active",
    page = 1,
    limit = 8,
  } = filters;
  const db = await getDb();

  const match: Record<string, any> = {};

  if (status === "blocked") {
    match.isBlocked = true;
    match.isDelete = { $ne: true };
  } else if (status === "deleted") {
    match.isDelete = true;
  } else {
    match.isDelete = { $ne: true };
    match.isBlocked = { $ne: true };
  }

  if (role !== "all") match.role = role;

  if (search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    match.$and = [...(match.$and || []), { $or: [{ name: regex }, { email: regex }, { phone: regex }] }];
  }

  const skip = (page - 1) * limit;

  const [results] = await db.collection("user").aggregate([
    { $match: match },
    { $lookup: { from: "account", localField: "_id", foreignField: "userId", as: "accounts" } },
    { $lookup: { from: "orders", localField: "_id", foreignField: "userId", as: "orderDocs" } },
    { $lookup: { from: "carts", localField: "_id", foreignField: "userId", as: "cartDocs" } },
    { $lookup: { from: "wishlists", localField: "_id", foreignField: "userId", as: "wishlistDocs" } },
    {
      $addFields: {
        provider: {
          $cond: {
            if: { $gt: [{ $size: "$accounts" }, 0] },
            then: { $arrayElemAt: ["$accounts.providerId", 0] },
            else: "credential",
          },
        },
        orderCount: { $size: "$orderDocs" },
        cartCount: {
          $let: {
            vars: { firstCart: { $arrayElemAt: ["$cartDocs", 0] } },
            in: { $ifNull: [{ $size: { $ifNull: ["$$firstCart.items", []] } }, 0] },
          },
        },
        wishlistCount: { $size: "$wishlistDocs" },
      },
    },
    ...(provider !== "all" ? [{ $match: { provider } }] : []),
    { $project: { accounts: 0, orderDocs: 0, cartDocs: 0, wishlistDocs: 0 } },
    {
      $facet: {
        total: [{ $count: "count" }],
        data: [{ $sort: { createdAt: -1 } }, { $skip: skip }, { $limit: limit }],
      },
    },
  ]).toArray();

  const total = results?.total?.[0]?.count ?? 0;

  return {
    users: JSON.parse(JSON.stringify(results?.data ?? [])),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}
