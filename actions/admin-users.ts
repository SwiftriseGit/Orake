'use server';
// MUTATIONS ONLY. In Next.js App Router, Server Actions must ONLY be used for mutations (POST).
// Data fetching (GET) belongs in lib/data/ (Server Components) or Route Handlers (app/api/...).

import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { updateTag } from "next/cache";
import { requireAdmin, requireSuperAdmin } from "@/lib/session";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";

function buildUserIdMatchers(userId: string) {
  const values: (string | ObjectId)[] = [userId];
  if (ObjectId.isValid(userId)) {
    values.push(new ObjectId(userId));
  }
  return values;
}

export async function blockUser(
  userId: string
): Promise<{ success: boolean; message: string }> {
  try {
    const adminSession = await requireAdmin();
    if (adminSession.user.id === userId) {
      return { success: false, message: "You cannot block your own account" };
    }

    const db = await getDb();
    const idCandidates = buildUserIdMatchers(userId);

    const existing = await db.collection("user").findOne({ _id: { $in: idCandidates as any } });
    if (!existing) {
      return { success: false, message: "User not found" };
    }
    if (existing.isDelete) {
      return { success: false, message: "Deleted accounts cannot be modified" };
    }
    if (isSuperAdminRole(existing.role)) {
      return { success: false, message: "Super Admin accounts cannot be blocked" };
    }
    if (
      isAdminRole(existing.role) &&
      !isSuperAdminRole((adminSession.user as any).role)
    ) {
      return {
        success: false,
        message: "Only Super Admin can block Admin accounts",
      };
    }

    await db.collection("user").updateOne(
      { _id: { $in: idCandidates as any } },
      {
        $set: {
          isBlocked: true,
          blockedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    // Immediately terminate all active sessions for this user
    await db.collection("session").deleteMany({ userId: { $in: idCandidates as any } });

    updateTag("admin-users");
    updateTag("admin-stats");

    return { success: true, message: "User blocked successfully" };
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to block user" };
  }
}

export async function unblockUser(
  userId: string
): Promise<{ success: boolean; message: string }> {
  try {
    await requireAdmin();
    const db = await getDb();
    const idCandidates = buildUserIdMatchers(userId);

    const result = await db.collection("user").updateOne(
      { _id: { $in: idCandidates as any } },
      {
        $set: { isBlocked: false, updatedAt: new Date() },
        $unset: { blockedAt: "" },
      }
    );

    if (result.matchedCount === 0) {
      return { success: false, message: "User not found" };
    }

    updateTag("admin-users");
    updateTag("admin-stats");
    return { success: true, message: "User unblocked successfully" };
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to unblock user" };
  }
}

export async function setUserAdminRole(
  userId: string,
  makeAdmin: boolean
): Promise<{ success: boolean; message: string }> {
  try {
    const superAdminSession = await requireSuperAdmin();
    if (superAdminSession.user.id === userId) {
      return { success: false, message: "You cannot change your own role" };
    }

    const db = await getDb();
    const idCandidates = buildUserIdMatchers(userId);
    const existing = await db.collection("user").findOne({ _id: { $in: idCandidates as any } });

    if (!existing) {
      return { success: false, message: "User not found" };
    }
    if (existing.isDelete) {
      return { success: false, message: "Cannot change role of a deleted account" };
    }
    if (isSuperAdminRole(existing.role)) {
      return { success: false, message: "Super Admin role cannot be modified" };
    }
    if (makeAdmin && existing.isBlocked) {
      return { success: false, message: "Unblock this user before granting admin access" };
    }

    const nextRole = makeAdmin ? "admin" : "user";
    await db.collection("user").updateOne(
      { _id: { $in: idCandidates as any } },
      { $set: { role: nextRole, updatedAt: new Date() } }
    );

    updateTag("admin-users");
    updateTag("admin-stats");

    return {
      success: true,
      message: makeAdmin
        ? "User promoted to Admin"
        : "Admin access removed",
    };
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to update user role" };
  }
}
