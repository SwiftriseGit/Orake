'use server';

import { ObjectId } from "mongodb";
import { headers } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { auth } from "@/lib/auth";
import { connectDB, getDb } from "@/lib/db";
import { getSession } from "@/lib/session";
import { Order } from "@/models/Order";
import { Address } from "@/models/Address";
import { Cart } from "@/models/Cart";
import { Wishlist } from "@/models/Wishlist";
import { Rating } from "@/models/Rating";
import { Product } from "@/models/Product";
import { normalizeEmail } from "@/lib/order-tracking";

export async function deleteMyAccount(): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return { success: false, error: "Unauthorized" };
    }

    const userId = session.user.id;
    const idCandidates: (string | ObjectId)[] = [userId];
    if (ObjectId.isValid(userId)) {
      idCandidates.push(new ObjectId(userId));
    }
    const normalizedEmail = normalizeEmail(session.user.email);

    await connectDB();
    const db = await getDb();

    // Capture reviewed product IDs before purging user ratings
    const reviewedProductIds = await Rating.distinct("procutID", {
      userID: { $in: idCandidates },
    });

    // Delete all user-related data across collections while keeping the user soft-deleted
    await Promise.all([
      Order.deleteMany({
        $or: [
          { userId: { $in: idCandidates } },
          ...(normalizedEmail
            ? [
                { customerEmail: normalizedEmail, userId: null },
                { customerEmail: normalizedEmail, userId: { $exists: false } },
                { guestEmail: normalizedEmail, userId: null },
                { guestEmail: normalizedEmail, userId: { $exists: false } },
              ]
            : []),
        ],
      }),
      Address.deleteMany({ userId: { $in: idCandidates } }),
      Cart.deleteMany({ userId: { $in: idCandidates } }),
      Wishlist.deleteMany({ userId: { $in: idCandidates } }),
      Rating.deleteMany({ userID: { $in: idCandidates } }),
      db.collection("session").deleteMany({ userId: { $in: idCandidates as any } }),
      db.collection("account").deleteMany({ userId: { $in: idCandidates as any } }),
      ...(normalizedEmail
        ? [db.collection("verification").deleteMany({ identifier: { $regex: normalizedEmail, $options: "i" } })]
        : []),
    ]);

    if (reviewedProductIds.length > 0) {
      await Promise.all(
        reviewedProductIds.map(async (pid) => {
          const count = await Rating.countDocuments({ procutID: pid });
          await Product.findByIdAndUpdate(pid, { numReviews: count });
        })
      );
    }

    // Soft-delete the user document
    await db.collection("user").updateOne(
      { _id: { $in: idCandidates as any } },
      {
        $set: {
          isDelete: true,
          deletedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    // Clear auth session cookie
    await auth.api.signOut({ headers: await headers() }).catch(() => {});

    updateTag("orders");
    updateTag("addresses");
    updateTag("admin-orders");
    updateTag("admin-stats");
    updateTag("admin-users");
    updateTag("products");
    updateTag("recent-reviews");
    revalidatePath("/account");
    revalidatePath("/cart");
    revalidatePath("/wishlist");
    revalidatePath("/products");

    return { success: true };
  } catch (error: any) {
    console.error("Failed to delete account:", error);
    return {
      success: false,
      error: error?.message || "Failed to delete account. Please try again.",
    };
  }
}
